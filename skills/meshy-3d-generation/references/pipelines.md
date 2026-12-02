# Digital asset pipelines — CLI 1.x

Contents: route choice; models by project; flags; shared lifecycle; text/image models;
texture/topology/size; 2D images; downloads and recovery. Rigging, animation and generated
motion are in [animation](animation.md); cost, previews, hand-over and follow-up requests in
[delivery](delivery.md); the runner, login and the meaning of `WORKSPACE`/`JOB_DIR` in
[setup](setup.md).

Commands are templates: replace uppercase placeholders with values from the user's inputs or
the preceding JSON, quoting paths and text as individual shell arguments. Each command is a
separate step whose output must be read before continuing. Do not run alternative recipes as one
batch. Every command prints the `meshy.cli/v2` envelope; never scrape task IDs from
human-readable progress text.

## Pick the route from the intent

| What the user wants | Route | Notes |
|---|---|---|
| A model from a description | recommend: text-to-image → the user approves the image → image-to-3d from that task; or text-to-3d preview, then refine when texture is wanted | offer both, image route first; see *Start from an image* below |
| A model from a sketch, silhouette, line drawing or logo | image-to-image into a shaded image → the user approves it → image-to-3d from that task | an outline is not a photo; text-to-3d would ignore it |
| A model whose exact shape matters: proportions, depth, sides or back one picture cannot show | multi-view text-to-image or image-to-image → the user approves the views → multi-image-to-3d from that task | see *Start from an image* below |
| A model of a specific object in a photo | image-to-3d, textured by default (`--should-texture=false` for a draft) | one clean reference, whole subject visible; pick the models by project (below) |
| A model from multi-view images of one object (front, side, back) | multi-image-to-3d | every view shows the same object; front first |
| A game character to rig and animate, from an image | image-to-3d with smart topology (`--ai-model meshy-t2.5`) and `--texture-model meshy-n1` in A/T pose, then rigging | set `--target-polycount`; see [animation](animation.md) |
| Many props for a game scene, or user-generated content, from images | image-to-3d with smart topology `--ai-model meshy-t2` and `--texture-model meshy-n1` | one task per prop |
| Many drafts at a low cost | image-to-3d with `meshy-6-lite` geometry and texture | recipe under *Single image* below |
| A new look for a model that exists | retexture that task or file | text prompt, style image, or photos of the real object |
| A low-poly / game-ready asset on a budget | image-to-3d as in the game rows above, or text-to-3d preview with `--ai-model meshy-t2.5 --target-polycount N`, or remesh a standard model the user already has | ranges under *Single image* below; mobile/web budgets sit at the low end |
| An LOD chain from a model that exists | remesh the **existing** task, once per level | never regenerate for a second LOD |
| A character that must move, or new actions for a rig | textured humanoid in A/T pose → rigging → bundled walk/run, a library action, or a generated motion | see [animation](animation.md) |
| A motion clip without a character | text-to-motion | see [animation](animation.md) |
| A UV-unwrapped white model to texture elsewhere | uv-unwrap | GLB, at most 40,000 faces |
| A different format / size of an existing asset | convert / resize on that task | one step, no regeneration |
| A concept image or a style reference on its own | text-to-image / image-to-image | see *2D images* below |
| A printable physical object | the print workflow, not these recipes | it sets geometry, format and texture from the start |

Prefer the shortest chain that satisfies the request. An untextured mesh does not need refine;
a GLB does not need a convert step.

## Start from an image

A 3D model follows its reference image closely, so an image is the best place for the user to
steer the result. When the request has no usable photo, recommend making one first:

1. **Propose the plan once**, before any paid create: the image route, with text-to-3d named as
   the quicker alternative with nothing to review. The user's yes covers the cost of every stage
   of the route they pick, not the image itself: they still see it before the model (step 3).
2. **Make the image** with text-to-image, or with image-to-image when the user gave a sketch,
   silhouette, line drawing or logo: those are outlines, not photos, and image-to-3d reads them
   as flat shapes. Describe the subject as one object, whole and unobstructed, on a plain
   background in soft studio light, with the shape requirements the user stated (depth,
   proportions, what must not be thin). For a model whose exact shape matters, add
   `--generate-multi-view` to get front, side and back views of the same object.
3. **Show the image and end your turn.** Make the model only after the user approves it; your own
   look at the image is not approval. Adjust it with image-to-image from that task
   (`--input-task-id`) until the user is satisfied: a new image costs less than a new model. Skip
   the review only when the user said not to stop for it.
4. **Make the model from that task** by `--input-task-id`: image-to-3d from a single image,
   multi-image-to-3d from multi-view output. A multi-view task can return fewer than three views;
   look at them before the 3D create.

Text-to-3d goes straight from words to geometry: faster, but the only way to steer it is to
reword the prompt and pay for another model. Run it when the user picks it, asks for a quick
draft, or names text-to-3d.

## Choose the models by project

Image-to-3d and multi-image-to-3d make a model with two AI models: a geometry model builds the
mesh and a texture model paints it. Choose models by project (geometry `ai_model` + `texture_model`):

| Project | Geometry | Texture |
|---|---|---|
| Detailed hero asset, product render, cinematic prop | `meshy-7.1` | `meshy-7` (PBR, up to 8K) |
| Game character to rig and animate | `meshy-t2.5` (smart topology, set `target_polycount`) | `meshy-n1` |
| Many props for a game scene, or user-generated content | `meshy-t2` (smart topology) | `meshy-n1` |
| A real object from 2 to 4 photos | `meshy-7.1` on Multi-Image to 3D | `meshy-7` |
| A model to 3D print | `meshy-7.1` | none, or `meshy-7` to print in color |
| Many drafts at a low cost | `meshy-6-lite` | `meshy-6-lite` |

More: <https://docs.meshy.ai/en/api/v2/models>

How the CLI sets each one:

- **Geometry.** `--ai-model`. `meshy-7.1` is the default (`latest`), so it needs no flag. Smart
  topology is `--ai-model meshy-t2.5` or `--ai-model meshy-t2`; the cheap drafts are
  `--ai-model meshy-6-lite`. Multi-image-to-3d has no smart topology. Text-to-3d still accepts
  `--model-type` for older scripts: leave it out.
- **Texture.** `--texture-model meshy-7`, `meshy-n1` or `meshy-6-lite`; multi-image-to-3d takes
  `meshy-7` or `meshy-n1` only. **A textured create must name one:** without it the API refuses
  the request (exit 4, `error.details.code: "parameter_missing"`) and no task exists. At a given
  texture resolution the texture model does not change the price. An untextured run
  (`--should-texture=false`) has no texture model: leave every texture flag out.
- **What each texture model takes.** Meshy 7: PBR maps, a 2k, 4k or 8k base color, a texture
  prompt. Meshy N1: a 2k base color painted from the reference images alone, so no
  `--enable-pbr`, no 4k or 8k, no `--texture-prompt` and no quad topology; a model over
  7,999,999 triangles fails with it and is refunded, so do not pair it with
  `--geometry-resolution 4k`. Meshy 6 Lite: 2k only, PBR allowed. For every texture model the API
  defaults to a 2k base color without PBR maps, so ask for `--enable-pbr` and
  `--texture-resolution 4k` explicitly where the recipe wants them. `--remove-lighting` does
  nothing on these models: leave it out.

## Flags and refusals

- **Switches.** A boolean flag is on when present and off as `--flag=false`:
  `--enable-pbr`, `--should-texture=false`, `--generate-multi-view`. `--flag true` is a usage
  error (exit 2).
- **Lists.** Formats and numbers are comma-separated (`--target-formats glb,fbx`,
  `--action-ids 12,34`). Image and model lists repeat the flag once per item
  (`--image-urls FRONT --image-urls SIDE`), because a comma is kept as part of a URL or path.
- **Local files.** A flag that takes an image or a model also takes a local path; the CLI reads
  the file and sends it inline. Images: JPEG, PNG or WebP up to 20 MB.
- **Who checks what.** The CLI refuses unknown flags and two members of an exclusive group
  (exit 2, `error.code: "usage"`) before anything is sent. A value it does not know (such as
  `--ai-model meshy-n1` on a refine) is sent anyway with a warning. Combinations a model does
  not take are refused by the API: exit 4, `error.code: "validation"`, `error.details.code` such
  as `parameter_invalid_value`, `submission.state: "rejected"`, and no task, so nothing is
  charged. Drop or change the flag the message names; never resend the same request.
- Every request field has a flag; `meshy schema RESOURCE create --format json` describes them
  all, and `--dry-run` on a create prints the request without sending it.

## Shared lifecycle

Choose one `create` recipe below. A create returns as soon as the API accepted the task: read
`result.submission.task_id` (also `result.task.id`) as `TASK_ID` and keep
`{type, task_id, parent_task_id}` for every stage: the lineage lives in your notes, and in the
sidecar of each delivered file (see the last section). Then:

```bash
meshy tasks wait TASK_ID --timeout 600 --format json
```

`tasks wait` and `tasks get` read every API task by its ID alone (Creative Lab tasks have
their own `meshy creative-lab` commands). `result.task` is the task
object: `status`, `progress`, `input` (the request), `output` (the files and results, `null`
until it SUCCEEDED), `consumed_credits` and `task_error`. Every later create chains by ID
(`--input-task-id`, `--preview-task-id`, `--rig-task-id`), and every chained create has a
**new** ID to wait on. `create --wait` waits in the same command; the recipes keep create and
wait apart so the ID is in your notes before the wait starts. A job that starts from an
existing task needs no new generation step: `tasks get` or `tasks wait` on that task.

## Text and image models

**Text:** preview makes geometry; only a SUCCEEDED text-to-3d preview can feed `--mode refine`.
Uploaded, image-derived and remeshed models use retexture instead. Skip refine when the user
asked for an untextured mesh.

```bash
meshy text-to-3d create --mode preview --prompt "MODEL_DESCRIPTION" --target-formats glb --format json
```

Text-to-3d produces every format but 3MF unless `--target-formats` narrows it. For a humanoid
intended for rigging, add `--pose-mode a-pose` or `t-pose`. The preview also takes
`--ai-model meshy-t2.5` or `meshy-t2` with the polygon rules described for images below, or on
the default model the paid `--geometry-resolution 2k|4k`. Wait on it, then refine when texturing
is in scope:

```bash
meshy text-to-3d create --mode refine --preview-task-id PREVIEW_ID --enable-pbr --texture-resolution 4k --target-formats glb --format json
```

A refine takes its mesh from the preview, so `--ai-model` on a refine picks the texture model
only, and `--texture-model` is ignored there. Leave `--ai-model` out to texture with the model
that matches the preview: Meshy 7 for a `meshy-7.1` or smart-topology preview, Meshy 6 Lite for a
`meshy-6-lite` preview, which refuses 4k and 8k, so drop `--texture-resolution` for one.
`--ai-model meshy-n1` paints the 2K base color from the reference image a `meshy-7.1` preview
keeps; drop `--enable-pbr` and `--texture-resolution` with it. A preview refuses
`--texture-resolution`, and a refine refuses `--geometry-resolution`.

**Single image:** use a clean reference with the whole subject visible. The API textures by
default and needs a texture model to do it; texturing is billed, so say which you want:
`--should-texture=false` gives the untextured draft. The detailed hero asset (`meshy-7.1` with
`meshy-7`):

```bash
meshy image-to-3d create --image-url "PHOTO_PATH" --texture-model meshy-7 --enable-pbr --texture-resolution 4k --target-formats glb --format json
```

For a draft use `--should-texture=false` and omit `--texture-model`, `--enable-pbr` and
`--texture-resolution`. For controllable low-poly output use smart topology:
`--ai-model meshy-t2.5` takes 100–30,000 target triangles (default 15,000); `--ai-model meshy-t2`
takes 100–15,000 (default 4,000). Standard models need a later remesh for polygon control.
`--geometry-resolution 2k|4k` adds a paid high-detail geometry pass on the default model
(meshy-7.1) only; never combine it with smart topology. A game character to rig (`meshy-t2.5`
with `meshy-n1`), then many props or user-generated content (`meshy-t2` with `meshy-n1`):

```bash
meshy image-to-3d create --image-url "PHOTO_PATH" --ai-model meshy-t2.5 --target-polycount 10000 --texture-model meshy-n1 --pose-mode a-pose --target-formats glb --format json
meshy image-to-3d create --image-url "PHOTO_PATH" --ai-model meshy-t2 --texture-model meshy-n1 --target-formats glb --format json
```

Add `--should-texture=false` and drop `--texture-model` for an untextured low-poly mesh. Many
drafts at a low cost (`meshy-6-lite` with `meshy-6-lite`): it remeshes to 30,000 faces by default
and textures at 2k; the API ignores `--image-enhancement` with it and refuses
`--geometry-resolution`.

```bash
meshy image-to-3d create --image-url "PHOTO_PATH" --ai-model meshy-6-lite --texture-model meshy-6-lite --target-formats glb --format json
```

**Multiple views:** supply one to four consistent views of the same object, front first, one
`--image-urls` per view; it is textured by default like a single image.
`--geometry-resolution 2k` is the paid high-detail pass here (no 4k). A real object from 2 to 4
photos is `meshy-7.1` with `meshy-7`; `--texture-model meshy-n1` also paints from every view, and
`meshy-6-lite` is not offered as a texture model here.

```bash
meshy multi-image-to-3d create --image-urls "FRONT_PATH" --image-urls "SIDE_PATH" --image-urls "BACK_PATH" --texture-model meshy-7 --enable-pbr --texture-resolution 4k --target-formats glb --format json
```

**From an image task** (the image-first route above): a completed text-to-image or
image-to-image task supplies the reference without downloading and re-uploading it. These run
the untextured draft; the texture and model flags of the recipes above apply the same way.

```bash
meshy image-to-3d create --input-task-id IMAGE_TASK_ID --should-texture=false --target-formats glb --format json
meshy multi-image-to-3d create --input-task-id VIEWS_TASK_ID --should-texture=false --target-formats glb --format json
```

Image-to-3d takes a task that produced exactly one image; a multi-view image task feeds
multi-image-to-3d instead. Use the resulting 3D task for retexture, not the 2D task. For
single-image humanoids, `--pose-mode a-pose` is available.

## Texture, topology, formats and scale

These examples take the source task by ID. When the source is a model from outside Meshy,
replace `--input-task-id SOURCE_ID` with `--model-url`; use only one source (the CLI refuses
both). An http(s) URL may be GLB, glTF, OBJ, FBX or STL. A local file is sent inline, which the
API takes only as GLB or glTF up to 100 MB: it refuses a local STL, OBJ or FBX (exit 4) before a
task exists, so do not retry it, and do not convert it with a paid task just to get it in; ask
for an http(s) link or a GLB instead.

```bash
meshy retexture create --input-task-id SOURCE_ID --texture-model meshy-7 --texture-prompt "TEXTURE_DESCRIPTION" --enable-pbr --texture-resolution 4k --target-formats glb --format json
meshy remesh create --input-task-id SOURCE_ID --topology triangle --target-polycount 30000 --target-formats glb --format json
meshy convert create --input-task-id SOURCE_ID --target-formats fbx,obj --format json
meshy resize create --input-task-id SOURCE_ID --resize-height 0.15 --origin-at bottom --format json
```

These are alternatives, not an automatic four-step chain. Each is the answer to exactly one
follow-up: a polygon budget or an LOD level (remesh), a format (convert), a physical size
(resize), a new look (retexture). Retexture always names `--texture-model`. It can use
`--texture-image-url "STYLE_PATH"` instead of the prompt, or `--multiview-image-urls` (1–4 photos
of the real object, front first, one flag per photo) to match that object; use exactly one of the
three. Multiview photos need `meshy-7` or `meshy-n1`. With either image input,
`--texture-model meshy-n1` textures from the images alone (a single style image is read as the
front view): a 2K base color texture, no PBR maps. Drop `--texture-prompt`, `--enable-pbr` and
`--texture-resolution` from the recipe with it; the API refuses them, and a model over 7,999,999
triangles. `--uv-mode` defaults to `auto`, which keeps the model's UVs when they are usable;
`preserve` insists on them (the task fails with `model_insufficient_uv` when they are not) and
`regenerate` always makes new ones. Remesh supports quad topology and an adaptive
`--decimation-mode` instead of a fixed polygon count. Convert only changes formats. Resize uses
**metres**: 0.15 is 15 cm; choose one of height, longest-side or auto-size. `meshy schema
RESOURCE create` lists every option.

**UV unwrap:** outputs an untextured UV white model for external texturing; requires GLB and at
most 40,000 faces. The API does not report a face count, so count the GLB itself: download the
source model (free), check it locally, then submit:

```bash
meshy download SOURCE_ID --asset model_urls.glb -o "JOB_DIR/source-SOURCE_ID.glb" --workspace "WORKSPACE" --format json
meshy inspect faces --model "JOB_DIR/source-SOURCE_ID.glb" --max-faces 40000 --format json
meshy uv-unwrap create --input-task-id SOURCE_ID --format json
```

`inspect faces --model` counts the triangles of every mesh instance in a local GLB or glTF (an
external one included), with no network and no sign-in. Proceed only after a passing check
(exit 0); 12 means too dense, 13 unknown. A remesh is an additional paid stage when needed,
followed by a new download and check. An unknown count is not a pass, and not a reason for a
speculative remesh. When the API knows a mesh is too dense it refuses the create (exit 4, no
charge); otherwise the task fails.

## 2D images

Text-to-image makes a design or reference image. Image-to-image edits an existing reference; keep
the edit prompt specific. These may be final deliverables, or the first stage of a 3D request
(*Start from an image* above), proposed with the rest of the plan. Use `gpt-image-2-5-flare`
unless the user names another model from `meshy schema text-to-image create`. `nano-banana-pro`,
and `--pose-mode` on the nano-banana models, need a Pro plan or above. On a lower plan the create
fails with exit 9, `error.code: "credit"` and `error.details.code: "plan_upgrade_required"` even
with credits left: retry once on `gpt-image-2-5-flare` rather than reporting a plan or balance
problem.

```bash
meshy text-to-image create --ai-model gpt-image-2-5-flare --prompt "DESIGN_DESCRIPTION" --aspect-ratio 1:1 --format json
meshy image-to-image create --ai-model gpt-image-2-5-flare --prompt "EDIT_DESCRIPTION" --reference-image-urls "IMAGE_PATH" --format json
```

Wait on the task as above. `--generate-multi-view` makes front, side and back views of one
object as transparent cutouts, on either command; drop `--aspect-ratio`, which it excludes:

```bash
meshy text-to-image create --ai-model gpt-image-2-5-flare --prompt "VIEWS_DESCRIPTION" --generate-multi-view --format json
```

A character concept adds `--pose-mode a-pose`; a nano-banana model then renders at 3:4 whatever
the aspect ratio says. Images come back as transparent PNGs by default; `--background opaque`
keeps the generated background. Image-to-image takes one to five references, one
`--reference-image-urls` per image. A finished image task can feed image-to-image with
`--input-task-id IMAGE_TASK_ID` instead of re-uploading its output. Save image tasks with
`tasks get IMAGE_TASK_ID -o "JOB_DIR/images"`, as below.

## Asset delivery and recovery

```bash
meshy tasks get TASK_ID -o "OUTPUT_FILE" --workspace "WORKSPACE" --format json
meshy download TASK_ID --list --format json
meshy download TASK_ID --asset model_urls.obj -o "OUTPUT_DIR" --workspace "WORKSPACE" --format json
```

`OUTPUT_FILE` is the exact path the user asked for, resolved as in [setup](setup.md); with no
requested path it is a named file inside `JOB_DIR`. `-o` on a SUCCEEDED task saves its primary
files: a file path such as `chest.glb` gets the one asset of that format (`.fbx` on a rigging task
gets the rig's FBX) and a sidecar `chest_meta.json` beside it that records the task (its `id`,
`type`, request and output) and the saved files. That sidecar is the task trail for follow-ups,
so leave it next to the model. `-o` also works on `tasks wait` and `create --wait`, but
`tasks get` after a `wait` keeps the delivery a separate, repeatable step.

A directory (`-o OUTPUT_DIR`, sidecar `meta.json`) gets every primary file: each model format the
task produced, the thumbnail, images, reports, a rig or animation as GLB. Texture PNGs a GLB
already embeds, a rig's bundled walking and running clips, FBX copies, extra thumbnails and the
pre-remesh model stay on the server and are listed in `result.downloads.skipped` with a reason.
`meshy download TASK_ID --all -o OUTPUT_DIR` saves them too, which on a long chain is hundreds
of megabytes. To take specific files use `meshy download`: `--list` shows the files the task
really has (`result.files[].key`), `--asset KEY` takes one (repeat it for more),
`--asset model_urls.obj` into a directory takes an OBJ with its MTL and textures, and
`--asset thumbnail_url` takes the preview. `download` writes the same kind of sidecar. Asset keys
come from `--list`, never from guesswork. Every writing command carries `--workspace WORKSPACE`.
A `tasks get -o` of a task that has not succeeded yet answers `downloads.state: "not_ready"`
with exit 0 and a `task_not_ready` warning, and `download` exits 8, so `wait` first.

Rerunning the same `-o` for the same task is safe and free; anything else already at a target is
refused (exit 11). While Meshy keeps the task ([delivery](delivery.md)), `tasks get -o` and
`download` fetch its files again, so never regenerate a model to obtain a file. Existing files,
part-way transfers, task failures, interrupted waits and unknown submissions follow
[troubleshooting](troubleshooting.md); a failed local save does not erase a remote task.
