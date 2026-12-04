// Runs each benchmark case in its own process, `rounds` times, and prints a table of medians.
// Usage: node bench/run.mts [rounds=5] (after a build).
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const rounds = Number(process.argv[2] ?? 5);
const script = fileURLToPath(new URL('case.mts', import.meta.url));
const median = (a: number[]) => a.toSorted((x, y) => x - y)[a.length >> 1]!;

console.log('| data | variant | memory | after zooms | zoom in | zoom out |');
console.log('| --- | --- | --: | --: | --: | --: |');
for (const data of ['one', 'many']) {
  for (const variant of ['stock', 'off', 'on']) {
    const runs: Record<string, number>[] = [];
    for (let i = 0; i < rounds; i++) {
      const out = execFileSync(process.execPath, [script, data, variant], { encoding: 'utf8' });
      runs.push(JSON.parse(out.trim().split('\n').at(-1)!));
    }
    const m = (k: string) => median(runs.map((r) => r[k]!));
    console.log(
      `| ${data} | ${variant} | ${m('bytesPerVertex').toFixed(1)} B/vertex | ${m('bytesPerVertexAfterZooms').toFixed(1)} B/vertex | ${m('zoomInMs').toFixed(0)} ms | ${m('zoomOutMs').toFixed(0)} ms |`,
    );
  }
}
