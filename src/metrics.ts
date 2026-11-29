export function renderProcessUp(): string {
  return (
    '# HELP process_up 1 when the process is serving\n' +
    '# TYPE process_up gauge\n' +
    'process_up 1\n'
  );
}
