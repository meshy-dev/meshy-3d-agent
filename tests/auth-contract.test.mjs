import assert from 'node:assert/strict';
import { chmod, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { test } from 'node:test';
import { argv, cliDoc, cliSkillPending, harness, json, output, pendingUntil, pick, readDoc, shellLines, skip } from './harness.mjs';

// The sign-in the 3D skills build on: the meshy-cli skill's auth.md, as the CLI under test carries
// it, run as documented against a loopback authorization server and v2 API. No real account,
// browser, paid endpoint or personal config is used.
const auth = cliSkillPending ? [] : shellLines(cliDoc('meshy-cli/references/auth.md'));
const documented = predicate => (cliSkillPending ? [] : argv(pick(auth, predicate, 'meshy-cli auth.md command')));
const skipAuth = cliSkillPending;
const LOGIN = documented(line => line === 'meshy auth login --format json');
const STATUS = documented(line => line.startsWith('meshy auth status '));
const BALANCE = documented(line => line === 'meshy balance get --format json');
const BALANCE_KEY_FILE = documented(line => line.includes('--api-key-file'));
const LOGIN_CN = documented(line => line.includes('--region cn'));
const INSTRUCTION = /To sign in, open (\S+) and enter the code (\S+)/;
// chmod cannot take write access away from root or on Windows.
const noChmod = process.platform === 'win32' || process.getuid?.() === 0 ? 'needs a POSIX user who can lose write access' : false;

// An access token shaped as the server's: a JWT whose iss is the server's origin. Nothing here checks the signature.
function mint(origin, name, lifetime) {
  const enc = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  return `${enc({ alg: 'RS256', typ: 'at+jwt' })}.${enc({ iss: origin, jti: name, iat: now, exp: now + lifetime })}.sig`;
}

// A Meshy authorization server and the free balance read on one origin. `state` steers it:
// `answers` are the token endpoint's replies to device-code polls before it issues tokens,
// `lifetime` the first login's token lifetime, `refresh` 'ok' or an OAuth error code.
function authServer(state) {
  state.issued = [];
  return (req, res) => {
    const origin = state.origin;
    if (req.path === '/.well-known/oauth-authorization-server') {
      return json(res, 200, {
        issuer: origin, token_endpoint: `${origin}/oauth/token`, revocation_endpoint: `${origin}/oauth/revoke`,
        ...(state.noDevice ? {} : { device_authorization_endpoint: `${origin}/oauth/device_authorization` }),
        grant_types_supported: ['refresh_token', 'urn:ietf:params:oauth:grant-type:device_code'],
      });
    }
    if (req.path === '/oauth/device_authorization') {
      return json(res, 200, {
        device_code: 'synthetic-device-code-never-shown', user_code: state.userCode ?? 'WXYZ-1234',
        verification_uri: state.verificationUri ?? 'https://www.meshy.ai/oauth/device',
        verification_uri_complete: `${state.verificationUri ?? 'https://www.meshy.ai/oauth/device'}?user_code=${state.userCode ?? 'WXYZ-1234'}`,
        expires_in: 300, interval: 1,
      });
    }
    if (req.path === '/oauth/token') {
      const form = new URLSearchParams(req.payload);
      assert.equal(form.get('client_id'), 'meshy-cli');
      if (form.get('grant_type') === 'refresh_token' && state.refresh !== 'ok') return json(res, 400, { error: state.refresh });
      if (form.get('grant_type') !== 'refresh_token' && state.answers?.length) {
        const answer = typeof state.answers[0] === 'function' ? state.answers.shift()() : state.answers.shift();
        if (answer) return json(res, 400, { error: answer });
      }
      const n = state.issued.length + 1;
      const lifetime = n === 1 ? (state.lifetime ?? 3600) : 3600;
      const tokens = { access_token: mint(origin, `access-${n}`, lifetime), refresh_token: `synthetic-refresh-${n}`, token_type: 'Bearer', expires_in: lifetime, user_id: 'synthetic-user' };
      state.issued.push(tokens);
      return json(res, 200, tokens);
    }
    if (req.path === '/openapi/v2/balance') return json(res, 200, { balance: 42, monthly_credits: 10, permanent_credits: 32, monthly_resets_at: null });
    // Creative Lab takes an API key; a login's token, restricted to the scopes it was granted, is refused.
    if (req.path.startsWith('/openapi/creative-lab/')) {
      if (!req.auth?.startsWith('Bearer msy_')) return json(res, 403, { type: 'permission_error', code: 'scope_not_granted', message: 'credential lacks the required scope', doc_url: null });
      return json(res, 200, []);
    }
    json(res, 404, { type: 'invalid_request_error', code: 'route_not_found', message: 'no such route', doc_url: null });
  };
}

async function fixture(t, state = {}) {
  const f = await harness(t, authServer(state), { apiKey: null, dirs: ['generation', 'printing'] });
  state.origin = f.origin;
  return { ...f, state, generation: f.paths[0], printing: f.paths[1] };
}

const secretsIn = (state, ...outputs) => {
  const text = outputs.map(o => `${o.stdout}${o.stderr}`).join('');
  return ['synthetic-device-code-never-shown', ...state.issued.flatMap(t => [t.access_token, t.refresh_token])].filter(s => text.includes(s));
};

// CLI-level contract only: delayed synthetic approval completes the original process.
// This does NOT prove an agent keeps its turn alive; that needs a host behavioral check.
test('the documented login shows the link and code while it waits, and one stored session then serves both skills', { skip: skipAuth }, async t => {
  let seen = false;
  const pending = () => { assert.equal(seen, true, 'the user can read the instruction while the login waits'); return 'authorization_pending'; };
  const f = await fixture(t, { answers: [pending, pending] });
  const login = await f.run(LOGIN, { onStderr: text => { if (INSTRUCTION.test(text)) seen = true; } });
  const envelope = output(login);
  assert.equal(envelope.command, 'auth.login');
  assert.equal(envelope.result.status, 'logged_in');
  assert.equal(envelope.result.kind, 'oauth');
  const [, url, code] = INSTRUCTION.exec(login.stderr);
  assert.equal(url, 'https://www.meshy.ai/oauth/device', 'the verification URL is shown verbatim');
  assert.equal(code, 'WXYZ-1234', 'the user code is shown verbatim');
  assert.equal(f.state.answers.length, 0, 'the same process survives multiple pending polls');
  assert.equal(f.requests.filter(r => r.path === '/oauth/device_authorization').length, 1);

  // The original request continues in the other skill's working directory, with no new flow.
  const before = f.requests.length;
  const status = output(await f.run(STATUS, { cwd: f.printing }));
  assert.equal(status.result.authenticated, true);
  assert.equal(status.result.source, 'file');
  assert.equal(status.result.kind, 'oauth');
  assert.equal(f.requests.length, before, 'auth status only reads the stored credential');
  const balance = output(await f.run(BALANCE, { cwd: f.printing }));
  assert.equal(balance.result.balance, 42);
  assert.deepEqual(f.requests.slice(before).map(r => [r.path, r.auth]), [['/openapi/v2/balance', `Bearer ${f.state.issued[0].access_token}`]]);
  assert.deepEqual(secretsIn(f.state, login, status, balance), [], 'no device code or token is printed');
});

test('status reports a missing credential as exit 3 and says where a present one came from, without a request', { skip: skipAuth }, async t => {
  const f = await fixture(t);
  const missing = output(await f.run(STATUS), 3);
  assert.equal(missing.ok, false);
  assert.equal(missing.error.code, 'auth');
  assert.equal(missing.result.authenticated, false);
  assert.deepEqual(missing.result.profiles, [], 'nothing is stored: the one case that starts a first login');
  const env = output(await f.run(STATUS, { extraEnv: { MESHY_API_KEY: 'msy_synthetic_env_key' } }));
  assert.equal(env.result.source, 'env');
  assert.equal(env.result.kind, 'api_key');
  await writeFile(join(f.generation, '.env'), 'MESHY_API_KEY=msy_synthetic_key_file\n', { mode: 0o600 });
  const keyFile = output(await f.run([...STATUS, '--api-key-file', './.env']));
  assert.equal(keyFile.result.source, 'env-file');
  assert.deepEqual(f.requests, [], 'auth status never calls the API');

  // auth.md section 4: the key file is verified with the free balance call, and never printed.
  const balance = await f.run(BALANCE_KEY_FILE);
  assert.equal(output(balance).result.balance, 42);
  assert.deepEqual(f.requests.map(r => [r.path, r.auth]), [['/openapi/v2/balance', 'Bearer msy_synthetic_key_file']]);
  assert.ok(![balance.stdout, balance.stderr, keyFile.stdout].join('').includes('msy_synthetic_key_file'));

  // auth.md section 1: a key stored in a profile is source file, like a stored login; kind tells
  // them apart, so a refused key is reported instead of starting a login.
  output(await f.run(['auth', 'login', '--with-key', 'msy_synthetic_stored_key', '--profile', 'existing-key', '--format', 'json']));
  const stored = output(await f.run(STATUS));
  assert.deepEqual([stored.result.source, stored.result.kind, stored.result.profile], ['file', 'api_key', 'existing-key']);
});

// INSTALL.md, Step 3, and meshy-cli's auth.md, section 1: a stored login whose key this shell cannot
// read is not a missing login. Status still lists the profile, without needs_login; nothing is
// sent; the login the CLI names keeps the profile; and once the key can be read again, the same
// login works with no new sign-in.
test('a stored login whose key cannot be read is listed, sends nothing, and works again once the key is back', { skip: skipAuth }, async t => {
  const f = await fixture(t);
  // A production API base and this loopback one keep separate credentials files; both are sealed
  // under the one key in the config folder. The production side is only read, never called.
  const production = { MESHY_BASE_URL_V2: '' };
  const store = ['auth', 'login', '--with-key', 'msy_synthetic_sealed_key', '--profile', 'work', '--format', 'json'];
  output(await f.run(store, { extraEnv: production }));
  output(await f.run(store));
  const masterKey = join(f.config, 'master.key');
  const key = await readFile(masterKey);
  await writeFile(masterKey, Buffer.alloc(32, 7).toString('base64'), { mode: 0o600 }); // not the key that sealed them

  for (const extraEnv of [production, {}]) {
    const status = output(await f.run(STATUS, { extraEnv }), 3);
    assert.equal(status.error.code, 'auth');
    assert.equal(status.result.authenticated, false);
    assert.deepEqual(status.result.profiles, ['work'], 'the stored profile is still listed');
    assert.equal(status.result.needs_login, undefined, 'the site did not refuse it');
    assert.match(status.error.message, /^The stored login cannot be read/);
    assert.match(status.error.message, /does not match the file key/, 'the reason the skills act on');
  }
  const named = output(await f.run(STATUS, { extraEnv: production }), 3);
  assert.equal(named.error.recovery.command, 'meshy auth login --profile work --region global', 'the login it names keeps the profile and the region it was stored for');

  const balance = output(await f.run(BALANCE), 3);
  assert.equal(balance.error.code, 'auth');
  assert.match(balance.error.message, /^The stored login cannot be read/);
  assert.deepEqual(f.requests, [], 'the site is never asked');

  await writeFile(masterKey, key, { mode: 0o600 }); // the key that sealed them is back
  assert.equal(output(await f.run(BALANCE)).result.balance, 42);
  assert.deepEqual(f.requests.map(r => [r.path, r.auth]), [['/openapi/v2/balance', 'Bearer msy_synthetic_sealed_key']]);
});

test('an expired login is refreshed once and reused from the other directory; a refused refresh asks for a new login', { skip: skipAuth }, async t => {
  const f = await fixture(t, { lifetime: 1, refresh: 'ok' });
  output(await f.run(LOGIN));
  await sleep(1100); // the first access token has expired
  const first = output(await f.run(BALANCE));
  assert.equal(first.result.balance, 42);
  const second = output(await f.run(BALANCE, { cwd: f.printing }));
  assert.equal(second.result.balance, 42);
  const tokenCalls = f.requests.filter(r => r.path === '/oauth/token');
  assert.equal(tokenCalls.filter(r => r.payload.includes('grant_type=refresh_token')).length, 1, 'one refresh serves both directories');
  const rotated = `Bearer ${f.state.issued[1].access_token}`;
  assert.deepEqual(f.requests.filter(r => r.path === '/openapi/v2/balance').map(r => r.auth), [rotated, rotated]);
  const files = await readdir(f.config);
  const store = await readFile(join(f.config, files.find(name => name.startsWith('credentials'))), 'utf8');
  for (const secret of [f.state.issued[1].access_token, f.state.issued[1].refresh_token]) {
    assert.ok(!store.includes(secret), 'the rotated tokens are stored sealed, never in the clear');
  }

  // auth.md section 1: once the site refuses the login, the command is exit 3 and status says needs_login.
  f.state.refresh = 'invalid_grant';
  f.state.issued.length = 0;
  f.state.lifetime = 1;
  output(await f.run(LOGIN));
  await sleep(1100);
  const refused = output(await f.run(BALANCE), 3);
  assert.equal(refused.error.code, 'auth');
  const status = output(await f.run(STATUS, { cwd: f.printing }), 3);
  assert.equal(status.result.authenticated, false);
  assert.ok(status.result.needs_login, 'status says the site stopped accepting the stored login');
});

// auth.md section 2, "Failure branches": each failure is told apart by its exit code and error.
test('a denied code, a blocked network and a site without device sign-in fail differently, and never touch a paid endpoint', { skip: skipAuth }, async t => {
  const denied = await fixture(t, { answers: ['access_denied'] });
  const login = await denied.run(LOGIN);
  const envelope = output(login, 3);
  assert.equal(envelope.error.code, 'auth');
  assert.equal(envelope.error.details.oauth_error, 'access_denied', 'the OAuth reason is machine-readable');
  assert.match(login.stderr, INSTRUCTION, 'the code was shown before the denial');
  assert.deepEqual(denied.requests.map(r => r.path), ['/.well-known/oauth-authorization-server', '/oauth/device_authorization', '/oauth/token']);

  const unreachable = await fixture(t);
  const offline = await unreachable.run(LOGIN, { extraEnv: { MESHY_BASE_URL_V2: 'http://127.0.0.1:9/openapi/v2' } });
  const network = output(offline, 7);
  assert.equal(network.error.code, 'network');
  assert.match(network.error.message, /OAuth metadata/);
  assert.doesNotMatch(offline.stderr, INSTRUCTION, 'no code appears before the network failure');

  const keyOnly = await fixture(t, { noDevice: true });
  const noDevice = output(await keyOnly.run(LOGIN), 3);
  assert.equal(noDevice.error.code, 'auth');
  assert.equal(noDevice.error.recovery.action, 'use_api_key');
  assert.ok(keyOnly.requests.every(r => !r.path.startsWith('/openapi/v2/')));
});

// auth.md sections 2 and 3: a sandbox that cannot write the store stops before the user approves anything.
test('a store the CLI cannot write: a login fails with exit 11 before a code is shown, and a login due for a refresh exits 3 without sending one', { skip: skipAuth || noChmod }, async t => {
  const f = await fixture(t, { lifetime: 1, refresh: 'ok' });
  output(await f.run(LOGIN));
  await chmod(f.config, 0o500);
  try {
    const deviceRequests = f.requests.filter(r => r.path === '/oauth/device_authorization').length;
    const login = await f.run(LOGIN);
    const local = output(login, 11);
    assert.equal(local.error.code, 'local_io');
    assert.doesNotMatch(login.stderr, INSTRUCTION, 'the user is not asked to approve a login that cannot be stored');
    assert.equal(f.requests.filter(r => r.path === '/oauth/device_authorization').length, deviceRequests);

    await sleep(1100); // the stored token is due for a refresh
    const due = output(await f.run(BALANCE), 3);
    assert.equal(due.error.code, 'auth');
    // auth.md section 1: told apart from a refused login by its message, with no login to run;
    // status still shows the stored login, so the kind alone would not say it.
    assert.match(due.error.message, /refresh, which needs to write the credentials file/);
    assert.equal(due.error.recovery, null);
    assert.match(due.error.hint, /outside a sandbox/);
    const status = output(await f.run(STATUS));
    assert.deepEqual([status.result.kind, status.result.source], ['oauth', 'file']);
    assert.equal(f.requests.filter(r => r.payload?.includes?.('grant_type=refresh_token')).length, 0, 'no refresh is sent that could not be kept');
  } finally {
    await chmod(f.config, 0o700); // let the harness remove the folder
  }
});

// Recipes written for the 0.x CLI must fail loudly with exit 2 instead of being ignored.
test('flags and commands the 1.x CLI removed are usage errors, not silent no-ops', { skip }, async t => {
  const f = await fixture(t);
  for (const args of [
    ['text-to-3d', 'create', '--mode', 'preview', '--prompt', 'x', '--async'],
    ['auth', 'login', '--device'],
    ['auth', 'login', '--no-wait'],
    ['balance', 'get', '--output-schema', 'v1'],
    ['tasks', 'wait', 'task', '--project', 'dir'],
    ['download', '--resource', 'text-to-3d', '--task-id', 'task'],
    ['image-to-3d', 'create', '--image-url', 'https://example.com/a.png', '--should-texture', 'false'],
    ['project', 'init'],
  ]) {
    const result = output(await f.run([...args, '--format', 'json'], { extraEnv: { MESHY_API_KEY: 'msy_synthetic' } }), 2);
    assert.equal(result.error.code, 'usage', args.join(' '));
  }
  assert.deepEqual(f.requests, [], 'nothing is sent for a rejected command line');
});

// auth.md section 5: a user on the China site signs in with `--region cn`; the region sticks to the profile.
test('the documented China-site login signs in, and the region picks the hosts of later commands', { skip: skipAuth }, async t => {
  const f = await fixture(t, { verificationUri: 'https://www.meshy.cn/device', userCode: 'CNCN-1234' });
  const login = await f.run(LOGIN_CN);
  assert.equal(output(login).result.status, 'logged_in');
  assert.match(login.stderr, /To sign in, open https:\/\/www\.meshy\.cn\/device and enter the code CNCN-1234/);

  // With no explicit base URL the region picks the hosts; auth status reads them without a request.
  const bare = { MESHY_BASE_URL_V2: '' };
  const origin = async extra => output(await f.run(STATUS, { extraEnv: { ...bare, ...extra } })).result.base_url;
  output(await f.run(['auth', 'login', '--with-key', 'msy_synthetic_region_key', '--region', 'cn', '--format', 'json'], { extraEnv: bare }));
  assert.equal(await origin({}), 'https://api.meshy.cn/openapi/v2', 'later commands call the China host with no flag');
  output(await f.run(['auth', 'login', '--with-key', 'msy_synthetic_region_key', '--region', 'global', '--format', 'json'], { extraEnv: bare }));
  assert.equal(await origin({}), 'https://api.meshy.ai/openapi/v2', '--region global switches back');
  assert.equal(await origin({ MESHY_API_KEY: 'msy_synthetic', MESHY_REGION: 'cn' }), 'https://api.meshy.cn/openapi/v2', 'MESHY_REGION=cn is the API-key session variant');
});

// creative-lab.md, "Credentials: an API key": a login is refused with use_api_key and the refused
// create made no task; the free key check then runs on the key file the user saved.
const creative = shellLines(readDoc('meshy-3d-printing/references/creative-lab.md'));
const creativeLine = prefix => pick(creative, line => line.startsWith(`meshy ${prefix}`), `command ${prefix}`);
test('Creative Lab refuses a login with use_api_key, and the documented key check runs on the saved key', { skip: pendingUntil('creative-lab') || skipAuth }, async t => {
  const f = await fixture(t);
  output(await f.run(LOGIN));
  const create = argv(creativeLine('creative-lab PRODUCT prototype create '), { PRODUCT: 'figure', INPUT_IMAGE: 'https://assets.example/photo.png' });
  const refused = output(await f.run(create, { cwd: f.printing }), 1);
  assert.equal(refused.error.recovery.action, 'use_api_key');
  assert.equal(refused.error.http_status, 403);
  assert.equal(f.requests.filter(r => r.method === 'POST' && r.path.startsWith('/openapi/creative-lab/')).length, 1, 'one create, not retried');
  assert.deepEqual([refused.result.submission.state, refused.result.submission.task_id], ['rejected', null], 'the refused create made no task and is not an unknown submission');
  const keyFile = join(f.printing, 'meshy.env');
  await writeFile(keyFile, 'MESHY_API_KEY=msy_synthetic_creative_key\n');
  const before = f.requests.length;
  // creative-lab.md: a signed-in job's Creative Lab flags are the key file, without --profile.
  output(await f.run([...argv(creativeLine('creative-lab PRODUCT prototype list --page-size 1 '), { PRODUCT: 'figure' }), '--api-key-file', keyFile], { cwd: f.printing }));
  assert.deepEqual(f.requests.slice(before).map(r => [r.path, r.auth]), [['/openapi/creative-lab/figure/v1/prototype?page_size=1', 'Bearer msy_synthetic_creative_key']]);
});
