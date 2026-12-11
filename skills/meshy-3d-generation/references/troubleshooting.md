# Recover without duplicating a task

Every command uses `--format json` and prints one `meshy.cli/v2` envelope. Read the process
exit code and the envelope's `error`, `result` and `warnings`; preserve any task ID, operation
ID, downloaded files and recovery command even when `ok` is false. An error carries `code`,
`message`, `http_status`, `retryable`, `recovery` (an `action`, sometimes a `command` to run)
and `hint`; API errors add `details.code`. Auth results are in `result` as well; see
[setup.md](setup.md).

Contents: runner problems · authentication · exit codes · unknown submission, failure and
timeout · deleting a task · local files.

## Runner problems

- **`meshy: command not found`**, **a 0.x version** or **1.0.0**: install the newest 1.x as Setup
  describes. If the install is refused, use the temporary package
  (`npm exec --yes --package=meshy-cli@1.0.1 -- meshy …`) and carry on with the same job.
- **A global 2.0 or newer** answers `--version`. Do not uninstall or downgrade it; use the
  temporary package for this work and mention the mismatch once.
- **`unknown flag`** (exit 2, `error.code: "usage"`) on a recipe flag such as `--async`,
  `--model-type` or `--resource` means a 0.8-style command line: rewrite it the 1.x way
  (Setup, Pipelines) rather than retrying it. The CLI builds its API commands from the spec the
  docs site publishes and fetches it once before calling a flag unknown, so a flag these skills
  document that is still refused means an older CLI or a pinned catalog
  (`MESHY_CATALOG=embedded`): `meshy catalog status --format json` names the spec in use.
- **`there is no build for …`** from the npm package: this platform has no 1.x binary. Report the
  platform; do not fall back to an older CLI.
- **`npm exec` cannot reach the registry**: report the network/proxy error. A cached package
  still runs offline; an uncached one cannot be conjured.

## Authentication and connectivity

`auth status` reads the stored credential without a network call. Exit 3 there means no usable
credential was resolved (`result.authenticated: false`). Whether the site accepts a credential
shows on the first real call, so use the free `meshy balance get --format json` for a typed
answer. Keep the same explicit `--api-key-file` if that is the selected source.

- **Network failure** (exit 7, `network`): say it is a connectivity problem, keep the stored
  credential, and retry the check when the network is back. Do not start a new authorization.
- **Auth rejection** (exit 3, `auth`, on a call that reached the site): a stored login
  (`kind: "oauth"`, `source: "file"`, or `needs_login`) signs in again into the same profile on
  its own site, as [setup.md](setup.md) section 2 says; a refused API key, from any source, is reported to the
  user, not replaced by a login. Do not delete profiles.
- **Stored login cannot be read** (exit 3, `auth`, an `error.message` starting `The stored login
  cannot be read`; `auth status` still lists the profile): neither a refusal nor a missing login.
  The rest of the message says why: a `keychain`, `dpapi` or `secret-service` key that `could not
  be read` is usually a locked or out-of-reach OS store (a sandbox, an SSH session), so ask the user
  to unlock it or run the command outside the sandbox, and check again; any other reason (the
  `file` key, or a key that is gone or does not match) will not come back that way. Sign in again only when the user agrees, as [setup.md](setup.md) section 2 says.
  Do not delete profiles.
- **Refresh failure**: a still-valid access token may keep working; an expired one cannot.
  Exit 3 whose message says the refresh needs to write the credentials file means a sandbox, not
  a refused login: run the command outside it. Check connection/server errors before asking the
  user to authorize again.
- **Login code expired or denied**: rerun the same `auth login` for a fresh code, and show the
  new URL and code. Nothing paid is retried because a login timed out.
- **Works in another terminal**: compare status `source`, `active_profile`, OS user and
  config/API environment. An environment key overrides a stored OAuth session.
- **`use_api_key` recovery on login**: this API host offers no device sign-in — the user
  supplies their own key privately (`meshy auth login --with-key …` in their own terminal).
- **`use_api_key` on a Creative Lab command** (HTTP 403; exit 1 on CLI 1.0): Creative Lab takes
  an API key, not a login, and a create refused this way made no task. Follow the credentials
  section of the printing skill's Creative Lab reference, then run the same command with the
  Creative Lab flags it settles; do not sign in again.

## CLI exit codes

| Exit | Meaning | Recovery |
|---|---|---|
| 1 | Server, protocol or internal error, or a failed task (`task_failed`) | Inspect the error and any known task before deciding next steps. |
| 2 | Usage (`usage`) or operation conflict (`operation_conflict`) | Correct the arguments; do not invent a fresh operation ID to bypass a conflict. |
| 3 | Authentication (`auth`) | Use the source-aware checks above. |
| 4 | Validation (`validation`): the API refused the request | No task exists and nothing was charged. Read `error.message` and `error.details.code`, correct the named input or explain the unsupported request; never resend it unchanged. |
| 5 | Not found (`not_found`) | `task_not_found`: check the task ID and account; a task older than Meshy's 3-day retention is gone (see Delivery). `route_not_found`: the API has no such route here; report it, since a retry does not change it. |
| 6 | Rate limit (`rate_limit`) | Back off for reads; respect `Retry-After`. A create refused with `pending_task_limit_reached` or `concurrent_task_limit_reached` made no task: too many of the account's tasks are queued or running, so wait for one to finish, then submit once. |
| 7 | Network (`network`) | Retry safe reads after connectivity recovers; inspect submission state before any create. |
| 8 | Timeout (`timed_out`) | Resume waiting on the existing task; `error.recovery.command` is the wait to run. |
| 9 | The account cannot pay for this task (`credit`) | `error.details.code` names the cause: `insufficient_credits` (too few credits), `credit_limit_reached` (a member, workspace or key credit limit) or `plan_upgrade_required` (the Free plan, or a model that needs a Pro plan or above: `nano-banana-pro`, or `--pose-mode` on a nano-banana model). Report the actual cause and do not resubmit the same request. `plan_upgrade_required` is the plan, not the balance, even when `error.recovery` suggests checking the balance: credits do not lift it. If `plan_upgrade_required` refused a task on one of those models, offer `gpt-image-2-5-flare` with its price and submit it only when the user agrees to that model (Delivery, *Cost*). Otherwise, or if that create gets the same code, tell the user that creating tasks needs a paid plan (plans and prices: <https://www.meshy.ai/pricing>), and do not suggest a top-up. |
| 10 | Submission outcome unknown (`submission_unknown`) | Reconcile first; never automatically resubmit. |
| 11 | Local I/O (`local_io`) | Fix the output path/permissions, or choose another path when the target holds files that are not that task's own; then rerun the same `-o` or `download`. |
| 12 / 13 | Check failed / unknown | Inspect check details; do not present an unknown result as a pass. |
| 14 | Conflict (`conflict`): the task is running | A delete of an `IN_PROGRESS` task; see *Deleting a task* below. |
| 130 | Interrupted (Ctrl-C, SIGTERM or SIGHUP) | Preserve task/operation context and reconcile before continuing. |

These are CLI codes, not HTTP status codes; `error.http_status` carries the HTTP status when
there was one. OAuth errors also name `error.details.oauth_error`.

## Unknown submission, failure and timeout

A create may have reached Meshy even if the response was lost. On `submission_unknown`
(exit 10), retain the original operation ID (`result.submission.operation_id`, the local journal
record of that create; `meshy operations show OPERATION_ID` gives its `started_at`). Then look
for the task with the create's own identity ([setup](setup.md), section 5): the same profile or
`--api-key-file`, the same `MESHY_API_KEY` when the create took its key from there, the same
configuration directory, and the API base the job resolved, passed as `--base-url-v2`. Without them the
list shows another account or another site, and sends the credential there.
A Creative Lab create is looked for, and its leads found, as the printing skill's Creative Lab
reference describes (its list has no `input`); the lead rule below holds for it too. An API task
is in the list of its type, newest first: request the next `--page-num` while `has_more` is true
and the page's oldest task is still newer than `started_at` (an RFC 3339 time; a task's
`created_at` is Unix milliseconds).

```bash
meshy tasks list --type TASK_TYPE --page-size 100 --format json
meshy operations list --state unknown --format json
meshy operations resolve OPERATION_ID --task-id TASK_ID --format json
meshy operations resolve OPERATION_ID --not-created --format json
```

`TASK_TYPE` is the type the task carries, not always the command name: `image-to-3d`,
`text-to-3d` (which also lists older previews and refines), `rig` for rigging, `animate` for
animations. A task created after `started_at` whose `input` matches the request is a lead.

A lead is only a lead: the list does not say which create made a task, and another session on
the same account may have sent the same request. Even a single candidate is bound with
`--task-id` only on evidence beyond the list: the user confirms the task is this request, or
this create's task ID was kept somewhere else. Until then keep the record unknown and show the
user the candidate IDs. Once bound, a
replay of that operation ID returns the task with no new request, and you carry on with that
task's `get`/`wait`. Some unknown submissions therefore cannot be resumed automatically. Finding
no candidate, or failing to read the list, does not prove that nothing was created (right after
the create the server may still be making it): keep the record unknown and tell the user that the
request may already have been accepted and charged. Only when the user, told that, chooses to
submit again, release the ID with `--not-created`; the original create run again with
`--operation-id OPERATION_ID` is then a new paid create. A record still at `started` (the process
was killed mid-request) is reconciled the same way. These `operations` commands are local and
need no sign-in. Do not generate another operation ID or resubmit automatically. Changing
authentication or account during recovery can also cause an operation conflict.

If a task ID is already known, retrieve or wait on **that same task** with `tasks get` /
`tasks wait` (a Creative Lab task with its product's own `get` / `wait`). A polling timeout, or a task paused at 99%, does not cancel the remote task.
Resume waiting; do not create a replacement. `tasks wait` already rides out a rate limit, a
server error or a slow response on a status check and polls again, so one of those is not a
reason to stop either.

A terminal `FAILED` task is different from a failed poll. A `tasks get` of one is a successful
query (exit 0, `ok: true`): read `result.task.status` and `result.task.task_error.message`. A
`tasks wait` that ends `FAILED` is `ok: false` with exit 1 (`task_failed`) and the whole task kept
in `result`. Explain the server's reason. A replacement generation is another potentially
billable operation, and the refund of the failed one does not pay for it: retry only within the
user's existing retry/budget authorization (Delivery, *Cost*), otherwise present that concrete
choice. Do not apply generic HTTP retry loops to creates, repairs,
conversions or whole multi-step pipelines.

## Deleting a task

Delete only what the user asked to remove, with `meshy tasks delete TASK_ID --format json`. A
`PENDING` task is deleted and refunded. A task that is already running cannot be stopped:
delete exits 14 (`conflict`, `task_in_progress`), the task keeps running and its credits are
already spent. Wait for its result instead; delete it afterwards only if the user still wants it
gone, which is permanent and refunds nothing.

Creative Lab tasks are not reached by `meshy tasks delete` (it answers not found); use
`meshy creative-lab PRODUCT STAGE delete` (`meshy creative-lab fidget-collapsible delete` for the
single-stage product), and it is a cancel, not a delete. `PENDING` is refunded. A running task
is stopped, losing both its result and its credits. A finished one cannot be cancelled (exit 4)
or deleted at all. The task stays listed as `CANCELED` (`canceled: true, deleted: false`).

## Local files

A write refused as outside the workspace means the path escaped `WORKSPACE` (or a symlink pointed
out of it). Fix the path or widen the workspace deliberately — do not drop `--workspace`. An
existing destination file is refused rather than overwritten (exit 11, before anything is
downloaded, `error.recovery.action: "choose_path"`): choose a new name, or ask the user before
deleting the file in the way. Neither `-o` nor `download` has an overwrite flag; each replaces
only the files the same task's earlier run saved there, which its sidecar names.

If generation succeeded but a download or a local step failed, keep the successful task and
repair only the failed step. A part-way transfer (exit 7 or 130) still writes its sidecar for the
files that landed, and `error.recovery.command` repeats the failed command (`tasks get … -o …` or
`download …`) with the same file selection, absolute paths, `--profile` and API base: run it as
printed once the cause is gone, through the runner resolved in setup, and it replaces what
landed and fetches the rest. A
process killed hard mid-transfer leaves files without a sidecar; the rerun then refuses them, so
choose a new path, or ask the user before deleting those partial files. Never restart generation
to obtain a missing file.
