import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';

type Step = { uses?: string; with?: Record<string, unknown> };
type Workflow = { jobs: Record<string, { steps?: Step[] }> };

const dir = new URL('./.github/workflows/', import.meta.url);

test('every uploaded CI artifact expires after one day', () => {
  const uploads = readdirSync(dir)
    .filter((file) => /\.ya?ml$/.test(file))
    .flatMap((file) => {
      const { jobs } = Bun.YAML.parse(readFileSync(new URL(file, dir), 'utf8')) as Workflow;
      return Object.entries(jobs).flatMap(([job, { steps = [] }]) =>
        steps
          .filter((step) => step.uses?.startsWith('actions/upload-artifact@'))
          .map((step) => ({ where: `${file} › ${job}`, days: step.with?.['retention-days'] })),
      );
    });
  expect(uploads.length).toBeGreaterThan(0);
  for (const { where, days } of uploads) expect(days, `${where} must set retention-days: 1`).toBe(1);
});
