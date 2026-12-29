# Chats that show images or web pages

Shared by the generation and print workflows. Read this only when your chat can show more than
text: images inline in your messages, or a web page in a panel you can open beside the chat
(desktop and IDE agent apps). In a terminal, skip it; the handover in
[delivery.md](delivery.md) is complete without it.

## Images inline

Where your messages render Markdown images from local files — or your host can attach a local
image file to the chat — show a rendered preview, or a reference image the user has to approve,
as an image (a host attachment, or a Markdown image whose target is the file's absolute path).
A path in backticks or a plain link shows the user nothing. Where images cannot be shown, name
the path only if the user is on the same machine; for a remote user who cannot view the file,
say plainly that the image could not be shown and do not ask them to approve a path they cannot
see:

- **Reference image awaiting interactive approval:** wait for how the user wants to proceed
  instead of starting a paid create without approval.
- **Authorized unattended run (nobody can answer):** follow
  [delivery.md](delivery.md), *When nobody can answer*, without stalling for a reply or adding
  new paid steps beyond its rules.
- **Rendered preview of a finished model:** say the preview could not be shown and complete the
  model handover anyway; an unshowable preview never blocks delivering a finished model.

## The model, in a viewer beside the chat

`meshy view` shows a local GLB or glTF in an interactive viewer page. It is free and
uploads nothing:

```bash
meshy view "OUTPUT_FILE" --detach --no-open --format json
```

It returns at once with `result.url` (`http://127.0.0.1:PORT/`). A background process serves
that one model, and for a glTF the buffers and textures in its folder, on 127.0.0.1 only, and
stops after 30 minutes without a request.

- When you have a browser tool that opens a page in a panel beside the chat, run it after the
  handover and open `result.url` there. Tell the user they can orbit and zoom the model.
- Without such a panel, do not open a browser yourself: `--no-open` keeps the user's own browser
  closed. The handover already says `meshy view` can open the model on their computer.
- It shows GLB and glTF only. For an FBX, OBJ, STL, 3MF or USDZ delivery, view a GLB from the same
  job when one was delivered, and never download or convert a file just to view it.
- Run it once per model. Opening the same `result.url` again reuses the running server.
