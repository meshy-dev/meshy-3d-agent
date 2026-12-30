# Choosing models

Pick by what the model is for. "Shape" is the geometry `ai_model`. "Texture" is `texture_model` on `image_to_3d`, and `ai_model` on `text_to_3d_refine` and on the `texture_model` tool.

| The model is for | Shape | Texture | Settings |
|---|---|---|---|
| A character to rig and animate | `meshy-t2.5` | `meshy-n1` | `pose_mode` `t-pose` for a humanoid, left out for a four-legged animal. `target_polycount` for the budget (100 to 30,000 triangles, default 15,000) |
| A game prop, or many props for a scene | `meshy-smart-topology-latest` | `meshy-n1` | Quads by default (100 to 15,000, default 7,500). Set `topology` to `triangle` for a triangle budget (100 to 30,000) |
| A detailed hero asset, product render or cinematic prop | `latest` | `meshy-7` | `enable_pbr` true |
| A real object from 2 to 4 photos | `latest` on `multi_image_to_3d` | Made in the same call | It takes no texture model |
| A 3D print | `meshy-7.1` | None, or `meshy-7` to print in color | `should_texture` false for one color |

- Use a smart topology model for any face budget. Never remesh a detailed model down to reach one.
- `meshy-smart-topology-latest` is Meshy T3 Preview today. If the user wants it for a character with finger bones, set `topology` to `triangle`.
- A GLB always holds triangles. To deliver quads, use FBX or OBJ.
- A GLB made from quads has about two triangles for each quad, so compare a quad budget with half its triangle count.
- `meshy-n1` works from a picture alone. Don't send it a `texture_prompt` or `enable_pbr`.
- An engine's skeleton is `skeleton_template` on `rig_model`: `ue5_mannequin` for Unreal, `unity_humanoid` for Unity. Leave it out otherwise.

Prices come from `get_balance` at the time of the call, never from memory. More: https://docs.meshy.ai/en/api/v2/models
