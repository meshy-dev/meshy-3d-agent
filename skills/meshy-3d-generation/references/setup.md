# Runner, login and output locations

Shared by the generation and print workflows. Three things are settled before any job
starts: **how to run the CLI**, **whether a session already exists**, and **where files go**.
The supported CLI is **1.x, from 1.0.1**. npm installs it; the installed `meshy` is a native
binary, so no particular Node.js version is needed.

Contents: 1 runner · 2 reuse a session · 3 first login · 4 where files go · 5 one session
everywhere · 6 API keys · 7 the China site.

## 1. Resolve the runner

In DeepSeek Harness with the Meshy plugin the plugin ships the CLI and holds the sign-in. Check
for it first:

```bash
test -n "$DSH_MESHY_CLI" && echo meshy-dsh
```

When that prints `meshy-dsh`, check which CLI the plugin ships before anything else. Call the
plugin's `meshy` tool with `args` `["auth", "status"]`: it is free and only reads the stored
sign-in (that tool takes no bare `--version`). When the job is local only (inspecting, preparing
or measuring a file, finding or starting a slicer), call it with `["slicer", "detect"]` instead,
which needs no sign-in, and check `auth status` only before the first cloud command. Read the
`schema_version` of the envelope it returns, whether `ok` is true or false:

- `meshy.cli/v2`: the plugin ships CLI 1.x, which runs these recipes. Go on below.
- `meshy.cli/v1` or any other value: the plugin's CLI is not 1.x (plugin releases before CLI 1.x
  ship 0.x, which lacks these recipes' commands `balance get` and `tasks wait`). Stop before any
  other Meshy command and tell the user that the Meshy plugin's CLI does not match these skills.
  They come from a copy installed in DeepSeek Harness (for example in the project's `.dsh/skills`),
  which is used instead of the skills the plugin ships for its own CLI. Ask the user to update the
  Meshy plugin, or to remove this copy so the plugin's own skills are used.
- No envelope (the tool is missing, or it fails or times out before the CLI answers): the CLI
  could not be checked. Stop before any other Meshy command, tell the user so with the error, and
  check again when they ask; do not call the CLI old.

Either way, do not install or run another CLI there: the plugin holds the sign-in.

On `meshy.cli/v2`, run every recipe through that same `meshy` tool, never in the shell, and
install nothing. A local-only job then runs its local recipes without sections 2 and 3; any other
job, or a local one at its first cloud command, goes on to section 2.
Its `args` are the recipe's arguments after `meshy`, one item per
argument: `meshy download TASK_ID --list --format json` becomes
`["download", "TASK_ID", "--list"]`. The tool runs the plugin's CLI signed in as the user, in the
session's workspace, and returns the CLI's envelope. Where the recipes assume a shell, it works
this way instead:

- **Arguments.** Nothing is quoted or escaped: a path with spaces or non-ASCII characters is one
  item as it is. Leave out `--format json` and `--workspace WORKSPACE`: the plugin sets both
  itself, and its workspace is the session's. So `WORKSPACE` (section 4) is the session
  workspace: relative paths resolve there, and `JOB_DIR` and every `-o` path go inside it. The
  CLI refuses to write outside it, and a command that saves files may refuse an input outside it
  too (`local_io`, as `mesh prepare-print` does), while a check that only reads, such as
  `inspect model`, takes one. When a path the user named is refused, say so and offer one inside
  the workspace.
- **Results.** The tool returns the envelope, not the exit code: where a recipe names an exit
  code, go by `ok` and `error.code`. Exit 0 is `ok: true`; 8 is `timed_out`, 12 `check_failed`
  (an `inspect faces` count over the limit), 13 `check_unknown` and 130 `interrupted`; the other
  codes are named beside their exit codes in [troubleshooting.md](troubleshooting.md).
- **Credits.** A command that spends credits (`make`, an API `create`, a non-GET `api`) asks the
  user before it runs. Pass `estimated_credits` and `estimate_source` with it from the sources in
  [delivery.md](delivery.md), *Cost* (`make --dry-run` or the published price list), never a
  guess; leave both out when neither source covers the step. A declined command spent nothing
  and is the user's no to that step: do not send it again unasked. With no one to ask (the tool
  says approval is unavailable in this session, as in an unattended run), it spent nothing
  either: paid steps cannot run there, so the defaults of [delivery.md](delivery.md), *When
  nobody can answer*, apply to the free steps only. Deliver what exists and list each paid step
  not run, with its estimate, in the hand-over.
- **Waiting.** `make`, `tasks wait`, `tasks stream` and any command run with `--wait` run as
  background jobs: when the tool says it started one, it returns at once, and a notice with the
  CLI's envelope arrives when the command ends. When it returns the envelope itself (a
  `make --dry-run` always does, and so does a job that could not start), read that as the result.
  A notice too long to carry the envelope says to read the job's output with `job_output`
  instead: call that tool with the job's id and read the envelope from what it returns.
  The notice stands in for the skills' rule, here and in [delivery.md](delivery.md), *Waiting*,
  to keep the turn open on a running command: do not poll the job, run it again or keep the turn
  busy waiting for it. Where a recipe waits with `tasks wait TASK_ID`, follow the task with
  `tasks stream TASK_ID` and the same `--timeout` and `-o`: it shows the task's progress and ends
  like the wait. A Creative Lab stage keeps its own `wait`. A timeout or a dropped stream ends
  only the job, and the task keeps running on Meshy: after a timeout, follow it again with
  `tasks stream TASK_ID`; after a dropped stream (`network`), with `tasks wait TASK_ID` and the
  same `-o`, as the CLI's `error.recovery` says. Never follow it with a new create.
- **Not here.** The tool refuses `auth` other than `auth status` (sign in as below), `view`, and
  the options that would replace the sign-in or send it to another site, `--api-key-file` and
  `--base-url-v2` among them: the plugin's sign-in fixes the account and the site, so leave such
  options out, also from an `error.recovery.command` (sections 5 and 6). The plugin's Meshy
  Studio is the 3D viewer for `.glb`, `.3mf`, `.png`, `.jpg`, `.jpeg` and `.webp` files: of the
  files a command saves in the workspace, the plugin opens one there on its own (a model before an
  image), and the `meshy_preview_model` tool opens any other such file, or a finished task. For any
  other format (glTF, OBJ, FBX, STL) give the file's path, and open the task that produced it
  when there is one. Skip `meshy view` wherever the skills run or offer it.

The shell there cannot store a login either, so never run `auth login`, set `MESHY_CONFIG_DIR` or
copy a credential file in it. Local work (inspecting, preparing or measuring a file, finding or
starting a slicer) needs no sign-in: do it even when `auth status` reports none. For cloud work
a missing or refused sign-in goes to the plugin, whatever `source`
`auth status` reports (the tool's CLI reads the sign-in the plugin stored, so it can say `file`):
the sign-in branches of sections 2 and 3 and of [troubleshooting.md](troubleshooting.md), and an
`error.recovery.command` that signs in, do not apply there. The exception is a refused API key
(`kind: "api_key"`): tell the user, as section 2 says, and start no sign-in, which would replace
the stored key. Otherwise call the `meshy_sign_in` tool (`region: "cn"` for the China site), show
the user its link and code, and retry once they say they approved; or ask them to sign in from
Settings → Meshy. Then run `auth status` and `balance get` again:

- No job has run yet: go on once both succeed.
- A job already ran (it has tasks, or paid steps still to come): sign in on the job's own site.
  Its free reads go on (following, reading and downloading its tasks): on another account they
  find no task and spend nothing. Its paid steps go on only when `auth status` reports the
  job's account (`result.account`) and site (`result.base_url`) again, and its profile
  (`result.profile`) was `default`, the profile the plugin signs in, both in the job's first
  `auth status` and now (section 5). When the account is not reported, a profile is not
  `default`, or anything differs, its paid steps stay stopped, and the user's word does not lift
  that: tell them which account and site the job ran on. A job started after the sign-in runs on
  it.

Everywhere else:

```bash
meshy --version
```

| Observation | What to do |
|---|---|
| `meshy --version` prints 1.0.1 or a later 1.x | run `meshy` |
| no `meshy` command, a 0.x version, or 1.0.0 | install the newest 1.x (below), then run `meshy` |
| 2.0 or newer | keep it, since something else may rely on it, and run the temporary package |

```bash
npm install -g meshy-cli@1
```

Check and install without asking first; say in one line that you are installing it (1.0.0 is
replaced too: 1.0.1 has the same commands, built with a Go release that has security fixes).
Install at most once: when `meshy --version` still reports 0.x or 1.0.0 afterwards, another
`meshy` comes first on `PATH` or the registry this machine uses lags npm, so report that
instead of installing again. Never use `sudo` or change system policy: when the install is
refused (permissions, a managed machine, a sandbox), use the temporary package instead. It runs
the same CLI without installing anything: put `npm exec --yes --package=meshy-cli@1.0.1 --` in
front of the same arguments, and the exit code and the JSON on stdout are forwarded unchanged.
Recipes are written as `meshy …`; example:

```bash
npm exec --yes --package=meshy-cli@1.0.1 -- meshy auth status --format json
```

The first such call downloads the package into the npm cache; later calls reuse it. It names an
exact version because `npm exec` keeps reusing whatever matching version it cached first. On Windows
both commands go through `npm.cmd`. No `npm` at all means the user installs Node.js (any current
release ships npm) or the CLI themselves: report that and stop.

## 2. Reuse a working session before logging in

```bash
meshy auth status --format json
```

Every command, auth included, prints one `meshy.cli/v2` envelope on stdout (`schema_version`,
`command`, `ok`, `result`, `error`, `warnings`). `auth status` only reads the stored credential,
without a network call, so it says whether a credential exists, not whether the site still
accepts it:

- exit 0, `result.authenticated: true`: a credential exists. `result.source` says where it came
  from (`env`, `env-file`, `host` or `file`), `result.kind` whether it is an `api_key` or an
  `oauth` login, and `result.account` who is signed in when the site reported it (may be
  absent). Confirm it with the free balance call below.
- exit 3, `ok: false`, `error.code: "auth"`, `result.authenticated: false`: no usable credential.
  With `result.needs_login` the site stopped accepting that stored login: sign the same profile
  in again, as the bullet below that names `needs_login` says. Without it, `result.profiles`
  tells the rest apart: empty means nothing is stored, so log in (next section). A listed
  profile with an `error.message` starting `The stored login cannot be read` is a stored login
  this shell cannot open: handle it as the bullet below with that message says, not with a new
  login.

```bash
meshy balance get --format json
```

Exit 0 means the session works: continue with this account. **No new login.** Exit 3
(`error.code: "auth"`) means the site refused the credential; `auth status` says which kind:

- Not a refusal: a stored login due for a refresh, in a shell that cannot write the credentials
  file (a sandbox), also exits 3, with an `error.message` saying the refresh needs to write the
  credentials file and no `error.recovery`; `auth status` still shows the login. It is fine as
  it is: run the same command again outside the sandbox (section 5), asking the user to allow
  that if the host requires approval, and start no login.
- Not a refusal either: an `error.message` starting `The stored login cannot be read`, from
  either command (`auth status` still lists the profile in `result.profiles`, with no `kind` and
  no `needs_login`). The login is stored, but the key that opens it (section 5) cannot be used
  here, and the site was never asked. Start no login; the rest of the message gives the reason:
  - `the … key could not be read (…)` for any reason but `is corrupt`, such as a locked OS
    keychain, `permission denied` on the key file, or a sandbox or SSH session that cannot reach
    the OS store: access to the key failed. Ask the user to restore it (unlock the keychain, give
    the key file back its read permission), or run the same command again outside the sandbox,
    then repeat the free check. A new login is no way out: while a key file cannot be read, the
    CLI cannot save one either, and says so (exit 11, `local_io`) only after the user approved.
  - `the file key could not be read (… is corrupt)` or `its file key is unusable`: the key file
    itself is broken, and once it exists the CLI seals every new login with it, so none can be
    saved. Tell the user that reason and start no login until they repair or replace it.
  - Any other reason (an OS store key that is corrupt or unusable, a key that `is gone`, a value
    that `does not match`, a sealed value of unknown format): the key no longer opens this login,
    and a new one can still be saved. Tell the user that reason, and sign in again only when the
    user agrees to, as the next bullet says, with the job's `--profile` or else
    `result.active_profile` as its PROFILE; never with a plain `meshy auth login`, which writes
    `default` and makes it active.
- `kind: "oauth"` from `source: "file"`, or `needs_login`: the stored login expired or was
  revoked. When `balance get` or `auth status` names a login in `error.recovery.command` whose
  `--region` is the job's site, run that command, adding `--format json`: the CLI writes one only
  when it keeps the profile and the region the login was stored for, and a `MESHY_REGION` or
  `--region` the job sets can point elsewhere. Otherwise do not sign in from here, since a login
  the CLI did not write can land in another profile or on the other site (a plain `auth login`
  writes `default`, for the active profile's site). Stop before any paid step and ask the user to
  sign that profile in again in their own terminal, on the job's own API base and credentials
  settings.
  On a production site that is `meshy auth login --profile PROFILE --region global|cn`; on any
  other API base it is `meshy auth login --profile PROFILE --base-url-v2 BASE` with the job's
  base, and the job's `MESHY_CONFIG_DIR` or `MESHY_CREDENTIALS_PATH` unchanged, so the login
  lands in the store the job reads. PROFILE is the job's own `--profile`, or without one
  `result.needs_login.profile` of the refused `auth status` (a refused status carries no
  `result.profile` or `result.base_url`); the site is the one the job has used so far
  (section 5, *One identity per job*). When you cannot tell which profile or site that is, say
  so and let the user name it, still before any paid step. When they say it is done, run the
  free `balance get` with the job's own flags before continuing.
- `kind: "api_key"`, from any source (`env`, `env-file` or a key stored in a profile): the key
  itself was refused. Tell the user; a login would not replace an environment key (section 6),
  and would make another profile active, possibly for another account.
- `source: "host"`: the host app supplied the credential; ask the user to sign in again there.

Any other failure, such as exit 7 `network`, is not an auth problem: do not start a login or
delete credentials; see [troubleshooting.md](troubleshooting.md).

## 3. First login: one browser approval, then resume the original request

```bash
meshy auth login --format json
```

In mainland China, or when the user asks for the China site, add `--region cn`
([section 7](#7-the-china-site)): the code is then entered at `meshy.cn`.

The CLI signs in with a device code. It writes the instruction to **stderr**, then polls until
the user approves or the code expires (about 10 minutes):

```text
To sign in, open https://www.meshy.ai/oauth/device and enter the code WXYZ-1234
  (or open https://www.meshy.ai/oauth/device?user_code=WXYZ-1234)
Waiting for the approval (the code expires in 10m0s)...
```

Read that instruction as soon as it appears (ignore preceding npm notices) and show the URL
and user code **verbatim** in a **commentary/progress message, never a final answer**,
as a clickable link plus the code to type. Do not wait for the command to exit first, and do
not summarise the code. Then say what happens next, assuming they have never seen the page:
open the URL, sign in to Meshy if asked, type the code, approve. Nothing is copied back into
the chat — the CLI receives the credential itself.

### Keep the agent turn alive

Run the login as a running tool session and keep waiting on that **same** session in this turn,
with the host's own tool for reading a running command, until it exits. Browser approval ends
the CLI process, not your turn, and a process still running when the turn ends has nobody to
read its result. So do not detach it (`&`, `nohup`, a new terminal), do not end the turn with
"authorize and I will continue", and do not ask the user to reply "done". A tool yield or timeout
is not a code expiry. While it polls, do not start a second login, kill it or poll the API
yourself; send a brief progress note during a long wait. A host whose own skill says it wakes the
session when a background command exits follows that procedure instead.

On approval the CLI prints the envelope with `result.status: "logged_in"` to stdout and exits 0.
Then:

1. Run `meshy balance get --format json`; its exit 0 is the proof that the login works.
2. **Continue the request the user originally made**, with the same inputs, output path and
   budget they already gave. Logging in is not the deliverable.

Failure branches — each is a different recovery, so read the error rather than retrying blindly:

- **Browser never opened / user is on another device**: the URL and code in the stderr lines are
  all they need; they can open it anywhere they are signed in to Meshy.
- **Code expired or was denied** (exit 3 after polling, `error.code: "auth"`, with
  `error.details.oauth_error` naming the reason, such as `access_denied` or `expired_token`):
  run the *same* login command again for a fresh code. Never re-run a paid create because a
  login timed out.
- **Network blocked by a sandbox** (exit 7 within a second, `error.code: "network"`, a message
  about reading the OAuth metadata, before any URL or code appears): the shell cannot reach
  Meshy, so no login can finish there. Run the *same* command again with network access or
  outside the sandbox, asking the user to allow it if the host requires approval. Do not follow
  the error's `--with-key` hint, probe the network with `curl`, or look for a credential to
  reuse (section 5).
- **Credentials directory not writable** (exit 11, `error.code: "local_io"`, "cannot write the
  credentials file", before any code appears): the login could not be stored here, so the CLI
  does not ask the user to approve it. Run the same command outside the sandbox.
- **The site offers no device sign-in** (exit 3, `error.code: "auth"`, `error.recovery.action:
  "use_api_key"`): ask the user to store their own key with `meshy auth login --with-key <key>`
  privately in their own terminal. Never ask for the key in chat.
- **The host cannot wait in the turn** (no tool reads a running command, or progress messages
  reach the user only when the turn ends): ask the user to run the login in their own terminal,
  as the same OS user, and to reply when it says they are signed in. Give them the command you
  would have run, not a bare `meshy auth login`: with the job's `--region cn`, `--profile` or
  `--base-url-v2`, through the same runner, and with the job's `MESHY_CONFIG_DIR` or
  `MESHY_CREDENTIALS_PATH` set when it has one (section 5), or the login lands on another site or
  in a store this job does not read. Then run `auth status` and `balance get` with the job's own
  flags: continue only when both succeed and `result.base_url` of the status is the job's site.
  There is no split two-step login in 1.x.

Never show a token, a device code or a signed URL to the user or copy one into chat or a file:
task results and sidecars carry signed URLs, so report paths and task IDs instead of pasting
them. Do not pass `auth status --show-token`.

## 4. Where files go

Two paths decide every write. Resolve them from the user's own words *before* the first command:

| The user named | `WORKSPACE` (the write boundary) | `JOB_DIR` (previews, intermediate downloads) | Final model file |
|---|---|---|---|
| nothing | `./meshy_output` | `./meshy_output/<job>` | inside `JOB_DIR` |
| a directory, e.g. `./assets` | `./assets` | `./assets/meshy_output/<job>` | `./assets/<descriptive-name>.<ext>` |
| a file, e.g. `./assets/chest.glb` | `./assets` | `./assets/meshy_output/<job>` | exactly `./assets/chest.glb` |

`<job>` is a short descriptive folder name you choose for this job; the CLI creates it on the first
write, and another job's folder is never reused. `./meshy_output` is only the **default**, never an
override: a path the user asked for wins. When the named directory is itself called
`meshy_output`, `JOB_DIR` is `<that directory>/<job>` (no nested `meshy_output/meshy_output`).
Quote paths with spaces or non-ASCII characters as single shell arguments; they need no other
special handling.

Every command that writes a file (`-o`, `download`, mesh preparation) carries
`--workspace WORKSPACE`, so the CLI refuses any path that escapes it or follows a symlink out of
it (exit 11, `local_io`); a `create`, `get` or `wait` that saves nothing needs no workspace.
Keep one workspace per job: previews, intermediate downloads and delivered files all live inside
it. Say the output location when the job starts.

Existing files are never replaced: `-o` and `download` refuse a target that holds anything but
the same task's earlier output (rerunning the same command for the same task is fine). So an
existing `chest.glb` from somewhere else is a decision — pick a new name the user's request
covers, or ask — not a silent clobber. The sidecar written beside a model is described in
[delivery.md](delivery.md).

## 5. One session, both skills, any directory

**One identity per job.** A job runs as one account on one site, fixed by how its first command
ran: the credential (`--profile NAME`, `--api-key-file FILE` or a `MESHY_API_KEY` in the
environment), any `MESHY_CONFIG_DIR` or `MESHY_CREDENTIALS_PATH`, and the API base the CLI
resolved for it: `result.base_url` of the job's first successful `auth status`, whichever of
`--base-url-v2`, `MESHY_BASE_URL_V2`, `MESHY_REGION`, the host or the profile chose it. Every
later signed-in command of that job runs on the same ones: status and balance checks, creates,
waits, task lists, downloads, a reconciliation, a recovery, and a login you ask the user to run.
Where the environment may differ from the first command's (another shell, the user's terminal,
a variable no longer set), pass that base as `--base-url-v2`. A command that drops one can read
another account's tasks, or send the credential to another site; when the job's site is not
known, confirm it before any signed-in command.

The default store is `~/.config/meshy/credentials.v2.json` (mode 0600); the key or tokens in it
are encrypted under a key the OS keeps (Keychain, DPAPI or the Secret Service; a `master.key`
file where none is usable). Generation and printing, in either plugin, reuse it when run as the
same OS user with the same CLI configuration, and 0.8 releases of the CLI read the same file.
Changing the working directory does not require another login. Different users, machines,
containers or configuration directories do not automatically share sessions.

`MESHY_CONFIG_DIR` changes the config directory; `MESHY_CREDENTIALS_PATH` overrides the
credential file. Keep these settings consistent. Only the CLI touches the config directory: never
read, copy, move, edit or delete a file there, never look for credentials anywhere else, and do
not copy tokens between plugins.
`auth status` lists the stored `profiles` and the `active_profile`. `--profile NAME` picks a
stored login for one command; `auth login --profile NAME` stores a login under that name and
makes it the shared active profile, so do not log in to another profile independently in
concurrent workflows.

The CLI refreshes stored OAuth tokens as commands need it. Where it cannot write the store (a
sandboxed shell) it leaves the login alone instead: a still-valid token keeps working, and one
due for a refresh fails with exit 3 (`auth`) whose message says the refresh needs to write the
credentials file — run the command outside the sandbox rather than signing in again inside it.

## 6. Existing API keys remain supported

Credential priority is `MESHY_API_KEY` > explicit `--api-key-file` > the DeepSeek Harness
plugin's session > stored profile (`--profile`, else the active one). An existing environment
key overrides browser login; report `source` when diagnosing account selection, and do not
change the user's environment or account implicitly. `--profile` is refused while an
environment key, a key file or the plugin's session supplies the credential.

In DeepSeek Harness an exported `MESHY_API_KEY` never reaches the CLI (dsh removes
credential-shaped variables), and the plugin's `meshy` tool refuses `--api-key-file`: the
plugin's sign-in (section 1) is the credential there. That tool's CLI reads the sign-in the
plugin stored, not the plugin's session, so through the tool `--profile NAME` still picks another
profile the user stored.

There is no automatic `.env` discovery. If the user chooses a project key file, pass its
explicit path on authenticated commands. `auth status --api-key-file ./.env` reports it as
`source: "env-file"` but does not check the key, so verify that branch with a free balance call:

```bash
meshy balance get --api-key-file ./.env --format json
```

The CLI reads only `MESHY_API_KEY` from that file and never executes it. Do not source or display
it. Never ask for an API key when browser login is available (Creative Lab, which takes only an
API key, is the exception: the printing skill's Creative Lab reference), and never copy keys or tokens into
the conversation, shell profiles or a new skill-managed file. Share masked status and actionable
errors only.

## 7. The China site

One Meshy account works on both sites with the same credits; only the hosts differ. When the user
is in mainland China
or asks for the China site, sign in with `--region cn` instead of the plain login in
section 3, with the same persistent-session procedure (the code is entered at `meshy.cn`):

```bash
meshy auth login --region cn --format json
```

The CLI remembers the region on the profile, so later commands call `api.meshy.cn` on their own;
`--region global` on a new login switches back. For an API-key session set `MESHY_REGION=cn`
instead; in DeepSeek Harness the site is the one the plugin signed in to (section 1).
`auth status` shows the resolved API origin in `result.base_url`. Do not move a user to the China
site unasked.
