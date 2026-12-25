# How we work

The process for a small repository, on one page. Copy it to `docs/process.md` and fill in the last section. A repository that grows takes the [full process](https://github.com/flooper68/cloudflare-starter/tree/main/docs/processes) instead. The two follow the same rules, and the full pages give the reasons.

## The loop

1. **Plan.** A trivial change needs none. For everything else, write down the goal, the approach and what is out of scope, and settle the open questions with the owner in plain text, each with a recommended answer.
2. **Implement.** Imitate the closest existing code. A fix gets a test that fails without it. When something breaks the plan, stop and ask.
3. **Verify.** Run the checks below. Record each command and result. Never skip a test or weaken a check to get green, and say what you did not check.
4. **Show it.** A visible change gets pictures of each changed screen, before and after, in light and dark when both exist, and at desktop and phone width. Look at each one before you upload it: invented data only. Upload with `.claude/skills/pr-pictures/push.sh <pull request number> <picture or recording>...` or drag them into the description. Pictures never go into a code branch.
5. **Update the docs** that mention what you changed, in the same pull request.
6. **Review**, as below.
7. **Ship.** Commit, push, open a pull request, merge and deploy only on the owner's yes. A request that names the action is that yes.

## Git

- **Titles** of pull requests, and of commits that go directly to `main`: `type(scope): outcome`, in lower case, at most 72 characters. Types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`.
- **Branches:** `type/slug` from the latest `origin/main`. An agent works in its own worktree and does not use `git stash`.
- **Keep up** by merging `main` into the branch. No rebase or force-push of a branch that is on GitHub.
- **Merge** by squash, pinned to the reviewed commit, when the checks are green:

  ```bash
  gh pr merge <number> --squash --match-head-commit <full sha> --subject "<title> (#<number>)" --body "<what and why>"
  ```

- **Authorship:** the person who asked for the work is the author. No AI agent is credited in a commit, a pull request or code. `scripts/check-pr.sh` checks this and the title.

## Review

- **Small change:** the author reviews the diff.
- **Risky change:** the independent `reviewer` agent gets the plan and the diff, not the conversation. Risky means sign-in and access, stored data, money and limits, new resources or permissions, public interfaces, checks and deployment, this page and `AGENTS.md`, a change across several parts, anything the author is unsure about, and what the last section adds.
- **A finding counts** when the diff caused it, it breaks something stated, it names `file:line` and a concrete case, and its fix is smaller than the problem. Try to disprove it first.
- **Severities:** Critical and High are fixed before the merge. Medium is fixed, or the owner accepts it with a reason. Low is fixed or listed.
- **Record** each finding in the pull request, and the result of an independent review as a comment that names the full commit it read.

## Done

The change does what was asked and nothing else, the checks pass, visible changes have pictures, the docs are true, every finding is settled, and every server and scratch file you started is gone.

## This repository

| Question | Answer here |
| --- | --- |
| Checks | `bun run test`, `bun run check` (source records, citations and types) and `bun run build` (which also checks the links). For the solver in `core/`: `cargo test --release --locked`. CI runs all of them |
| Scopes for titles | `core`, `workbench`, `experiments`, `site`, `films`, `scripts`, `references`, `docs`, `process`, `ci`, `deps` |
| Plans | Brain, project `optics`. A new experiment from a paper follows its page `processes/add-a-paper-experiment.md` |
| Risky, in addition | anything that changes a computed number, the file format of saved structures, a claim about a paper |
| Deployment | Cloudflare. A merge deploys only when GitHub has the Cloudflare secrets; otherwise run `bun run build` and `bun run deploy` on `main`, on the owner's yes, and look at the live page |

- **A changed calculation has evidence:** a test against an analytic limit, a printed value or an independent program, with the difference stated in the pull request. The accepted difference is never widened to make a test pass.
- **Every experiment names its paper**, and [references.md](references.md) says how sources are recorded. What the paper found and what was added here are kept apart.
- **This repository is public.** No private names, addresses, tokens or real data in code, commits, pull requests or pictures.
