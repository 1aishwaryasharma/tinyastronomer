import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { RULESET_PATH, diffRuleset } from './tools/branch-rules.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const ruleset = JSON.parse(read(RULESET_PATH));
const ACTIONS_APP = 15368;
const UPDATE = `Update the contexts in ${RULESET_PATH} to match, re-apply with \`bun tools/branch-rules.ts --apply\`, ` +
  'and change the ADR (docs/adr/004-main-branch-rules.md) in the same pull request. A required check that never ' +
  'reports blocks every merge to main.';

type Job = { name?: string; strategy?: { matrix?: Record<string, unknown> } };

// The check names GitHub gives a workflow's jobs: the job `name:` or its id,
// with matrix values appended in parentheses unless the name interpolates them.
function checkNames(file: string): string[] {
  const { jobs } = Bun.YAML.parse(read(`.github/workflows/${file}`)) as { jobs: Record<string, Job> };
  return Object.entries(jobs).flatMap(([id, job]) => {
    const name = job.name ?? id;
    const matrix = job.strategy?.matrix;
    if (!matrix) return [name];
    const keys = Object.keys(matrix);
    if (keys.some((key) => key === 'include' || key === 'exclude' || !Array.isArray(matrix[key]))) {
      throw new Error(`${file}: job ${id} has a matrix this test cannot expand; extend checkNames in branch-rules.test.ts`);
    }
    const combos = keys.reduce<Record<string, unknown>[]>(
      (all, key) => all.flatMap((combo) => (matrix[key] as unknown[]).map((value) => ({ ...combo, [key]: value }))),
      [{}],
    );
    return combos.map((combo) => name.includes('${{')
      ? name.replace(/\$\{\{\s*matrix\.(\w+)\s*\}\}/g, (_, key) => String(combo[key]))
      : `${name} (${keys.map((key) => combo[key]).join(', ')})`);
  });
}

const rule = (type: string) => ruleset.rules.find((entry: { type: string }) => entry.type === type);
const requiredChecks: { context: string; integration_id?: number }[] =
  rule('required_status_checks')?.parameters.required_status_checks ?? [];

describe('main branch ruleset', () => {
  test('requires exactly the checks the Verify and Argent QA workflows report', () => {
    const gate = [...checkNames('verify.yml'), ...checkNames('argent-qa.yml')].sort();
    expect(requiredChecks.map((check) => check.context).sort(), UPDATE).toEqual(gate);
  });

  test('pins every required check to the GitHub Actions app', () => {
    for (const check of requiredChecks) expect(check.integration_id, `${check.context} in ${RULESET_PATH}`).toBe(ACTIONS_APP);
  });

  test('does not require the advisory behavior review', () => {
    const advisory = checkNames('behavior-review.yml');
    expect(advisory.length).toBeGreaterThan(0);
    expect(requiredChecks.filter((check) => advisory.includes(check.context)), 'Behavior review is advisory (ADR 001)').toEqual([]);
  });

  test('applies to the default branch with no bypass', () => {
    expect(ruleset.target).toBe('branch');
    expect(ruleset.enforcement).toBe('active');
    expect(ruleset.conditions).toEqual({ ref_name: { include: ['~DEFAULT_BRANCH'], exclude: [] } });
    expect(ruleset.bypass_actors).toEqual([]);
  });

  test('blocks deletion and force pushes and needs a pull request without approvals', () => {
    expect(ruleset.rules.map((entry: { type: string }) => entry.type).sort())
      .toEqual(['deletion', 'non_fast_forward', 'pull_request', 'required_status_checks']);
    expect(rule('pull_request').parameters).toMatchObject({
      required_approving_review_count: 0,
      require_code_owner_review: false,
      require_last_push_approval: false,
      dismiss_stale_reviews_on_push: false,
      required_review_thread_resolution: false,
    });
    expect(rule('required_status_checks').parameters.strict_required_status_checks_policy).toBe(false);
  });
});

describe('diffRuleset', () => {
  const live = () => ({
    ...structuredClone(ruleset),
    id: 1,
    node_id: 'RRS_1',
    source_type: 'Repository',
    source: 'owner/repo',
    current_user_can_bypass: 'never',
    created_at: '2026-12-03T00:00:00Z',
    updated_at: '2026-12-03T00:00:00Z',
    _links: { self: { href: 'https://api.github.com/repos/owner/repo/rulesets/1' } },
    rules: structuredClone(ruleset.rules).reverse(),
  });
  const liveRule = (copy: { rules: { type: string; parameters?: Record<string, any> }[] }, type: string) =>
    copy.rules.find((entry) => entry.type === type)!;

  test('ignores server fields, rule order and empty server defaults', () => {
    const copy = live();
    const checks = liveRule(copy, 'required_status_checks').parameters!;
    checks.required_status_checks.reverse();
    checks.do_not_enforce_on_create = false;
    liveRule(copy, 'pull_request').parameters!.required_reviewers = [];
    expect(diffRuleset(ruleset, copy)).toEqual([]);
  });

  test('reports a missing ruleset', () => {
    expect(diffRuleset(ruleset, undefined)).toEqual([`no ruleset named "${ruleset.name}"`]);
  });

  test('reports disabled enforcement', () => {
    expect(diffRuleset(ruleset, { ...live(), enforcement: 'disabled' })).toEqual(['enforcement: want "active", live "disabled"']);
  });

  test('reports a dropped check, an extra rule and a bypass actor', () => {
    const copy = live();
    liveRule(copy, 'required_status_checks').parameters!.required_status_checks.pop();
    copy.rules.push({ type: 'required_signatures' });
    copy.bypass_actors = [{ actor_id: 5, actor_type: 'RepositoryRole', bypass_mode: 'always' }];
    expect(diffRuleset(ruleset, copy)).toEqual([
      'bypass_actors: want [], live [{"actor_id":5,"actor_type":"RepositoryRole","bypass_mode":"always"}]',
      'rules.required_signatures: want undefined, live {"type":"required_signatures"}',
      expect.stringMatching(/^rules\.required_status_checks\.parameters\.required_status_checks: want \[/),
    ]);
  });

  test('reports a non-empty parameter the file does not set', () => {
    const copy = live();
    liveRule(copy, 'pull_request').parameters!.required_reviewers = [{ file_patterns: ['*'], minimum_approvals: 1 }];
    expect(diffRuleset(ruleset, copy)).toEqual([
      'rules.pull_request.parameters.required_reviewers: want undefined, live [{"file_patterns":["*"],"minimum_approvals":1}]',
    ]);
  });
});
