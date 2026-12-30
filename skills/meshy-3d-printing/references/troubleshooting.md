# Recover without duplicating a task

A command that failed, timed out, or may have created a task anyway is handled as the meshy-cli
skill's `meshy-cli/references/troubleshooting.md` says: what to do for each exit code and
`error.code`, sign-in and network failures, finding the task of a create whose outcome is unknown
without creating it twice, deleting a task, and finishing a save that stopped part-way. Read it
there, from the CLI ([setup.md](setup.md), section 1). This page adds what is particular to a 3D
job.

Contents: a chain of tasks · a result that failed or disappoints · a plan that does not cover a
step · Creative Lab · a create that was cut off · a shell that may not write the CLI's folder.

## A chain of tasks

A delivered model is usually several tasks: a generation, then a texture, a remesh, a resize, a
conversion, a rig or a print preparation, each started from the one before by its task ID. When
one step goes wrong, whether that step can be waited on, saved or submitted again, and whether
it failed, is for `meshy-cli/references/troubleshooting.md` to say, by its exit code and
`error.code`. A chain adds two rules:

- Keep every task before that step. Never redo an earlier stage to get past a failed later one,
  or to obtain a missing file.
- When the step itself has to be replaced, give it the inputs the failed command was given: the
  same task IDs, model URL or file, not the ID of whichever task finished last. After a print
  repair, for instance, a re-analysis runs before retexture; if a retexture sent with the
  repair's ID fails, its replacement takes that ID again, not the analysis's, which returns a
  report, and one sent with a model URL or the downloaded GLB takes that URL or GLB again. Stay
  within what the user agreed to spend ([delivery.md](delivery.md), *Cost*).

## A result that failed or disappoints

A task that ended `FAILED`, or a model that does not look or measure as asked, is not a reason
to send the same create again on your own. A replacement is another paid create, and the refund
of a failed task does not pay for it: create again only within what the user already agreed to
spend ([delivery.md](delivery.md), *Cost*), otherwise offer that choice with its cost. Explain
the server's reason (`result.task.task_error.message`) or what does not measure up. Do not apply
generic retry loops to creates, repairs, conversions or whole multi-step pipelines.

## A plan that does not cover a step

Exit 9 with `error.details.code: "plan_upgrade_required"` is the plan, not the balance: credits
do not lift it. It refuses this one request (a kind of task, a model, or saving a model's
files), not the account: a Free account signed in with a browser creates tasks too, and Meshy
decides which requests each plan covers. Do not tell the user the account cannot be used, and
do not suggest checking the balance or a top-up, even when the CLI's `error.recovery` names
`top_up`.

On an image create that used `nano-banana-pro`, or `--pose-mode` on a nano-banana model, which
need a Pro plan or above, offer `gpt-image-2-5-flare` with its price and submit it only when the
user agrees to that model ([delivery.md](delivery.md), *Cost*). Otherwise, or if that create
gets the same code, do not send it again: tell the user that this step needs a higher plan (plans
and prices: <https://www.meshy.ai/pricing>), and go on with the steps that do not depend on it.

On a step that saves files (`-o`, `meshy download`), the plan does not download that file: on a
Free plan, a model's files may need a paid plan or extra downloads. The task SUCCEEDED and stays
in the account; never generate it again to get the file. Give the user the same save command, to
run once the plan allows it (a paid plan, extra downloads, or, when the message says the download
limit is reached, next month's allowance). A later step that takes its task
ID does not need the file (Meshy still decides whether the plan covers that step), while one
that needs it on disk (a face count, a measurement, the hand-off to a slicer) cannot run: say
which step that blocks, and report the task ID with what did run. On a login, a CLI before 1.2.0
reports such a save as exit 1, `the API sent no link to the files of task …`: upgrade the CLI as
[Setup](setup.md), section 1, says, then run the same save command again.

Where each file saved counts as a download, as for a model made on a Free plan, save only the
files the user wants and the ones a later step needs on disk; a step that takes the task ID
needs no download. A file saved into the job folder to be measured is not saved again for the
hand-over: copy it to the user's path, with its `_meta.json` under the matching name.

`download --list` shows only the files that came with links, so for such a task (the list has at
most previews) a missing key does not mean a missing file. Ask for the file by its key
(`--asset model_urls.obj`, or the keys in [tools.md](tools.md), *Continuing on the CLI*). When
that answers exit 4 with `parameter_invalid_value`, the task does not download in that format, and a
paid conversion may be proposed.

## Creative Lab

Creative Lab tasks, in the printing skill, are reached only through their product's own
commands: the generic `tasks`, `download` and `tasks delete` answer not found for them. A key
the product refuses (`use_api_key`), an unknown submission (its list has no `input` to match),
a preview and a cancel follow the printing skill's Creative Lab reference.

## A create that was cut off

A create whose command was killed before it printed its result (a time limit of the shell tool, a
closed session) may have made a task. Never send it again to find out. Look:

```bash
meshy operations list --format json
meshy tasks list --page-size 10 --format json
```

The first reads the CLI's own record of every create, oldest first, so the last one is the newest:
`resource` names the command, `state: "accepted"` comes with the `task_id` to wait on, and
`rejected` or `not_submitted` made no task. `started` or `unknown` settles nothing: look for the task
in the account's list, newest first, and close the record as
`meshy-cli/references/troubleshooting.md` says for an unknown submission.

When you know before a create that its command may be cut off (a short time limit, an unattended
run), give it an ID of your own, a new one for each request:

```bash
meshy image-to-3d create --image-url "PHOTO_PATH" --texture-model meshy-7 --operation-id OPERATION_ID --format json
```

The same command, with the same ID and the same sign-in, is then safe to repeat. A create that was
accepted answers with its task (`result.submission.replayed: true`) and sends nothing; one whose
outcome is unknown exits 10 and sends nothing; another request under that ID exits 2. A create that
Meshy refused, for want of credits for one, also exits 2 when repeated (`operation … was already
rejected`) and sends nothing: once the cause is fixed, send it with a new ID, or first release the
old one with `meshy operations resolve OPERATION_ID --not-created`. Every `create` command takes the
flag; `meshy make` does not.

## A shell that may not write the CLI's folder

The CLI records a create before it sends it. Where a sandbox keeps the shell from writing the CLI's
configuration folder (`~/.config/meshy`), every create stops with exit 11, `error.code: "local_io"`,
and a message like `cannot create the operations journal under …; nothing was submitted`: no task
exists and nothing was charged. `meshy doctor --format json` then shows the check `config_dir` as
`fail`, `… is not writable`.

Reading and waiting on tasks still work on an API key. On a stored browser sign-in they work only
until its token, which lasts minutes, needs a refresh. From then on every command that calls Meshy, a
create too, sends nothing and exits 3, `error.code: "auth"`, with a message that the refresh
`needs to write the credentials file`. That login is not lost: run the same command outside the
sandbox, and start no new login. The ways out:

- Run the job's `meshy` commands, the waits and downloads as well as the creates, outside the
  sandbox, or have the user allow the shell to write that folder, as the host asks for approval. A
  job on a stored sign-in takes this one.
- On an API key from `MESHY_API_KEY` or `--api-key-file`, set `MESHY_CONFIG_DIR` to a folder the
  shell may write, the same one for every command of the job. It moves the record of creates, and
  the stored sign-in too, so the CLI finds no browser sign-in there: never copy one into it.
