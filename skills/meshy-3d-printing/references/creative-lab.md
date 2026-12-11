# Creative Lab products

Product-specific print pipelines. Placeholders, state, local preparation and slicer handoff are as
in [printing](printing.md); the runner and paths in the meshy-cli skill ([setup](setup.md)); cost and hand-over in
[delivery](delivery.md).

Choose this route only when the user asks for the styled product itself: a figure, a big-head
vinyl figure, a brick minifigure, a lamp, a keychain, a fridge magnet, a keycap, a pixel-bead
fidget board or a collapsible fidget. An ordinary printable model of a person, animal or
character is a white or multicolor print in [printing](printing.md), not this.

## Credentials: an API key

The Creative Lab API takes an API key, not the browser sign-in: a login's token reaches only the
v2 API. A Creative Lab command run on a login is refused with `error.recovery.action:
"use_api_key"` (HTTP 403; exit 1 on CLI 1.0), and a create refused that way made no task and
spent nothing. Only that action means "use a key": a create that ends `submission_unknown` is
reconciled as below, never sent again with a key.

Settle the job's Creative Lab flags once, before the first Creative Lab command, from the
credential the job's other commands use (`auth status` run with the job's own flags):

- **An API key** (`kind: "api_key"`: an environment key, the job's `--api-key-file`, or a key
  stored in the job's `--profile`): the Creative Lab flags are the job's own credential flags,
  unchanged. Keep its `--profile`: without it a command takes the active profile's credential,
  possibly another account's on the other site.
- **A login** (`kind: "oauth"`, or a host app's credential): ask the user to save their own API
  key, from the account the products should be charged to and on the same site, privately in a
  file of their choice as the one line `MESHY_API_KEY=msy_...`, never in the chat. Keys are made
  under API in the account settings of the site they signed in to
  (<https://www.meshy.ai/settings/api> on the global site). The Creative Lab flags are then
  `--api-key-file KEY_FILE`, that file's path, in place of the job's `--profile`, which the CLI
  refuses next to it, and the job's own site: `--base-url-v2 BASE`, BASE the `result.base_url`
  of the `auth status` above, run with the job's own flags. The file carries no site, and a
  command without `--profile` or that base would go to the active profile's site. In DeepSeek
  Harness the plugin's `meshy` tool refuses a key file and a base
  (`meshy-cli/references/setup.md`, section 2),
  so on a login Creative Lab runs there only under an API-key profile the user already stored and
  names: when `auth status --profile NAME` reports `kind: "api_key"` and the job's own site
  (`result.base_url`), the Creative Lab flags are `--profile NAME`. Without such a profile, tell
  the user Creative Lab is not available there, without asking for a key or suggesting they store
  one, and create nothing.
- Do not open, print or copy the file, and do not store the key with `meshy auth login
  --with-key`: that makes it the active profile for every later command, v2 included, which is
  the user's choice to make.

Every command on this page, the key check below and any recovery take these same Creative Lab
flags. Check the key for free before the first paid create: the first line for a two-stage
product, the second for the collapsible fidget. Exit 0 means Creative Lab accepts the key on this
site. On any other exit create nothing yet: a refused key (exit 3, or `use_api_key`) goes back to
the user, never to a login; other failures follow [troubleshooting](troubleshooting.md).

```bash
meshy creative-lab PRODUCT prototype list --page-size 1 --format json
meshy creative-lab fidget-collapsible list --page-size 1 --format json
```

## Prototype, review, build

Each product requires a photo-driven prototype, then a build of that **same product**. A
text-only request first needs a generated or selected image using the CLI image commands, adding
its own cost; do not pass text to a lamp prototype. Only successful prototypes created through
the API by the same account are accepted as build inputs; web-app prototypes are not
interchangeable.

Substitute PRODUCT in the commands below with
exactly `figure`, `vinyl-figure`, `brick-figure`, `lamp`, `keychain`, `fridge-magnet` or `keycap`.
`fidget-pixel` uses the same wait and file commands; only its prototype create below
adds `--type`. Creative Lab tasks are read through their own product commands: `tasks get`,
`tasks wait`, `download` and `tasks delete` answer not found for them.

```bash
meshy creative-lab PRODUCT prototype create --image-url INPUT_IMAGE --name "print product" --format json
meshy creative-lab PRODUCT prototype wait PROTOTYPE_ID --timeout 600 --format json
meshy creative-lab PRODUCT prototype download PROTOTYPE_ID --list --format json
```

A keychain can carry a name: add `--name-text "TEXT"` (up to 10 characters, CJK included) to
its prototype. It prints as a flat coloured detail on the face, not raised or cut text; the build
inherits it, while `--name` only labels the task. The fidget board's
prototype needs the subject type, `person` (a chibi sprite) or `other` (a bead-art icon):

```bash
meshy creative-lab fidget-pixel prototype create --image-url INPUT_IMAGE --type person --name "print product" --format json
```

Review the returned concept image (lamp also supplies a lampshade GLB). Take the image's actual
key from the list when saving a preview; do not guess a key. Continue to the intended
build if already authorized; ask only for a needed design choice or new cost outside the agreed
scope. Each create below is an **alternative**, not builds to run in sequence:

```bash
meshy creative-lab figure build create --input-task-id PROTOTYPE_ID --format json
meshy creative-lab lamp build create --input-task-id PROTOTYPE_ID --model-format stl --options '{"diameter_mm":180,"light_source_preset":"none"}' --format json
meshy creative-lab keychain build create --input-task-id PROTOTYPE_ID --model-format obj --options '{"size_mm":50}' --format json
meshy creative-lab fridge-magnet build create --input-task-id PROTOTYPE_ID --model-format obj --options '{"size_mm":60}' --format json
meshy creative-lab keycap build create --input-task-id PROTOTYPE_ID --candidate-id CANDIDATE_ID --format json
meshy creative-lab fidget-pixel build create --input-task-id PROTOTYPE_ID --format json
```

Figure, vinyl figure and brick figure have **no** build `--options` or `--model-format`; build the
latter two exactly like the figure, with their own product name. The keycap build needs
CANDIDATE_ID from the finished prototype's `candidate_ids` (it holds one entry); its `--options`
take `head_size_mm` and `vertical_offset_mm`. The fidget board builds one 3MF. The default
32 × 8 mm board is about 26.5 cm per side: set `grid_size` and `piece_size_mm` from the size the
user wants. Lamp `--image-subject
character|landscape` belongs on prototype create. With the default preset (`bambu_mh001_60mm`) the STL build
returns `lamp_stl`, the open-bottom shade with its base plate, and `base_stl`, the separate
fixture mount; `none` gives one sealed shade and no `base_stl`. Use the user's actual dimensions
and fixture. `--model-format zip --include-result-json` is the lamp bundle alternative; result JSON
cannot be requested with STL. Keychain and fridge-magnet accept GLB/OBJ/ZIP. Build help lists only
`--options <json>`; the fields are:

| Product | `--options` fields (default; range) |
|---|---|
| keychain, fridge-magnet | `size_mm` (keychain 40, magnet 60), `badge_shape` (`circle`, `rounded-rect`, `hexagon`, `shield`, `star`), `relief_height_mm`, `base_thickness_mm` (0–20), `remove_background` (true follows the subject's outline, false uses `badge_shape`) |
| fidget-pixel | `shape` `square`/`hex`, `grid_size` 16/32 (32), `piece_size_mm` 6/8/10 (8; hex 6 or 8), `color_count` 1–8 (8), `piece_height_mm` 10–80 (15) |
| lamp | `diameter_mm` 50–400 (150), `thickness_mm` up to 10 (1), `cut_amount_percent` 1–100, `light_source_preset` |

Each product's page at `https://docs.meshy.ai/en/api/creative-lab-PRODUCT` has the rest.

The collapsible fidget has a single stage, straight from the photo, with no prototype to review:

```bash
meshy creative-lab fidget-collapsible create --image-url INPUT_IMAGE --format json
meshy creative-lab fidget-collapsible wait BUILD_ID --timeout 600 --format json
```

List and save its files with `meshy creative-lab fidget-collapsible download BUILD_ID` as below. For
every two-stage product, read BUILD_ID from the chosen create, note PROTOTYPE_ID as its parent,
wait:

```bash
meshy creative-lab PRODUCT build wait BUILD_ID --timeout 600 --format json
meshy creative-lab PRODUCT build download BUILD_ID --list --format json
```

Choose the actual delivered file from that list (`result.files`), by its key, not a guessed
filename:

| Product / requested output | File to pick in the list | Delivered form |
|---|---|---|
| Figure | the OBJ (with its MTL/texture dependencies) or the GLB | OBJ with MTL/texture dependencies, or GLB |
| Lamp STL | `model_urls.lamp_stl` | `lamp.stl` |
| Lamp fixture mount | `model_urls.base_stl`, **only if listed** | `base.stl` |
| Lamp ZIP | `model_urls.bundle_zip` | `bundle.zip` |
| Keychain / fridge-magnet GLB | the GLB | GLB |
| Keychain / fridge-magnet OBJ | `model_urls.obj`, an archive | **model.obj.zip**, containing OBJ/MTL/texture |
| Keychain / fridge-magnet ZIP | `model_urls.bundle_zip` | ZIP bundle |
| Vinyl / brick figure | as Figure | as Figure |
| Keycap GLB | the GLB | GLB, real-world millimetres |
| Keycap OBJ | `model_urls.obj_zip` | **model.obj.zip**, with OBJ/MTL/texture |
| Fidget board | the 3MF | one 3MF, one object per piece |
| Collapsible fidget | the STL | STL; a preview GLB when listed |

A concrete lamp-shade download (only for the STL build), with LAMP_STL_KEY the key the list shows
(`model_urls.lamp_stl`):

```bash
meshy creative-lab lamp build download BUILD_ID --asset LAMP_STL_KEY -o "JOB_DIR/lamp" --workspace "WORKSPACE" --format json
```

For another listed file, adapt the product, stage, key and stage-specific output directory.
Repeat `--asset` to select multiple actual parts; without `--asset`, `download` (and `get … -o`)
saves the default files the list marks. The CLI does not extract archives; do not label
a downloaded ZIP as print-ready OBJ. Check the product's actual units
and orientation in the slicer; the generic Y-up rotation is not a blanket requirement for product
STL/3MF/relief bundles. A figure OBJ that is Y-up can use the local preparation recipe.

For multicolor figure/keychain/magnet, obtain the **textured build GLB** (request GLB for relief
builds when that is the intended route), then follow the multicolor section of
[printing](printing.md) with that GLB's `--model-url` as the input: its face count decides whether
it is resized, remeshed first, or given to `print multi-color create` as it is. Never feed an OBJ ZIP or lamp STL into the GLB/FBX
multicolor input. A second build is a separate paid operation, so choose the intended output up
front.

## Previews, earlier tasks and unknown submissions

Creative Lab tasks are reached only through their product's own commands, with the job's
Creative Lab flags: the generic `meshy download`, `tasks get`, `tasks list` and `tasks delete`
answer not found for them. The shared [delivery](delivery.md) and
[troubleshooting](troubleshooting.md) send Creative Lab tasks here.

**Preview.** List the task's files and save an image the list shows: a prototype's concept image
(`image_urls.0`, for example), or a build's thumbnail when it lists one. A build that lists no
image (a lamp STL build lists only its model files) is previewed through its prototype, the
PROTOTYPE_ID you noted as its parent, with the same product's `prototype download`. The
collapsible fidget has no prototype: when its build lists no image, say the model was not
visually checked.

```bash
meshy creative-lab PRODUCT STAGE download TASK_ID --list --format json
meshy creative-lab PRODUCT STAGE download TASK_ID --asset IMAGE_KEY -o "JOB_DIR/preview-TASK_ID.png" --workspace "WORKSPACE" --format json
```

Open and judge the PNG as [delivery](delivery.md) describes. A concept image shows the design the
build followed, not the build's geometry: say which one you looked at.

**An earlier task.** Take its ID from this conversation or a delivery sidecar first; otherwise
look in the stage's own list (below), newest first. `get`, `wait` and `download` on that ID use
the same product and stage.

**A create with an unknown outcome** (exit 10, `submission_unknown`): look in the stage's own
list, the one `error.recovery.command` names, run with the create's Creative Lab flags. STAGE is
`prototype` or `build`; the collapsible fidget has none (`meshy creative-lab fidget-collapsible
list`).

```bash
meshy creative-lab PRODUCT STAGE list --page-size 50 --format json
```

The list is a plain array, newest first, with no `has_more`: request the next `--page-num` while
a page is full and its oldest task is still newer than the operation's `started_at` (from
`meshy operations show OPERATION_ID`). Its entries carry no `input`: a task created after
`started_at`, with the create's `--name` as its `name` when the create passed one, is a lead and
nothing more. Bind it with `meshy operations resolve OPERATION_ID --task-id TASK_ID` only on
evidence beyond the list (the user confirms it is this request, or this create's task ID was
kept elsewhere); until then keep the record unknown and show the user the candidates. An empty
list, or one that cannot be read, proves nothing: tell the user the request may already have
been accepted and charged, and release the ID with `--not-created` only when the user, told
that, chooses to submit again.
