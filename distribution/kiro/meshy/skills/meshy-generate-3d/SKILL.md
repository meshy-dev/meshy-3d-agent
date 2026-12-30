---
name: meshy-generate-3d
description: Generates 3D models and reference images with Meshy (text to 3D, image to 3D, texturing, remeshing, rigging, animation), confirms the credit cost first, then downloads GLB, FBX, OBJ, USDZ, STL or 3MF files into the project. Use when the user asks to create, texture, rig, animate or export a 3D model, character, prop or game asset, or asks about their Meshy credits, plan or past generations. Also use when they ask to make an object, prop, creature or character for a game, scene or print without saying 3D, such as "make me a barrel for my game", unless the project or the request is 2D.
---

# Meshy 3D generation

Use this power's `meshy` MCP server, not another Meshy server, skill or command line tool that happens to be installed. Where Kiro gives its tools as IDs, they start with `plugin::meshy::tool::meshy::`; the ones that start with `tool::meshy::` belong to a server the user added separately. If none of this power's tools are listed, the user isn't signed in: don't guess at tool IDs, go straight to the sign-in under *Limits to know*. Every generation spends the user's Meshy credits, so plan first, show the cost, and get a yes before any paid call. A request that already states the models to make and a credit budget counts as that yes, up to the budget. `get_balance`, `plan_job`, `list_tasks` and `get_task` spend nothing, so use them straight away for a question about credits, the plan or past models.

## Steps

1. **Know what the model is for.** If neither the request nor the project says what it is for (game asset, detailed render, 3D print, AR, a character to animate), ask that one question and end your turn. Don't ask about models, face counts or other settings: choose them from *Choosing models* below and keep any the user named.
2. **Plan and confirm.** Call `get_balance` for the live prices, balance and plan, and `plan_job`, which is free, for the price of the whole job. List every paid step with its model and credits: the reference picture, the model, a resize, and for a character the rig, each action and each motion made from words or a video. The prices named after a tool are for its default models; for the models you chose, add their `geometry` and `texture` prices. End every plan with these lines, then wait for a yes:
   - **Total:** the credits.
   - **Faces:** the budget as a number, in triangles or quads as `plan_job` gives it.
   - **Cheaper:** the lower-priced option, when there is one.
   - **2D or 3D:** when the request didn't say 3D, "This makes a 3D model. Tell me if you wanted 2D art."

   Quote only numbers those tools return; say so when a price isn't listed. If the balance is too low, say so and don't start. Keep to the face budget you quoted, or say why before you change it. A change of model, settings that change the price, or quantity needs a new yes.
3. **Start text requests from a picture.** Make it with `text_to_image`, show it to the user, and wait for them to accept it before making the model. In the Kiro app, save it in the project and show the saved file as an image artifact when Kiro offers its Create Artifact tool. A terminal can't display a picture: there, save it, give its path, and ask the user to look at it before they answer. Offer to open it for them. Another try at a picture the user turns down is a new paid call, so say its price first. A humanoid's picture shows the whole body from the front in a T-pose, with hands open and fingers apart, on a plain background. A four-legged animal's shows it standing on all four legs. Skip this step when the user gave an image or asks to skip it. If they skip it for a job that uses `meshy-n1`, texture with `meshy-7` instead, because `meshy-n1` only works from a picture.
4. **Generate.** Use `image_to_3d` with the accepted picture's URL or the user's image, `multi_image_to_3d` for several views of one object, `text_to_3d_preview` then `text_to_3d_refine` without a picture, or `texture_model` for an untextured model the user already has (it refuses a textured one). Set the face budget with `target_polycount` in this call, not by remeshing afterwards.
5. **Wait.** Call `get_task` with `wait_seconds` 45 until the task finishes, then show the user its thumbnail: save the picture at `thumbnail_url` and show it as an image artifact in the Kiro app, or give the link in a terminal. If it fails, give its `error` and stop: trying again is a new paid call, so ask first.
6. **For a character,** call `check_rigging`, then `rig_model` with the `animation_type` it gives. For a humanoid made of triangles, set `include_fingers` to true. Walking and running come with the rig: get them with `download_model` on the rig, with `animation`. For any other action, or several in one file, call `animate_model` with actions from `list_animations`, or with a `text_to_motion` motion for a humanoid. If the check says the model can't be rigged, tell the user why and stop before the next paid step.
7. **Deliver.** Call `download_model` in the format the project uses (GLB for the web and most engines, FBX for Unity and Unreal, USDZ for iOS AR, STL or 3MF for a 3D print) and save the file in the project's asset folder, following its layout and naming. An FBX or OBJ can arrive as a zip with its textures; unpack it. Look at the model before you hand it over: the thumbnail shows one side, so render the downloaded file from the front, back, left, right and above with backface culling on and the model filling the frame, and open every one of the five pictures. If you can't render it, say in the hand-over that you only saw the thumbnail, from one side, and don't call the model good. Don't download a second format just to render it when the plan limits downloads. Don't say it has no holes on the strength of a view you didn't open or can't make out. Tell the user the file paths, the task ID and the price they agreed to, and say so plainly if a view shows a hole or a missing part. `get_task` doesn't return the credits spent. For a 3D print, set the size the user needs with `resize_model`, which is a paid step, and say that nothing here checks whether the model will print: suggest checking it in their slicer.
8. **Stop there.** Put the model in the scene or code only if the user asked for that. Don't edit, rebuild or decimate it in Blender or another tool, and don't grade it with scores of your own. If it has a visible problem, show the view, describe it and offer a new generation with its price.

## Paid calls

- Generate a new random UUID as `request_id` for every new generation, never a readable name such as `barrel-001`: a name used again within 30 days returns the old model. Reuse the same one only to retry the same generation: for 30 days the server answers a repeat with the first result and charges nothing more.
- After a timeout or a lost connection, retry with the same `request_id` or look in `list_tasks`. Never start again with a new one while the first result is unknown.
- When a call is refused, tell the user what the message says in plain words. If it's for credits or their plan, give the balance and what the step needs. Don't switch to a cheaper model without a yes.
- If Kiro says that a tool it lists doesn't exist, Meshy may have refused the call, for a wrong ID or a plan limit. Check the ID and `get_balance`, and don't send a paid call again with a new `request_id`.

## Limits to know

- The user signs in to Meshy through this power's connection. If its tools are missing, or a call says the server is not connected, the user is most likely not signed in. Don't retry, and don't turn to another Meshy server, skill or command line tool. Tell the user how to sign in, then end your turn without running the sign-in yourself: from Kiro's list of MCP servers, where this one is named `power-meshy-meshy`. In the Kiro IDE, they click **Authenticate** beside it. In the Kiro CLI that list is `/mcp`, where the browser may not open by itself: Kiro copies the sign-in link, the user pastes it into a browser and approves within about a minute, and starts again from `/mcp` if it shows as failed. Never ask for an API key or a password.
- `get_balance` names the plan. On the free plan, say before the first paid call that downloads are limited and that they may only see the result as a picture.
- Where the plan limits downloads, each `download_model` call uses one. Say how many are left before calling it.
- A Meshy T3 model can't be remeshed. To change its face count, make it again.
- Finger bones are refused on models made of quads.

## Files

- To send a local image, call `create_upload` (purpose `image`, its format and exact size in bytes), PUT the file once to `upload_url` with exactly `upload_headers`, then pass `upload_id` as `image_upload_id` or `texture_image_upload_id`, or several as `image_upload_ids` for `multi_image_to_3d`. A model file to texture goes the same way, with purpose `model`, as `model_upload_id`. Never put a user's image on another host, and don't use `image_file`.
- Download links expire, so save the file as soon as you get its link. A second `download_model` call can count as another download, so don't repeat one whose file is already saved.
- Before committing large binary files, check how the repository stores them (Git LFS, an assets bucket).
- If the server lists `open_meshy_studio`, `show_model` or `app_image_to_3d`, don't call them. They open panels Kiro doesn't have.

## Choosing models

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
