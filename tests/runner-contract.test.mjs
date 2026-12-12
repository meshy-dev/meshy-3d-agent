import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

// The documented path for a host whose npm cannot write its global folder: a pinned temporary
// package, run exactly as setup.md prints it, to read the meshy-cli skill the 3D skills build on.
// HOME, the CLI config and the npm cache are all isolated; the API is loopback with a synthetic
// key. The npm registry is reached to populate the cache — that is inherent to testing this entry
// point, and a failure there is a real failure of the documented first-run path, never something to
// skip past.
const setupDoc = await readFile(new URL('../skills/meshy-3d-generation/references/setup.md', import.meta.url), 'utf8');
const documented = [...setupDoc.matchAll(/```bash\n([\s\S]*?)```/g)]
  .flatMap(match => match[1].split('\n'))
  .filter(line => line.startsWith('npm exec '));
assert.equal(documented.length, 1, 'setup.md documents exactly one temporary-package invocation');
const RUNNER = documented[0].split(' ').slice(0, 5);
assert.deepEqual(RUNNER, ['npm', 'exec', '--yes', '--package=meshy-cli@1.1.1', '--'], RUNNER.join(' '));
const DOCUMENTED_ARGS = documented[0].split(' ').slice(5);
assert.deepEqual(DOCUMENTED_ARGS, ['meshy', 'skills', 'read', 'meshy-cli', '--format', 'json']);
const STATUS = ['meshy', 'auth', 'status', '--format', 'json'];
// Shared between runs so only the first execution on a machine downloads the package.
const NPM_CACHE = join(tmpdir(), 'meshy-skill-runner-npm-cache');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const pkg = RUNNER[3].slice('--package='.length);

// The pinned version is published with the CLI release. Until then npm answers 404 (older npm:
// an empty result) for it, and the test waits; any other npm failure fails the test.
function published() {
  const view = spawnSync(npm, ['view', pkg, 'version'], { encoding: 'utf8', timeout: 60000, shell: process.platform === 'win32' });
  if (view.status !== 0 && /\bE404\b/.test(view.stderr)) return `pending: ${pkg} is not on npm yet`;
  assert.equal(view.status, 0, `npm view ${pkg} failed: ${view.stderr}`);
  return view.stdout.trim() === pkg.split('@')[1] ? false : `pending: ${pkg} is not on npm yet`;
}

async function harness(t, handler) {
  const root = await mkdtemp(join(tmpdir(), 'meshy-runner-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const server = createServer(handler);
  await new Promise((done, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', done); });
  t.after(() => new Promise(done => { server.close(done); server.closeAllConnections(); }));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const home = join(root, 'home'), config = join(root, 'config');
  const generation = join(root, 'generation'), printing = join(root, 'printing');
  await Promise.all([home, config, generation, printing, NPM_CACHE].map(dir => mkdir(dir, { recursive: true })));
  const env = {};
  for (const key of ['PATH', 'SystemRoot', 'SYSTEMROOT', 'WINDIR', 'PATHEXT', 'TMPDIR', 'TEMP', 'TMP']) if (process.env[key]) env[key] = process.env[key];
  Object.assign(env, {
    HOME: home, USERPROFILE: home, npm_config_cache: NPM_CACHE, npm_config_update_notifier: 'false',
    MESHY_CONFIG_DIR: config, MESHY_KEYRING: 'file', MESHY_KEYRING_SERVICE: 'meshy-skill-contract-test',
    MESHY_BASE_URL_V2: `${origin}/openapi/v2`, MESHY_CLI_NO_BROWSER: '1', MESHY_READ_TIMEOUT_MS: '5000',
    MESHY_CATALOG: 'embedded',
  });
  function run(args, cwd) {
    return new Promise((done, reject) => {
      const child = spawn(npm, args, { env, cwd, stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' });
      let stdout = '', stderr = '';
      const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('npm exec exceeded 180s')); }, 180000);
      child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
      child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
      child.once('error', error => { clearTimeout(timer); reject(error); });
      child.once('close', code => { clearTimeout(timer); done({ code, stdout, stderr }); });
    });
  }
  return { generation, printing, run };
}

test('the pinned temporary package is the CLI, reads the meshy-cli skill, forwards flags and exit codes, and shares one session across directories', { skip: published() }, async t => {
  const requests = [];
  const f = await harness(t, (req, res) => {
    requests.push({ path: req.url, auth: req.headers.authorization });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ balance: 42, monthly_credits: 0, permanent_credits: 42, monthly_resets_at: null }));
  });
  const exec = args => [...RUNNER.slice(1), ...args];

  const version = await f.run(exec(['meshy', '--version']), f.generation);
  assert.equal(version.code, 0, version.stderr);
  assert.match(version.stdout.trim(), /^1\.\d+\.\d+/, 'the temporary package is a supported 1.x');

  // The documented command, verbatim: the meshy-cli skill as this version carries it, offline.
  const skill = await f.run(exec(DOCUMENTED_ARGS), f.generation);
  assert.equal(skill.code, 0, skill.stderr);
  const read = JSON.parse(skill.stdout).result;
  assert.equal(read.path, 'SKILL.md');
  assert.match(read.content, /^---\nname: meshy-cli\n/, 'stdout stays a pure JSON envelope that carries the skill');
  assert.deepEqual(requests, [], 'reading the skill sends nothing');

  // With no credential anywhere, the CLI's own exit code survives npm.
  const missing = await f.run(exec(STATUS), f.generation);
  assert.equal(missing.code, 3, missing.stderr);
  assert.equal(JSON.parse(missing.stdout).result.authenticated, false, 'stdout stays a pure JSON envelope through npm exec');

  const stored = await f.run(exec(['meshy', 'auth', 'login', '--with-key', 'msy_synthetic_runner_key', '--format', 'json']), f.generation);
  assert.equal(stored.code, 0, stored.stderr);
  for (const cwd of [f.generation, f.printing]) {
    const status = await f.run(exec(STATUS), cwd);
    assert.equal(status.code, 0, status.stderr);
    assert.equal(JSON.parse(status.stdout).result.authenticated, true);
    const balance = await f.run(exec(['meshy', 'balance', 'get', '--format', 'json']), cwd);
    assert.equal(balance.code, 0, balance.stderr);
    assert.equal(JSON.parse(balance.stdout).result.balance, 42);
    assert.ok(![status.stdout, balance.stdout].join('').includes('msy_synthetic_runner_key'), 'no key is printed');
  }
  assert.deepEqual(requests.map(request => request.path), ['/openapi/v2/balance', '/openapi/v2/balance']);
  assert.ok(requests.every(request => request.auth === 'Bearer msy_synthetic_runner_key'),
    'one stored session serves both skills without another login');
});
