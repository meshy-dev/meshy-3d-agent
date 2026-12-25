import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { argv, bytes, glb, harness, json, output, pick, png, readDoc, shellLines, skip } from './harness.mjs';

// What a job leans on when it moves between Meshy's hosted tools and the CLI, or when a create is cut
// off: tools.md and troubleshooting.md, run as documented against a loopback API.
// tools.md has its commands inside numbered steps, so they are indented.
const tools = readDoc('meshy-3d-generation/references/tools.md').split('\n').map(line => line.trim()).filter(line => line.startsWith('meshy '));
const recovery = shellLines(readDoc('meshy-3d-generation/references/troubleshooting.md'));
// chmod cannot take write access away from root or on Windows.
const noChmod = process.platform === 'win32' || process.getuid?.() === 0 ? 'needs a POSIX user who can lose write access' : false;

// An OAuth access token shaped as the server's, handed over in the environment: the CLI treats it as
// the browser sign-in it is, with no login flow to run. Nothing here checks the signature.
function oauthToken(origin) {
  const enc = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  return `${enc({ alg: 'RS256', typ: 'at+jwt' })}.${enc({ iss: origin, sub: 'synthetic-user', jti: 'synthetic', iat: now, exp: now + 3600 })}.sig`;
}

// Whether the CLI under test is at least 1.`minor`; a binary built from source counts as the newest.
async function atLeast(f, minor) {
  const version = (await f.run(['--version'])).stdout.trim();
  return version.startsWith('0.0.0') || Number(version.split('.')[1]) >= minor;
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
  assert.match(doc, /Pass `height_meters` to `rig_model`: the height the user gave, else a believable one/);
  assert.match(doc, /One `animate_model` call takes 1 to 10 `action_ids` and makes one file with a separate, named clip for each/);
  assert.match(doc, /`remesh_model` takes no Meshy T3 model/);
  assert.match(doc, /A model made on the Meshy website is the exception.*?the CLI answers `not_found` \(exit 5\) for its ID, on the same account too/);
  assert.match(doc, /for every model made on the Meshy website, call `download_model`/);
  assert.ok(readDoc('meshy-3d-generation/SKILL.md').includes('on the tools or the CLI | [Animation](references/animation.md)'), 'animation.md is listed for both routes');
});
