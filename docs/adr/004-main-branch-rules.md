# 004. Enforce the merge gate on main with a repository ruleset

Status: Accepted

## Context

Merging to `main` deploys the public site, because Cloudflare builds from
`main`. [ADR 001](001-browser-qa.md) makes the saved Argent replays the merge
gate, but nothing enforced it: the repository had no ruleset and no branch
protection. Two commits in November 2026 reached `main` without a pull
request. Their checks ran only after the push, and the site was deployed
before the browser flows had finished.

## Decision

A repository ruleset named `main` applies to the default branch with
enforcement `active`. It is kept as code in
[`.github/rulesets/main.json`](../../.github/rulesets/main.json) and applied
with [`tools/branch-rules.ts`](../../tools/branch-rules.ts). It enforces four
rules:

- `main` cannot be deleted.
- `main` cannot be force-pushed.
- Every change needs a pull request. No approval is required, and the merge
  methods are not restricted.
- The checks `test` (Verify) and `flows` (Argent QA) must pass. Each is
  pinned to the GitHub Actions app (integration id 15368), so a status with
  the same name from anywhere else does not count. The branch does not have to
  be up to date with `main` before merging.

These two checks are the deterministic gate: the repository checks and the
saved replays. The replays run once, on the active Node LTS (Node 26). They
used to run on Node 22 and 24, but Node only installs and runs the Argent CLI
and vendors Electron; the site itself is static and served by Bun. A second
leg doubled the load without testing anything different. Both workflows run
on every pull request with no path filter, so the checks always report.

Zero approvals, because the repository has one maintainer and GitHub does not
let the author of a pull request approve it. A required approval would block
every merge. GitHub's preview setting for an extra approval on unattributed
Copilot pull requests is set to `false`; with zero approvals it has no effect.

[Behavior review](../../.github/workflows/behavior-review.yml) is not
required. It is advisory (ADR 001), it skips pull requests it does not select,
and it spends model credit.

The bypass list is empty, including for the owner. The rule is that changes
reach `main` only through a pull request merged after its checks pass, and a
bypass would make that optional again. The owner's own merges wait for the
checks too.

### Emergency exit

If a required check is broken and a fix cannot get through, the owner can turn
the ruleset off under Settings, Rules, Rulesets, or with one call:

```sh
gh api --method PUT repos/1aishwaryasharma/tinyastronomer/rulesets/28720563 -f enforcement=disabled
```

Turn it back on as soon as the fix lands:

```sh
gh api --method PUT repos/1aishwaryasharma/tinyastronomer/rulesets/28720563 -f enforcement=active
bun tools/branch-rules.ts --check
```

`bun tools/branch-rules.ts --apply` also restores it. If the ruleset is ever
deleted, `--apply` creates it again with a new id; update the commands above.

### Changing a gate job

A required check that never reports blocks every merge. Renaming the `test`
job in `verify.yml` or the `flows` job in `argent-qa.yml`, giving either a
`name:`, or adding a matrix changes the check names. Change these
together in one pull request:

1. The workflow.
2. The contexts in `.github/rulesets/main.json`.
3. This ADR and the README section "How changes reach main".

[`branch-rules.test.ts`](../../branch-rules.test.ts) derives the check names
from the two workflows and fails until the ruleset file matches. The live
ruleset still requires the old names, which that pull request no longer
reports, so run `bun tools/branch-rules.ts --apply` from its branch once its
new checks pass, then merge it. Other open pull requests then need the new
workflow from `main`. Run `bun tools/branch-rules.ts --check` afterwards to
confirm the live ruleset matches the file.
