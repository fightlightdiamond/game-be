export type MetricSample = {
  name: string;
  help: string;
  type: 'counter' | 'gauge';
  value: number;
};

let extraSamples: () => MetricSample[] = () => [];

export function setExtraMetricSamples(read: () => MetricSample[]): void {
  extraSamples = read;
}

export function extraMetricSamples(): MetricSample[] {
  return extraSamples();
}

export function renderMetrics(samples: MetricSample[]): string {
  return samples
    .map(
      (sample) =>
        `# HELP ${sample.name} ${sample.help}\n# TYPE ${sample.name} ${sample.type}\n${sample.name} ${sample.value}\n`,
    )
    .join('');
}
