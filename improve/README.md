# Getting better, safely

Kiki looks back on its own week, writes a better version of its working instructions, and tests it against the current one on real past jobs. A new version is only used after you say yes.

The same test is in the app: Settings, Learning, Test now. This folder is for running it on a computer, for the version everyone gets.

## One command

```powershell
node improve/run.mjs test
```

Needs one AI key in `improve/.env` (copy `improve/.env.example`), and Node 24. Without a key, see how it works with a stand-in:

```powershell
node improve/run.mjs test --practice
```

In the app, open Settings, Learning, Job log, Save, and put the file in `improve/logs/`.

## What happens

1. **Look back.** The last 7 days of the log, worst jobs first, with the likely cause.
2. **Write a challenger.** A new version goes into `candidates/`. The live version is not touched.
3. **Replay.** 10 to 25 real tasks, on both versions, with pretend tools. Nothing is sent, opened or changed.
4. **Judge.** A second AI call scores both without knowing which is which. `report.md` has the scores, every change line by line, and each task.
5. **You decide.** `node improve/run.mjs promote v2` works only for a version that won, and asks you to type yes. `node improve/run.mjs rollback` goes back.

## Folders

| Place | What is in it |
|---|---|
| `logs/` | Job logs saved from the app. Never uploaded to GitHub |
| `candidates/v2/` | A version being tested, its report and its scores |
| `versions/` | Every version that has been live, for going back |
| `rubric.json` | How versions are judged |
| `practice.mjs` | The stand-in AI |
| `../web/js/improve.js` | The test itself, shared with the app |
| `../web/playbook.json` | The live version |

## Limits it cannot change

One test in 7 days. At most 25 tasks and 250,000 tokens a test. A version holds only short working advice and a model level per mode. Any version that mentions approvals, permission, security, spending or the rules is thrown away before it is tested. Approvals, tool lists and spending caps are in code that never reads a version.
