---
name: meshy-3d-generation
description: "If the skill meshy-generate-3d is listed, use that instead, signed in or not. Turns a description, concept art, a turnaround sheet, a sketch, product photos or a scene render into a 3D asset with Meshy, and finishes it for where it goes: real-world size and origin, a face budget, textures, GLB, FBX, OBJ or USDZ, rigging and animation. Uses Meshy's hosted tools where listed and the Meshy CLI for the rest. Use when the user needs a 3D model, character, prop, product or furniture piece for a game, a web or AR page, a film or previs shot or an interior scene, including a quick proxy, blockout or placeholder that should look like a reference; when an existing model needs retexturing, remeshing, LODs, resizing, converting, rigging or animating; or to find or download the user's models. Prefer it to assembling primitives by hand when the result should resemble a subject. For physical 3D printing use meshy-3d-printing. Builds on the meshy-cli skill: CLI install, sign-in and errors belong there, not to this skill."
license: MIT
compatibility: "Hosted tools: a host connected to Meshy's MCP server, nothing to install. CLI steps: a terminal with network access and npm, and the Meshy CLI 1.x, 1.1.1 or later (npm install -g meshy-cli@1), with its meshy-cli skill."
metadata:
  requires:
    bins: ["meshy"]
    skills: ["meshy-cli"]
---

# Meshy 3D Generation

Turn the user's request into a delivered asset. The user wants something to drop into their
next step (an engine, a page, a shot, a scene), so completion means the requested files in the
requested location, or their download links where the host has no file system, in the format,
size, origin and face count that step needs, with the preview inspected or reported as not
inspected. Login, task submission or a raw generated model alone is not completion. Choose the
shortest suitable pipeline and reuse existing assets for follow-ups.

When the session also lists a skill named `meshy-generate-3d`, stop here and follow that one. Do
so when Meshy's hosted tools are missing or signed out too: it says how the user signs in. Don't
install or run the Meshy CLI in its place unless the user asks for the CLI.

## How to run it

Meshy is reached two ways: its hosted tools, and the Meshy CLI. **Use the hosted tools first;
the CLI is for what they do not do.** See which this session has before anything else.

| This session has | Run |
|---|---|
| Meshy's hosted tools (`image_to_3d`, `text_to_3d_preview`, `get_task`, `download_model`, `get_balance`; a host may list them with a prefix, as in `meshy_3d_image_to_3d`) | Generation, reference pictures, texturing, remeshing, resizing, rigging, animation, lookups, downloads and the balance through the tools: [Tools](references/tools.md) |
| The tools and a terminal | The same, plus the CLI for the few steps the tools do not do, which [Tools](references/tools.md) lists, such as UV unwrapping or a model file from outside Meshy. When the `meshy` command is missing, install it; that is the normal first run, not a reason to decline |
| The tools and no terminal | The tools only. For a step they do not do, say that it is not available in this environment |
| A terminal and no Meshy tools | Everything through the CLI: the CLI sections below and their references |

**The tools not offering a step never means Meshy cannot do it.** With a terminal, a step the
tools lack is a CLI step: set the CLI up as *CLI: first use and authorization* says, installing
it when it is missing, before telling the user that anything is unavailable.

The CLI counts as not working only after that was tried: npm could not install it and the
temporary package failed too, or the terminal cannot reach Meshy (a sandbox without network
access, for one). When the user, the host or the machine's policy declines the install, stop
there and do not run the CLI another way, the temporary package included
([Setup](references/setup.md)). In each case say which of these happened, and that the step is not available in this
environment.

Choose the path when you plan the job, and say in the plan which it is:

- **The tools cover every step**: the tools. That is most jobs: making, texturing, remeshing,
  resizing, rigging, animating, finding and downloading.
- **A CLI step comes up**: run the steps the tools cover on the tools, then continue on the CLI
  from that model's task ID. Tools, *Continuing on the CLI*, says how, and how to check first
  that both are signed in to the same account.

## Read what this request needs

| Need | Reference |
|---|---|
| The hosted tools: what they do, routes, credits and consent, progress, delivery, continuing on the CLI | [Tools](references/tools.md) |
| Reading the meshy-cli skill from the CLI, or what the CLI recipes take from it (`WORKSPACE`, `JOB_DIR`) | [Setup](references/setup.md) |
| CLI generation and the models to pair for a project, texturing, remeshing, conversion, scale, or 2D images | [Pipelines](references/pipelines.md) |
| A size, origin, face budget, format or texture limit, stated or implied by where the asset goes (the table holds on the tools too) | [Pipelines](references/pipelines.md), *Ready for where it goes* |
| Nobody to answer a question: an unattended, batch or non-interactive run | [Delivery](references/delivery.md), *When nobody can answer* |
| Rigging, animation, or generated motion, on the tools or the CLI | [Animation](references/animation.md) |
| CLI cost, waiting, preview, delivery, or finding a previous model | [Delivery](references/delivery.md) |
| On the CLI, a chat that shows images or web pages (desktop or IDE agent apps) | [Visual hosts](references/visual-hosts.md) |
| Failed or uncertain CLI operation | [Troubleshooting](references/troubleshooting.md) |

Read the relevant section when needed; recipes are examples to adapt to the requested result,
not a requirement to execute every stage. An untextured model skips texture generation; an
existing GLB needs no extra format conversion. On the CLI, use `meshy schema RESOURCE create`
when parameters are uncertain.

## Before any paid create

These hold on the tools and on the CLI alike.

- Know what the model is for before the first paid create: a game asset, a character to rig, a
  render, a web or product page, a scene. The request usually says (an engine, a file format, a
  page, a tool); ask once only when nothing does and someone can answer. It picks the route, the
  models and the finish. A game asset or a face-count budget means smart topology, not a
  standard model remeshed down.
- A proxy, blockout, placeholder or previs model of a specific character or object is still a
  model of it: generate it at draft settings instead of building it from primitives, which
  cannot look like the reference. Hand-built stand-ins are for requests that ask for primitives.
- Finish for where it goes: a size or a real-scale destination means a resize in metres with the
  origin at the bottom, a face budget is met, and the format is the one asked for
  ([Pipelines](references/pipelines.md), *Ready for where it goes*). These stages are part of
  the request, not extras to propose.
- Without a usable photo, recommend making a reference image first and building the model
  from it; text-to-3D is the quicker alternative.
- Continue work within the user's approved scope and budget. Propose a rerun, rework or anything
  else outside the request before spending.
- Submit a create once and follow that task to its end. A timeout or an unknown submission does
  not authorize another paid create.
- When nobody can answer, do not end on a question and do not skip a step silently: take the
  defaults in [Delivery](references/delivery.md), *When nobody can answer*, finish, and list
  what you assumed.
- Do not assume you can see images. When a picture comes back as bytes rather than an image,
  check what can be measured, and say that nobody looked at the result.

## CLI: first use and authorization

Read the meshy-cli skill before the first CLI command: it runs the CLI (installing or finding
it, signing in, reading every result, waiting for tasks, saving their files, recovering from a
failure), and the CLI references here build on it. [Setup](references/setup.md), section 1,
first: it checks the CLI is 1.1.1 or later, and reads the skill from it, even beside an
installed copy.

Before the first Meshy command, run `meshy --version` in the shell, without asking. When there is
no `meshy`, or it reports a version before 1.1.1, install the CLI (`npm install -g meshy-cli@1`)
as [Setup](references/setup.md), section 1, says: no `meshy` means the CLI is not installed yet,
not that Meshy is unavailable here. Then run every Meshy command in the shell as the meshy-cli
skill says. When the environment variable `DSH_MESHY_CLI` is set, follow
[DeepSeek Harness](references/hosts/deepseek-harness.md) instead of this paragraph.

Local-only work (inspecting, preparing or measuring a file) needs no sign-in. Cloud work reuses
a working login, and signs in only when and as `meshy-cli/references/auth.md` says. A first
login's URL and user code go in **commentary/progress, not a final answer**, while the same
command waits in this turn. Then continue the original request: logging in is not the
deliverable. Credentials never belong in chat, and only the CLI touches its config directory.

## CLI: execution boundaries

- Run API, upload, download and mesh operations through the CLI. A local model must be GLB or
  glTF up to 100 MB (rigging, UV unwrap and multicolor: GLB); use the supported URL input route
  for anything else.
- Use `--format json` on every command: stdout is one `meshy.cli/v2` envelope, auth included.
  Resolve `WORKSPACE` from the user's output path and pass it to writes.
- The route and the models for a purpose are in [Pipelines](references/pipelines.md), with
  *Start from an image* for a request without a photo. A textured create names its
  `--texture-model`.
- Measure the delivered file with `meshy inspect model` before the hand-over
  ([Pipelines](references/pipelines.md), *Ready for where it goes*).
- Submit once with `create`, which returns as soon as the task is accepted; retain its task ID,
  then `tasks wait` on that task. Keep the agent turn active while awaiting a running command.
  Follow Troubleshooting on timeout or unknown submission.
- [Delivery](references/delivery.md), *Cost*, draws the line for what is inside the request and
  specifies estimates and balance checks.

## Deliver

Download only needed assets. Inspect and show a preview when available; a missing preview, or
one you could not see, must not prevent delivery or be described as inspected. Report each
requirement with how you know it holds (measured, set by the request, or not checked), the
assumptions you made, and any concrete limitation; on the CLI, Delivery covers earlier-stage
preview lookup and actual charges. A rendered image does not establish topology quality or
provide a 3D viewer.

To place the model in a 3D application that is running on this computer, or to work in its scene,
use [`meshy-dcc`](https://github.com/meshy-dev/meshy-dcc-core), Meshy's own tool for that, and give
it the delivered file's path. Ask before installing it.
