import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { test } from 'node:test';
import { argv, bytes, glb, harness, json, output, pendingUntil, pick, png, readDoc, shellLines, skip } from './harness.mjs';

// What a job leans on when it moves between Meshy's hosted tools and the CLI, or when a create is cut
// off: tools.md and troubleshooting.md, run as documented against a loopback API.
// tools.md has its commands inside numbered steps, so they are indented.
const tools = readDoc('meshy-3d-generation/references/tools.md').split('\n').map(line => line.trim()).filter(line => line.startsWith('meshy '));
const recovery = shellLines(readDoc('meshy-3d-generation/references/troubleshooting.md'));
// chmod cannot take write access away from root or on Windows.
const noChmod = process.platform === 'win32' || process.getuid?.() === 0 ? 'needs a POSIX user who can lose write access' : false;

// An OAuth access token shaped as the server's, handed over in the environment: the CLI treats it as
// the browser sign-in it is, with no login flow to run. Nothing here checks the signature.
function oauthToken(origin, lifetime = 3600) {
  const enc = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  return `${enc({ alg: 'RS256', typ: 'at+jwt' })}.${enc({ iss: origin, sub: 'synthetic-user', jti: 'synthetic', iat: now, exp: now + lifetime })}.sig`;
}

// Whether the CLI under test is at least 1.`minor`; a binary built from source counts as the newest.
async function atLeast(f, minor) {
  const version = (await f.run(['--version'])).stdout.trim();
  if (version.startsWith('0.0.0')) return true;
  const [major, min] = version.split('.').map(part => Number.parseInt(part, 10));
  return major > 1 || (major === 1 && min >= minor);
}

const DOWNLOAD = pick(tools, line => line.startsWith('meshy download '), 'download of a hosted model');

test('a model the hosted tools made is saved by the documented download on a sign-in, asked for once, and not on an API key', { skip }, async t => {
  let plan = 'covers it';
  const f = await harness(t, (req, res) => {
    if (req.path.startsWith('/assets/')) return bytes(res, req, glb());
    // The task object of such a model carries no link to its files.
    if (req.method === 'GET') return json(res, 200, { id: 'hosted-1', type: 'image-to-3d', status: 'SUCCEEDED', progress: 100, input: {}, output: { model_urls: { glb: '' } } });
    assert.equal(req.path, '/openapi/v2/tasks/hosted-1/download');
    if (plan === 'refuses it') return json(res, 402, { type: 'billing_error', code: 'plan_upgrade_required', message: 'synthetic plan refusal', doc_url: null });
    json(res, 200, { url: `${f.origin}/assets/model.glb` });
  }, { apiKey: null });
  const save = name => argv(DOWNLOAD, { TASK_ID: 'hosted-1', OUTPUT_FILE: join(f.cwd, name), WORKSPACE: f.cwd });
  const asked = () => f.requests.filter(r => r.method === 'POST');
  const signedIn = { DSH_MESHY_CREDENTIAL: oauthToken(f.origin) };

  const key = output(await f.run(save('key.glb'), { extraEnv: { MESHY_API_KEY: 'msy_synthetic_skill_test' } }), 1);
  assert.match(key.error.message, /^the API sent no link to the files of task hosted-1/);
  assert.equal(asked().length, 0, 'an API key never asks for the link');
  assert.equal(existsSync(join(f.cwd, 'key.glb')), false);

  if (!await atLeast(f, 2)) {
    const old = output(await f.run(save('login.glb'), { extraEnv: signedIn }), 1);
    assert.match(old.error.message, /^the API sent no link to the files of task hosted-1/, 'a CLI before 1.2.0 finds no file either');
    return;
  }
  const saved = output(await f.run(save('login.glb'), { extraEnv: signedIn }));
  assert.equal(saved.result.downloads.state, 'completed');
  assert.deepEqual(await readFile(join(f.cwd, 'login.glb')), glb());
  assert.equal(asked().length, 1, 'one save asks for one link: each counts as a download');
  assert.equal(asked()[0].payload.format, 'glb');

  plan = 'refuses it';
  const refused = output(await f.run(save('refused.glb'), { extraEnv: signedIn }), 9);
  assert.equal(refused.error.details.code, 'plan_upgrade_required');
  assert.equal(existsSync(join(f.cwd, 'refused.glb')), false);
});

const CREATE = pick(recovery, line => line.includes('--operation-id'), 'create with an operation ID');
const LIST = pick(recovery, line => line.startsWith('meshy operations list'), 'journal listing');

async function creates(t, respond) {
  const f = await harness(t, respond);
  const photo = join(f.cwd, 'photo.png');
  await writeFile(photo, png);
  return { ...f, create: id => argv(CREATE, { PHOTO_PATH: photo, OPERATION_ID: id }) };
}
const accepted = (req, res) => json(res, 202, { id: 'accepted-task', type: 'image-to-3d', status: 'PENDING', progress: 0, input: req.payload, output: null });

test('a create repeated with its --operation-id returns the first task and sends nothing; the journal names it', { skip }, async t => {
  const f = await creates(t, accepted);
  const first = output(await f.run(f.create('fox-1')));
  assert.equal(first.result.submission.task_id, 'accepted-task');
  const again = output(await f.run(f.create('fox-1')));
  assert.equal(again.result.submission.task_id, 'accepted-task');
  assert.equal(again.result.submission.replayed, true);
  assert.equal(f.requests.length, 1, 'the same ID and request create once');

  const other = output(await f.run([...f.create('fox-1'), '--enable-pbr']), 2);
  assert.equal(other.error.code, 'operation_conflict');
  assert.equal(f.requests.length, 1, 'another request under that ID is not sent');

  const [record] = output(await f.run(argv(LIST))).result.operations;
  assert.equal(record.operation_id, 'fox-1');
  assert.equal(record.resource, 'image-to-3d.create');
  assert.equal(record.state, 'accepted');
  assert.equal(record.task_id, 'accepted-task');
});

test('a create whose outcome is unknown is not sent again under its --operation-id', { skip }, async t => {
  const f = await creates(t, (req, res) => json(res, 500, { message: 'synthetic uncertain upstream failure' }));
  output(await f.run(f.create('fox-2')), 10);
  const again = output(await f.run(f.create('fox-2')), 10);
  assert.equal(again.error.code, 'submission_unknown');
  assert.equal(f.requests.length, 1, 'the repeat sends nothing');
  const [record] = output(await f.run(argv(LIST))).result.operations;
  assert.equal(record.state, 'unknown');
  assert.equal(record.task_id, null);
});

test('a refused create exits 2 when repeated under its --operation-id, until the documented resolve releases it or a new ID is used', { skip }, async t => {
  let credits = false;
  const f = await creates(t, (req, res) => (credits ? accepted(req, res)
    : json(res, 402, { type: 'billing_error', code: 'insufficient_credits', message: 'synthetic: not enough credits', doc_url: null })));
  output(await f.run(f.create('fox-4')), 9);
  credits = true; // the user topped up
  const again = output(await f.run(f.create('fox-4')), 2);
  assert.equal(again.error.code, 'operation_conflict');
  assert.match(again.error.message, /^operation fox-4 was already rejected/);
  assert.equal(f.requests.length, 1, 'the repeat sends nothing');

  assert.equal(output(await f.run(f.create('fox-5'))).result.submission.state, 'accepted', 'a new ID is sent');
  const release = readDoc('meshy-3d-generation/references/troubleshooting.md').match(/`(meshy operations resolve [^`]*)`/)[1];
  output(await f.run([...argv(release, { OPERATION_ID: 'fox-4' }), '--format', 'json']));
  assert.equal(output(await f.run(f.create('fox-4'))).result.submission.state, 'accepted', 'the released ID is sent');
  assert.equal(f.requests.length, 3);
});

test('a folder the shell may not write refuses a create with exit 11, doctor names it, and MESHY_CONFIG_DIR is the way out on an API key', { skip: skip || noChmod }, async t => {
  const f = await creates(t, (req, res) => (req.method === 'POST' ? accepted(req, res)
    : json(res, 200, { id: 'accepted-task', type: 'image-to-3d', status: 'IN_PROGRESS', progress: 40, input: {}, output: null })));
  const locked = join(f.root, 'locked'), writable = join(f.cwd, 'meshy-config');
  await mkdir(locked);
  await chmod(locked, 0o500);
  t.after(() => chmod(locked, 0o700).catch(() => {}));

  const refused = output(await f.run(f.create('fox-3'), { extraEnv: { MESHY_CONFIG_DIR: locked } }), 11);
  assert.equal(refused.error.code, 'local_io');
  assert.match(refused.error.message, /^cannot create the operations journal under .*; nothing was submitted$/);
  assert.equal(f.requests.length, 0, 'a create that cannot be recorded is not sent');

  const doctor = argv(readDoc('meshy-3d-generation/references/troubleshooting.md').match(/`(meshy doctor [^`]*)`/)[1]);
  const check = output(await f.run(doctor, { extraEnv: { MESHY_CONFIG_DIR: locked } })).result.checks.find(c => c.id === 'config_dir');
  assert.equal(check.status, 'fail');
  assert.match(check.detail, /is not writable/);
  output(await f.run(['tasks', 'get', 'accepted-task', '--format', 'json'], { extraEnv: { MESHY_CONFIG_DIR: locked } }));

  const created = output(await f.run(f.create('fox-3'), { extraEnv: { MESHY_CONFIG_DIR: writable } }));
  assert.equal(created.result.submission.state, 'accepted');
});

// A login stored in a folder that is then locked: what a sandboxed shell has after a sign-in outside it.
test('in a folder the shell may not write, a stored login reads tasks until its token is due, then exits 3 with no login to run', { skip: skip || noChmod || pendingUntil('auth', 'login') }, async t => {
  let lifetime = 3600;
  const f = await harness(t, (req, res) => {
    if (req.path === '/.well-known/oauth-authorization-server') {
      return json(res, 200, { issuer: f.origin, token_endpoint: `${f.origin}/oauth/token`, device_authorization_endpoint: `${f.origin}/oauth/device_authorization`,
        grant_types_supported: ['refresh_token', 'urn:ietf:params:oauth:grant-type:device_code'] });
    }
    if (req.path === '/oauth/device_authorization') {
      return json(res, 200, { device_code: 'synthetic-device-code', user_code: 'WXYZ-1234', verification_uri: 'https://www.meshy.ai/oauth/device', expires_in: 300, interval: 1 });
    }
    if (req.path === '/oauth/token') {
      return json(res, 200, { access_token: oauthToken(f.origin, lifetime), refresh_token: 'synthetic-refresh', token_type: 'Bearer', expires_in: lifetime, user_id: 'synthetic-user' });
    }
    assert.equal(req.method, 'GET', 'no create is sent');
    json(res, 200, { id: 'running-task', type: 'image-to-3d', status: 'IN_PROGRESS', progress: 40, input: {}, output: null });
  }, { apiKey: null });
  t.after(() => chmod(f.config, 0o700).catch(() => {}));
  const read = ['tasks', 'get', 'running-task', '--format', 'json'];
  const signInThenLock = async () => {
    await chmod(f.config, 0o700);
    output(await f.run(['auth', 'login', '--format', 'json']));
    await chmod(f.config, 0o500);
  };

  await signInThenLock();
  output(await f.run(read));

  lifetime = 1;
  await signInThenLock();
  await sleep(1100); // the stored token is due for a refresh
  const sent = f.requests.length;
  const due = output(await f.run(read), 3);
  assert.equal(due.error.code, 'auth');
  const quoted = readDoc('meshy-3d-generation/references/troubleshooting.md').replace(/\s+/g, ' ').match(/message that the refresh `([^`]*)`/)[1];
  assert.ok(due.error.message.includes(quoted), due.error.message);
  assert.equal(due.error.recovery, null, 'no login is asked for');
  const create = output(await f.run(['remesh', 'create', '--input-task-id', 'running-task', '--target-polycount', '500', '--format', 'json']), 3);
  assert.ok(create.error.message.includes(quoted), 'a create stops the same way');
  assert.equal(f.requests.length, sent, 'no refresh, read or create is sent');

  await chmod(f.config, 0o700); // the same command outside the sandbox
  lifetime = 3600;
  output(await f.run(read));
});

test('multi-image-to-3d takes the 4k geometry pass the recipe text offers', { skip }, async t => {
  const f = await creates(t, accepted);
  const recipe = pick(shellLines(readDoc('meshy-3d-generation/references/pipelines.md')), line => line.startsWith('meshy multi-image-to-3d create --image-urls '), 'multi-view recipe');
  const view = join(f.cwd, 'photo.png');
  const result = output(await f.run([...argv(recipe, { FRONT_PATH: view, SIDE_PATH: view, BACK_PATH: view }), '--geometry-resolution', '4k']));
  assert.deepEqual(result.warnings, [], 'the CLI knows the value');
  assert.equal(f.requests[0].payload.geometry_resolution, '4k');
});

// Rules the tools' own descriptions leave out or put differently. Instructions, not commands, so the
// test only keeps them in place.
test('tools.md gives the rig its height, one file per set of actions, and routes for a model remesh refuses or the website made', () => {
  const doc = readDoc('meshy-3d-generation/references/tools.md').replace(/\s+/g, ' ');
  assert.match(doc, /Leave `height_meters` out when only rigging an existing character/);
  assert.match(doc, /pass `height_meters` to `rig_model`: the height the user gave, else a believable one/i);
  assert.match(doc, /One `animate_model` call takes 1 to 10 `action_ids` and makes one file with a separate, named clip for each/);
  assert.match(doc, /`remesh_model` takes no Meshy T3 model/);
  assert.match(doc, /A model made on the Meshy website is the exception.*?the CLI answers `not_found` \(exit 5\) for its ID, on the same account too/);
  assert.match(doc, /for every model made on the Meshy website, call `download_model`/);
  assert.match(doc, /animation_glb_url/);
  assert.match(doc, /File-based `retexture` \(`--model-url`\) drops any existing rig and animation clips/);
  assert.ok(readDoc('meshy-3d-generation/SKILL.md').includes('on the tools or the CLI | [Animation](references/animation.md)'), 'animation.md is listed for both routes');
});

test('tools.md gives a print without a terminal its order, and repairs only what the check fails', () => {
  const doc = readDoc('meshy-3d-generation/references/tools.md').replace(/\s+/g, ' ');
  const order = doc.slice(doc.indexOf('### A model to print'), doc.indexOf('### A model that `remesh_model` refuses'));
  const steps = ['`text_to_3d_preview`', '`check_printability`', '`repair_printability`', '`texture_model`', '`resize_model` on that model', '`multi_color_print` on the last model'];
  const at = steps.map(step => order.indexOf(step, order.indexOf('1. **')));
  assert.ok(at.every((place, i) => place >= 0 && (i === 0 || place > at[i - 1])), `the steps in order: ${at}`);
  assert.ok(order.includes('For a session with no terminal, where the host lists `check_printability`.'));
  // The whole sentences that decide whether credits are spent: a changed condition must fail here.
  for (const rule of [
    'Create a new one untextured (`should_texture: false`, or `text_to_3d_preview`), also for a color print.',
    'When the user gave a print size, or the job assumes one, pass it as `print_height` or `print_longest_side`, in meters',
    '`healthy` or `warning`: go on with the model as it is',
    'An `error` or `unknown` in it, also for the thin walls alone: `repair_printability` on the model, not on the check, with the same size; then check the repaired model, which is free.',
    'Go on with it only when it is `healthy` or `warning`. When it still says `error` or `unknown`, stop: report it, start no other paid step unless the user asks for it knowing that, and do not repair a second time.',
    'When the user asks for a repair after a `warning`, say first that it costs credits',
    '4. **Color print only:** `texture_model` on that model when it has no texture, as a new or a repaired one has not. A model that still has its texture skips this step',
    '5. **Size:** `resize_model` on that model, when there is a print size.',
    '6. **Color print only:** `multi_color_print` on the last model.',
    'When the check itself refuses a model, such as an older or a resized one, say that it was not checked, and do not pay for a repair in the check\'s place.',
  ]) assert.ok(order.includes(rule), rule);
  // A plan that is not possible answers zeros, which are no price.
  for (const rule of [
    'When its `status` is `ok` or `over_budget`, quote its `total_credits`, and `max_total_credits` as the most it can cost',
    '`not_possible` has no price: its zeros do not mean free, so give its reason instead.',
    'For `needs_purpose`, settle what the model is for, or quote each of its `options`.',
  ]) assert.ok(doc.includes(rule), rule);
  assert.match(readDoc('meshy-3d-printing/SKILL.md').replace(/\s+/g, ' '), /Counting faces on a saved file, and what it decides about resizing, is for CLI steps/);
});

test('tools.md lists all hosted rig/clip GLB and FBX asset keys and notes withheld --list and primary-asset extension behavior in both skills', () => {
  for (const skill of ['meshy-3d-generation', 'meshy-3d-printing']) {
    const doc = readDoc(`${skill}/references/tools.md`).replace(/\s+/g, ' ');
    for (const key of [
      'rigged_character_glb_url',
      'rigged_character_fbx_url',
      'basic_animations.walking_glb_url',
      'basic_animations.walking_fbx_url',
      'basic_animations.running_glb_url',
      'basic_animations.running_fbx_url',
      'animation_glb_url',
      'animation_fbx_url',
    ]) {
      assert.ok(doc.includes(`\`${key}\``), `${skill}/references/tools.md must name ${key}`);
    }
    assert.match(doc, /--list --format json` lists only assets that came with direct links, so it omits withheld keys/i);
    assert.match(doc, /selects a task's primary asset \(the rigged character on a rig task, not a bundled clip\)/i);
  }
});

test('visual-hosts.md distinguishes interactive reference approval, authorized unattended runs, and finished preview delivery in both skills', () => {
  for (const skill of ['meshy-3d-generation', 'meshy-3d-printing']) {
    const doc = readDoc(`${skill}/references/visual-hosts.md`).replace(/\s+/g, ' ');
    assert.match(doc, /Reference image awaiting interactive approval:.*?wait for how the user wants to proceed instead of starting a paid create without approval/i);
    assert.match(doc, /Authorized unattended run \(nobody can answer\):.*?\[delivery\.md\]\(delivery\.md\), \*When nobody can answer\*, without stalling for a reply or adding new paid steps beyond its rules/i);
    assert.match(doc, /Rendered preview of a finished model:.*?complete the model handover anyway; an unshowable preview never blocks delivering a finished model/i);
  }
});
