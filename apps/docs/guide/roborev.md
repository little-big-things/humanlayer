# Review every commit with roborev

This guide shows you how to set up [roborev](https://github.com/kenn-io/roborev) so that a second model reviews every commit a Reef session makes, and how to act on its findings.

To learn why Reef uses a second reviewer and how the parts connect, read [How continuous review works](/explanation/continuous-review). For every setting, read the [roborev config reference](/reference/roborev-config).

## Before you start

You need:

- A repository that you run Reef tasks in.
- The Codex CLI, signed in. Codex is the reviewer. Run `codex login status` to check.
- Optional: the Gemini CLI, signed in. Gemini is the backup reviewer when Codex is rate limited.
- With git older than 2.42 (Apple's git is 2.39): the `git-lfs` command, from `brew install git-lfs`. roborev's review checkouts need it on old git, even in a repository without LFS files.
- `jq`, for the gate that waits for reviews before a pull request.

The rule: the reviewer never comes from the model family that wrote the code. Most Reef sessions write with Claude, so Codex reviews. A reviewer from a different model family finds more of the author's mistakes.

## Install roborev

On macOS:

```bash
brew install roborev
```

On Linux:

```bash
curl -fsSL https://roborev.io/install.sh | bash
```

If roborev is already installed, update it:

```bash
roborev update --yes
roborev version
```

## Set up a repository

Run `roborev init` from a normal terminal in the repository, not from inside a Reef session.

```bash
cd path/to/repo
roborev init
```

`roborev init` installs `post-commit`, `post-rewrite`, and `pre-push` hooks in the repository's own hooks folder. It also adds `/.roborev/` to `.gitignore` and starts the roborev daemon.

::: warning Run init outside a Reef session
With git 2.53 or older (Apple's git is 2.39), Reef sessions set `core.hooksPath` to Reef's own hooks folder through environment variables. If you run `roborev init` inside a session, it can write its hook over Reef's hook in that folder. Reef's hooks add the session trailer to commits and then call the repository's own hooks, so roborev must go in the repository's hooks folder.

Reef's hooks folder is `git-hooks` inside Reef's state folder: `$RIPTIDE_STATE_DIR/git-hooks`, or `~/.humanlayer/riptide/git-hooks` when that variable is not set. The Reef desktop app uses `~/.reef/git-hooks`. To see it, run `git config core.hooksPath` inside a Reef session.

If you must run it from a Reef session, clear the variables for that one command:

```bash
env -u GIT_CONFIG_COUNT -u GIT_CONFIG_KEY_0 -u GIT_CONFIG_VALUE_0 roborev init
```
:::

### Let Reef task worktrees reach the hooks

Reef runs each task in a linked worktree. Git keeps a linked worktree's hooks in the main repository's shared hooks folder. Reef builds before the fix in `packages/git-attribution` (hook forwarding from linked worktrees) look in the worktree's own git folder instead, find nothing, and skip roborev.

Reef builds with the fix need no extra step. On older builds, first check from a normal terminal whether the repository already sets `core.hooksPath`:

```bash
git config --show-origin --get-all core.hooksPath
```

- **It prints nothing.** Set it to the shared folder. Reef's hooks read this setting first, and your own terminal already uses this folder by default, so your terminal commits do not change:

  ```bash
  git config --local core.hooksPath "$(git rev-parse --path-format=absolute --git-common-dir)/hooks"
  ```

  Run it once for each repository. Every worktree of the repository shares the setting.

- **It prints a folder, such as `.husky`.** Do not change it. Reef already forwards to that folder. In that case `roborev init` installs its hooks in that folder too.

## Choose the reviewer

Add `.roborev.toml` at the repository root. This is the minimum:

```toml
agent = "codex"
backup_agent = "gemini"
isolate_reviews = true
```

- `agent` selects the model that reviews, fixes, and refines.
- `backup_agent` takes over when the main agent fails or is rate limited. Leave Claude out of this chain.
- `isolate_reviews` runs each review in a checkout that the roborev daemon owns. Reef can then delete a task worktree while a review still runs.

Then add a `REVIEW.md` at the repository root that tells the reviewer what matters in this repository. Claude Code's code review reads the same file. Leave `review_guidelines` out of `.roborev.toml`: a non-empty value there replaces `REVIEW.md`. The `.roborev.toml` and `REVIEW.md` at the root of the Reef repository are complete examples.

Commit both files and merge them to the default branch. The reviewer choice applies as soon as the file is in your checkout. The review rules apply only after the merge: for commit reviews, roborev reads `REVIEW.md` from the default branch, so a branch cannot change the rules that review it.

## Review a branch that Codex wrote

roborev uses one reviewer for the whole repository, and in Reef that is Codex. When a CodeLayer or Fold session writes a branch with a Codex model, its automatic reviews are Codex reviewing Codex. Before you open the pull request, review the whole branch with Claude:

```bash
roborev review --branch --agent claude-code --wait
```

The automatic Codex reviews on that branch still run. Give their findings less weight, because they share the author's blind spots.

## Set the machine defaults

Some settings also need to be in roborev's global config, `~/.roborev/config.toml`. Set them once on each machine:

```bash
roborev config set default_agent codex --global
roborev config set default_backup_agent gemini --global
roborev config set auto_close_passing_reviews true --global
```

- The two agent settings cover repositories that have no `.roborev.toml` of their own, so Claude does not review Claude-written code there.
- Reef keeps the main checkout of a repository empty and runs every task in its own worktree. roborev reads `auto_close_passing_reviews` from that main checkout, so the repository value is never found. The global value makes passing reviews close.

## Check the setup

```bash
roborev doctor
```

Check for these lines:

- `reviews use codex`
- `every agent named in config is available`
- `git hooks are installed and current`
- `review guidelines are configured`

The `cost: no usage source` warning is harmless. It only means that roborev cannot record token cost.

To test the reviewer without a commit, review your uncommitted changes:

```bash
roborev review --dirty --wait
```

## Read reviews

Reviews run in the background. A burst of commits is reviewed as one range: after 5 commits, or 3 minutes after the last commit. The `pre-push` hook reviews any pending commits before a push.

| To do this | Run |
| --- | --- |
| Watch the queue and read reviews | `roborev tui` |
| Open the browser app | `roborev ui` |
| See the daemon and queue state | `roborev status` |
| Read the review of the latest commit | `roborev job show` |
| Read one review by ID | `roborev job show --job 42` |
| List open reviews | `roborev job list --open` |
| Wait for a review to finish | `roborev job wait --job 42` |

A review passes or fails. With the Reef settings, only `medium`, `high`, and `critical` findings fail a review. Reviews that pass close automatically.

## Act on findings

Use one of these ways. Start with the first one.

**In the Reef session.** Ask the agent to read the open reviews and fix the findings that are real. For example: "Run `roborev job list --open`, read each failed review with `roborev job show --job <id>`, fix what is real, and close the review with a comment." The agent commits the fix, and roborev reviews that commit too.

**Close a review you have handled.** Say what you changed, and close it in the same step:

```bash
roborev job comment 42 -m "Scoped listTasks by organization_id in 3f2a1c9" --close
```

**Reply to a finding you disagree with.** Record why, so that the reviewer can check your reason. Do not just close it:

```bash
roborev job comment 42 --rebuttal \
  --finding "Missing org scope in listTasks" \
  -m "The procedure is on the daemon contract; the middleware scopes by host token."
```

**Let roborev fix it.** `roborev fix 42` runs the reviewer agent (Codex) in the foreground to edit and commit. Read the diff before you push.

Do not run `roborev refine` on Reef branches yet. It loops fix and re-review with full tool access and no sandbox. Use it only when you have read its [auto-fix guide](https://roborev.io/docs/guides/auto-fixing/) and trust the reviews in this repository.

## Where review fits in an RPI task

The RPI skills handle roborev on their own in any repository that has a `.roborev.toml`:

- **`rpi:implement-plan` and `rpi:implement-outline`** read and handle open reviews for earlier phases before each phase report, and again after the last phase. The phase report says which findings were fixed, which were rebutted, and which reviews are still waiting.
- **`rpi:describe-pr`** pushes the branch, waits for every queued and running review, and handles the open ones before it writes the pull request description. A finding the agent rebutted goes under "Special things to note".

The shared instructions are in `apps/riptide-rpi-claude-plugin/skills/implement-plan/references/roborev.md`.

To run the same gate by hand before a pull request:

```bash
git push
ids=$(roborev job list --json | jq -r '.[] | select(.status=="queued" or .status=="running") | .id')
[ -z "$ids" ] || roborev job wait --job $ids
roborev job list --open
```

`roborev job wait` with no arguments looks for a review of HEAD alone, so it does not find a batched review that covers a range of commits.

## Skip a review

Put `[skip review]` in the commit message:

```bash
git commit -m "Bump lockfile [skip review]"
```

Generated files and lockfiles are already left out of review diffs. To review something that was skipped, run `roborev review <sha>`.

## Turn it off

To stop automatic reviews in one repository, remove its hooks. Run this from a normal terminal, for the same reason as `roborev init`:

```bash
roborev hook uninstall
```

To stop roborev everywhere, stop the daemon with `roborev daemon stop`. To pause reviews but keep the queue, run `roborev daemon pause`, and later `roborev daemon resume`.

## Troubleshooting

- **No review appears after a commit.** Wait 3 minutes for the batch, or push. Then run `roborev status`. Check `~/.roborev/post-commit.log` for the enqueue result.
- **Commits from your terminal are reviewed, but commits from Reef sessions are not.** The session's hooks do not reach the shared hooks folder. Do the step in [Let Reef task worktrees reach the hooks](#let-reef-task-worktrees-reach-the-hooks).
- **Reviews use Claude instead of Codex.** The checkout has no `.roborev.toml` with `agent = "codex"`, so the global `default_agent` is used. Pull the file, or set the global default with `roborev config set default_agent codex --global`.
- **Reviews ignore the rules in `REVIEW.md`.** The rules come from the default branch. Merge your change to `REVIEW.md`. To see what the reviewer was told, run `roborev job show --prompt 42`.
- **Reef's commit trailer is missing.** Something overwrote a hook in Reef's hooks folder. Start a new Reef session: Reef rewrites any changed hook in that folder each time it starts a session. Then run `roborev init` from a normal terminal so roborev's hooks go in the repository's own hooks folder.
- **Codex is rate limited.** Gemini takes over when `backup_agent = "gemini"` is set and Gemini is signed in. Run `roborev doctor` to check.
- **A review fails at once with `git lfs unavailable`.** With git older than 2.42 (Apple's git is 2.39), roborev cannot check the global attributes file, so it assumes the repository might use Git LFS. Install the command with `brew install git-lfs`. You do not need to run `git lfs install`. Then review the commits again with `roborev review --since <sha> --wait`.
- **Reef cannot delete a task worktree.** Set `isolate_reviews = true`. Without it, the review agent runs inside the worktree.
- **A review flags something that the repository allows.** Add a line under "Do not flag" in `REVIEW.md` and merge it.
- **Anything else.** Run `roborev doctor`. It names the failing part and the fix.
