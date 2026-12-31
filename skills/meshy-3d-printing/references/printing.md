# Printing recipes

Use the meshy-cli skill ([Setup](setup.md)) for the runner, login and path rules, [Delivery](delivery.md) for cost,
previews and hand-over, and [Troubleshooting](troubleshooting.md) for recovery. These recipes
target **Meshy CLI 1.x** (1.2.0 or later). Parameter details come from
`meshy schema RESOURCE create`; the skill carries no API client.

Contents: 0 local-only work · state · print size · 1 white prints · 2 analysis and repair · 3 multicolor ·
4 split into parts. Creative Lab products are in [creative-lab](creative-lab.md).

## 0. Local-only work needs no account

These commands are local: no credential, no balance check, no network, no cost. When the user
already has the geometry and only wants it prepared or opened, this is the whole job.

```bash
meshy slicer detect --format json
meshy mesh prepare-print "SOURCE_OBJ" --height-mm 75 --output "OUTPUT_FILE" --workspace "WORKSPACE" --format json
meshy slicer open --slicer SLICER_ID --file "OUTPUT_FILE" --format json
```

`mesh prepare-print` rotates Y-up to Z-up, scales to the requested height, centers XY and
grounds Z=0, and rejects degenerate input. It writes a new file — use `--output`, never
`--in-place` — and keeps MTL/texture dependencies unless `--geometry-only` is given. Treat an STL
or 3MF the user already has as print-oriented unless they say otherwise: open it, do not run the
OBJ transform on it. `slicer detect` returning an empty list is a valid answer: deliver the prepared file and
say which slicers the CLI knows how to launch. `launch_requested` means the application was
started, not that the import succeeded.

Only leave this section when the job actually needs Meshy to make or change a model.

## Carry state explicitly

Uppercase tokens are placeholders, not literal arguments or shell variables. Read each JSON
result before forming the next command. Keep `{type, task_id, parent_task_id}` for each stage in
your notes: `download` leaves a sidecar with the task beside what it saves, but
`mesh prepare-print` leaves none. `WORKSPACE`, `JOB_DIR` and `OUTPUT_FILE` come from the user's
requested location as resolved in [Setup](setup.md). A create returns as soon as the task is
accepted: read `result.submission.task_id` as the ID named in the next step, and
`meshy tasks wait ID --timeout 600 --format json` blocks until that task is terminal (keep the
timeout below your shell tool's own limit: [Delivery](delivery.md), *Waiting*). Pass
`--workspace WORKSPACE` on every command that writes a file (download, `-o`, mesh preparation);
create and wait write nothing there. Local CLI credential and journal storage is controlled
separately by CLI configuration.

For an existing job, use its task ID (Delivery says where to find it); `tasks get` reads any
API task by ID alone; a Creative Lab task is read as Creative Lab describes. An ID is not
interchangeable with its asset URL. `--input-task-id` is only for
task types the destination command explicitly accepts; otherwise take a supported model URL
from the completed task, or its downloaded local model. Never pass both source forms: the CLI
refuses them together.

## Print size

An OBJ is sized locally, by `mesh prepare-print`. A multicolor 3MF takes its size from its input: a
resized or uploaded model keeps its own size, while a model Meshy generated is scaled down to at
most 150 mm on its longest side. Section 3 decides which models are resized before multicolor
(a generated one to the print's size, one the user brought as its routes say) and has the 3MF
measured; a model whose faces could not be counted, and an FBX, go to multicolor as they are and
are scaled in the slicer. Split parts and product STLs arrive in millimetres at
a size Meshy chooses, not the user's: scale them uniformly in the slicer to the requested size, and
in the hand-over say which size to set rather than claiming the file already has it.

## 1. White geometry from a photo, an image or text

A plain single-colour print is this route — generation, optional analysis, local preparation.
The word "figurine", "statue" or "toy" does not by itself send the job to Creative Lab.

Choose **one** creation route. The user's photo (local JPG/PNG/WebP or a supported URL) goes
straight to image-to-3d:

```bash
meshy image-to-3d create --image-url INPUT_IMAGE --ai-model meshy-7.1 --should-texture=false --target-formats glb,obj --format json
meshy tasks wait IMAGE_ID --timeout 600 --format json
```

Without a usable photo — a description, or a sketch, silhouette, line drawing or logo, which
image-to-3d reads as a flat shape — recommend making a reference image first: the model follows
its image closely, and a print is judged on exactly the shape the image fixes. Propose this route
once, with text-to-3d (below) named as the quicker alternative with nothing to review; the user's
yes covers the cost of every stage of the route they pick, not the image, which they still approve
before the model. Describe one solid object, whole and unobstructed, on a plain background in soft
studio light, with the shape requirements the user stated (depth, proportions, what must not be
thin). From a sketch or a drawing, use image-to-image on it instead; wait on that task the same
way. That edit is a rendering job, not a redesign: name the subject in the user's words and keep
the drawing's silhouette, proportions and every drawn feature, or the model comes back as a
generic rounded shape. When depth, sides or back matter, add `--generate-multi-view` for front,
side and back views:

```bash
meshy text-to-image create --ai-model gpt-image-2-5-flare --prompt "A single solid owl figurine on a broad flat base, whole object in view, plain background, soft studio light" --format json
meshy image-to-image create --ai-model gpt-image-2-5-flare --prompt "Render this drawing of SUBJECT as one solid physical object. Keep its silhouette, proportions and every drawn feature, and add only volume and soft studio light. Whole object in view, plain background" --reference-image-urls INPUT_IMAGE --format json
meshy text-to-image create --ai-model gpt-image-2-5-flare --prompt "A single solid owl figurine on a broad flat base" --generate-multi-view --format json
meshy tasks wait DESIGN_ID --timeout 600 --format json
```

Save the image with `tasks get DESIGN_ID -o "JOB_DIR/design" --workspace "WORKSPACE"`, show it
and end your turn; your own look at it is not approval. Continue once the user approves it,
adjusting it with image-to-image `--input-task-id DESIGN_ID` until they do (unless they said not
to stop for review, or nobody can answer: [delivery](delivery.md), *When nobody can answer*). A
multi-view task can return fewer than three views: count the images
`meshy download DESIGN_ID --list` shows. Then make
the model from that task: one image feeds image-to-3d, multi-view output feeds
multi-image-to-3d.

```bash
meshy image-to-3d create --input-task-id DESIGN_ID --ai-model meshy-7.1 --should-texture=false --target-formats glb,obj --format json
meshy multi-image-to-3d create --input-task-id DESIGN_ID --ai-model meshy-7.1 --should-texture=false --target-formats glb,obj --format json
```

Wait on the task that made the model, as above. Text-to-3d goes straight from words to
untextured geometry: faster, but the only way to steer it is to reword the prompt and pay for
another model. Run it when the user picks it, asks for a quick draft, or names text-to-3d:

```bash
meshy text-to-3d create --prompt "A sturdy small owl figurine on a broad flat base" --ai-model meshy-7.1 --should-texture=false --target-formats glb,obj --format json
meshy tasks wait TEXT_ID --timeout 600 --format json
```

`--should-texture=false` is deliberate for a white print: the API textures a model by default,
and texturing is a paid stage nobody asked for (a textured create would also need a
`--texture-model`). `--ai-model meshy-7.1` is the print geometry the models guide names; leaving
it out would run the default `meshy-7.5`. Only after `SUCCEEDED`, set SOURCE_ID to that task. Run analysis below when
required; if repair changes the model, set CURRENT_ID to the repair task instead. Otherwise
CURRENT equals SOURCE. Download from **CURRENT**, not an earlier preview:

```bash
meshy download CURRENT_ID --asset model_urls.obj -o "JOB_DIR/white-model" --workspace "WORKSPACE" --format json
```

An OBJ saved into a directory comes with its MTL and textures when present. Read
`result.downloads.files[].path` to identify OBJ_PATH, then prepare it with the local recipe in
section 0, writing to the user's requested location. A repaired model is GLB only, so after a
repair this is the normal path: when `download CURRENT_ID --list` shows no `model_urls.obj`
(unless the task's files came without links: [Troubleshooting](troubleshooting.md)), propose conversion of the **current** model to OBJ (`meshy convert create --input-task-id
CURRENT_ID --target-formats obj`); conversion is an additional paid operation, not a reason to
regenerate. GLB may instead be delivered for a slicer that supports it. Replace 75 mm with the
requested height (15 cm = 150 mm).

## 2. Analyze, optionally repair, preserve lineage

Analysis is free and returns a report, not model assets. By ID it takes a successful
text-to-3d, image-to-3d, multi-image-to-3d or retexture task made with Meshy 5.3 or newer
(Smart Topology included), a remesh of one, or a repair result. Convert, resize and multicolor
tasks, a remesh of an uploaded file and Creative Lab builds use a supported **model URL**
instead of assuming their IDs are accepted.

```bash
meshy print analyze create --input-task-id SOURCE_ID --format json
meshy tasks wait ANALYSIS_ID --timeout 600 --format json
```

Every analysis also checks walls too thin to print, against the printer's minimum (FDM 1.0 mm, SLA
0.8 mm, full colour 2.0 mm), and reports it in `printability.thin_walls`. Without a printer or a
size it assumes FDM at 150 mm tall (an STL at its own size; an OBJ, FBX or glTF URL at 150 mm on
its longest side). When the printer or the print size is known, add
`--printer-type fdm|sla|full_color` and the planned size, `--intended-print-height-mm N` (GLB
input only) or `--intended-print-longest-side-mm N`, to the analysis create. Use the user's real
size rather than inventing one; the size only sets the check, it does not scale the model. When no
size was given but the job is resized to one later (a multicolor print of a generated model takes
the size [delivery](delivery.md) assumes, about 100 mm tall), pass that size here, so the walls are
checked at the size delivered. For a GLB the user brought that keeps its own size, pass its own
height: `meshy inspect model` on a local copy gives `result.bounds.height` in metres, so pass it
times 1000 (0.12 m is `--intended-print-height-mm 120`). When that height cannot be read, or the
analysis refuses it, analyze without a size and say the walls were not checked at the file's
own size.

Read `result.task.output.printability`: `status` (`healthy`, `warning`, `error` or `unknown`,
the worse of the mesh checks and `thin_walls.status`), `error_count`, `warning_count`,
`metrics` (holes, non-manifold edges, degenerate faces, watertightness, volume) and
`thin_walls.thin_area_ratio`. Distinguish task completion from the verdict and describe the
findings. A missing report (`printability: null`) or `unknown` is not healthy. Repair errors
when the intended print requires it; discuss relevant warnings. Retain existing user
authorization; ask only if this additional paid repair is outside it.

```bash
meshy print repair create --input-task-id ANALYSIS_ID --format json
meshy tasks wait REPAIR_ID --timeout 600 --format json
```

Repair from ANALYSIS_ID, as above: it takes the analysis's printer and size, so it thickens walls
for the print that was checked. That works when the analysis read a task, a GLB or an OBJ. An
analysis of an STL, FBX or glTF URL is repaired with the same `--model-url`: pass the analysis's
`--printer-type` and `--intended-print-longest-side-mm` to that repair too (height is for GLB input
only), since without them a repair checks walls for the defaults (FDM; an STL at its own size, an
FBX or glTF at 150 mm on its longest side), not the user's print. On a repair from ANALYSIS_ID, `--printer-type` and a print size override the analysis's.
When more than 5% of the surface is too thin it thickens the walls, and the repaired model has
about 1,000,000 faces; `output.print_repair_report.route` says which repair ran. A repair keeps the
model's scale and, from a task ID, returns GLB. Pass ANALYSIS_ID to repair only, never to another
model endpoint.

For an uploaded model, analyze with `--model-url MODEL_SOURCE` in place of
`--input-task-id SOURCE_ID`. Analysis and repair accept GLB, glTF, OBJ, FBX or STL from an
http(s) URL (up to 400 MB), and repair
returns the input's format. A **local** file is sent inline, which the API takes only as GLB or
glTF up to 100 MB: it refuses a local STL, OBJ or FBX (exit 4, no task), so ask for an http(s)
link instead.

Set CURRENT_ID=REPAIR_ID. Inspect its model assets. Re-analyze with `--input-task-id REPAIR_ID`
and the printer and size the repair used (the analysis's, or any `--printer-type` or print size
passed to the repair in their place), and use that repaired model for printing, conversion and
texturing. Repair discards textures; a previously textured source cannot stand in
for the repaired mesh.

## 3. Multicolor 3MF

Only relevant when the user wants colour in the print. Detect a slicer with multicolor support
before incurring multicolor-specific costs; when none is found, say so and ask whether to go on,
since the 3MF can still be delivered. When nobody can answer and the request already asked for
the multicolor file, go on within its budget: deliver the 3MF and report that no slicer was
found or started. Where nobody can approve a paid command either
(`meshy-cli/references/setup.md`, section 2, *Credits*), the multicolor stages do not run: deliver what exists and list them as not run.
The CLI recognizes OrcaSlicer, Bambu Studio, Creality Print, Elegoo Slicer and Anycubic Slicer
Next as multicolor-capable; report the actual detection, not an assumed install. Default to 4 colors/depth 4 unless the request specifies otherwise;
supported colors 1–16 and depth 3–6.

The input must carry textures. An unrepaired image-to-3d task made with `--texture-model meshy-7`
already does: skip the retexture and use it as TEXTURED_ID below. `meshy-7.1` geometry with the
`meshy-7` texture is the pair for printing in color (<https://docs.meshy.ai/en/api/v2/models>).
Retexture takes the current task by ID: the white image or text task, or after a repair the repair
task (its GLB):

```bash
meshy retexture create --input-task-id CURRENT_ID --texture-model meshy-7 --texture-prompt "Natural owl colors with a warm brown body and cream face" --target-formats glb --format json
meshy tasks wait TEXTURED_ID --timeout 600 --format json
```

Pass a model URL or the downloaded GLB only when the ID is refused; a URL taken from a task expires
with it, so use it at once rather than storing it. Replace the style with the user's requested
look. Use only one style input. After repair, CURRENT_ID here is REPAIR_ID; this preserves lineage
instead of mistakenly returning to the original mesh. After `SUCCEEDED`, resize the textured task
to the print's height, then pass the resize to multicolor. The 3MF keeps the resized model's size;
without the resize it comes out at the size Meshy generated, at most 150 mm on its longest side.
Use the requested height in metres (100 mm is 0.1), or the size [delivery](delivery.md) assumes
when none was given; `--resize-longest-side` instead sets a size given as the longest side, and a
width or depth goes through the height (below). The resize is inside the request
([delivery](delivery.md), *Cost*): name it in the plan with the other stages.

Multicolor reads at most 8,000,000 faces, so only a model whose faces were counted is resized: save
the textured GLB (no credits, though the plan may count the download or refuse it, as
[Troubleshooting](troubleshooting.md) says) and count it locally first. The count decides the
route:

- exit 0, within the limit: resize the counted model itself (`--input-task-id TEXTURED_ID`, or the
  file's `--model-url`), then give multicolor the resize ID, as below. A file the user brought is
  resized only to a size they asked for: with none, or when they ask to keep its size, give
  multicolor the file as it is.
- exit 12, too dense: remesh the counted model first (its task ID or the file's `--model-url`),
  then resize the remesh (`--input-task-id REMESH_ID`) and give multicolor that resize ID. A file
  the user brought with no other size asked for is resized back to its own height, measured with
  `meshy inspect model` on the counted copy, since a remesh need not keep it; when that height
  cannot be read (`result.bounds.height` null, or the command fails), resize nothing, give
  multicolor the remesh as it is, and report that the resize back to the file's size was skipped
  and that size could not be confirmed, with the 3MF's size as measured or not checked. Never
  resize the original after a remesh.
- anything else (13, unknown; an error such as exit 2 for a file it cannot read; or no local copy
  to count): no paid resize. Give multicolor the textured task or file as it is
  (`--input-task-id TEXTURED_ID`, or the file's `--model-url`), and have its 3MF scaled in the
  slicer. An FBX takes this route too: a resize returns the file's own format, and
  multicolor reads a task's GLB.

A width or depth that is not the longest side is set through the height, measured on the GLB the
resize will take: the counted model, or after a remesh the remesh's GLB (download it: no credits,
though the plan may count the download or refuse it). Run
`meshy inspect model` on it and resize to the height that brings that axis of `result.bounds.size`
to the requested value (`result.bounds.height` × requested ÷ measured, in metres). When it cannot
be measured, make no paid resize: give multicolor the counted model, or the remesh, as it is, and
give the size to set in the slicer.

```bash
meshy download TEXTURED_ID --asset model_urls.glb -o "JOB_DIR/check-TEXTURED_ID.glb" --workspace "WORKSPACE" --format json
meshy inspect faces --model "JOB_DIR/check-TEXTURED_ID.glb" --max-faces 8000000 --format json
meshy resize create --input-task-id TEXTURED_ID --resize-height 0.1 --origin-at bottom --format json
meshy tasks wait RESIZE_ID --timeout 600 --format json
meshy print multi-color create --input-task-id RESIZE_ID --max-colors 4 --max-depth 4 --format json
meshy tasks wait MULTICOLOR_ID --timeout 600 --format json
meshy download MULTICOLOR_ID --asset model_urls.3mf -o "JOB_DIR/multicolor" --workspace "WORKSPACE" --format json
```

Measure the 3MF before starting a slicer on it or delivering it, in the dimension the request
set; a host that opens a saved 3MF on its own may show it first. `meshy inspect model` does
not read 3MF.
A 3MF is a ZIP: the `.model` parts under `3D/` list every
`<vertex>` in the unit the root `<model>` names (millimetres for Meshy's), and Meshy's multicolor
build only moves the model on the plate, so the height is the largest `z` minus the smallest and
the longest side is the largest of the `x`, `y` and `z` ranges. Meshy's multicolor export turns
the GLB's `x`, `y` and `z` into the 3MF's `x`, `z` and `y`, so a width (the GLB's `x`) is the
3MF's `x` range and a depth (the GLB's `z`) its `y` range: check that range on the 3MF itself,
never the one whose value happens to be nearer.
Read it with a ZIP and XML reader the host already has. With none, measure the GLB the
3MF was made from, here the resize's (its download can count or be refused, as
[Troubleshooting](troubleshooting.md) says; or a file the user brought, given as it is), and report the
number as measured on that GLB, not on the 3MF, saying a width or depth was not checked on the
3MF: `inspect model` gives `result.bounds.height` and `result.bounds.size` in metres. A 3MF made
without a resize need not have its input's size: with no reader, report its size as not
checked.

```bash
meshy download RESIZE_ID --asset model_urls.glb -o "JOB_DIR/check-RESIZE_ID.glb" --workspace "WORKSPACE" --format json
meshy inspect model "JOB_DIR/check-RESIZE_ID.glb" --format json
```

For a 3MF made from a resize, a size that does not match the request is rework
([delivery](delivery.md), *Cost*): report what was measured and what was asked, and check first
that multicolor was given the resize. For a 3MF made without one, report its size as measured or
as not checked, and the size still to set in the slicer: the requested size, or for a generated
model the size [delivery](delivery.md) assumes; a file the user brought to keep at its own size
gets no other target. Then open the 3MF:

```bash
meshy slicer open --slicer SLICER_ID --file DOWNLOADED_3MF_PATH --format json
```

`--style realistic` (the default) samples colours from the texture and is the only style that
uses `--max-depth`; `--style cartoon` makes flat colour regions and a smaller file. Set
`--printer-brand` to the user's printer family (`bambu` by default; also `anycubic`, `creality`,
`elegoo`, `flashforge`, `prusa`, `qidi`, `snapmaker`, `ankermake`) so the 3MF carries that
slicer's preset.

PrusaSlicer is not detected as multicolor-capable, but `--printer-brand prusa` still makes
a 3MF for a Prusa MMU.

For a textured Creative Lab build or external model, replace the create source with `--model-url
TEXTURED_GLB_URL`: an http(s) GLB or FBX URL, or a local GLB. The 3MF keeps that file's size. The
copy to count is the local GLB itself or, for a URL, a copy the host saves with its own tools (the
CLI does not download a URL). The count then decides the route and its inputs exactly as above,
with the file's `--model-url` wherever the rule names it; the routes say when a file the user
brought is not resized. Do not pass a Creative Lab build ID as
`--input-task-id`. 3MF is already a print format; do not run OBJ coordinate preparation on it.
Merely converting GLB to 3MF does not substitute for multicolor segmentation.

## 4. Split a model into printable parts

Use Auto Split when the user wants the model printed in pieces: to fit the build plate, to print
parts in different colours, or to avoid supports. It takes a successful image-to-3d,
multi-image-to-3d or text-to-3d task whose model was generated with Meshy 6
or 7, including `meshy-6-lite`, or a retexture, remesh, convert or resize of one. It refuses Smart
Topology models (`meshy-smart-topology-latest`, `meshy-t3`, `meshy-t3-preview`, `meshy-t2.5`,
`meshy-t2`),
repair results, and any model from outside Meshy, even after a remesh, convert or resize; do not
pay for one of those steps to get a model in. Split before any repair.

```bash
meshy print split create --input-task-id SOURCE_ID --mode by_parts --prompt "head, body, base" --target-formats glb,3mf --layout on_plate --format json
meshy tasks wait SPLIT_ID --timeout 600 --format json
meshy download SPLIT_ID --asset model_urls.3mf -o "JOB_DIR/parts" --workspace "WORKSPACE" --format json
```

`--mode auto` (the default) lets Meshy choose the cuts and needs no prompt. `by_parts` cuts along
the 1–10 parts named in `--prompt`, in any language; name the pieces rather than describing the
model. Geometry the prompt does not name becomes one more part. When Meshy reads no part names from the
prompt, it splits along the parts it finds in the model's reference image, still charges, and
marks the task `prompt_ignored: true` (`result.task.prompt_ignored`): check that field and tell
the user (with no reference image, or fewer than 2 parts found in it, the request fails with 400
and no charge). Above 8,000,000 faces, remesh first. `by_color` cuts along named colour regions
and needs an image-to-3d or multi-image-to-3d source. GLB always comes back; every other format
except STL keeps each part as its own object, and STL fuses them into one solid, so do not
deliver STL for separate parts. STL and 3MF are scaled down to 150 mm on the longest side when
larger. `--layout on_plate` lays the parts out ready to slice, `assembled` keeps them in place.
`--connectors` adds mortise-and-tenon joints at each cut where Meshy can place them. The parts get
flat colours unless `--keep-texture` keeps the input's texture on them (GLB, FBX, USDZ and Blend
hold it; 3MF and STL stay geometry only); for a print in several colours, assign a filament per
part in the slicer.
