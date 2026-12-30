# Rigging and animation

For a character that has to move. Placeholders, the create/wait lifecycle and `-o` delivery are as
in [pipelines](pipelines.md); cost, previews and hand-over are in [delivery](delivery.md).

**On the hosted tools** the choices and limits on this page hold too: what can be rigged, the
height, fingers, the order of motion sources, and which actions fit which rig. The parameters are
the flags' names with underscores (`height_meters`, `animation_type`, `include_fingers`,
`action_ids`, `motion_task_id`), and [tools](tools.md), *A character that moves*, says what differs.
CLI only: the `meshy` commands and downloads themselves, a character file as `--model-url`, a video
file from this computer, `--post-process`, and a generated motion delivered as a clip of its own.

## Rigging

Rig a **textured character** with clear limbs, a humanoid (preferably in an A/T pose) or a
four-legged animal standing on all four legs, at most 380,000 triangles (a quad counts as 2); a
denser model needs a remesh to 300,000 or fewer (150,000 with quad topology) first. Use a textured
text-to-3d, image-to-3d or retexture task, not an untextured mesh. Verify geometry and texture
suitability from the task and its preview; a face check alone cannot establish them. When you
cannot see the preview, or it leaves you in doubt, ask Meshy with a rigging check (below); without
either, rely on how the model was made (a textured create with `--pose-mode a-pose`, or for an
animal a prompt or picture of it standing on all four legs) and say the pose was not looked at.

```bash
meshy download TEXTURED_ID --asset model_urls.glb -o "JOB_DIR/textured-TEXTURED_ID.glb" --workspace "WORKSPACE" --format json
meshy inspect faces --model "JOB_DIR/textured-TEXTURED_ID.glb" --max-faces 380000 --format json
meshy rigging create --input-task-id TEXTURED_ID --height-meters 1.7 --format json
```

The download is only for the face count. It costs no credits, though the plan may count it or refuse
it, as [troubleshooting](troubleshooting.md) says. A refused download leaves the count unknown: do
not start the rig, and say why.

`--height-meters` is the character's real height, set at the rig with no resize before it: the
height the user gave, else a believable one for the character (about 1.7 m for an adult), named as
your assumption in the hand-over. Without it the rig keeps the model's own size.

Two choices are made at the rig and cannot be changed after it without paying for a new one:

- **`--animation-type quadruped`** for a four-legged animal; the default is `biped`. A quadruped
  takes neither fingers nor `--skeleton-template`, and no generated motion: it moves with the
  library's quadruped actions alone.
- **`--include-fingers`** for a humanoid whose hands must move (holding a weapon, gestures,
  hand-keyed animation). Without it the hands have no finger bones. It is refused on a model
  with quad topology: for a character that needs fingers, make or remesh the model in triangles.

**Rigging check.** When the pose, the kind of character or the limbs are in doubt, check before
the rig: it costs less than a rig, and takes the ID of a finished Meshy task with a preview.

```bash
meshy rigging check create --input-task-id TEXTURED_ID --format json
```

Wait with `tasks wait` and read `output`: `riggable`, `animation_type` (pass `biped` or
`quadruped` on to the rig; `other` cannot be rigged), `animatable`, and `reasons`, each with a
`message` that says how to fix the model. When `riggable` is false, do not start the rig: tell
the user the reasons, and offer the fix with its cost.

Apply the same pass/fail/unknown rule as for UV unwrap in [pipelines](pipelines.md). Wait with
`tasks wait` on the newly accepted ID. For external input rigging accepts a textured GLB via
`--model-url`, with the character facing +Z (glTF forward); it still needs the same suitability
and face evidence.

When the user wants the movement of a video they have ("move like this clip"), go straight to
video-to-motion for a biped, even for a walk or a run: a preset action is not that movement.
Otherwise choose the motion source in this order; stop at the first that gives the requested action:

1. **Walking or running.** The rig task usually carries both clips (confirm with `download --list`;
   where the list has at most previews, download them by key, as
   [troubleshooting](troubleshooting.md) says).
   Download them; no new task.
2. **Any other action: the preset animation library.** Look the action up, then apply it to the
   rig. Several actions for one character (idle, walk and attack for a game's state machine) go
   into one task with `--action-ids` (2–10 unique IDs, comma-separated): one file with one clip
   per action, in the order given, charged per action.
3. **An action the library does not have: a generated motion**, from words (text-to-motion), or
   from a video of a person doing it (video-to-motion) when the user has one. Generate the clip
   with the recipes below, wait for it, then apply it with `--motion-task-id`. Biped rigs only,
   and apply it within 3 days of the motion task.

A quadruped rig takes only actions whose `rig_type` is `quadruped`, and a biped rig only `biped`
ones. In the library a quadruped action's `category` is an animal, such as `dog`: look it up with
`--category dog`. When no quadruped action fits, say so; no generated motion can replace it.

The bundled clips are separate files, each the character with one clip. When the request is one
file that holds several clips ("a GLB that can walk and run", a character for an engine's
animation player), that is the `--action-ids` task of step 2 with the library's walk and run
actions, not two bundled files. After the download, `meshy inspect model FILE --format json`
lists the delivered GLB's `joints` and each clip in `animations` (`name`, `duration_s`): report
those, or without that command the keys `download --list` showed and the actions you requested.

Select the rig or bundled clips individually, each to its own `OUTPUT_FILE`:

```bash
meshy download RIG_ID --asset rigged_character_glb_url -o "OUTPUT_FILE" --workspace "WORKSPACE" --format json
meshy download RIG_ID --asset basic_animations.walking_glb_url -o "OUTPUT_FILE" --workspace "WORKSPACE" --format json
```

For running, use `basic_animations.running_glb_url`; `download RIG_ID --list` shows the FBX and
armature variants. Take library IDs from the library, never from memory: IDs have gaps and retired
actions disappear. The lookup is free but needs the same sign-in as any other command. `--search`
matches the name or key; `--category` narrows to `WalkAndRun`, `BodyMovements`, `DailyActions`,
`Fighting` or `Dancing` for a biped, and `--sub-category` narrows further. Each item carries a
`preview_url` GIF to show the user when the choice is not obvious.

```bash
meshy animations library list --search wave --format json
meshy animations create --rig-task-id RIG_ID --action-id ACTION_ID --format json
meshy animations create --rig-task-id RIG_ID --action-ids ACTION_IDS --format json
meshy animations create --rig-task-id RIG_ID --motion-task-id MOTION_ID --format json
```

These are alternatives: one action, several actions in one file, or a generated motion; the CLI
refuses two of them together. Wait with `tasks wait`, then download `--asset animation_glb_url`
(or `animation_fbx_url`). A generated motion may come back GLB-only, with no FBX.
Post-processing (FPS, USDZ, armature) is `--post-process '<JSON object>'`, described by
`meshy schema animations create`; include it only when requested. On a generated motion it needs
that FBX: when the retarget yields none, the task fails and its credits are refunded.

## Generated motion

```bash
meshy text-to-motion create --prompt "MOTION_DESCRIPTION" --mode prime --duration 3 --format json
meshy video-to-motion create --video-url "VIDEO" --format json
```

Text-to-motion makes a standalone skeleton clip from a prompt of up to 400 characters: prime
returns FBX, swift BVH; duration is 2–10 seconds in 0.5-second steps. Delivered as is, it is a
raw clip for the user's own DCC tool; to put it on a rigged character, apply it with
`animations create --motion-task-id` (above).

Video-to-motion reads the movement of a person in a video into a GLB skeleton clip as long as the
video. `VIDEO` is a public link to the file itself, not to a page that plays it, or a file on this
computer: an MP4, MOV or AVI in H.264, HEVC, MPEG-4 or Motion JPEG, 2–60 seconds and at most
200 MB, 24–120 frames per second, each side 300–4,096 pixels. It reads best one person, starting
from standing, with the whole body in the frame. It is charged by the second, so read the video's length, quote the price for that
length, and offer to trim a long video to the part the user wants. A video outside the limits is
refused before anything is charged, with the limit in the message. Use a video the user gave you
or has the right to use.

Save either clip with
`meshy tasks get MOTION_ID -o "JOB_DIR/motion" --workspace "WORKSPACE" --format json`.
