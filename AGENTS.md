# Rules for agents

One task is one agent session and one pull request against `develop`. The tasks are in [docs/plan/tasks](docs/plan/tasks/README.md), the rules for the code in [docs/conventions.md](docs/conventions.md).

## Tests

- Run only the test files that your change touches. CI runs the rest.
- Never run a whole browser or snapshot suite on this machine: `test:browser`, `test:browser:engines`, `test:visual`, `test:visual:docker`.
- Make the snapshots of your own stories only, in all three browsers: run the `test:visual:update` command from `package.json` with `-g <component>` added to the Playwright part.
- Never wait with `sleep`. Run long commands in the background.

## Pull request

- One review, then one round of fixes.
- There is no merge order. Do not hold a pull request back for another one.
- Do not update your branch only because `develop` moved on. Do it when there is a conflict, or when `develop` has the fix for a failed check.
- When the review fixes are in: set the tracker status to `"done"` in that same push (there is no push after the merge), then run `gh pr merge --auto --squash`. GitHub merges the pull request when both required checks pass.
- When a check fails on a known flaky test, rerun only that job: `gh run rerun <run id> --failed`. Do not push for it.

## Decisions, conventions and open questions

Pull requests that all add lines to the same file conflict with each other. So each task writes its own files:

| New | Goes in |
|---|---|
| Decision | `docs/decisions/<task>.md` |
| Convention | `docs/conventions/<task>.md` |
| Open question or known limit | `docs/open-questions/<task>.md` |

- Use the same IDs and columns as in the shared file (`docs/decisions.md` and so on). Change a shared file only to correct a row that is already in it.
- Search the shared file and the folder for your topic. They are large, so do not read them whole.
