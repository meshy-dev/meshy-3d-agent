# Meshy's hosted tools

Shared by the generation and print workflows. This file applies when the session lists Meshy's
hosted tools: `image_to_3d`, `text_to_3d_preview`, `get_task`, `download_model`, `get_balance`
and the others below. A host may list them with a prefix, as in `meshy_3d_image_to_3d`; they are
the same tools. They run on Meshy's servers under the Meshy account the user connected in
the host. Nothing is installed, and the CLI's login is not involved.

Each tool's own description and parameters are the contract: what it takes, what it costs, the
`request_id` rules, the models to pair by project, what a refusal means. Read them there. This
file adds what they do not say: which tool a request needs, when to ask before spending, what to
show, and how the CLI continues from a model the tools made.

The local Meshy MCP server is something else: a separate package the user installed and gave an
API key. Its tools follow that server's own instructions, not this file.

Contents: what the tools do · pick the route · credits and consent · while it runs · show and
deliver · continuing on the CLI · from the CLI back to the tools · when a tool refuses.

## What the tools do, and what they leave to the CLI

| The tools do | Tool |
|---|---|
| A model from a description | `text_to_3d_preview` (untextured), then `text_to_3d_refine` to texture it |
| A model from one picture | `image_to_3d` |
| A model from 2 to 4 pictures of one object | `multi_image_to_3d` |
| A reference picture from a description; a new picture from a picture and a prompt | `text_to_image`; `image_to_image` |
| Texture an untextured model, or a model file the user has | `texture_model` |
| Another face count or topology, one LOD level per call | `remesh_model` |
| A real-world size in metres, with the origin at the bottom or the center | `resize_model` |
| Rig a humanoid or a four-legged character | `check_rigging`, then `rig_model` |
| Animate a rigged character, or make a motion from words or from a video | `list_animations` and `animate_model`; `text_to_motion`; `video_to_motion`, where the host lists it |
| A relief plate from a photo, to print, engrave or cut | `image_to_relief` |
| Check a model for a 3D print, and repair one that fails | `check_printability`, which is free, then `repair_printability`, where the host lists them |
| A 3MF in separate colors, for a multi-material printer | `multi_color_print`, where the host lists it |
| Send a file from the user's computer to Meshy | `create_upload`, where the host cannot attach the file itself |
| Find the user's models and pictures | `list_tasks`, `get_task` |
| Show a model or picture; open Meshy 3D | `show_model`, `open_meshy_studio`, where the host offers them |
| A download link in a format `get_task` lists: GLB, FBX, OBJ, USDZ, STL, 3MF or Blender | `download_model` |
| The credit balance and what a create costs; what the user's plan allows | `get_balance`; `get_account` |
| The steps, models and price of a whole job, before its first create | `plan_job`, where the host lists it |

The tools do not unwrap UVs, give a textured model a new texture, measure a saved file, or remesh,
rig, resize or convert a model that is not one of the user's Meshy models (a file on this
computer, or a link to one). For a print, they do not split a model into parts, prepare a file for
the printer, run Creative Lab products, or open a slicer; and where the host does not list the print
tools above, they do not check, repair or separate colors either. Those are CLI steps:

- **With a terminal:** follow the skill's CLI route for them, as its *How to run it* says. When
  the `meshy` command is missing, the skill installs it; a missing command is not a reason to
  call the step unavailable.
- **Without a terminal, or once the CLI could not be installed or could not reach Meshy:** say
  that the step is not available in this environment. Never describe a model as UV-unwrapped,
  repaired or checked for printing when no step did that. For a print, the STL or 3MF download is
  the handoff; suggest checking it in the user's slicer.

## Pick the route

| The user has | Route |
|---|---|
| A picture attached in the host | `image_to_3d` with `image_file`, where the tool lists that parameter |
| A picture at a public link | `image_to_3d` with `image_url` |
| A picture on their computer, in a host that cannot attach it | `create_upload`, send the file as its description says, then `image_to_3d` with `image_upload_id` |
| 2 to 4 pictures of the same object from different sides | `multi_image_to_3d`, with `image_urls`, or `image_upload_ids` from `create_upload`: it takes no picture attached in the host |
| A description and no picture | Recommend a reference picture first: `text_to_image`, show it, and once the user accepts it `image_to_3d` from that picture. The quicker alternative, with nothing to review, is `text_to_3d_preview` and then `text_to_3d_refine` when color is wanted |
| A sketch, silhouette, line drawing or logo | `image_to_image` into a shaded picture of the object, show it, then `image_to_3d` from the accepted picture |
| A reference picture that is close but not right | `image_to_image` from that picture, until the user accepts one: a new picture costs less than a new model |
| A character to rig or animate | Make it with `pose_mode` t-pose (a humanoid; for a four-legged animal leave `pose_mode` out and ask for it standing on all four legs), then `check_rigging` and `rig_model` with the `animation_type` it gives, and `include_fingers` for a humanoid whose hands must move; then `animate_model` (*A character that moves*, below) |
| A video of a person moving, for a rigged humanoid to copy | `video_to_motion` with the file's public link, then `animate_model` with its `task_id` as `motion_task_id`. Where that tool is not listed, or the video is a file on this computer, make the motion on the CLI with `video-to-motion create`, signed in to the same account: `animate_model` takes that task's ID too |
| One of their untextured models (`texturable` is true) | `texture_model` with its `task_id` |
| A new texture for a model that already has one | A CLI step, since `texture_model` refuses it: `retexture create` takes the task ID of a model the tools or the API made, and the saved file of one made on the Meshy website (*Continuing on the CLI*). Note that file-based retexturing (`--model-url`) returns an unrigged mesh without any existing rig or animation clips: if the user needs to keep an existing rig or clips, explain that limitation and ask for approval before spending credits on an unrigged result |
| A model file on their computer to texture | `create_upload`, then `texture_model` with `model_upload_id` |
| A face budget or LOD levels for a model that exists | `remesh_model` on that model, once per level; never generate it again, unless the tool refuses the model (*A model that `remesh_model` refuses*, below) |
| A size for a model, or a destination that needs a real one | `resize_model` once the model succeeded. It refuses a model made on the Meshy website: resize that one's saved file on the CLI |
| A real object to make, and no size given | `auto_size: true` on the create, where the tool lists it: Meshy estimates the real height. Report the size as an estimate; when none could be made, the model keeps its generated size |
| A model to 3D-print, with no terminal | The print tools, in the order of *A model to print*, below |
| "My models", "the last one", "that fox" | `list_tasks`, then `get_task` |

- Know what the model is for before the first paid create, as the skill says. The tool
  descriptions carry the guide that pairs a geometry model and a texture model by project;
  follow it. A game asset or a face budget means a smart topology model with a polygon target,
  where the tool lists those models.
- A prompt describes one object: what it is, its shape, material and style, in plain words.
  Turn a vague request into such a prompt and say what you sent. For a reference picture,
  describe the object whole and unobstructed on a plain background.
- `image_to_3d` textures by default; pass `should_texture: false` when only the shape is wanted.
- Use only the parameters a tool lists. Never put a user's file on another host to get a link
  for it.

### A character that moves

- **Height.** Leave `height_meters` out when only rigging an existing character without a
  requested size change (or whenever the user asks to keep the model's current size), so
  `rig_model` preserves its existing dimensions. For a newly generated character whose scale is
  arbitrary (or when the user explicitly asks to set or change a height), pass `height_meters` to
  `rig_model`: the height the user gave, else a believable one for the character (about 1.7 for an
  adult) when the job needs a real-world scale, and say in the hand-over that you assumed it. Do
  this for a newly generated character even where the tool's description says to leave the height
  out.
- **Skeleton.** When the rig goes to a named engine or application, pass the `skeleton_template`
  that fits it, from the values the tool lists (`ue5_mannequin`, `unity_humanoid`,
  `blender_rigify_basic_human` and others). It is for a humanoid only, and the animations use the
  same skeleton, so choose it at the rig. With no destination named, leave it out.
- **Several actions.** One `animate_model` call takes 1 to 10 `action_ids` and makes one file
  with a separate, named clip for each, in that order, also where the tool's description calls it
  one clip. Each action is charged. For one file that walks and runs, pass the walk and the run
  from `list_animations` in one call. The walking and running animations that come with a rig are
  separate files: `download_model` on the rig, with `animation`.

### A model to print

For a session with no terminal, where the host lists `check_printability`. The order matters: a
repair removes the texture, and a resized model can no longer be checked.

1. **The plain model.** Create a new one untextured (`should_texture: false`, or
   `text_to_3d_preview`), also for a color print. A model the user already has goes on from its task
   ID, textured or not.
2. **Check it** with `check_printability`. When the user gave a print size, or the job assumes one,
   pass it as `print_height` or `print_longest_side`, in meters: the walls are judged at that size
   for an FDM printer, and at 150 mm tall without one. It scales nothing. A check for a resin or
   full-color printer is a CLI step.
3. **Read the verdict** in `get_task`'s `printability`. `healthy` or `warning`: go on with the model
   as it is, and pass on that there was a warning. An `error` or `unknown` in it, also for the thin
   walls alone: `repair_printability` on the model, not on the check, with the same size; then check
   the repaired model, which is free. Go on with it only when it is `healthy` or `warning`. When it
   still says `error` or `unknown`, stop: report it, start no other paid step unless the user asks for
   it knowing that, and do not repair a second time. When the user asks for a repair after a
   `warning`, say first that it costs credits, removes the texture and may leave the warning.
4. **Color print only:** `texture_model` on that model when it has no texture, as a new or a repaired
   one has not. A model that still has its texture skips this step: the tool refuses it.
5. **Size:** `resize_model` on that model, when there is a print size.
6. **Color print only:** `multi_color_print` on the last model. It makes 4 colors; another number of
   colors, a flat color style, or a printer brand's preset is a CLI step.
7. **Download** the last model: STL for one color, 3MF for the color print.

A model made on the Meshy website can be checked, but `repair_printability`, `resize_model` and
`multi_color_print` refuse it. When the check itself refuses a model, such as an older or a resized
one, say that it was not checked, and do not pay for a repair in the check's place. In the
hand-over, give the verdict and the size it was checked at. A verdict covers the mesh and its walls,
not supports, orientation or the material: do not promise that the print will succeed.

### A model that `remesh_model` refuses

`remesh_model` takes no Meshy T3 model, which is what `meshy-smart-topology-latest` makes today,
and no model whose mesh is made of quads from the start; `get_task` shows no `remeshable` for
them. For a lower level or another budget of such a model, offer one of these with its price:

- **With a terminal:** remesh its saved GLB on the CLI, `remesh create --model-url` with the file,
  once per level. It stays the same model, though its quads are not kept: a GLB holds triangles.
- **Otherwise:** make each level with a create of its own, with that level's `target_polycount`.
  Each is a new model, not the same mesh with fewer faces: say so.

## Credits and consent

- `get_balance` returns the balance and `prices`; some tools state their own price in their
  description. A call that neither covers costs an amount that is not listed: say so instead of
  quoting a default price or guessing.
- The generation the user asked for proceeds, with the stages its destination needs (a size, a
  face budget, a rig the user asked for). Before a paid step they did not ask for (texturing a
  preview they asked for untextured, another variant, a higher resolution, a rerun), say what
  it is and its price, and wait for their yes.
- No tool reports what a finished task cost. Give the listed price in the hand-over, as an
  estimate, and never work a cost out of two balances: other tasks and refunds change them too.
- Where `plan_job` is listed, it prices a job of several steps. When its `status` is `ok` or
  `over_budget`, quote its `total_credits`, and `max_total_credits` as the most it can cost, with
  every step that has an `only_if`, such as a print repair. `not_possible` has no price: its zeros do
  not mean free, so give its reason instead. For `needs_purpose`, settle what the model is for, or
  quote each of its `options`.
- When the balance is below the price, say so and do not start.
- When the plan also has CLI steps, give one price for the whole job: the tools' prices and the
  CLI steps' estimate ([Delivery](delivery.md), *Cost*) together, before the first paid create.
- A create is sent once. One answered `CREATING` or `RESULT_UNKNOWN` may still complete: resolve
  it with `get_task`, or by repeating the same call with the same `request_id`, as the tool's
  description says. Never start it again with a new `request_id` unless the user agrees to pay
  twice.

## While it runs

- Right after a create, call `show_model` with the `task_id` it returned, where the host offers
  that tool. Where it shows Meshy's card, the card follows the progress by itself; where it does
  not, report the progress in text.
- Call `get_task` when you need the result to continue, for example before `text_to_3d_refine`,
  `resize_model` or `rig_model`. A model usually takes one to a few minutes; check at a calm
  pace, not in a tight loop.
- `FAILED`: give its `error`. Trying again is a new paid create, so ask first.

## Show and deliver

- `show_model` presents a finished model or picture. `open_meshy_studio` opens Meshy 3D with the
  user's balance and newest models. When the host offers neither tool, or a result says
  `ui_enabled` is false, describe the task in text instead.
- A succeeded model's `formats` lists what `download_model` can make of it. Without `formats`
  there is nothing to download for that model here; say so, and do not guess the reason.
- Choose formats by use: game engines GLB or FBX; Apple AR USDZ; 3D printing STL or 3MF;
  Blender BLEND or GLB; anything else GLB or OBJ. Download only what the user wants: a download
  counts toward the monthly allowance on plans that have one.
- With a terminal, save the file and report its path, not a link. Where the CLI is already set up
  for this job and signed in with a browser to the same account, save a model the tools made with
  `meshy download` (*Continuing on the CLI*, step 3), which keeps the link out of the conversation.
  Otherwise, and for every model made on the Meshy website, call `download_model` and save from its
  link to the path the user named (`curl -fL -o "PATH" "URL"`, quoted so that a path with spaces
  stays one argument, with the file name the result gives). Use one of the two, not both: each
  counts as a download.
  `curl -o` replaces a file already at PATH: when one is there, ask before replacing it, or save
  under a new name.
- Without a terminal, give the link, and say that it expires. Thumbnail and picture links expire
  too; `get_task` signs fresh ones.
- Report each requirement with how you know it holds. A size is the one `resize_model` set, not
  a measurement; when the CLI is already set up for this job, `meshy inspect model` measures the
  saved file for free.
- Hand over the file or link, the task ID, and what was shown. The next request ("texture it",
  "now as FBX") continues from that task; generating again is a second charge.

## Continuing on the CLI

A model the tools made is a Meshy task like any other, and the CLI takes it by task ID
(`--input-task-id`). Do not download it and upload it again: some CLI steps, splitting into
parts for one, accept a Meshy task only and refuse a model file.

A model made on the Meshy website is the exception. `list_tasks` and `get_task` show it, but the CLI
answers `not_found` (exit 5) for its ID, on the same account too: do not pass that ID to
`--input-task-id` or `meshy download`. Save its GLB with `download_model` and give the step that
file as `--model-url` (`retexture`, `resize`, `remesh` and others). File-based `retexture`
(`--model-url`) drops any existing rig and animation clips, so get the user's approval before
retexturing a rigged website model. A step that takes a Meshy task only, such as splitting into
parts, is not available for it.

1. **Check the account before the first CLI step.** The CLI signs in separately from the host's
   connection, possibly to another account or to the China site. `get_account` gives the email of
   the account the tools use, and `meshy auth status` the CLI's, in `result.account.email` when the
   site reported it: two different emails are two accounts. Equal emails do not settle the site,
   and an API key shows none, so read the task with the CLI; it is free:

   ```bash
   meshy tasks get TASK_ID --format json
   ```

   A task that is found means the same account: continue. `not_found` (exit 5) has three causes,
   so read the task with `get_task` too:

   - The tools still find it, and it was made on the Meshy website: that is no sign of another
     account. `get_task` does not say where a model was made, so read a model that the tools made
     with the CLI: when it is found, the account is right, and this one goes on from its saved
     file, as above. With no such model to try, ask the user where this one was made.
   - The tools still find it, and they made it, or the two emails differ: the CLI is signed in
     somewhere else. Ask the user to sign the CLI in to the account this host is connected to, as
     `meshy-cli/references/auth.md` says. Do not continue on another account's credits, and do not
     generate the model again there.
   - The tools do not find it either: neither this host's connection nor the CLI reaches the
     task. That does not mean it is gone: a model the tools made stays in the account that made
     it, and both may now be on another account or site, or the ID may be wrong. Say that the
     task cannot be reached from here, check the ID, and ask the user which Meshy account and
     site made the model; continue once the host and the CLI are both on it. A model file you
     saved earlier can still go on, where the step takes one (`--model-url`), on the account
     the CLI is signed in to. Do not call the task expired, and do not generate the model again
     to get around it.
2. **Pass a task the step accepts.** The CLI reference for the step says which tasks it takes;
   read it before you choose. Some steps want the generation task, not a later texture result,
   and some refuse smart topology models.
3. **Save the model's file once, when a step needs it on disk** (counting faces before a UV
   unwrap, preparing a file locally) or the user wants it. Use the file already saved from
   `download_model` when there is one. Otherwise, from CLI 1.2.0 and signed in with a browser, the
   CLI also saves a model the tools made:

   ```bash
   meshy download TASK_ID --asset model_urls.glb -o "OUTPUT_FILE" --workspace "WORKSPACE" --format json
   ```

   Match `--asset` to the task kind and requested format: `model_urls.<ext>` (such as
   `model_urls.glb` or `model_urls.fbx`) is for static mesh tasks; a rig uses
   `rigged_character_glb_url` or `rigged_character_fbx_url` for the character, and
   `basic_animations.walking_glb_url`, `basic_animations.walking_fbx_url`,
   `basic_animations.running_glb_url` or `basic_animations.running_fbx_url` for bundled clips;
   an animation task uses `animation_glb_url` or `animation_fbx_url` (see the generation skill's
   animation reference). `meshy download TASK_ID --list --format json` lists only assets that
   came with direct links, so it omits withheld keys on hosted tasks. Passing only an output
   file extension (`-o "OUTPUT_FILE"` without `--asset`, on `meshy download` or
   `meshy tasks get TASK_ID -o "OUTPUT_FILE" --workspace "WORKSPACE" --format json`) selects a
   task's primary asset (the rigged character on a rig task, not a bundled clip), so name the
   clip's `--asset` key explicitly for a bundled clip.

   It asks Meshy for the link, which counts as a download on plans that count them, as
   `download_model` does. When only a CLI step needs the file, tell the user that first and go on
   once they agree. Do not repeat a save that finished: it can count again. With an API key, or a
   CLI before 1.2.0, it ends with exit 1 and `the API sent no link to the files of task …`: save
   the file from `download_model` instead. When the file cannot be had, say which step that
   blocks; do not generate the model again to get around it.
4. **Then follow the CLI route** for that step: its reference, its cost estimate, its delivery.

## From the CLI back to the tools

`get_task`, `list_tasks`, `show_model` and `download_model` find a model the CLI made only when it
also appears in the Meshy web app: a Text to 3D or Image to 3D model made with a browser sign-in.
So does `meshy-dcc`, Meshy's tool for work inside a running 3D application. Any other CLI model
(Multi-Image to 3D, remesh, retexture, resize, convert, rig, animation), and every model made with
an API key, is not in their lists and answers `Task not found`. It is still there for the CLI: keep
working on it there, by its ID, or save its file and hand over the path. Never make a model again
because a tool cannot see it.

## When a tool refuses

Tell the user what the tool's text means, in their language. A refused create made no model and
spent nothing.

- Never suggest upgrading, name a plan, or give a purchase or pricing link of your own. When the
  tool's result itself gives a link to pass on, pass it on once, with its address unchanged.
  Otherwise say what is not available on their current plan and stop there.
- Give a price only when `get_balance` lists the exact price for this call, or the tool's
  description states it.
- When the connection is no longer authorized, ask the user to reconnect Meshy in the host's
  settings, then repeat the call. Do not switch to the CLI to get around a refusal.
- For a queue limit or a temporary failure, wait and try again, with a new `request_id` for a
  create.
