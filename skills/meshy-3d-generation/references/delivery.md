# Cost, waiting, previews, delivery and follow-ups

Shared by the generation and print workflows. The meshy-cli skill decides the runner, the
session and `WORKSPACE`/`JOB_DIR` ([setup.md](setup.md)); this file covers what happens around a job: what it costs,
what the user sees while it runs, what is handed over at the end, and how the next sentence
("make it 1500 faces", "now as FBX") reuses what already exists.

Contents: cost · when nobody can answer · waiting · previews · handing over the result ·
continuing from something that already exists.

## Cost: only estimates you can point at

Two sources are legitimate. Use them, and say which one you used.

1. **The CLI's own estimate**, for the one create `make` runs (a text prompt or an image to a
   textured model). With `--dry-run` it calls nothing and spends nothing:

```bash
meshy make "MODEL_DESCRIPTION" --dry-run --format json
```

   Read `estimated_credits`; `command` and `request.body` show the create it would send. The
   number carries over to a `text-to-3d`/`image-to-3d` create you run yourself only with the same
   settings (the default model, texture up to 4k, no `--geometry-resolution`); Smart Topology, Meshy 6 Lite, 8k texture or the geometry pass are
   priced from the list below. The texture model alone does not change the price: a task costs
   the mesh plus the texture at its resolution.

2. **The published price list**, <https://docs.meshy.ai/en/api/pricing>, for everything else —
   retexture, remesh, convert, resize, UV, rigging, animation, 2D, motion, print analysis and
   repair, multicolor, auto split, Creative Lab. Quote it with the date you read it and call it an estimate.
   Smart Topology is the column of the model that runs: `meshy-smart-topology-latest` runs Meshy
   T3 Preview today, the `meshy-t3-preview` column, and a named `meshy-t2.5` or `meshy-t2` has its
   own. A pair with a texture model other than the default is in its *Texture models* table
   (Meshy N1 on Meshy T3 Preview is the row with `topology: "triangle"`); the page is also served as
   Markdown at <https://docs.meshy.ai/api/pricing.md>.

Nothing else is a quote. `meshy balance get` reports the **balance**, not a price. Do not invent a
cost command, reuse a `make` estimate for an unrelated chain, or state a precise figure for a
stage neither source covers — say that the exact price is unknown and give the source to check.

The real number arrives afterwards: `consumed_credits` on the finished task. Report it when it
is present, and report it as unknown when it is not. Never assume zero. A task that ends
`FAILED` is refunded. Studio and Enterprise
teams can also list finished tasks with their charges through the free `meshy usage tasks list` (Creative Lab and
canceled tasks are not listed); any other account gets a permission error there, which says nothing about the job.

Before starting, know whether the balance can cover the plan. `result.balance` is what can be
spent now; the result also splits it into `monthly_credits`, which reset at `monthly_resets_at`
(Unix milliseconds), and `permanent_credits`:

```bash
meshy balance get --format json
```

Spend rules. Every other page defers to these:

- **Inside the request, no second ask.** The stages of the agreed plan, and the finishing that
  the request's stated requirements or its destination need: the remesh, resize, convert or rig
  that makes the asset the size, format and face count for where it goes. With someone there,
  name these stages and their price in the plan before the first paid create. Either way, report
  every assumption you made for them (a size, a format, a budget).
- **Outside it, ask first.** Anything that makes a paid result again or differently: a rerun
  after a disappointing result or a `FAILED` task (its refund does not pay for the next one),
  rework after a measurement that does not match, a second variant, another model, a new
  texture, an upgrade. Offer it with its cost. When nobody can answer, do not spend on it:
  deliver what exists, and say what differs and what the fix would cost.
- **One pause inside an agreed plan is not about cost:** a reference image is shown, and the
  model waits until the user approves it (unless nobody can answer, below).
- **Exit 9 (`error.code: "credit"`) stops the request it refused:** keep everything already
  produced, report what is missing and the cause `error.details.code` gives, and do not send that
  request again until the cause is gone ([troubleshooting](troubleshooting.md)).
  `plan_upgrade_required` stops only that step (a kind of task, a model or a download the plan
  does not cover) and the steps that depend on it; the others go on. Any other exit 9
  (`insufficient_credits`, `credit_limit_reached`, or no code at all) stops every new paid
  submission: point at the account page rather than retrying. A budget that would
  cover something is not consent to it: when the plan does not include an image model, another
  model is offered with its price like any other change, and run only on the user's yes.

## When nobody can answer

A question only helps when someone answers it. In a run with no one there, a turn that ends on a
question delivers nothing, and a step skipped without saying so delivers something the user did
not choose. Treat a job as unattended when the host or the task says so (a batch, a scheduled or
CI run, "don't ask, just deliver"), or when a question you already asked in this job came back
without an answer. Then do not stop: take the default below, continue to the delivered files, and
list every default you took in the hand-over, so the user can redo one choice instead of the job.
Where the host asks the user before every paid command, nobody there can approve one: the
defaults then cover the free steps only, and the hand-over lists each paid step that did not run.

| What you would have asked | Without an answer |
|---|---|
| What the model is for | read it from the request: the engine, format, page or tool it names. With no sign at all, a general textured asset on the default models, GLB, 2k |
| A reference image first, or straight from the description | straight from the description, one text-to-3d create: an image nobody reviews adds a stage and no control |
| Approval of an image you made from a sketch or a description | go on once the image task SUCCEEDED and lists the images the next step needs. Save the image beside the model and say the model was built from it unreviewed |
| A size that was not given | the object's ordinary real size for a digital asset, a common display size for a print (about 100 mm tall), stated as an assumption |
| A stage the stated requirements or the destination need (remesh, resize, convert, rig, repair) | run it: it is inside the request (*Cost*, above) |
| A rerun because the result looks off or does not measure up, a second variant, an upgrade | do not spend on it. Deliver what exists, and say what you would change and what it costs |
| A task that ended `FAILED` | report the server's reason and what exists. Submit it again only when the request allowed a retry and its budget covers one |
| A balance that cannot cover the plan | stop before the first paid stage and report what is missing |

With someone there, nothing changes: ask what is worth asking once, and wait for the image
approval.

## Waiting: the CLI polls, you narrate

`create` returns an accepted ID; `tasks wait` on it (for Creative Lab, the product's own `wait`)
blocks until the task is terminal and polls internally, at the pace the API asks for. Do not write
a polling loop, and do not finish your turn while a stage is still unfinished.

Keep each wait below your shell tool's own time limit, and repeat it until the task ends: where a
command may run for two minutes, `--timeout 100` instead of the recipes' 600. A wait that reaches
its own `--timeout` reports the task and exits 8; one that the shell kills reports nothing. A
create whose command was killed is looked up, never sent again to find out
([troubleshooting.md](troubleshooting.md), *A create that was cut off*).

Say what is running before each wait — the stage, the task ID and that generation typically
takes minutes — and report the outcome after it returns. A stage transition or a real status
change is worth a line; individual polls are not. A timeout (exit 8) is not a failure: the task
continues on the server and the same `wait` resumes it. Keep resuming until about an hour after
the task was created before reporting it stuck; a busy period can take that long.

## Previews: look at what came back

This section is for API tasks. A Creative Lab task (a figure, lamp, keychain or other product) is
previewed, its parent included, as the printing skill's Creative Lab reference describes, through
its product's own commands.

A finished 3D task normally carries a rendered thumbnail. It is free to fetch, and it is the
only cheap way to check the result actually matches the request.

```bash
meshy download TASK_ID --list --format json
meshy download TASK_ID --asset thumbnail_url -o "JOB_DIR/preview-TASK_ID.png" --workspace "WORKSPACE" --format json
```

`--list` shows the files this task really has, with a `kind` for each; a task made with
`--multi-view-thumbnails` also lists one `thumbnail_urls.<view>` key per view, and `--asset`
repeats to take several. Take keys from the listing rather than guessing them. The download
leaves a small sidecar beside the PNG as well; it is harmless.

Then **open the downloaded PNG with the host's file-reading tool**, and show it to the user.
What you may say about it depends on what the tool gave you:

- **A picture you can see:** judge only what a render can show: is it the requested subject, is
  it complete, is it obviously untextured when texture was requested.
- **Bytes, a file path or an error instead of a picture** (some hosts hand an agent the PNG as
  data): you have not seen it. Do not describe it, and do not infer its content from file size or
  pixel statistics. Say the preview was saved and not looked at, give its path, and leave the
  likeness to the user. The checks that need no eyes still apply: the face count, the size and
  origin you set, the format and the clips for a digital asset; the dimensions and the analysis
  report for a print.

A thumbnail says nothing about back-face topology, watertightness, print reliability or polygon
count — do not imply otherwise.

Post-processing tasks (convert, repair, resize, multicolor) often have **no**
thumbnail of their own. Walk back along the parent chain you kept (a convert's or repair's
`--input-task-id`) and run the recipe above on the generation stage's `TASK_ID`. Never pay for a conversion or a regeneration just to obtain a picture.

When no preview exists anywhere in the chain, say so plainly: the model was produced and
downloaded, and it has not been visually checked. Missing previews never block the model
download, and "looks right" is never claimed for an image nobody looked at.

## Handing over the result

Deliver five things, every time:

1. **The model file**, at the path the user asked for.
2. **Each requirement of the request, with how you know it holds.** Say for each whether it was
   measured, set by the request you sent, or not checked; an assumption you made in place of a missing number (a size, a
   budget) is named as one. "Done" without these leaves the user to find a two-metre shoe.
3. **The preview**, shown inline when one exists, or an explicit note that none does, and
   whether anyone looked at it.
   A PNG render is not an interactive 3D viewer, so say "rendered preview", never "3D preview".
   For a GLB or glTF, add that `meshy view PATH` opens it in a 3D viewer in the user's browser,
   served from their computer. If you start it yourself, add `--detach`: without it the command does
   not return while the viewer runs, and sending it to the background with `&` does not help,
   because the viewer is stopped when your shell call ends. Where your chat shows images or web
   pages, see [visual-hosts.md](visual-hosts.md).
4. **The task trail**: the producing task ID(s) and the task type of each. That is what makes
   the next request cheap. A delivery made with `-o` or `download` also leaves a sidecar beside
   the model (`chest_meta.json` next to `chest.glb`, or `meta.json` in a directory;
   `mesh prepare-print` leaves none) recording the whole task: `task.id`, `task.type`, the request
   and the output. Name it in the handover: a later "now as FBX" continues from that task instead
   of generating again. It holds the task's signed URLs, so do not paste it.
5. **What it cost**: `consumed_credits` when reported, otherwise stated as unknown, plus any
   warnings that affect use.

If the result is wrong, report it and offer the concrete fix (a rerun, a new or edited
reference image, multi-view input, different parameters) with its cost. Do not silently rerun a
paid stage.

## Continuing from something that already exists

"Make a 1500-face LOD of that", "now as FBX", "scale it to 150 mm", "rig the one from before"
mean: **find the existing asset and run only the missing step**. Generating again is both a
wrong answer and a second charge.

A Creative Lab product is found and continued as the printing skill's Creative Lab reference
describes. For an API task, look in this order and stop at the first confident match:

1. This conversation: the task IDs from the job you just ran.
2. The sidecar next to an earlier delivery: `<name>_meta.json`, or `meta.json` in a delivery
   directory, holds `task.id` and `task.type`. Find it with the host's file tools; there is no
   CLI command for it.
3. The account's recent API tasks (not Creative Lab ones), read with the job's own identity
   (`meshy-cli/references/auth.md`, section 3), newest first, narrowed to one type
   when you know it (`text-to-3d`, `image-to-3d`, `rig`, `animate`, `remesh`, …):

```bash
meshy tasks list --type image-to-3d --page-size 10 --format json
```

4. A local model file the user points at — pass it to the step's `--model-url` input. A local
   file must be GLB or glTF (rigging, UV unwrap and multicolor: GLB); an STL, OBJ or FBX needs an
   http(s) URL or the task it came from.

How long Meshy keeps a task depends on how it was made
(<https://docs.meshy.ai/en/api/v2/asset-retention>):

- A model made by the hosted tools, or by a Text to 3D or Image to 3D create of a CLI signed in with
  a browser, also appears in the user's Meshy account on the web, and stays as long as the models
  they make there.
- Any other task, and every task made with an API key, is kept for 3 days, or 14 days on a Studio
  team. Enterprise accounts can keep theirs indefinitely.

The task's `expires_at` says when its file links stop working. Save what the job still needs before
then. A task that is gone answers not found (exit 5) and can no longer be chained by ID. Before you
propose to generate it again, look for what is left: a delivered GLB or glTF, which goes to
`--model-url`, then the model in the user's Meshy account (`list_tasks`, where the session lists the
hosted tools; otherwise ask the user to look on the Meshy website). Only when neither has it, say
that the model has to be generated again and what that costs.

Then run the one step that is actually missing: `remesh` for a polygon budget (by `--model-url`
with the saved GLB for a Meshy T3 Preview task, which remesh refuses by ID), `convert` for a
format, `resize` for a physical size, `retexture` for a new look, `rigging`/`animations` for
motion, `mesh prepare-print` for a print-ready OBJ. `tasks get` reads an API task of any type by its ID
alone; a Creative Lab task is read with its product's own `meshy creative-lab … get` (the
printing skill's Creative Lab reference).

Ask only when the reference is genuinely ambiguous (several candidates, none obviously the one),
and then ask with the candidates listed — never by asking the user to find a task ID. A missing
index is a lookup problem, not a reason to regenerate.
