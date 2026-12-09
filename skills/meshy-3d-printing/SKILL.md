---
name: meshy-3d-printing
description: "Generates and prepares models for physical 3D printing with the Meshy CLI: white and multicolor prints (3MF, STL, OBJ), printability analysis and repair, splitting into parts, Creative Lab products such as figures, lamps and keychains, sizing, and slicer handoff (Bambu Studio, OrcaSlicer, PrusaSlicer, Cura). Use when the user wants something 3D-printed or asks for print or slicer files."
license: MIT
compatibility: "Needs the Meshy CLI 1.x, 1.0.0-beta.0 or later (npm install -g meshy-cli@1.0.0-beta.0); network access to the Meshy API."
---

# Meshy 3D Printing

Use Meshy CLI **1.x** (1.0.0-beta.0 or later) to deliver the requested print files at the intended size, with
analysis/repair results where applicable and a slicer handoff when requested. This skill is
self-contained. Ordinary digital assets belong to meshy-3d-generation.

| Need | Reference |
|---|---|
| CLI runner, credentials, or output location | [Setup](references/setup.md) |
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
| Multicolor model | Generate/reuse geometry; analyze/repair as needed; texture; print multi-color |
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

In DeepSeek Harness with the Meshy plugin (`DSH_MESHY_CLI` is set) run every command as
`"$DSH_MESHY_NODE" "$DSH_MESHY_CLI" …`, never a `meshy` on PATH, install nothing, and sign in with
the `meshy_sign_in` tool. Everywhere else run `meshy --version` before the first command, without
asking; when it is missing or a 0.x version, install it with `npm install -g meshy-cli@1.0.0-beta.0`
and say so in one line ([Setup](references/setup.md), section 1). Local-only work stops there.

Creative Lab commands take an API key instead of the login: [Creative Lab](references/creative-lab.md)
starts with how the key is settled. A Creative Lab job's v2 steps (an image to start from, a
multicolor pass) and all other cloud work use the session below.

Cloud work reuses a working session: `auth status`, then the free `balance get`. A stored login
the site stopped accepting is handled as Setup, section 2 says, never with a new first login.
With no credential at all, run `auth login` (with `--region cn` for a user in mainland China) as
Setup, section 3 describes: show its URL and user code in **commentary/progress, never a final answer**, wait on
that same command in this turn, confirm with `balance get`, then resume the print job. Never ask for credentials in chat; only the CLI
touches its config directory.

## Printing-specific constraints

- Repair changes geometry and drops textures. Use repaired geometry downstream and retexture
  before multicolor output. Use analysis when functional parts, thin features or other
  requirements make it relevant, with the printer type and print size when known so wall
  thickness is checked too; its report does not establish material suitability.
- Prepare a Y-up OBJ as a new Z-up file at the requested height, centered and grounded. Do not
  repeat the transform or apply it to STL, 3MF, or relief product output. A multicolor 3MF
  requires no OBJ conversion; cloud print files are scaled in the slicer (Printing recipes, *Print size*). Product ZIPs and optional lamp bases have distinct handling in
  Printing recipes.
- API, downloads and geometry operations use the CLI. A local model must be GLB or glTF up to
  100 MB (multicolor: GLB); an STL, OBJ or FBX goes to Meshy only as an http(s) URL.
  Every command uses `--format json` and prints one `meshy.cli/v2` envelope; writes carry the
  resolved `--workspace WORKSPACE`. Read returned paths and IDs rather than guessing.
- Submit cloud tasks once with `create`, which returns as soon as the task is accepted; retain
  their IDs and lineage, and wait on the same task (`tasks wait`; a Creative Lab task with its
  product's own `wait`). Keep the turn active during waits. Unknown submission and interrupted
  downloads are recovery cases, not permission to generate again.
- Work within the approved scope and budget; propose additional paid stages before spending.
  Delivery describes applicable estimates. Local preparation and printability analysis are free.
- On the reference-image route, show the image and end your turn; make the model only once the
  user approves it. Picking the route is not approval of the image, and neither is your own look.

## Finish the handoff

Show an available rendered preview and deliver file paths, dimensions, analysis/repair status
and reported charges. Launch a detected slicer only when requested or already authorized;
`launch_requested` does not prove successful import or start a physical printer. If no suitable
slicer is installed, still deliver the files. Explain relevant remaining checks, such as supports
and wall thickness, without describing an untested model as guaranteed printable. Where your chat
shows images or web pages, [Visual hosts](references/visual-hosts.md) covers showing them there.
