import { Kafka, logLevel, type Producer } from 'kafkajs';

export const PUBLIC_TOPIC = 'betting.public';
export const RETRY_TOPIC = 'betting.public.retry';
export const DLQ_TOPIC = 'betting.public.dlq';
export const MAX_DELIVERIES = 5;

const TOPICS = [PUBLIC_TOPIC, RETRY_TOPIC, DLQ_TOPIC];

export class InvalidPublicRecord extends Error {
  constructor() {
    super('Public record is invalid');
  }
}

export type PublicRecord = {
  attempt: number;
  body: Record<string, unknown>;
  group?: string;
  kind: string;
  outboxId: number;
  traceId?: string;
};

export type RewardPayout = {
  accountId: number;
  amount: number;
  matchId: number;
};

export function brokers(): string[] {
  return (process.env.KAFKA_BROKERS ?? '127.0.0.1:9092')
    .split(',')
    .map((broker) => broker.trim())
    .filter((broker) => broker.length > 0);
}

export function pauseBeforeOffsetMs(): number {
  const value = Number(process.env.KAFKA_PAUSE_BEFORE_OFFSET_MS ?? 0);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function routeDelivery(
  attempt: number,
  failure: 'invalid' | 'retryable',
): 'dlq' | 'retry' {
  if (failure === 'invalid' || attempt + 1 >= MAX_DELIVERIES) {
    return 'dlq';
  }
  return 'retry';
}

export function parseRecord(
  value: Buffer | string | null,
): PublicRecord | null {
  try {
    const parsed = JSON.parse(
      typeof value === 'string' ? value : value?.toString() ?? '',
    ) as Partial<PublicRecord>;
    const outboxId = Number(parsed.outboxId);
    if (!Number.isInteger(outboxId) || outboxId <= 0) {
      return null;
    }
    if (typeof parsed.kind !== 'string' || parsed.kind.length === 0) {
      return null;
    }
    if (
      !parsed.body ||
      typeof parsed.body !== 'object' ||
      Array.isArray(parsed.body)
    ) {
      return null;
    }
    return {
      attempt: Number.isInteger(parsed.attempt) ? Number(parsed.attempt) : 0,
      body: parsed.body,
      group: typeof parsed.group === 'string' ? parsed.group : undefined,
      kind: parsed.kind,
      outboxId,
      traceId: publicTrace(parsed.traceId),
    };
  } catch {
    return null;
  }
}

export function rewardPayouts(
  body: Record<string, unknown>,
): RewardPayout[] | null {
  const matchId = Number(body.matchId);
  if (
    !Number.isInteger(matchId) ||
    matchId <= 0 ||
    !Array.isArray(body.payouts)
  ) {
    return null;
  }
  const payouts: RewardPayout[] = [];
  for (const item of body.payouts as Array<Record<string, unknown>>) {
    const accountId = Number(item?.accountId);
    const amount = Number(item?.payout);
    if (
      !Number.isInteger(accountId) ||
      accountId <= 0 ||
      !Number.isInteger(amount) ||
      amount < 0
    ) {
      return null;
    }
    payouts.push({ accountId, amount, matchId });
  }
  return payouts;
}

export function encodeRecord(record: PublicRecord): {
  key: string;
  value: string;
} {
  const matchId = Number(record.body.matchId);
  const key =
    Number.isInteger(matchId) && matchId > 0
      ? String(matchId)
      : String(record.outboxId);
  return { key, value: JSON.stringify(record) };
}

let producerReady: Promise<Producer> | null = null;

export async function producePublic(record: PublicRecord): Promise<void> {
  const producer = await sharedProducer();
  const encoded = encodeRecord(record);
  await producer.send({
    topic: PUBLIC_TOPIC,
    messages: [recordMessage(encoded, record.traceId)],
  });
}

export async function startPublicConsumer(options: {
  groupId: string;
  handle: (record: PublicRecord) => Promise<void>;
}): Promise<{ stop: () => Promise<void> }> {
  const kafka = kafkaClient(options.groupId);
  await ensureTopics(kafka);
  const producer = kafka.producer();
  const consumer = kafka.consumer({ groupId: options.groupId });
  await producer.connect();
  await consumer.connect();
  await consumer.subscribe({ topic: PUBLIC_TOPIC, fromBeginning: true });
  await consumer.subscribe({ topic: RETRY_TOPIC, fromBeginning: true });
  void consumer
    .run({
      autoCommit: false,
      eachMessage: async ({ topic, partition, message, heartbeat }) => {
        await deliverMessage({
          commit: async () => {
            await pauseForOffset(heartbeat);
            await consumer.commitOffsets([
              {
                offset: String(Number(message.offset) + 1),
                partition,
                topic,
              },
            ]);
          },
          groupId: options.groupId,
          handle: options.handle,
          heartbeat,
          messageValue: message.value,
          messageHeaders: message.headers,
          producer,
          topic,
        });
      },
    })
    .catch((error) => {
      console.error(`${options.groupId} consumer stopped`, error);
    });
  return {
    stop: async () => {
      await consumer.disconnect();
      await producer.disconnect();
    },
  };
}

async function deliverMessage(input: {
  commit: () => Promise<void>;
  groupId: string;
  handle: (record: PublicRecord) => Promise<void>;
  heartbeat: () => Promise<void>;
  messageHeaders?: Record<string, unknown>;
  messageValue: Buffer | null;
  producer: Producer;
  topic: string;
}): Promise<void> {
  const parsed = parseRecord(input.messageValue);
  const record = parsed
    ? {
        ...parsed,
        traceId: parsed.traceId ?? headerTrace(input.messageHeaders),
      }
    : null;
  if (!record) {
    await sendRaw(input.producer, DLQ_TOPIC, input.messageValue);
    await input.commit();
    return;
  }
  if (input.topic === RETRY_TOPIC && record.group !== input.groupId) {
    await input.commit();
    return;
  }
  try {
    await input.heartbeat();
    await input.handle(record);
  } catch (error) {
    const failure =
      error instanceof InvalidPublicRecord ? 'invalid' : 'retryable';
    const target = routeDelivery(record.attempt, failure);
    await sendRecord(
      input.producer,
      target === 'dlq' ? DLQ_TOPIC : RETRY_TOPIC,
      {
        ...record,
        attempt: record.attempt + 1,
        group: input.groupId,
      },
    );
  }
  await input.commit();
}

async function pauseForOffset(heartbeat: () => Promise<void>): Promise<void> {
  const until = Date.now() + pauseBeforeOffsetMs();
  while (Date.now() < until) {
    await heartbeat();
    await sleep(Math.min(1000, until - Date.now()));
  }
}

async function sharedProducer(): Promise<Producer> {
  if (producerReady === null) {
    const pending = (async () => {
      const kafka = kafkaClient('house-betting-outbox');
      await ensureTopics(kafka);
      const producer = kafka.producer();
      await producer.connect();
      return producer;
    })();
    producerReady = pending.catch((error) => {
      producerReady = null;
      throw error;
    });
  }
  return producerReady;
}

function kafkaClient(clientId: string): Kafka {
  return new Kafka({
    brokers: brokers(),
    clientId,
    logLevel: logLevel.WARN,
  });
}

async function ensureTopics(kafka: Kafka): Promise<void> {
  const admin = kafka.admin();
  await admin.connect();
  try {
    await admin.createTopics({
      topics: TOPICS.map((topic) => ({
        numPartitions: 3,
        replicationFactor: 1,
        topic,
      })),
      waitForLeaders: true,
    });
  } finally {
    await admin.disconnect();
  }
}

async function sendRecord(
  producer: Producer,
  topic: string,
  record: PublicRecord,
): Promise<void> {
  const encoded = encodeRecord(record);
  await producer.send({
    messages: [recordMessage(encoded, record.traceId)],
    topic,
  });
}

async function sendRaw(
  producer: Producer,
  topic: string,
  value: Buffer | null,
): Promise<void> {
  await producer.send({
    messages: [{ key: 'invalid', value: value ?? Buffer.from('invalid') }],
    topic,
  });
}

function publicTrace(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trace = value.trim();
  return /^[A-Za-z0-9_-]{8,64}$/.test(trace) ? trace : undefined;
}

function headerTrace(
  headers: Record<string, unknown> | undefined,
): string | undefined {
  const raw = headers?.['x-trace-id'];
  if (Array.isArray(raw)) {
    return publicTrace(raw[0]);
  }
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(raw)) {
    return publicTrace(raw.toString('utf8'));
  }
  return publicTrace(raw);
}

function recordMessage(
  encoded: { key: string; value: string },
  traceId: string | undefined,
): { headers?: Record<string, string>; key: string; value: string } {
  const trace = publicTrace(traceId);
  return trace ? { ...encoded, headers: { 'x-trace-id': trace } } : encoded;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, Math.max(0, ms));
  });
}
