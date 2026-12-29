# roborev review check

roborev reviews each commit in the background with a model from a different family than the author's. Run this check only when both are true:

- `.roborev.toml` exists at the repository root.
- `command -v roborev` succeeds.

Otherwise skip it, and do not mention roborev in your report.

## Handle open reviews

1. List open reviews: `roborev job list --open`.
2. Read each one: `roborev job show --job <id>`.
3. For a real finding, fix it in a new commit. Then record what you changed and close the review:

   ```bash
   roborev job comment <id> -m "<what you changed, with the commit SHA>" --close
   ```

4. For a finding that is wrong, say why. The reviewer re-checks the finding against your reason. Do not close a review without a reason:

   ```bash
   roborev job comment <id> --rebuttal --finding "<excerpt from the finding>" -m "<why it is wrong>"
   ```

5. A review with only `low` findings passes. Fix a low finding only when the fix is small and clearly right.

Reviews are batched (by default after 5 commits, or 3 minutes after the last commit), so the newest commits may not be reviewed yet. That is fine between phases. Before a pull request, use the gate below.

## Gate before a pull request

Push first. The `pre-push` hook queues any commits that are still waiting for review. Then wait for queued and running reviews, and list what is open:

```bash
ids=$(roborev job list --json 2>/dev/null | jq -r '.[] | select(.status=="queued" or .status=="running") | .id')
[ -z "$ids" ] || roborev job wait --job $ids
roborev job list --open
```

Do not use `roborev job wait` with no arguments. It looks for a review of HEAD alone and does not find a batched review that covers a range of commits.

Handle every open review as above. A job with status `failed` means the review did not run. It is not a pass. Read the error with `roborev job list --json | jq '.[] | select(.status=="failed") | {id, error}'` and tell the user.

## When you run on a Codex model

The automatic reviewer is set per repository, usually Codex. If you are a Codex or other OpenAI model (for example, a CodeLayer or Fold session), the automatic reviews are self-reviews. Before the pull request, also review the whole branch with Claude:

```bash
roborev review --branch --agent claude-code --wait
```

## Never, unless the user asks

- Add `[skip review]` to a commit message.
- Run `roborev refine` or `roborev fix --open`. They edit and commit code in a loop without a sandbox.
- Run `roborev init` inside a session. It can overwrite the session's own git hooks.
