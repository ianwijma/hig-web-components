# Task tracker

Live page: https://artifact.wijma.cloud/page/7x68uwfc (private). Page ID: `7x68uwfc`.

`index.html` holds all tasks as inlined JSON (`<script type="application/json" id="tasks-data">`), one task per line. That JSON is the single source. The page shows each task's `"status"` read-only.

## Set a status

1. In `index.html`, find the task's line (search for `{"id":"G3"`).
2. With the Edit tool, change only its `"status"` value: `"todo"`, `"progress"`, `"review"` or `"done"`.
3. Republish:

```sh
pa publish ./docs/plan/tracker --id 7x68uwfc --json
```

## When

| Moment | Status |
|---|---|
| Start of the task | `"progress"` |
| Pull request is open | `"review"` |
| After the merge | `"done"` |

The status edit is part of the task's own pull request branch, so it merges with the work.
