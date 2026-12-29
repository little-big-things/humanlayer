# roborev config reference

This page lists the roborev settings that Reef uses, the files and folders roborev reads and writes, and the commands you use most.

Read the [roborev guide](/guide/roborev) to set it up. Read [How continuous review works](/explanation/continuous-review) to understand the design. The full upstream reference is the [roborev configuration guide](https://roborev.io/docs/configuration/).

Tip: copy this page as Markdown and paste it into your coding agent when you want it to change or debug `.roborev.toml`.

## Files and folders

| Path | Purpose | Version control |
| --- | --- | --- |
| `.roborev.toml` | Repository settings | Commit it |
| `/.roborev/` | Prompt and earlier-review snapshots for reviews | Ignored; `roborev init` adds it to `.gitignore` |
| `REVIEW.md` | Review rules for roborev and Claude Code's code review. roborev reads it when `review_guidelines` is unset. | Commit it |
| `~/.roborev/config.toml` | Global settings for every repository on the machine | Not in a repository |
| `~/.roborev/reviews.db` | Reviews, findings, and comments | Not in a repository |
| `~/.roborev/post-commit.log` | One line for each commit the hook queued, or failed to queue | Not in a repository |
| `~/.roborev/errors.log` | Daemon errors | Not in a repository |
| `<git dir>/hooks/post-commit`, `post-rewrite`, `pre-push` | roborev's hooks, installed by `roborev init` | Not in a repository |
| `$RIPTIDE_STATE_DIR/git-hooks/` (`~/.reef/git-hooks/` in the desktop app, `~/.humanlayer/riptide/git-hooks/` by default) | Reef's hooks. They call the repository's hooks. roborev must not write here. | Not in a repository |

A Reef task worktree is a linked worktree. Its hooks live in the shared git dir of the main repository. Run `git rev-parse --path-format=absolute --git-common-dir` to find that dir. One `roborev init` covers every worktree of the repository. On Reef builds that do not have the linked-worktree hook fix, also set the repository's `core.hooksPath` to that shared `hooks` folder. See [Let Reef task worktrees reach the hooks](/guide/roborev#let-reef-task-worktrees-reach-the-hooks).

## Settings Reef uses

These are the settings in the Reef repository's `.roborev.toml`.

### Reviewer

| Key | Reef value | Effect |
| --- | --- | --- |
| `agent` | `"codex"` | The agent for reviews, fixes, and refine. Codex uses its own default model and your ChatGPT sign-in. |
| `backup_agent` | `"gemini"` | The agent that takes over when the main agent is unavailable, rate limited, or times out. |

Claude is deliberately in neither key. The reviewer never comes from the model family that wrote the code, and most Reef sessions write with Claude. roborev reads these keys from the checkout, so they apply on a branch before the file merges.

For a branch that CodeLayer or Fold wrote with a Codex model, run `roborev review --branch --agent claude-code --wait` before the pull request. `--agent` overrides `agent` for one review.

To pin a model, add `model = "<model>"`. To use a stronger model only for some workflows, use keys such as `review_model` or `fix_model`. If you do not pin a model, roborev keeps working when Codex changes its default model.

If no repository config applies, roborev uses the global `default_agent` and `default_backup_agent`. On a machine where `default_agent` is `claude-code`, reviews fall back to Claude. Set them once per machine:

```bash
roborev config set default_agent codex --global
roborev config set default_backup_agent gemini --global
```

### Where reviews run

| Key | Reef value | Effect |
| --- | --- | --- |
| `isolate_reviews` | `true` | Commit and range reviews run in a temporary checkout that the daemon owns. The task worktree can be deleted during a review. The reviewer sees committed files only. |

### Severity

| Key | Reef value | Effect |
| --- | --- | --- |
| `review_min_severity` | `"medium"` | Findings at `medium`, `high`, or `critical` fail a review. `low` findings are reported but do not fail it. |
| `fix_min_severity` | `"medium"` | `roborev fix` skips `low` findings. |
| `refine_min_severity` | `"medium"` | `roborev refine` skips `low` findings. |
| `auto_close_passing_reviews` | `true` | Reviews that pass close at once. Failed reviews stay open. Also set it globally: see the note below. |

The daemon reads `auto_close_passing_reviews` from the `.roborev.toml` in the main checkout's working tree. Reef keeps that checkout empty and runs every task in its own worktree, so the repository value is never found. Set it in the global config too:

```bash
roborev config set auto_close_passing_reviews true --global
```

### When reviews run

| Key | Reef value | Effect |
| --- | --- | --- |
| `post_commit_batch_size` | `5` | Queue one review when 5 commits are waiting on a branch. |
| `post_commit_quiet_period` | `"3m"` | Queue one review 3 minutes after the last commit on a branch. Each new commit restarts the timer. |
| `excluded_commit_patterns` | `["[skip review]"]` | Skip the automatic review of a commit whose message contains this text. If every commit in a range matches, roborev skips the range. |

The two batch settings work together. The first one to trigger queues the review. The `pre-push` hook queues waiting commits before a push. Pending batches are stored in shared git metadata, so every worktree of a repository shares them.

### What reviews leave out

| Key | Reef value | Effect |
| --- | --- | --- |
| `exclude_patterns` | `packages/db/drizzle/meta/`, `*.gen.ts`, `packages/ui/src/vscode-themes/generated/` | Leave these files out of review diffs. |

roborev already leaves out common lockfiles, such as `bun.lock`, `go.sum`, and `Cargo.lock`. Security reviews (`--type security`) ignore repository exclude patterns.

### Review rules

Reef keeps its review rules in `REVIEW.md` at the repository root, not in `.roborev.toml`. Claude Code's code review reads the same file.

| Key | Reef value | Effect |
| --- | --- | --- |
| `review_guidelines` | Unset | Text added to every review prompt. When it is unset or empty, roborev uses `REVIEW.md` instead. A non-empty value replaces `REVIEW.md`. |
| `review_md_fallback` | Default (`true`) | Use `REVIEW.md` when `review_guidelines` is unset. |
| `review_guidelines_supersede_global` | Default (`false`) | When `true`, repository rules replace global guidelines instead of following them. |

For commit and range reviews, roborev reads `REVIEW.md` from the default branch. Uncommitted (`--dirty`) reviews read the working-tree copy. To try new rules before they merge, edit `REVIEW.md` and run `roborev review --dirty --wait`. To see the prompt a review received, run `roborev job show --prompt <id>`.

If `.roborev.toml` on the default branch cannot be parsed, roborev drops `REVIEW.md` too. Run `roborev config validate` before you merge a change to it.

Write rules with a severity. Name the paths and files that show the rule. Add a "Do not flag" line for every false positive that repeats.

## Settings Reef does not use

| Key | Why not |
| --- | --- |
| `agent_hook.*` | The agent hook is not installed in Reef yet. See [What roborev does not do in Reef yet](/explanation/continuous-review#what-roborev-does-not-do-in-reef-yet). |
| `reuse_review_session` | It has no effect with `isolate_reviews`, which always starts fresh sessions. |
| `post_commit_review = "branch"` | Batching already reviews a range. Branch mode would review the whole branch on every batch. |
| `kata_context`, `goal_review` | Reef tracks work in Linear and its own task artifacts, not in Kata. |

## Commands

| Task | Command |
| --- | --- |
| Set up a repository (normal terminal) | `roborev init` |
| Check the setup | `roborev doctor` |
| Validate the config | `roborev config validate` |
| Watch and read reviews | `roborev tui` |
| Open the browser app | `roborev ui` |
| Daemon and queue state | `roborev status` |
| Review a commit | `roborev review <sha>` |
| Review the whole branch | `roborev review --branch` |
| Review the branch with another agent | `roborev review --branch --agent claude-code --wait` |
| Review uncommitted changes | `roborev review --dirty --wait` |
| Security review of the branch | `roborev review --branch --type security` |
| List open reviews | `roborev job list --open` |
| Read a review | `roborev job show --job <id>` |
| Wait for a review | `roborev job wait --job <id>` |
| Close a review with a note | `roborev job comment <id> -m "<what you changed>" --close` |
| Disagree with a finding | `roborev job comment <id> --rebuttal --finding "<text>" -m "<reason>"` |
| Close a review without a note | `roborev job close <id>` |
| Show the prompt a review received | `roborev job show --prompt <id>` |
| Fix a review with the agent | `roborev fix <id>` |
| Find a command | `roborev cli search "<what you want to do>"` |
| Remove hooks from a repository | `roborev hook uninstall` |
| Pause or resume reviews | `roborev daemon pause`, `roborev daemon resume` |
| Update roborev | `roborev update --yes` |

Exit codes: `0` success, `1` runtime failure or a failed review (with `--wait`), `2` usage error, `4` invalid value.

## Environment variables

| Variable | Effect |
| --- | --- |
| `ROBOREV_DATA_DIR` | Moves `~/.roborev` |
| `ROBOREV_TELEMETRY_ENABLED=0` | Turns off usage telemetry. Telemetry is already off unless you opted in. |
| `ROBOREV_NO_AUTOSTART=1` | Stops commands from starting the daemon. Use it when launchd or systemd runs the daemon. |
| `NO_COLOR` | Turns off color output |
