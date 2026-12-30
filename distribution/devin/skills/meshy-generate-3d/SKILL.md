---
name: meshy-generate-3d
description: Generates 3D models and reference images with Meshy (text to 3D, image to 3D, texturing, remeshing, rigging, animation), confirms the credit cost first, then downloads GLB, FBX, OBJ or USDZ files into the project. Use when the user asks to create, texture, rig, animate or export a 3D model, character, prop or game asset, or asks about their Meshy credits, plan or past generations.
---

# Meshy 3D generation

Use this plugin's `meshy-3d` MCP server, not another Meshy server, skill or command line tool that happens to be installed. Every generation spends the user's Meshy credits, so plan first, show the cost, and get a yes before any paid call. A request that already states the models to make and a credit budget counts as that yes, up to the budget.

## Steps

1. **Know what the model is for.** If neither the request nor the project says (game asset, detailed render, 3D print, AR, a character to animate), ask that one question and end your turn. Don't ask about models, face counts or other settings: choose them from [references/models.md](references/models.md) and keep any the user named.
2. **Plan and confirm.** Call `get_balance` for the live prices, balance and plan. List every paid step with its model and credits: the reference picture, the model, and for a character the rigging check, the rig and each animation. Give the total and the face budget, then wait for a yes. Quote only numbers from that result; say so when a price isn't listed. Keep to the face budget you quoted, or say why before you change it. A change of model, settings that change the price, or quantity needs a new yes.
3. **Start text requests from a picture.** Make it with `text_to_image`, show it to the user, and wait for them to accept it before making the model. In Devin's web app, save it and attach the file to your message instead of only linking its URL. A terminal can't display a picture. There, save it, give its path, and ask the user to look at it before they answer. Offer to open it for them. A character's picture shows the whole body from the front in a T-pose, with hands open and fingers apart, on a plain background. Skip this step when the user gave an image or asks to skip it. If they skip it for a job that uses `meshy-n1`, texture with `meshy-7` instead, because `meshy-n1` only works from a picture.
4. **Generate.** Use `image_to_3d` with the accepted picture's URL or the user's image, `multi_image_to_3d` for several views of one object, `text_to_3d_preview` then `text_to_3d_refine` without a picture, or `texture_model` for a model the user already has. Set the face budget with `target_polycount` in this call, not by remeshing afterwards.
5. **Wait.** Call `get_task` with `wait_seconds` 45 until the task finishes, then show the user its `thumbnail_url`.
6. **For a character,** call `check_rigging`, then `rig_model` with the `animation_type` it gives. For a humanoid made of triangles, set `include_fingers` to true. Then call `animate_model` with actions from `list_animations`, or with a `text_to_motion` motion for a humanoid. If the check says the model can't be rigged, tell the user why and stop before the next paid step.
7. **Deliver.** Call `download_model` in the format the project uses (GLB for the web and most engines, FBX for Unity and Unreal, USDZ for iOS AR) and save the file in the project's asset folder, following its layout and naming. An FBX or OBJ can arrive as a zip with its textures; unpack it. Look at the model before you hand it over: the thumbnail shows one side, so render the downloaded file from the front, back, left, right and above with backface culling on and the model filling the frame, and open every one of the five pictures. Don't say it has no holes on the strength of a view you didn't open or can't make out. In Devin's web app, attach the model file to your message too: a GLB shows there as a 3D preview the user can turn. The preview doesn't play animations, so for an animated file say that it stands still there and that the animation is in the file. Tell the user the file paths, the task ID and the price they agreed to, and say so plainly if a view shows a hole or a missing part. `get_task` doesn't return the credits spent.
8. **Stop there.** Put the model in the scene or code only if the user asked for that. Don't edit, rebuild or decimate it in Blender or another tool, and don't grade it with scores of your own. If it has a visible problem, show the view, describe it and offer a new generation with its price.

## Paid calls

- Write a new random UUID as `request_id` for every new generation. Reuse the same one only to retry the same generation: for 30 days the server answers a repeat with the first result and charges nothing more.
- After a timeout or a lost connection, retry with the same `request_id` or look in `list_tasks`. Never start again with a new one while the first result is unknown.
- When a call is refused, tell the user what the message says in plain words. If it's for credits or their plan, give the balance and what the step needs. Don't switch to a cheaper model without a yes.

## Limits to know

- The user signs in to Meshy through this plugin's connection. If its tools are missing, or listing them fails, times out or gets no response, the user is most likely not signed in. Don't retry, and don't turn to another Meshy server, skill or command line tool. Tell the user how to sign in, then end your turn without running the sign-in yourself: in Devin's web app, on this plugin's page; in the Devin CLI, with `devin mcp login meshy-3d`, which waits about five minutes for the browser. Never ask for an API key or a password.
- `get_balance` names the plan. On the free plan, say before the first paid call that downloads are limited and that they may only see the result as a picture.
- Where the plan limits downloads, each `download_model` call uses one. Say how many are left before calling it.
- A Meshy T3 model can't be remeshed. To change its face count, make it again.
- Finger bones are refused on models made of quads.

## Files

- To send a local image, call `create_upload` (purpose `image`, its format and exact size in bytes), PUT the file once to `upload_url` with exactly `upload_headers`, then pass `upload_id` as `image_upload_id` or `texture_image_upload_id`. Never put a user's image on another host, and don't use `image_file`.
- Download links expire. Call `download_model` or `get_task` again for a fresh one.
- Before committing large binary files, check how the repository stores them (Git LFS, an assets bucket).
- If the server lists `open_meshy_studio`, `show_model` or `app_image_to_3d`, don't call them. They open panels Devin doesn't have.
