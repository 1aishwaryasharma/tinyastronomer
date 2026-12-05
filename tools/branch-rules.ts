// Keeps the ruleset that guards main on GitHub in step with the file below.
// See docs/adr/004-main-branch-rules.md.
//
//   bun tools/branch-rules.ts --check   # read-only; exits 1 on any difference
//   bun tools/branch-rules.ts --apply   # creates or updates the ruleset with the same name
//
// Needs `gh` signed in as a repository admin. `gh` fills {owner}/{repo} from
// the checkout's remote.

import { readFileSync } from 'node:fs';

export const RULESET_PATH = '.github/rulesets/main.json';

type Rule = { type: string; parameters?: Record<string, unknown> };
type Ruleset = { name: string; rules: Rule[]; [field: string]: unknown };
type Tree = Record<string, unknown>;

const isTree = (value: unknown): value is Tree => typeof value === 'object' && value !== null && !Array.isArray(value);
const isEmpty = (value: unknown) => value === false || value == null
  || (Array.isArray(value) && value.length === 0) || (isTree(value) && Object.keys(value).length === 0);

// Sorted keys and order-free arrays, so key and list order never count as a difference.
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonical).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }
  if (!isTree(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
}

function compare(path: string, want: unknown, live: unknown, out: string[]) {
  if (isTree(want) && isTree(live)) {
    for (const key of [...new Set([...Object.keys(want), ...Object.keys(live)])].sort()) {
      if (!(key in want) && isEmpty(live[key])) continue;
      compare(path ? `${path}.${key}` : key, want[key], live[key], out);
    }
  } else if (JSON.stringify(want) !== JSON.stringify(live)) {
    out.push(`${path}: want ${JSON.stringify(want)}, live ${JSON.stringify(live)}`);
  }
}

// Differences between the ruleset file and the live ruleset. Top-level fields
// the file leaves out (id, source, timestamps, links) are the server's and are
// ignored. Inside the ruleset, a field only the server has counts only when it
// holds something: an empty default such as `do_not_enforce_on_create: false`
// does not.
export function diffRuleset(want: Ruleset, live: Ruleset | undefined): string[] {
  if (!live) return [`no ruleset named "${want.name}"`];
  const shape = (ruleset: Ruleset) => canonical({
    ...Object.fromEntries(Object.keys(want).map((key) => [key, ruleset[key]])),
    rules: Object.fromEntries((ruleset.rules ?? []).map((rule) => [rule.type, rule])),
  });
  const out: string[] = [];
  compare('', shape(want), shape(live), out);
  return out;
}

function gh(args: string[], body?: unknown): any {
  const run = Bun.spawnSync(['gh', 'api', ...args, ...(body ? ['--input', '-'] : [])], {
    stdin: body ? Buffer.from(JSON.stringify(body)) : 'ignore',
  });
  if (!run.success) throw new Error(`gh api ${args.join(' ')} failed:\n${run.stderr.toString()}${run.stdout.toString()}`);
  return JSON.parse(run.stdout.toString());
}

function findLive(name: string): Ruleset | undefined {
  const list: { id: number; name: string; source_type: string }[] =
    gh(['--paginate', '--slurp', 'repos/{owner}/{repo}/rulesets?includes_parents=false']).flat();
  const found = list.find((entry) => entry.name === name && entry.source_type === 'Repository');
  return found && gh([`repos/{owner}/{repo}/rulesets/${found.id}`]);
}

if (import.meta.main) {
  const mode = process.argv[2];
  if (mode !== '--check' && mode !== '--apply') {
    console.error('usage: bun tools/branch-rules.ts --check | --apply');
    process.exit(2);
  }
  const want: Ruleset = JSON.parse(readFileSync(new URL(`../${RULESET_PATH}`, import.meta.url), 'utf8'));
  const live = findLive(want.name);
  const changes = diffRuleset(want, live);
  const listed = changes.map((line) => `  ${line}`).join('\n');

  if (mode === '--check') {
    if (changes.length) {
      console.error(`The live ruleset differs from ${RULESET_PATH}:\n${listed}\nRun \`bun tools/branch-rules.ts --apply\` to fix it.`);
      process.exit(1);
    }
    console.log(`Ruleset "${want.name}" (id ${live!.id}) matches ${RULESET_PATH}.`);
  } else if (!changes.length) {
    console.log(`Ruleset "${want.name}" (id ${live!.id}) already matches ${RULESET_PATH}; nothing changed.`);
  } else {
    const saved: Ruleset = live
      ? gh(['--method', 'PUT', `repos/{owner}/{repo}/rulesets/${live.id}`], want)
      : gh(['--method', 'POST', 'repos/{owner}/{repo}/rulesets'], want);
    console.log(`${live ? 'Updated' : 'Created'} ruleset "${want.name}" (id ${saved.id}):\n${listed}`);
    const left = diffRuleset(want, findLive(want.name));
    if (left.length) {
      console.error(`The ruleset still differs after applying:\n${left.map((line) => `  ${line}`).join('\n')}`);
      process.exit(1);
    }
  }
}
