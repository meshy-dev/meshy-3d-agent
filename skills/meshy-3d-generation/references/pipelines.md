# Digital asset pipelines — CLI 1.x

Contents: route choice; models by project; flags; shared lifecycle; text/image models;
texture/topology/size; finishing for where the asset goes; 2D images; downloads and recovery. Rigging, animation and generated
motion are in [animation](animation.md); cost, previews, hand-over and follow-up requests in
[delivery](delivery.md); the runner, login and the meaning of `WORKSPACE`/`JOB_DIR` in the
meshy-cli skill ([setup](setup.md)).

Commands are templates: replace uppercase placeholders with values from the user's inputs or
the preceding JSON, quoting paths and text as individual shell arguments. Each command is a
separate step whose output must be read before continuing. Do not run alternative recipes as one
batch. Every command prints the `meshy.cli/v2` envelope; never scrape task IDs from
human-readable progress text.

## Pick the route from the intent

| What the user wants | Route | Notes |
|---|---|---|
| A model from a description | recommend: text-to-image → the user approves the image → image-to-3d from that task; or one text-to-3d create, textured unless `--should-texture=false` | offer both, image route first; see *Start from an image* below |
| A model from a sketch, silhouette, line drawing or logo | image-to-image into a shaded image → the user approves it → image-to-3d from that task | an outline is not a photo; text-to-3d would ignore it. The edit keeps the drawing's shape (*Start from an image*, step 2) |
| A stand-in for a specific character, creature or object: a proxy, blockout, placeholder or previs model | the row that fits its reference (image, views or description), at draft settings: `--should-texture=false`, or `meshy-6-lite` | a stand-in still has to look like its subject, so generate it; assemble primitives by hand only when the user asked for primitives |
| A model from a sheet that shows several views of one subject in one image (turnaround, model sheet) | one file per view, front first → multi-image-to-3d; when you cannot cut the sheet, image-to-image with the sheet as reference and `--generate-multi-view` → multi-image-to-3d from that task | image-to-3d reads one image as one object, so the whole sheet is not a single-object reference |
| Several objects out of one scene image (a room render, a group shot) | per object: image-to-image that isolates it, whole, on a plain background → image-to-3d from that task | one model per object, each sized on its own (*Ready for where it goes*) |
| A model whose exact shape matters: proportions, depth, sides or back one picture cannot show | multi-view text-to-image or image-to-image → the user approves the views → multi-image-to-3d from that task | see *Start from an image* below |
| A model of a specific object in a photo: concept art, a product shot, a catalogue photo | image-to-3d, textured by default (`--should-texture=false` for a draft) | one clean reference, whole subject visible; pick the models by project (below) |
| A model from multi-view images of one object (front, side, back) | multi-image-to-3d | every view shows the same object; front first |
| A game character to rig and animate, from an image | image-to-3d with smart topology (`--ai-model meshy-t2.5`) and `--texture-model meshy-n1`, a humanoid in A/T pose, then rigging | set `--target-polycount`; Meshy T2.5, not the default low-poly model: a Meshy T3 Preview quad mesh rigs without finger bones; see [animation](animation.md) |
| An indie game asset, many props for a game scene, or user-generated content, from images | image-to-3d with the default low-poly model (`--ai-model meshy-smart-topology-latest`) and `--texture-model meshy-n1 --topology triangle` | one task per prop |
| Many drafts at a low cost | image-to-3d with `meshy-6-lite` geometry and texture | recipe under *Single image* below |
| A new look for a model that exists | retexture that task or file | text prompt, style image, or photos of the real object |
| A low-poly / game-ready asset on a budget | image-to-3d as in the game rows above, or text-to-3d with `--ai-model meshy-smart-topology-latest --topology triangle --target-polycount N`, or remesh a standard model the user already has | ranges under *Single image* below; mobile/web budgets sit at the low end |
| An LOD chain from a model that exists | remesh the **existing** task, once per level | never regenerate for a second LOD; a Meshy T3 Preview task is remeshed from its GLB (*Texture, topology, formats and scale*) |
| A character that must move, or new actions for a rig | textured humanoid in A/T pose, or a four-legged animal standing → rigging → bundled walk/run, a library action, or a generated motion | see [animation](animation.md) |
| A motion clip without a character, or a character moving as a person does in a video | text-to-motion; video-to-motion | see [animation](animation.md) |
| A UV-unwrapped white model to texture elsewhere | uv-unwrap | GLB, at most 40,000 faces |
| A different format / size of an existing asset | convert / resize on that task | one step, no regeneration |
| A concept image or a style reference on its own | text-to-image / image-to-image | see *2D images* below |
| A printable physical object | the print workflow, not these recipes | it sets geometry, format and texture from the start |

Prefer the shortest chain that satisfies the request. An untextured mesh is one create with
`--should-texture=false`; a GLB does not need a convert step. The chain is not finished at the
generated model: a stated or implied size, origin, face budget, format or texture limit is part
of the request (*Ready for where it goes*).

The reference is a file you pass to the CLI; you do not have to see it. Take what it is from the
user's words (concept art, a turnaround, a sketch, three photos of one shoe) and the file names,
and do not describe or judge an image your file tool returned as bytes rather than a picture.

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
   `--generate-multi-view` to get front, side and back views of the same object. From a sketch,
   the edit is a rendering job, not a redesign: name the object in the user's words (a sketch
   alone is often read as a generic rounded shape) and tell the model to keep the drawing's
   silhouette, proportions, viewpoint and every drawn feature, adding only material and shading.
3. **Show the image and end your turn.** Make the model only after the user approves it; your own
   look at the image is not approval. Adjust it with image-to-image from that task
   (`--input-task-id`) until the user is satisfied: a new image costs less than a new model. Skip
   the review when the user said not to stop for it, or when nobody can answer: then go on as
   [delivery](delivery.md), *When nobody can answer*, says.
4. **Make the model from that task** by `--input-task-id`: image-to-3d from a single image,
   multi-image-to-3d from multi-view output. A multi-view task can return fewer than three views:
   count the images `meshy download IMAGE_TASK_ID --list` shows before the 3D create. The image
   task was charged either way, and making the views again is a rerun the plan did not cover: say
   which views are missing and offer it with its cost. When nobody can answer, build from the
   views that exist (multi-image-to-3d takes one to four) and report the missing ones.

Text-to-3d goes straight from words to geometry: faster, but the only way to steer it is to
reword the prompt and pay for another model. Run it when the user picks it, asks for a quick
draft, or names text-to-3d.

## Choose the models by project

Text-to-3d, image-to-3d and multi-image-to-3d make a model with two AI models: a geometry model
builds the mesh and a texture model paints it. Choose models by project (geometry `ai_model` + `texture_model`):

| Project | Geometry | Texture |
|---|---|---|
| Detailed hero asset, product render, cinematic prop | `meshy-7.5` | `meshy-7` (PBR, up to 8K) |
| Game character to rig and animate | `meshy-t2.5` (smart topology, set `target_polycount`) | `meshy-n1` |
| An indie game asset, many props for a game scene, or user-generated content | `meshy-smart-topology-latest` (the default low-poly model), with `topology: triangle` | `meshy-n1` |
| A real object from 2 to 4 photos | `meshy-7.5` on Multi-Image to 3D | `meshy-7` |
| A model to 3D print | `meshy-7.1` | none, or `meshy-7` to print in color |
| Many drafts at a low cost | `meshy-6-lite` | `meshy-6-lite` |

More, including quad and low-poly models: <https://docs.meshy.ai/en/api/v2/models>

How the CLI sets each one:

- **Geometry.** `--ai-model`. `meshy-7.5` is the default (`latest`), so it needs no flag; a 3D
  print names `--ai-model meshy-7.1`, as the print workflow does. Smart topology is
  `--ai-model meshy-smart-topology-latest`, the default low-poly model (Meshy T3 Preview today);
  its results can change when a newer model takes its place. A game character to rig takes
  `--ai-model meshy-t2.5`; for anything else, name `meshy-t3-preview`, `meshy-t2.5` or `meshy-t2`
  only when the user asks for that model. Meshy T3 Preview makes quads by default, which Meshy 7
  keeps and Meshy N1 also paints. Add `--topology triangle` for a face count in triangles, and
  with `--texture-model meshy-n1`, the Meshy N1 pairing the price list prices on it. Meshy T2.5
  and T2 make triangles only. Remesh refuses a Meshy T3 Preview task and UV unwrap its quad mesh
  (*Texture, topology, formats and scale*). The cheap drafts are `--ai-model meshy-6-lite`.
  Multi-image-to-3d has no smart topology. Text-to-3d still accepts `--model-type` for older
  scripts: leave it out.
- **Texture.** `--texture-model meshy-7`, `meshy-n1` or `meshy-6-lite`; multi-image-to-3d takes
  `meshy-7` or `meshy-n1` only. **A textured create must name one:** without it the API refuses
  the request (exit 4, `error.details.code: "parameter_missing"`) and no task exists. At a given
  texture resolution the texture model does not change the price. An untextured run
  (`--should-texture=false`) has no texture model: leave every texture flag out.
- **What each texture model takes.** Meshy 7: PBR maps, a 2k, 4k or 8k base color, a texture
  prompt. Meshy N1: a 2k base color painted from the reference images alone, so no
  `--enable-pbr`, no 4k or 8k, no `--texture-prompt` and no quad remesh in the same create
  (retexture paints one); a model over 7,999,999 triangles fails with it and is refunded, so do
  not pair it with `--geometry-resolution 4k`. Meshy 6 Lite: 2k only, PBR allowed. For every
  texture model the API defaults to a 2k base color without PBR maps, so ask for `--enable-pbr`
  and `--texture-resolution 4k` explicitly where the recipe wants them. `--remove-lighting` does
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
  a model name newer than this CLI) is sent anyway with a warning. Combinations a model does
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
(`--input-task-id`, `--rig-task-id`), and every chained create has a
**new** ID to wait on. `create --wait` waits in the same command; the recipes keep create and
wait apart so the ID is in your notes before the wait starts. Keep `--timeout` below the time limit
of your shell tool, and repeat the wait ([delivery](delivery.md), *Waiting*). A create that may have
to be sent again, because its command can be cut off, gets an `--operation-id`
([troubleshooting](troubleshooting.md), *A create that was cut off*). A job that starts from an
existing task needs no new generation step: `tasks get` or `tasks wait` on that task.

## Text and image models

**Text:** one create goes from the description to a finished model. Like an image create it is
textured unless `--should-texture=false`, and a textured one names its texture model:

```bash
meshy text-to-3d create --prompt "MODEL_DESCRIPTION" --texture-model meshy-7 --enable-pbr --texture-resolution 4k --target-formats glb --format json
```

Text-to-3d produces every format but 3MF unless `--target-formats` narrows it. For a humanoid
intended for rigging, add `--pose-mode a-pose` or `t-pose`; for a four-legged animal leave the
flag out and ask in the prompt for it standing on all four legs. It also takes the smart topology
models with the polygon and topology rules described for images below, or on the default model the
paid `--geometry-resolution 2k|4k`. For an untextured mesh pass `--should-texture=false` and no
texture flags. The older two steps (`--mode preview`, then `--mode refine --preview-task-id`)
stop working on March 15, 2027: do not use them for new models. Uploaded, image-derived and
remeshed models get a new texture with retexture.

**Single image:** use a clean reference with the whole subject visible. The API textures by
default and needs a texture model to do it; texturing is billed, so say which you want:
`--should-texture=false` gives the untextured draft. The detailed hero asset (`meshy-7.5` with
`meshy-7`):

```bash
meshy image-to-3d create --image-url "PHOTO_PATH" --texture-model meshy-7 --enable-pbr --texture-resolution 4k --target-formats glb --format json
```

For a draft use `--should-texture=false` and omit `--texture-model`, `--enable-pbr` and
`--texture-resolution`. For controllable low-poly output use smart topology:
`--ai-model meshy-smart-topology-latest` (Meshy T3 Preview today) takes 100–30,000 target
triangles with `--topology triangle` (default 15,000), or 100–15,000 quads with its default quad
topology (default 7,500). Named, `meshy-t3-preview` takes the same; `meshy-t2.5` takes 100–30,000
triangles (default 15,000) and `meshy-t2` 100–15,000 (default 4,000). Standard models need a
later remesh for polygon control. `--geometry-resolution 2k|4k` adds a paid high-detail geometry
pass on `meshy-7.5` (the default) or `meshy-7.1` only; never combine it with smart topology. A
humanoid game character to rig (`meshy-t2.5` with `meshy-n1`), then an indie game asset, many props or
user-generated content (the default low-poly model with `meshy-n1` and `--topology triangle`):

```bash
meshy image-to-3d create --image-url "PHOTO_PATH" --ai-model meshy-t2.5 --target-polycount 10000 --texture-model meshy-n1 --pose-mode a-pose --target-formats glb --format json
meshy image-to-3d create --image-url "PHOTO_PATH" --ai-model meshy-smart-topology-latest --topology triangle --texture-model meshy-n1 --target-formats glb --format json
```

Add `--should-texture=false` and drop `--texture-model` for an untextured low-poly mesh; keep
`--topology triangle` only when the user wants triangles or gives a face count in triangles, or
the mesh is for UV unwrap, which takes no Meshy T3 Preview quad mesh. Many
drafts at a low cost (`meshy-6-lite` with `meshy-6-lite`): it remeshes to 30,000 faces by default
and textures at 2k; the API ignores `--image-enhancement` with it and refuses
`--geometry-resolution`.

```bash
meshy image-to-3d create --image-url "PHOTO_PATH" --ai-model meshy-6-lite --texture-model meshy-6-lite --target-formats glb --format json
```

**Multiple views:** supply one to four consistent views of the same object, front first, one
`--image-urls` per view; it is textured by default like a single image.
`--geometry-resolution 2k|4k` is the paid high-detail pass here too, 4k on `meshy-7.5` (the
default) only. A real object from 2 to 4 photos is `meshy-7.5` with `meshy-7`;
`--texture-model meshy-n1` also paints from every view, and `meshy-6-lite` is not offered as a
texture model here.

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
single-image humanoids, `--pose-mode a-pose` is available; a four-legged animal to rig goes
without it, from a picture of it standing on all four legs.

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
(resize), a new look (retexture). Remesh refuses a Meshy T3 Preview task, which is what
`meshy-smart-topology-latest` makes today, and a retexture that kept its quads, by
`--input-task-id` (exit 4, no task). For such a model, remesh its saved GLB by `--model-url`, as
a model from outside Meshy (a GLB stores triangles, so the quads are not kept), or offer a new
create at the face count wanted; either is a paid task to offer with its cost. Retexture always
names `--texture-model`. It can use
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
most 40,000 faces, and takes no Meshy T3 Preview quad mesh (one made with `--topology triangle`
works). The API does not report a face count, so count the GLB itself: download the
source model (no credits, though the plan may count the download or refuse it, as
[troubleshooting](troubleshooting.md) says), check it locally, then submit:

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

## Ready for where it goes

A generated model is not at its real size and its origin is not on the floor: a sneaker can
arrive nearly two metres long and half below the ground. The user asked for something to drop
into a game, a product page, a shot or a room, so finishing it for that place is part of the job
and inside the request ([delivery](delivery.md), *Cost*): no second ask, and every assumption
reported.

| Where it goes | Size and origin | Format | Faces | Texture |
|---|---|---|---|---|
| Game engine (Unity, Unreal, Godot, Roblox) | real size in metres, origin at the bottom | the one named; else FBX for Unity and Unreal, GLB for Godot and the web | the budget named; else smart topology at its default | 2k |
| Web page, three.js, product page, AR | real size in metres, origin at the bottom | GLB; USDZ for AR on iPhone | the budget or file size named; else smart topology at its default when the create takes it, or the model as generated, with no remesh; report the face count and file size | 2k at most |
| Film, previs, layout, a DCC scene (Blender, Maya) | real size in metres, origin at the bottom | the one named; FBX and GLB both import | no budget unless named | 2k for a stand-in, 4k and PBR for a render |
| Interior or architecture scene (SketchUp, D5, 3ds Max) | each object at its real size, origin on the floor | the one named; else FBX | the budget named; else 30,000 or fewer | 2k |
| A 3D print | the print workflow | | | |

**Size.** Use the size the user gave, in the dimension they named. With none, a destination in
the table still needs a real one: take the object's ordinary size (a sneaker is about 0.3 m
long, an adult character about 1.7 m tall, a dining chair about 0.9 m) and say in the hand-over
that it is your assumption. `--auto-size` on the create or on resize asks Meshy to estimate the
height instead; it is a fallback, because the task also succeeds, at the generated size, when
no estimate could be made. Resize scales the whole model by one factor, so one
dimension is set and the others follow the generated proportions. Set the one that has to
hold: a dimension the user says must fit (an opening, a shelf, a doorway) comes before any
other, and with none singled out a given height does. `--resize-height` sets the vertical axis,
whatever the model's shape (1.1 × 0.6 × 0.4 m is a height of 0.4). `--resize-longest-side` sets
whichever axis of the generated model is longest, not the dimension the user named: use it for a
width or a length only when that is plainly the object's largest dimension (a sofa's width, a
sneaker's length). A width or depth that is not the largest cannot be set this way: measure the
generated GLB (`meshy inspect model`, below), and resize to the height that brings that axis of
`bounds.size` to the requested value. Report the dimension you set and the others as following
the generated shape; when a limit on one of the others matters and you could not measure it,
say so.

**Origin.** `--origin-at bottom` (the default with a size) puts the origin under the model, so it
stands on the floor at zero height; `center` is the other choice. Meshy sets no other origin: a
sword's grip or the point a lamp hangs from is an edit in the user's own tool, or in a local one
you have (Blender, a glTF library). Do that edit when you can, and say plainly when you could not.

**Order.** Generate → remesh, only when the face budget was not met at creation → resize →
convert. Resize returns a GLB, and a convert of the resize task keeps its size, so a sized FBX,
OBJ or USDZ is two steps:

```bash
meshy resize create --input-task-id SOURCE_ID --resize-longest-side 0.3 --origin-at bottom --format json
meshy convert create --input-task-id RESIZE_ID --target-formats fbx --format json
```

Remesh comes before the resize: the API sizes a remeshed model by a resize of the remesh task.
For a character that will be rigged, set its height with `rigging create --height-meters`
([animation](animation.md)). Use `resize` for a static character that needs a specific size.

**Faces.** A budget named up front belongs in the create, not a second paid remesh:
image-to-3d and text-to-3d take a smart topology model (`--ai-model meshy-smart-topology-latest`,
`meshy-t2.5` for a character to rig, or the smart topology model the user named, with
`--target-polycount`); multi-image-to-3d takes no smart topology model, so pass `--should-remesh`
with `--target-polycount` (100–300,000) and `--topology triangle|quad` on the create instead
(with `--texture-model meshy-n1`, a remeshed create takes `--topology triangle` only, not `quad`;
`meshy-6-lite` remeshes by default). Keep a separate `remesh` for a model that already exists (a
Meshy T3 Preview task by its GLB, above) or approved rework after measuring the result. On Meshy
T3 Preview's default quads the target counts quads, two triangles each: for a budget in triangles
add `--topology triangle`. Aim a little under the limit: the count is a target, not a cap.

**Texture.** The API's default is a 2k (2048 px) base color, which is what the web, AR, product
pages and most game assets take: leave `--texture-resolution 4k` out of the recipes above for
them. Meshy makes no texture smaller than 2k; a 1024 px limit is a local downscale, or a limit to
report as not met.

**Then measure the model before it goes to the user's path.** Measuring is free, local and needs no
sign-in; the download can count or be refused where the plan counts them, and then the measured file
is copied to the user's path, not saved again ([troubleshooting](troubleshooting.md)). Save the candidate into `JOB_DIR` first: a path that holds one task's file refuses
another task's (exit 11), so a corrected model could not replace a file already delivered.

```bash
meshy download TASK_ID --asset model_urls.glb -o "JOB_DIR/check-TASK_ID.glb" --workspace "WORKSPACE" --format json
meshy inspect model "JOB_DIR/check-TASK_ID.glb" --format json
```

TASK_ID is the task that holds the file to deliver, and the asset is the format to deliver,
under the key `download TASK_ID --list` shows (a rig's or an animation's GLB key), saved with
its own extension. An asset whose `needs` in that list is not empty (an OBJ with its MTL and textures) goes
into a directory instead, `-o "JOB_DIR/check-TASK_ID"`: measure the OBJ at the path the download
result gives, its materials beside it, or its textures come back unmeasured. For a format `inspect model` does not read (FBX, USDZ,
3MF, `.blend`: exit 2, `usage`) measure the GLB that file was made from: the same task's when it
lists one, else the GLB of the convert's `--input-task-id` (the resize task of the recipe above),
and report the numbers as measured on that GLB, with the delivered file a conversion of it.
Either way, the delivery to the requested path comes from the task that holds the requested
format (*Asset delivery and recovery*, below), or is the copy of the measured file where downloads
are counted.

It reads a GLB, glTF, OBJ or STL and reports numbers; it never says pass or fail. Compare each
number with the request yourself, and report each requirement with how you know it:

| Requirement | Read from `result` |
|---|---|
| Size | `bounds.height` (the up axis) and `bounds.size` per axis, in metres for a GLB or glTF |
| Origin | `bounds.bottom` is the lowest point: `0` stands on the ground, below `0` reaches under it. `bounds.center` `x` and `z` near `0` put the origin under the middle |
| Face count | `geometry.triangles` |
| Texture size | `textures.max_dimension`, the largest side of any image in pixels. `null` means an image was not measured: not a pass |
| Rig and clips | `joints`, and `animations` with each clip's `name` and `duration_s` |
| Format, file size, and that the file is where it was asked for | the delivered file's `path` and `bytes` in the download result; `file.format` and `file.bytes` describe the copy you measured |
| That it looks like the reference | not measured: only someone who saw the preview, you when your file tool shows you the picture, or the user |

- A value it could not measure is `null`: report that requirement as not checked, never as met,
  and pass on any entry in `warnings`, which says why when there is one. An OBJ or STL has no
  unit and no up axis, so its box is in the file's own numbers and `bounds.height` and
  `bounds.bottom` are `null`, with no warning. When the request sets a height or the ground,
  measure the source GLB as well, as for a format it does not read, and report those two as
  measured on that GLB; faces and textures stay the delivered file's own.

A number that does not match the request is rework, outside what the request already covers
([delivery](delivery.md), *Cost*): say what was measured and what differs, and offer the stage
that owns it (a resize for size or origin, a remesh for faces) with its cost. Run it when the
user agrees or already allowed a rerun within the budget, then measure the new model once more.
When nobody can answer, deliver with the measured numbers and the difference stated. A limit no
stage can meet (a texture under 2k) is reported as not met.

## 2D images

Text-to-image makes a design or reference image. Image-to-image edits an existing reference; keep
the edit prompt specific. These may be final deliverables, or the first stage of a 3D request
(*Start from an image* above), proposed with the rest of the plan. Use `gpt-image-2-5-flare`
unless the user names another model from `meshy schema text-to-image create`. `nano-banana-pro`,
and `--pose-mode` on the nano-banana models, need a Pro plan or above. On a lower plan the create
fails with exit 9, `error.code: "credit"` and `error.details.code: "plan_upgrade_required"` even
with credits left, and nothing was charged: say it is the plan, not the balance, and offer
`gpt-image-2-5-flare` with its price ([delivery](delivery.md), *Cost*: another model is asked for
first).

```bash
meshy text-to-image create --ai-model gpt-image-2-5-flare --prompt "DESIGN_DESCRIPTION" --aspect-ratio 1:1 --format json
meshy image-to-image create --ai-model gpt-image-2-5-flare --prompt "EDIT_DESCRIPTION" --reference-image-urls "IMAGE_PATH" --format json
```

Wait on the task as above. `--generate-multi-view` makes front, side and back views of one
object as transparent cutouts, on either command; drop `--aspect-ratio`, which it excludes:

```bash
meshy text-to-image create --ai-model gpt-image-2-5-flare --prompt "VIEWS_DESCRIPTION" --generate-multi-view --format json
```

A humanoid character concept adds `--pose-mode a-pose`; a nano-banana model then renders at 3:4 whatever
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
A task made with `--add-low-poly` also has `output.low_poly`: a directory gets it as
`model.low_poly.<format>`, while a file path still gets the detailed model.
`meshy download TASK_ID --all -o OUTPUT_DIR` saves them too, which on a long chain is hundreds
of megabytes. To take specific files use `meshy download`: `--list` shows the files the task
really has (`result.files[].key`), `--asset KEY` takes one (repeat it for more),
`--asset model_urls.obj` into a directory takes an OBJ with its MTL and textures, and
`--asset thumbnail_url` takes the preview. `download` writes the same kind of sidecar. Asset keys
come from `--list`, never from guesswork; for a task whose files came without links, which the list
leaves out, they are in [troubleshooting](troubleshooting.md). Every writing command carries `--workspace WORKSPACE`.
A `tasks get -o` of a task that has not succeeded yet answers `downloads.state: "not_ready"`
with exit 0 and a `task_not_ready` warning, and `download` exits 8, so `wait` first.

Rerunning the same `-o` for the same task is safe and spends no credits: it fetches again and
replaces the files its earlier save listed. A task that came without links to its files, such as
a model made on a Free plan, has each file handed out again, which can count as another download
or be refused ([troubleshooting](troubleshooting.md)), so do not rerun a save that finished.
Anything else already at a target is refused (exit 11). While Meshy keeps the task
([delivery](delivery.md)), `tasks get -o` and `download` fetch its files again, so never
regenerate a model to obtain a file. Existing files,
part-way transfers, task failures, interrupted waits and unknown submissions follow
[troubleshooting](troubleshooting.md); a failed local save does not erase a remote task.
