import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Shared by the contract tests. Run them with
//   MESHY_CLI_BIN=/absolute/path/to/meshy node --test tests/*.test.mjs
// where meshy is a Meshy CLI 1.x binary (`go build -o bin/meshy ./cmd/meshy` in the CLI repository).
// Nothing is installed and no real account is used: the API is a loopback server, the
// credentials are synthetic, and HOME and the CLI configuration live in a temporary folder.
export const cli = process.env.MESHY_CLI_BIN ? resolve(process.env.MESHY_CLI_BIN) : null;
export const skip = cli ? false : 'Set MESHY_CLI_BIN to a Meshy CLI 1.x executable';
// A release is 1.x; a binary built from source without a version stamp reports 0.0.0-dev.
export const SUPPORTED_VERSION = /^(1\.\d+\.\d+(-[0-9A-Za-z.]+)?|0\.0\.0-dev)$/;

// Commands the skills document that the CLI under test may not have yet. A test that needs
// one is skipped, with the command named, until the CLI ships it; then it runs unchanged.
let probeHome;
process.on('exit', () => { if (probeHome) rmSync(probeHome, { recursive: true, force: true }); });
// Help and `skills read` also load the catalog and resolve a site, so a probe gets its own empty
// configuration and the built-in catalog, like every other run: nothing personal is read, nothing is fetched.
function probeEnv() {
  probeHome ??= mkdtempSync(join(tmpdir(), 'meshy-skill-probe-'));
  const env = { PATH: process.env.PATH, HOME: probeHome, USERPROFILE: probeHome, MESHY_CONFIG_DIR: join(probeHome, 'config'),
    MESHY_KEYRING: 'file', MESHY_CATALOG: 'embedded', MESHY_BASE_URL_V2: 'http://127.0.0.1:9/openapi/v2', MESHY_CLI_NO_BROWSER: '1' };
  for (const name of ['SystemRoot', 'SYSTEMROOT', 'WINDIR', 'PATHEXT', 'TMPDIR', 'TEMP', 'TMP']) if (process.env[name]) env[name] = process.env[name];
  return env;
}
export function pendingUntil(...words) {
  if (!cli) return skip;
  const help = spawnSync(cli, [...words, '--help'], { encoding: 'utf8', env: probeEnv() });
  // An unknown command prints the root help, so look for this command's own usage line.
  return help.status === 0 && help.stdout.includes(`\n  meshy ${words.join(' ')}`)
    ? false : `pending: the CLI under test has no \`meshy ${words.join(' ')}\` yet`;
}

// The meshy-cli skill the 3D skills build on, as the CLI under test carries it (`meshy skills read`,
// from CLI 1.1.0; these skills need 1.1.1): its sign-in and recovery commands are the ones a job
// runs. Tests that run them are skipped, with the command named, under a CLI that does not carry it.
export const cliSkillPending = pendingUntil('skills', 'read');
export function cliDoc(path) {
  assert.ok(!cliSkillPending, cliSkillPending || 'unreachable');
  const read = spawnSync(cli, ['skills', 'read', path, '--format', 'json'], { encoding: 'utf8', env: probeEnv() });
  assert.equal(read.status, 0, `meshy skills read ${path}: ${read.stdout}${read.stderr}`);
  return JSON.parse(read.stdout).result.content;
}

export const readDoc = path => readFileSync(new URL(`../skills/${path}`, import.meta.url), 'utf8');
export const shellLines = doc => [...doc.matchAll(/```bash\n([\s\S]*?)```/g)]
  .flatMap(match => match[1].split('\n')).filter(line => line.startsWith('meshy '));

// Deliberately a restricted argv tokenizer, not shell eval. Fail when recipes acquire
// operators/substitution or multiline shell programs instead of silently skipping them.
// Upper-case placeholders (JOB_DIR, TASK_ID, ...) are replaced from `replacements`.
export function argv(line, replacements = {}) {
  assert.ok(!/[`$;|&<>\\]/.test(line), `recipe needs an explicit tokenizer update: ${line}`);
  const tokens = line.match(/"[^"\n]*"|'[^'\n]*'|[^\s"']+/g) ?? [];
  assert.equal(tokens.join(' '), line, `unsupported shell syntax: ${line}`);
  assert.equal(tokens.shift(), 'meshy');
  return tokens.map(token => {
    const unquoted = token.replace(/^(["'])(.*)\1$/, '$2');
    return unquoted.replace(/[A-Z][A-Z0-9_]+/g, key => replacements[key] ?? key);
  });
}

export function pick(lines, predicate, what) {
  const found = lines.filter(predicate);
  assert.equal(found.length, 1, `expected one matching documented ${what}`);
  return found[0];
}

export function json(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(value));
}

export function bytes(res, req, body) {
  res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': body.length });
  res.end(req.method === 'HEAD' ? undefined : body);
}

// A structurally valid GLB whose JSON holds `doc`.
export function glb(doc = { asset: { version: '2.0' } }) {
  const text = JSON.stringify(doc);
  const chunkJson = Buffer.from(text.padEnd(Math.ceil(text.length / 4) * 4, ' '), 'utf8');
  const header = Buffer.alloc(12);
  header.write('glTF', 0, 'ascii');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + chunkJson.length, 8);
  const chunk = Buffer.alloc(8);
  chunk.writeUInt32LE(chunkJson.length, 0);
  chunk.write('JSON', 4, 'ascii');
  return Buffer.concat([header, chunk, chunkJson]);
}

// A one-pixel PNG.
export const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9l8AAAAASUVORK5CYII=', 'base64');

let versionChecked = false;

// A loopback API, a private HOME and configuration folder, and a `run` that starts the CLI
// with only those. `respond(request, res)` answers every request; `request.payload` is the
// parsed JSON body (or the raw text of a form body). The CLI talks to the loopback through
// MESHY_BASE_URL_V2; OAuth metadata is read from the same origin.
export async function harness(t, respond, { apiKey = 'msy_synthetic_skill_test', dirs = ['work'] } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'meshy-skill-'));
  const home = join(root, 'home');
  const config = join(root, 'config');
  const paths = dirs.map(name => join(root, name));
  await Promise.all([home, config, ...paths].map(path => mkdir(path, { recursive: true })));
  const requests = [];
  const server = createServer(async (req, res) => {
    try {
      let text = '';
      for await (const chunk of req) text += chunk;
      const form = (req.headers['content-type'] ?? '').startsWith('application/x-www-form-urlencoded');
      const request = { method: req.method, path: req.url, auth: req.headers.authorization, payload: text ? (form ? text : JSON.parse(text)) : null };
      requests.push(request);
      await respond(request, res);
    } catch (error) {
      json(res, 500, { message: String(error) });
    }
  });
  await new Promise((done, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', done); });
  t.after(async () => {
    await new Promise(done => { server.close(done); server.closeAllConnections(); });
    await rm(root, { recursive: true, force: true });
  });
  const origin = `http://127.0.0.1:${server.address().port}`;
  // Allowlist launch essentials; no real credentials, proxies or personal config leak in.
  const env = {};
  for (const name of ['PATH', 'SystemRoot', 'SYSTEMROOT', 'WINDIR', 'PATHEXT', 'TMPDIR', 'TEMP', 'TMP']) {
    if (process.env[name]) env[name] = process.env[name];
  }
  Object.assign(env, {
    HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: join(home, '.config'), APPDATA: join(home, 'AppData'),
    MESHY_CONFIG_DIR: config, MESHY_KEYRING: 'file', MESHY_KEYRING_SERVICE: 'meshy-skill-contract-test',
    MESHY_BASE_URL_V2: `${origin}/openapi/v2`, MESHY_CLI_NO_BROWSER: '1', MESHY_READ_TIMEOUT_MS: '3000',
    // The commands come from the catalog built into the binary: no fetch of the docs site's spec,
    // and no detached refresh writing into the config folder after a run.
    MESHY_CATALOG: 'embedded',
  });
  if (apiKey) env.MESHY_API_KEY = apiKey;
  function run(args, { cwd = paths[0], extraEnv = {}, timeoutMs = 20000, onStderr } = {}) {
    return new Promise((done, reject) => {
      const child = spawn(cli, args, { cwd, env: { ...env, ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe'] });
      let stdout = '', stderr = '';
      const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error(`CLI exceeded ${timeoutMs}ms: ${args.join(' ')}`)); }, timeoutMs);
      child.stdout.setEncoding('utf8').on('data', data => { stdout += data; });
      child.stderr.setEncoding('utf8').on('data', data => { stderr += data; onStderr?.(stderr); });
      child.once('error', error => { clearTimeout(timer); reject(error); });
      child.once('close', code => { clearTimeout(timer); done({ code, stdout, stderr }); });
    });
  }
  if (!versionChecked) {
    const version = await run(['--version']);
    assert.equal(version.code, 0, version.stderr);
    assert.match(version.stdout.trim(), SUPPORTED_VERSION, 'these contracts target Meshy CLI 1.x');
    versionChecked = true;
  }
  return { root, home, config, paths, cwd: paths[0], origin, requests, env, run };
}

// The JSON envelope of a run that must exit with `code`.
export function output(result, code = 0) {
  assert.equal(result.code, code, result.stdout + result.stderr);
  const envelope = JSON.parse(result.stdout);
  assert.equal(envelope.schema_version, 'meshy.cli/v2');
  return envelope;
}
