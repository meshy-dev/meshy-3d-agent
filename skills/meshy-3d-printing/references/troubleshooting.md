# Recover without duplicating a task

A command that failed, timed out, or may have created a task anyway is handled as the meshy-cli
skill's `meshy-cli/references/troubleshooting.md` says: what to do for each exit code and
`error.code`, sign-in and network failures, finding the task of a create whose outcome is unknown
without creating it twice, deleting a task, and finishing a save that stopped part-way. Read it
there, from the CLI ([setup.md](setup.md), section 1). This page adds what is particular to a 3D
job.

Contents: a chain of tasks · a result that failed or disappoints · a plan that does not cover the
model · Creative Lab.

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

## A plan that does not cover the model

Exit 9 with `error.details.code: "plan_upgrade_required"` is the plan, not the balance: credits
do not lift it. On an image create that used `nano-banana-pro`, or `--pose-mode` on a
nano-banana model, which need a Pro plan or above, offer `gpt-image-2-5-flare` with its price
and submit it only when the user agrees to that model ([delivery.md](delivery.md), *Cost*).
Otherwise, or if that create gets the same code, tell the user that creating tasks needs a paid
plan (plans and prices: <https://www.meshy.ai/pricing>), and do not suggest a top-up.

## Creative Lab

Creative Lab tasks, in the printing skill, are reached only through their product's own
commands: the generic `tasks`, `download` and `tasks delete` answer not found for them. A key
the product refuses (`use_api_key`), an unknown submission (its list has no `input` to match),
a preview and a cancel follow the printing skill's Creative Lab reference.
