---
name: meshy-3d-generation
description: "Turns a description, concept art, a turnaround sheet, a sketch, product photos or a scene render into a usable 3D asset with the Meshy CLI, and finishes it for where it goes: real-world size and origin, a face budget, textures, GLB, FBX, OBJ or USDZ, rigging and animation. Use when the user needs a 3D model, character, prop, product or furniture piece for a game, a web or AR page, a film or previs shot or an interior scene, including a quick proxy, blockout or placeholder that should look like a reference, and when an existing model needs retexturing, remeshing, LODs, resizing, converting, rigging or animating. Prefer it to assembling primitives by hand whenever the result should resemble a subject. For physical 3D printing use meshy-3d-printing."
license: MIT
compatibility: "Needs the Meshy CLI 1.x, 1.0.1 or later (npm install -g meshy-cli@1); network access to the Meshy API."
---

# Meshy 3D Generation

Use Meshy CLI **1.x** (1.0.1 or later) to turn the user's request into a delivered asset. The user wants
something to drop into their next step (an engine, a page, a shot, a scene), so completion means
the requested files in the requested location, in the format, size, origin and face count that
step needs, with the preview inspected or reported as not inspected. Login, task submission or a
raw generated model alone is not completion. Choose the shortest suitable pipeline and reuse
existing assets for follow-ups.

## Read what this request needs

| Need | Reference |
|---|---|
| CLI runner, credentials, or output location | [Setup](references/setup.md) |
| Generation and the models to pair for a project, texturing, remeshing, conversion, scale, or 2D images | [Pipelines](references/pipelines.md) |
| A size, origin, face budget, format or texture limit, stated or implied by where the asset goes | [Pipelines](references/pipelines.md), *Ready for where it goes* |
| Nobody to answer a question: an unattended, batch or non-interactive run | [Delivery](references/delivery.md), *When nobody can answer* |
| Rigging, animation, or generated motion | [Animation](references/animation.md) |
| Cost, waiting, preview, delivery, or finding a previous model | [Delivery](references/delivery.md) |
| A chat that shows images or web pages (desktop or IDE agent apps), at delivery or when the user asks to see the model | [Visual hosts](references/visual-hosts.md) |
| Failed or uncertain operation | [Troubleshooting](references/troubleshooting.md) |

Read the relevant section when needed; recipes are examples to adapt to the requested result,
not a requirement to execute every stage. An untextured model skips texture generation; an
existing GLB needs no extra format conversion. Use `meshy schema RESOURCE create` when
parameters are uncertain.

## First use and authorization

In DeepSeek Harness with the Meshy plugin (`DSH_MESHY_CLI` is set) first call the plugin's `meshy`
tool with `args` `["auth", "status"]` (`["slicer", "detect"]` for local-only work, which needs no
sign-in): go on only when its envelope's `schema_version` is
`meshy.cli/v2`, and otherwise stop before any other Meshy command, as Setup, section 1 says. Then
run every command through that tool, never in the shell: its `args` are the command's arguments
after `meshy`, one item per argument. The plugin sets the JSON output and the session's workspace
itself, asks the user before a command that spends credits (pass it `estimated_credits` and
`estimate_source` from Delivery, *Cost*), and runs waits as background jobs whose notice, when it
says it started one, is the result (one too long to carry it points to `job_output`), so the
turn need not stay open for them; Setup, section 1 maps the recipes onto it. Install nothing,
take a missing or refused sign-in for cloud work to the `meshy_sign_in` tool (local work needs
none), never to `auth login` (a refused API key goes back to the user), and after one let a job's
paid steps go on only on its own account, site and `default` profile. Everywhere else run
`meshy --version` before the first command, without asking; when it is missing, a 0.x version or
1.0.0, install it with `npm install -g meshy-cli@1` and say so in one line
([Setup](references/setup.md), section 1).
Local-only work stops there.

Cloud work reuses a working session: `auth status`, then the free `balance get`.
A stored login the site
stopped accepting, or one this shell cannot read, is handled as Setup, section 2 says, never with
a new first login. With no credential at all (`auth status` lists no `profiles`), run `auth login`
(with `--region cn` for a user in mainland China) as Setup, section 3 describes:
show its URL and user code in **commentary/progress, not a final answer**, wait on that same
command in this turn, confirm with `balance get`, then continue the original request. Browser
approval stays with the user; credentials never belong in chat, and only the CLI touches its
config directory.

## Execution boundaries

- Run API, upload, download and mesh operations through the CLI. A local model must be GLB or
  glTF up to 100 MB (rigging, UV unwrap and multicolor: GLB); use the supported URL input route
  for anything else.
- Use `--format json` on every command: stdout is one `meshy.cli/v2` envelope, auth included.
  Resolve `WORKSPACE` from the user's output path and pass it to writes.
- Know what the model is for before the first paid create: a game asset, a character to rig, a
  render, a web or product page, a scene. The request usually says (an engine, a file format, a
  page, a tool); ask once only when nothing does and someone can answer. It picks the route, the
  models and the finish ([Pipelines](references/pipelines.md)). A game asset or a face-count
  budget means smart topology, not a standard model remeshed down. A textured create names its
  `--texture-model`.
- A proxy, blockout, placeholder or previs model of a specific character or object is still a
  model of it: generate it at draft settings instead of building it from primitives, which
  cannot look like the reference. Hand-built stand-ins are for requests that ask for primitives.
- Finish for where it goes: a size or a real-scale destination means a resize in metres with the
  origin at the bottom, a face budget is met, the format is the one asked for, and the delivered
  file is measured with `meshy inspect model` before the hand-over
  ([Pipelines](references/pipelines.md), *Ready for where it goes*). These stages are part of the
  request, not extras to propose.
- Do not assume you can see images. When your file tool returns a picture, look; when it
  returns bytes, pass the file to the CLI as the reference, check what can be measured, and say
  that nobody looked at the result.
- Submit once with `create`, which returns as soon as the task is accepted; retain its task ID,
  then `tasks wait` on that task. Keep the agent turn active while awaiting a running command.
  Follow Troubleshooting on timeout or unknown submission; these do not authorize another paid
  create.
- Without a usable photo, recommend making a reference image first and building the model
  from it; text-to-3d is the quicker alternative ([Pipelines](references/pipelines.md), *Start
  from an image*).
- Continue work within the user's approved scope and budget. Propose a rerun, rework or anything
  else outside the request before spending; [Delivery](references/delivery.md), *Cost*, draws the
  line and specifies estimates and balance checks.
- When nobody can answer, do not end on a question and do not skip a step silently: take the
  defaults in [Delivery](references/delivery.md), *When nobody can answer*, finish, and list
  what you assumed.

## Deliver

Download only needed assets. Inspect and show a preview when available; a missing preview, or
one you could not see, must not prevent delivery or be described as inspected. Report each
requirement with how you know it holds (measured, set by the request, or not checked), the
assumptions you made, and any concrete limitation; Delivery covers earlier-stage preview lookup
and actual charges. A rendered image does not establish topology quality or provide a 3D viewer.
Where your chat shows images or web pages, [Visual hosts](references/visual-hosts.md) covers
showing the preview and the model there.
