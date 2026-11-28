export const SOCKET_CHANNELS = {
  betting: 'betting',
  matching: 'matching',
  reward: 'reward',
} as const;

export type SocketChannel =
  typeof SOCKET_CHANNELS[keyof typeof SOCKET_CHANNELS];
