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
one step goes wrong, keep every task before it and recover only that step, as its failure says
(`meshy-cli/references/troubleshooting.md`):

- The step has its task ID, and its wait timed out or its files could not be saved: that task
  exists. Wait again on the same task, or save its files again (*Local files* there); never
  create it again.
- Its create gave no task ID (exit 10, a `reconcile` recovery, or a timeout or network failure
  before a task ID came back): the outcome is unknown. Look the task up as *Unknown submission,
  failure and timeout* there says. Not found is still unknown: tell the user it may already have
  been created and charged, and send the create again only when they choose to.
- Its create was refused (a `validation`, `rate_limit` or `credit` error before a task existed):
  handle that error as its row in the table there says (correct the input, wait for a free slot,
  or report the cause and stop); never send the same create again unchanged.
- Its task ended `FAILED`: a replacement is another paid create (*A result that failed or
  disappoints* below).

Only a step that does need a new task, within what the user agreed to spend, starts again, from
the last good task's ID. Never generate again to get past a failed later stage or to obtain a
missing file. Keep each stage's `{type, task_id, parent_task_id}` in your notes so the chain can
be resumed; a task older than Meshy's retention (*Continuing from something that already exists*
in [delivery.md](delivery.md)) is continued from the delivered file instead.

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
