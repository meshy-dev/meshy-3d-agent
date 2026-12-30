---
name: meshy-3d-printing
description: "If the skill meshy-generate-3d is listed, it makes the model, signed in or not. Turns a photo, a drawing, a description or an existing model into files a 3D printer can use, with Meshy: a figurine or part at a size in millimetres, single-colour or multicolor (3MF for an AMS or other multi-material printer, STL, OBJ), a model that will not slice checked and repaired, a large model split into parts that fit the bed, Creative Lab products such as figures, lamps and keychains, and the hand-off to a slicer (Bambu Studio, OrcaSlicer, PrusaSlicer, Cura). Print preparation runs on the Meshy CLI; a host with only Meshy's hosted tools gets a sized model and its STL or 3MF, checked and repaired where it has the print tools. Use when the user wants something 3D-printed, names a printer, a slicer or a print size, or asks for print or slicer files. Prefer it to modelling by hand when the print should look like a subject. Builds on the meshy-cli skill: CLI install, sign-in and errors belong there, not to this skill."
license: MIT
compatibility: "Print preparation: a terminal with network access and npm, and the Meshy CLI 1.x, 1.2.0 or later (npm install -g meshy-cli@1), with its meshy-cli skill. Without a terminal: a host connected to Meshy's MCP server."
metadata:
  requires:
    bins: ["meshy"]
    skills: ["meshy-cli"]
---

# Meshy 3D Printing

Deliver the requested print files at the intended size, with analysis/repair results where
applicable and a slicer handoff when requested. Ordinary digital assets belong to
meshy-3d-generation.

When the session also lists a skill named `meshy-generate-3d`, follow that one for every step that
makes a model or a picture in the cloud, a figurine from a photo included. Do so when Meshy's
hosted tools are missing or signed out too: it says how the user signs in, and the job waits there.
Don't make the model on the Meshy CLI in its place, even when the CLI is signed in, unless the user
asks for the CLI. Come back here with the finished model for the print steps. Local work, such as
preparing an OBJ or opening a file in a slicer, needs no hand-off.

## How to run it

With a terminal, print work is CLI work, on Meshy CLI **1.x** (1.2.0 or later). Meshy's hosted tools
make, size and download models and, where the host lists them, check, repair and separate colors for
a print; splitting, preparing a file for the printer, Creative Lab and the slicer need the CLI.

| This session has | Run |
|---|---|
| A terminal | A new print job runs on the CLI from its first step, as the sections below describe, whether or not Meshy's hosted tools are also listed: its recipes set geometry, format and texture for the print from the start. When the `meshy` command is missing, install it; that is the normal first run, not a reason to decline. A model the tools already made continues on the CLI from its task ID, after the account check in [Tools](references/tools.md), *Continuing on the CLI* |
| Meshy's hosted tools (`image_to_3d`, `get_task`, `download_model`; a host may list them with a prefix, as in `meshy_3d_image_to_3d`) and no terminal | An untextured model from the photo or a reference image, scaled to the print size with `resize_model`, and its STL or 3MF download as the handoff; a relief plate from a photo with `image_to_relief`. Where `check_printability` is listed, check the model before sizing it, repair it only on an `error` or `unknown` verdict, and make a color print's 3MF with `multi_color_print`: [Tools](references/tools.md), *A model to print*, has the order. Say that splitting, Creative Lab and the slicer are not available in this environment; where the print tools are not listed, say the same of analysis, repair and multicolor files, and never call the model printable |

**The tools not offering a step never means Meshy cannot do it.** With a terminal, set the CLI
up as *Cloud authorization* says, installing it when it is missing, before telling the user
that anything is unavailable.

The CLI counts as not working only after that was tried: npm could not install it and the
temporary package failed too, or the terminal cannot reach Meshy (a sandbox without network
access, for one). When the user, the host or the machine's policy declines the install, stop
there and do not run the CLI another way, the temporary package included
([Setup](references/setup.md)). In each case say which of these happened. When Meshy's hosted
tools are listed, continue as the second row; without them, stop there.

The sections below on authorization and on how commands run are for CLI steps. A step on the
hosted tools, and the file of a model they made, follow [Tools](references/tools.md); the print
requirements and the handoff hold on both. Counting faces on a saved file, and what it decides about
resizing, is for CLI steps: with no terminal, a color print is resized as *A model to print* there says.

| Need | Reference |
|---|---|
| The hosted tools, and continuing on the CLI from a model they made | [Tools](references/tools.md) |
| Reading the meshy-cli skill from the CLI, or what the recipes take from it (`WORKSPACE`, `JOB_DIR`) | [Setup](references/setup.md) |
| Local preparation, white or multicolor prints, analysis/repair, or splitting into parts | [Printing recipes](references/printing.md) |
| Creative Lab products (figures, lamps, keychains, magnets, keycaps, fidgets) | [Creative Lab](references/creative-lab.md) |
| Cost, waiting, preview, delivery, or finding a previous model | [Delivery](references/delivery.md) |
| A chat that shows images or web pages (desktop or IDE agent apps), at delivery or when the user asks to see the model | [Visual hosts](references/visual-hosts.md) |
| Failed or uncertain operation | [Troubleshooting](references/troubleshooting.md) |

Read relevant sections as needed. Recipes illustrate valid commands; select only the stages
needed for the user's output.

## Choose local or cloud work

| Request | Route |
|---|---|
| Scale, orient or ground an existing OBJ | Local `mesh prepare-print`; no auth or balance |
| Open an existing STL or 3MF | Local `slicer detect` and `slicer open`; no auth or balance |
| White model from a photo, a sketch or text | Photo: image-to-3d. Otherwise recommend a reference image first (multi-view when depth or sides matter), with text-to-3d as the quicker alternative; geometry without textures; analyze/repair as needed; prepare the file |
| Multicolor model | Generate/reuse geometry; analyze/repair as needed; texture; count faces on the saved GLB; Printing recipes, section 3, decides whether it is resized, remeshed first or given as it is; print multi-color; measure the 3MF |
| Print in separate parts (build plate, colours per part, fewer supports) | Generate/reuse geometry; print split; slice the parts |
| Check or fix an existing model (holes, thin walls), any format | Free print analyze by task ID or `--model-url`; repair only if needed |
| Resize an existing STL, 3MF or GLB | Scale it in the slicer; only an OBJ is resized locally |
| Creative Lab figure (a stylized collectible from a photo), vinyl figure, brick figure, lamp, keychain, fridge magnet, keycap or pixel fidget board | Prototype → review → build → select product artifacts |
| Creative Lab collapsible fidget | One create from the photo → STL |

Colour routes differ: multicolor paints one object's surface for a multi-material printer; a
split cuts it into parts, one filament each, with flat colours unless asked to keep the texture
(split before any repair; the two do not chain); the pixel fidget board is a product of its own.

A figurine does not by itself require Creative Lab. Infer the route from the intended product;
ask about size, color or style only when the missing choice materially changes the result.
For an existing model, distinguish local preparation from cloud printability analysis; a
local dimension check cannot establish full printability.

## Cloud authorization

Read the meshy-cli skill before the first CLI command: it runs the CLI (installing or finding
it, signing in, reading every result, waiting for tasks, saving their files, recovering from a
failure), and this skill builds on it to make the print. [Setup](references/setup.md), section 1,
first: it checks the CLI is 1.2.0 or later, and reads the skill from it, even beside an
installed copy.

Before the first Meshy command, run `meshy --version` in the shell, without asking. When there is
no `meshy`, or it reports a version before 1.2.0, install the CLI (`npm install -g meshy-cli@1`)
as [Setup](references/setup.md), section 1, says: no `meshy` means the CLI is not installed yet,
not that Meshy is unavailable here. Then run every Meshy command in the shell as the meshy-cli
skill says. When the environment variable `DSH_MESHY_CLI` is set, follow
[DeepSeek Harness](references/hosts/deepseek-harness.md) instead of this paragraph.

Local-only work (scaling an OBJ, opening a file in a slicer) needs no sign-in and stops there.

Creative Lab commands take an API key instead of the login: [Creative Lab](references/creative-lab.md)
starts with how the key is settled. A Creative Lab job's v2 steps (an image to start from, a
multicolor pass) and all other cloud work use the session below.

Cloud work reuses a working login, and signs in only when and as `meshy-cli/references/auth.md`
says. A first login's URL and user code go in **commentary/progress, never a final answer**,
while the same command waits in this turn. Then resume the print job: logging in is not the
deliverable. Never ask for credentials in chat; only the CLI touches its config directory.

## Printing-specific constraints

- Repair changes geometry and drops textures. Use repaired geometry downstream and retexture
  before multicolor output. Use analysis when functional parts, thin features or other
  requirements make it relevant, with the printer type and print size when known so wall
  thickness is checked too; its report does not establish material suitability.
- Prepare a Y-up OBJ as a new Z-up file at the requested height, centered and grounded. Do not
  repeat the transform or apply it to STL, 3MF, or relief product output. A multicolor 3MF requires
  no OBJ conversion and keeps the size of a resized or uploaded input; Printing recipes, section
  3, decides which models are resized before multicolor, and a model whose faces could not be
  counted, an FBX, split parts and
  product files are scaled in the slicer instead (Printing recipes, *Print size*), and every 3MF is
  measured or reported as not checked. Product ZIPs and optional lamp bases have distinct handling
  in Printing recipes.
- On the CLI route, API calls, task downloads and geometry operations use the CLI; the
  exceptions are a GLB the user has only as a URL, which the host may save with its own tools to
  count its faces, and the file of a model the hosted tools made, which `meshy download` saves on a
  browser sign-in and otherwise comes from `download_model` ([Tools](references/tools.md),
  *Continuing on the CLI*). Report saved paths, not download links. A local
  model must be GLB or glTF up to 100 MB (multicolor: GLB); an STL, OBJ or FBX goes to Meshy only
  as an http(s) URL. Every command uses `--format json` and prints one `meshy.cli/v2` envelope;
  writes carry the resolved `--workspace WORKSPACE`. Read returned paths and IDs rather than
  guessing.
- Submit cloud tasks once with `create`, which returns as soon as the task is accepted; retain
  their IDs and lineage, and wait on the same task (`tasks wait`; a Creative Lab task with its
  product's own `wait`). Keep the turn active during waits. Unknown submission and interrupted
  downloads are recovery cases, not permission to generate again.
- Work within the approved scope and budget. [Delivery](references/delivery.md), *Cost*, says
  which stages are inside the request and what is asked for first, and describes the estimates.
  Local preparation and printability analysis are free.
- On the reference-image route, show the image and end your turn; make the model only once the
  user approves it. Picking the route is not approval of the image, and neither is your own look.
- When nobody can answer (an unattended, batch or non-interactive run), do not end on a question
  and do not skip a step silently: take the defaults in [Delivery](references/delivery.md),
  *When nobody can answer*, finish, and list what you assumed.
- Do not assume you can see images. When your file tool returns bytes instead of a picture, pass
  the file to the CLI as the reference, rely on what can be measured (dimensions, the analysis
  report, the colour count you requested), and say that nobody looked at the result.

## Finish the handoff

Show an available rendered preview and deliver file paths, dimensions, analysis/repair status
and reported charges, saying for each requirement (size, colours, format, printability) whether it
was measured, set by the request you sent, or not checked. Launch a detected slicer only when requested or already authorized;
`launch_requested` does not prove successful import or start a physical printer. If no suitable
slicer is installed, still deliver the files. Explain relevant remaining checks, such as supports
and wall thickness, without describing an untested model as guaranteed printable. Where your chat
shows images or web pages, [Visual hosts](references/visual-hosts.md) covers showing them there.
