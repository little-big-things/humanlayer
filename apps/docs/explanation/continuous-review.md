# How continuous review works

Reef uses [roborev](https://github.com/kenn-io/roborev) to review every commit that a session makes. This page explains why Reef reviews this way, how the parts connect, and what the limits are.

To set it up, use the [roborev guide](/guide/roborev). For every setting, read the [roborev config reference](/reference/roborev-config).

## Why review every commit

The [workflow phases](/explanation/workflow-phases) put review before code: you review research, design, and the plan while they are short. After the plan, an agent writes many commits quickly. A person reads the pull request at the end, when the code is large and the session has lost its context.

Continuous review fills that gap. Each commit, or each short burst of commits, gets a review a few minutes after it is made. A finding then reaches the session while the session still knows the code. A fix costs one more commit, not a rework of the pull request.

Continuous review does not replace plan review or pull request review. It catches defects in the code: a missing org scope, an unguarded delete, a `useEffect` that the rules forbid. It cannot tell you whether the plan was right.

## Why a different model reviews

The rule: **the reviewer never comes from the model family that wrote the code.**

A model that reviews its own work shares its own blind spots. When it wrote a wrong assumption, it tends to read the same assumption as correct. A model from a different family was trained differently, so it makes different mistakes. That makes it better at finding the author's mistakes.

| Author | Reviewer | Backup |
|---|---|---|
| Claude | Codex | Gemini |
| CodeLayer, or Fold on Codex | Claude | Gemini |
| Fold on xAI | Codex | Claude |
| A person, or unknown | Codex | Gemini |

Most Reef sessions write with Claude, so this repository sets Codex as the reviewer and Gemini as the backup. Reviews then use your Codex limits, not your Claude limits.

roborev picks one reviewer per repository, not per commit. For a branch written by CodeLayer or Fold on Codex, the automatic reviews are self-reviews. Run a Claude review before the pull request. The [guide](/guide/roborev#review-a-branch-that-codex-wrote) shows how.

## How the parts connect

```mermaid
flowchart LR
  S[Reef session<br/>agent writes code] -->|git commit| RH[Reef hooks<br/>state folder/git-hooks]
  RH -->|adds session trailer,<br/>then calls| RepoH[Repository hooks<br/>shared .git/hooks]
  RepoH -->|post-commit| D[roborev daemon<br/>127.0.0.1]
  D -->|batch, then review<br/>in its own checkout| C[Codex<br/>Gemini as backup]
  C -->|findings| DB[(~/.roborev/reviews.db)]
  DB --> TUI[roborev tui / ui]
  DB -->|roborev job show| S
```

1. **The session commits.** With git 2.53 or older, Reef points `core.hooksPath` at the `git-hooks` folder in Reef's state folder (`~/.reef/git-hooks` in the desktop app). It does this through environment variables that only the session's processes see. Your own terminal does not see them. With git 2.54 or newer, Reef registers its hook beside the repository's hooks instead, and git runs both.
2. **Reef's hooks forward.** Reef's `prepare-commit-msg` hook adds the `HumanLayer-Session` trailer. Every Reef hook then calls the hook with the same name in the repository's own hooks folder. For a task worktree, that is the shared `hooks` folder of the main repository, the same place git itself uses. This is how roborev's hook runs inside a Reef session, although roborev never touches Reef's folder.
3. **roborev queues the review.** Its `post-commit` hook sends the commit to the roborev daemon and returns at once. The commit is never blocked. If the daemon is down, the commit still goes through.
4. **The daemon batches.** It waits for 5 commits, or for 3 minutes without a new commit, and then reviews the whole range in one job. Before a push, the `pre-push` hook queues any commits that are still waiting.
5. **Codex reviews in its own checkout.** With `isolate_reviews`, the daemon checks out the reviewed commit in a temporary folder that it owns. Reef can delete the task worktree while the review runs. The reviewer sees only committed files.
6. **Findings are stored locally.** You read them in `roborev tui`, in the browser app, or with `roborev job show`. A session can read them with the same command.

All of this runs on your machine. roborev has no hosted service. Its usage telemetry is off unless you turn it on.

## Where the rules come from

The reviewer reads two sources:

- **`REVIEW.md`** at the repository root. It tells the reviewer what matters in this repository: authorization scope, migrations, React rules, UI copy. It also lists what not to flag, such as lint issues that oxlint already enforces. Claude Code's code review reads the same file, so every reviewer works from one set of rules.
- **Global guidelines** in `~/.roborev/config.toml`, if you have any. They come first, and the repository rules are added after them.

`.roborev.toml` leaves `review_guidelines` unset on purpose. A non-empty value there would replace `REVIEW.md`.

For commit reviews, roborev reads `REVIEW.md` and `.roborev.toml` from the default branch, not from the branch under review. A branch cannot weaken the rules that review it. The cost is that a change to the rules takes effect only after it merges.

## Severity and pass or fail

Each finding has a severity: `critical`, `high`, `medium`, or `low`. Reef sets `review_min_severity = "medium"`:

- A review with a `medium` or higher finding fails and stays open.
- A review with only `low` findings passes. It closes automatically, and its findings stay readable.

`REVIEW.md` tells the reviewer which kinds of problem belong at which level. A missing org scope is `high`. A UI string in title case is `low`.

## What roborev does not do in Reef yet

- **No reviewer per commit.** Reef knows which agent made each commit, but roborev uses one reviewer for the whole repository. Automatic reviews assume Claude wrote the code.
- **No automatic fixes.** `roborev fix` and `roborev refine` can edit and commit code. Reef does not run them on their own. `refine` runs agents with full tool access and no sandbox, so a person starts it.
- **No agent hook.** roborev can push open findings into a Claude Code session after a number of turns or commits. Reef sessions would receive it, because the Reef daemon loads your user-level Claude settings. It is off, so that you can first judge how good the reviews are in this repository.
- **No pull request comments.** Findings stay local. They do not appear as diff comments in Reef or on GitHub.

## Limits and risks

- **Trusted code only.** The reviewer can run read-only git and shell commands. Text in a diff could try to steer it (prompt injection). Use roborev on repositories you trust. Run it in a container for code from unknown authors.
- **Cost.** Every review is a Codex run. Batching keeps the count down during RPI implementation, but a busy day still uses a real share of your Codex limits.
- **Fast-moving tool.** roborev releases about once a week, and some releases change behavior. Read the release notes before `roborev update`.
- **Rules lag.** Because rules come from the default branch, changes to `REVIEW.md` do not apply to a branch until they merge.
