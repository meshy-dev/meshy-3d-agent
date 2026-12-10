import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { argv, bytes, glb, harness, json, output, pendingUntil, pick, png, readDoc, shellLines, skip } from './harness.mjs';

// Exercises commands extracted from the shipped printing references, not handwritten copies.
const printingDoc = readDoc('meshy-3d-printing/references/printing.md');
const creativeDoc = readDoc('meshy-3d-printing/references/creative-lab.md');
const doc = `${printingDoc}\n${creativeDoc}`;
const printing = shellLines(printingDoc);
const creative = shellLines(creativeDoc);
const lines = [...printing, ...creative];
const recipe = prefix => pick(lines, line => line.startsWith(`meshy ${prefix}`), `command ${prefix}`);
const PRODUCTS = ['figure', 'vinyl-figure', 'brick-figure', 'lamp', 'keychain', 'fridge-magnet', 'keycap'];
const OBJ = 'v 0 0 0\nv 1 0 0\nv 1 2 0\nv 0 2 0\nv 0 0 3\nv 1 0 3\nv 1 2 3\nv 0 2 3\nf 1 2 3 4\nf 5 8 7 6\nf 1 5 6 2\nf 4 3 7 8\nf 1 4 8 5\nf 2 6 7 3\n';

// A loopback v2 API that accepts every create, remembers the task, and answers
// GET /openapi/v2/tasks/{id} with it as SUCCEEDED, with output shaped by its route.
async function fixture(t) {
  const tasks = new Map();
  let origin;
  const f = await harness(t, (req, res) => {
    if (req.path.startsWith('/assets/')) {
      const name = req.path.split('/').at(-1);
      // The CLI checks a GLB's header on download, so a GLB asset is a real (empty) one.
      if (name.endsWith('.glb')) return bytes(res, req, glb());
      return bytes(res, req, Buffer.from(name.endsWith('.obj') ? OBJ : name.endsWith('.zip') ? 'PK\x03\x04synthetic-zip' : `synthetic ${name}`));
    }
    // Creative Lab: POST /openapi/creative-lab/PRODUCT/v1[/STAGE] answers {result: id}, and the task
    // is read back from that path plus the id, with its files at the top of the task object.
    const lab = req.method === 'POST' && req.path.match(/^\/openapi\/creative-lab\/([^/]+)\/v1(?:\/(prototype|build))?$/);
    if (lab) {
      const id = randomUUID();
      const [, product, stage = 'build'] = lab;
      const p = req.payload;
      const model_urls = product !== 'lamp' || stage !== 'build'
        ? { glb: `${origin}/assets/model.glb`, obj: `${origin}/assets/model.zip` }
        : p.output?.format === 'zip' ? { bundle_zip: `${origin}/assets/bundle.zip` }
        : { lamp_stl: `${origin}/assets/lamp.stl`, ...(p.options?.light_source_preset === 'none' ? {} : { base_stl: `${origin}/assets/base.stl` }) };
      // As the API returns them: a prototype's concept images, and a lamp build with model files only.
      const images = stage === 'prototype' ? { image_urls: [`${origin}/assets/concept.png`] }
        : product === 'lamp' ? {} : { thumbnail_url: `${origin}/assets/preview.png` };
      tasks.set(`${req.path}/${id}`, { id, type: `${product}-${stage}`, status: 'SUCCEEDED', progress: 100, model_urls, ...images });
      return json(res, 202, { result: id });
    }
    if (tasks.has(req.path)) return json(res, 200, tasks.get(req.path));
    // A Creative Lab stage's list is a plain array; these tests only read it empty.
    if (req.method === 'GET' && /^\/openapi\/creative-lab\/[^/]+\/v1(\/(prototype|build))?\?/.test(req.path)) return json(res, 200, []);
    if (req.method === 'POST') {
      const id = randomUUID();
      const path = req.path.replace(/^\/openapi\/v2\//, '');
      const output = { model_urls: { glb: `${origin}/assets/model.glb`, obj: `${origin}/assets/model.obj` } };
      if (path === 'print/analyze') { delete output.model_urls; output.printability = { status: 'healthy', error_count: 0, warning_count: 0, issue_count: 0 }; }
      if (path === 'print/repair') output.model_urls = { glb: `${origin}/assets/repaired.glb` };
      if (path === 'print/multi-color') output.model_urls = { '3mf': `${origin}/assets/multicolor.3mf` };
      if (path === 'print/split') output.model_urls = { glb: `${origin}/assets/parts.glb`, '3mf': `${origin}/assets/parts.3mf` };
      const type = path.replace('/', '-');
      tasks.set(id, { id, type, status: 'SUCCEEDED', progress: 100, input: req.payload, output });
      return json(res, 202, { id, type, status: 'PENDING', progress: 0, input: req.payload, output: null });
    }
    const id = req.path.match(/^\/openapi\/v2\/tasks\/([^/?]+)$/)?.[1];
    if (id && tasks.has(id)) return json(res, 200, tasks.get(id));
    json(res, 404, { type: 'invalid_request_error', code: 'not_found', message: 'no such task', doc_url: null });
  }, { apiKey: 'msy_synthetic_printing_key' });
  origin = f.origin;
  // The documented default job location, resolved the same way a user-named directory would be.
  const workspace = join(f.cwd, 'job output');
  await mkdir(workspace);
  const image = join(f.cwd, 'photo.png');
  await writeFile(image, png);
  const tokens = {
    WORKSPACE: workspace, JOB_DIR: join(workspace, 'meshy_output', 'owl'), INPUT_IMAGE: image,
    SOURCE_ID: 'source-task', ANALYSIS_ID: 'analysis-task', CURRENT_ID: 'repair-task', TEXT_ID: 'text-preview', TEXTURED_ID: 'textured-task',
    RESIZE_ID: 'resize-task',
    PROTOTYPE_ID: 'prototype-task', DESIGN_ID: 'design-task',
  };
  const ok = async (args, code = 0) => output(await f.run(args), code);
  const posts = () => f.requests.filter(r => r.method === 'POST');
  return { ...f, workspace, tokens, ok, posts, tasks };
}

test('printing recipes carry the JSON flag and an explicit workspace on writes, and no 0.x flags', () => {
  assert.ok(lines.length > 20);
  for (const line of lines) {
    const a = argv(line);
    assert.equal(a.slice(-2).join(' '), '--format json', `ends with --format json: ${line}`);
    for (const removed of ['--no-update-check', '--async', '--output-schema', '--project', '--stage', '--output-dir', '--resource']) {
      assert.ok(!a.includes(removed), `a 1.x recipe does not pass ${removed}: ${line}`);
    }
    if (a.some(x => ['prepare-print', '--output', '-o'].includes(x))) {
      assert.ok(a.includes('--workspace'), line);
      assert.equal(a[a.indexOf('--workspace') + 1], 'WORKSPACE', `the workspace is resolved from the request, not hardcoded: ${line}`);
    }
    assert.ok(!line.includes('meshy_output'), `no hardcoded output root: ${line}`);
  }
  assert.match(doc, /up to 100 MB/);
  assert.match(doc, /base_stl.*only if listed/);
  assert.match(doc, /model\.obj\.zip/);
});

const MULTI_VIEW_PROMPT = 'A single solid owl figurine on a broad flat base';

test('the documented white, analysis, repair, multicolor and split creates submit the expected payloads', { skip }, async t => {
  const f = await fixture(t);
  const creates = printing.filter(line => argv(line).includes('create'));
  assert.equal(creates.length, 13, 'review workflow coverage when adding/removing a recipe');
  let multiView = 0;
  for (const line of creates) {
    const args = argv(line, f.tokens);
    const before = f.posts().length;
    const result = await f.ok(args);
    assert.equal(result.result.submission.state, 'accepted');
    assert.equal(result.result.task.id, result.result.submission.task_id);
    assert.equal(f.posts().length, before + 1, `one documented create is exactly one submission: ${line}`);
    assert.equal(f.requests.at(-1).method, 'POST', 'a create returns without polling');
    const { path, payload: p, auth } = f.posts().at(-1);
    assert.equal(auth, 'Bearer msy_synthetic_printing_key');
    const resource = args[0] === 'print' ? `print/${args[1]}` : args[0];
    assert.equal(path, `/openapi/v2/${resource}`, line);
    switch (resource) {
      case 'image-to-3d':
      case 'multi-image-to-3d':
        assert.equal(p.should_texture, false, 'a white print is untextured');
        assert.equal(p.ai_model, 'meshy-7.1', 'the print geometry is named, not the default model');
        assert.equal(p.texture_model, undefined, 'an untextured model names no texture model');
        assert.deepEqual(p.target_formats, ['glb', 'obj']);
        if (p.image_url) assert.match(p.image_url, /^data:image\/png;base64,/);
        else assert.equal(p.input_task_id, 'design-task', 'the 3D create reuses the image task, no re-upload');
        break;
      case 'text-to-image':
      case 'image-to-image':
        // A reference image for a print: one model chosen up front, and multi-view never with a ratio.
        assert.equal(p.ai_model, 'gpt-image-2-5-flare');
        // printing.md's multi-view recipe is the short owl prompt; no other reference image asks for views.
        assert.equal(p.generate_multi_view === true, p.prompt === MULTI_VIEW_PROMPT, `multi-view only on the multi-view recipe: ${line}`);
        if (p.generate_multi_view === true) { multiView++; assert.equal(p.aspect_ratio, undefined); }
        if (resource === 'image-to-image') assert.match(p.reference_image_urls[0], /^data:image\/png;base64,/);
        break;
      case 'text-to-3d':
        // One call for a white print: no deprecated mode, untextured, so no texture model.
        assert.equal(p.mode, undefined, line); assert.equal(p.should_texture, false, 'a white print is untextured');
        assert.equal(p.ai_model, 'meshy-7.1', 'the print geometry is named, not the default model');
        assert.equal(p.texture_model, undefined); assert.deepEqual(p.target_formats, ['glb', 'obj']);
        break;
      case 'retexture':
        assert.equal(p.input_task_id, 'repair-task'); assert.equal(p.model_url, undefined);
        assert.equal(p.texture_model, 'meshy-7', 'a retexture names its texture model'); assert.ok(p.texture_prompt);
        break;
      case 'print/analyze': assert.deepEqual(p, { input_task_id: 'source-task' }); break;
      // Repair reads the analysis, so it thickens walls for the printer and size that were checked.
      case 'print/repair': assert.deepEqual(p, { input_task_id: 'analysis-task' }); break;
      // A multicolor 3MF keeps the size of a resized input, so the textured model is resized to the print height first.
      case 'resize': assert.deepEqual(p, { input_task_id: 'textured-task', resize_height: 0.1, origin_at: 'bottom' }); break;
      case 'print/multi-color': assert.deepEqual(p, { input_task_id: 'resize-task', max_colors: 4, max_depth: 4 }); break;
      case 'print/split':
        assert.equal(p.input_task_id, 'source-task'); assert.equal(p.mode, 'by_parts'); assert.equal(p.prompt, 'head, body, base');
        assert.equal(p.layout, 'on_plate'); assert.deepEqual(p.target_formats, ['glb', '3mf']);
        break;
      default: assert.fail(`unreviewed recipe resource: ${resource}`);
    }
  }
  assert.equal(multiView, 1, 'printing.md asks for front, side and back views when depth matters');
});

test('the documented image-first white model chains the approved image task into image-to-3d', { skip }, async t => {
  const f = await fixture(t);
  // The single-view reference image, the first text-to-image recipe in the section.
  const design = await f.ok(argv(printing.find(line => line.startsWith('meshy text-to-image create ')), f.tokens));
  const tokens = { ...f.tokens, DESIGN_ID: design.result.submission.task_id };
  const waited = await f.ok(argv(recipe('tasks wait DESIGN_ID '), tokens));
  assert.equal(waited.result.task.status, 'SUCCEEDED');
  await f.ok(argv(recipe('image-to-3d create --input-task-id DESIGN_ID '), tokens));
  const post = f.posts().at(-1);
  assert.equal(post.path, '/openapi/v2/image-to-3d');
  assert.equal(post.payload.input_task_id, tokens.DESIGN_ID, 'the 3D create reuses the image task, no re-upload');
  assert.equal(post.payload.image_url, undefined);
});

test('the white-model route recommends a reference image first and keeps text-to-3d as the quicker alternative', () => {
  const section = doc.slice(doc.indexOf('## 1. White geometry'), doc.indexOf('## 2. Analyze'));
  assert.ok(section.indexOf('meshy text-to-image create ') < section.indexOf('meshy text-to-3d create '), 'the image route comes first');
  assert.match(section, /recommend making a reference image first/);
  assert.match(section, /text-to-3d \(below\) named as the quicker alternative/);
  assert.match(section, /--generate-multi-view /);
});

test('the documented white-model wait and download save the OBJ and its sidecar into the job folder', { skip }, async t => {
  const f = await fixture(t);
  const created = await f.ok(argv(recipe('text-to-3d create --prompt '), f.tokens));
  const id = created.result.submission.task_id;
  const tokens = { ...f.tokens, TEXT_ID: id, CURRENT_ID: id };
  await f.ok(argv(recipe('tasks wait TEXT_ID '), tokens));
  const saved = await f.ok(argv(recipe('download CURRENT_ID --asset model_urls.obj '), tokens));
  assert.deepEqual(saved.result.downloads.files.map(file => file.key), ['model_urls.obj']);
  const folder = join(f.tokens.JOB_DIR, 'white-model');
  assert.equal(await readFile(join(folder, 'model.obj'), 'utf8'), OBJ);
  assert.equal(JSON.parse(await readFile(join(folder, 'meta.json'), 'utf8')).task.id, id, 'the sidecar records the task');
});

test('repair lineage, carried by task ID, feeds retexture and multicolor, and the split recipe delivers its parts', { skip }, async t => {
  const f = await fixture(t);
  const analyzed = await f.ok(argv(recipe('print analyze create '), f.tokens));
  const at = { ...f.tokens, ANALYSIS_ID: analyzed.result.submission.task_id };
  const report = await f.ok(argv(recipe('tasks wait ANALYSIS_ID '), at));
  assert.equal(report.result.task.output.printability.status, 'healthy', 'printing.md reads result.task.output.printability');
  // Exercise repair as an explicitly chosen test branch; a healthy report does not trigger it.
  const repairId = (await f.ok(argv(recipe('print repair create '), at))).result.submission.task_id;
  assert.equal(f.posts().at(-1).payload.input_task_id, at.ANALYSIS_ID, 'repair takes the analysis task, not the source model');
  const rt = { ...at, REPAIR_ID: repairId, CURRENT_ID: repairId };
  await f.ok(argv(recipe('tasks wait REPAIR_ID '), rt));
  const textureId = (await f.ok(argv(recipe('retexture create '), rt))).result.submission.task_id;
  const tt = { ...rt, TEXTURED_ID: textureId };
  await f.ok(argv(lines.find(line => line.startsWith('meshy tasks wait TEXTURED_ID ')), tt));
  // The face count is checked on the saved textured GLB before the paid resize, with no request.
  const before = f.posts().length;
  await f.ok(argv(recipe('download TEXTURED_ID '), tt));
  const gate = await f.ok(argv(recipe('inspect faces --model '), tt));
  assert.equal(gate.result.limit, 8000000, 'the multicolor face limit');
  assert.equal(gate.result.source.path, join(f.tokens.JOB_DIR, `check-${textureId}.glb`));
  assert.equal(f.posts().length, before, 'counting faces creates nothing');
  assert.ok(printingDoc.indexOf('meshy inspect faces --model') < printingDoc.indexOf('meshy resize create'), 'faces are counted before the paid resize');
  const resizeId = (await f.ok(argv(recipe('resize create '), tt))).result.submission.task_id;
  const zt = { ...tt, RESIZE_ID: resizeId };
  await f.ok(argv(recipe('tasks wait RESIZE_ID '), zt));
  const multiId = (await f.ok(argv(recipe('print multi-color create '), zt))).result.submission.task_id;
  const mt = { ...zt, MULTICOLOR_ID: multiId };
  await f.ok(argv(recipe('tasks wait MULTICOLOR_ID '), mt));
  const download = await f.ok(argv(recipe('download MULTICOLOR_ID '), mt));
  assert.deepEqual(download.result.downloads.files.map(file => file.key), ['model_urls.3mf']);
  assert.equal(existsSync(join(f.tokens.JOB_DIR, 'multicolor', 'model.3mf')), true);
  const retexturePost = f.posts().find(r => r.path.endsWith('/retexture'));
  assert.equal(retexturePost.payload.input_task_id, repairId, 'retexture takes the repair task, not the original mesh');
  assert.equal(f.posts().find(r => r.path.endsWith('/resize')).payload.input_task_id, textureId, 'the resize takes the textured task');
  assert.equal(f.posts().find(r => r.path.endsWith('/print/multi-color')).payload.input_task_id, resizeId, 'multicolor takes the resize, so the 3MF has its height');
  // Without a way to read the 3MF, the resize's GLB is measured instead; the documented download saves it.
  const check = await f.ok(argv(recipe('download RESIZE_ID '), mt));
  assert.deepEqual(check.result.downloads.files.map(file => file.key), ['model_urls.glb']);
  assert.equal(existsSync(join(f.tokens.JOB_DIR, 'check-resize-task.glb')), false, 'the check file is named after the real resize ID');
  assert.equal(existsSync(join(f.tokens.JOB_DIR, `check-${resizeId}.glb`)), true);

  const splitId = (await f.ok(argv(recipe('print split create '), f.tokens))).result.submission.task_id;
  const st = { ...f.tokens, SPLIT_ID: splitId };
  await f.ok(argv(recipe('tasks wait SPLIT_ID '), st));
  const parts = await f.ok(argv(recipe('download SPLIT_ID '), st));
  assert.deepEqual(parts.result.downloads.files.map(file => file.key), ['model_urls.3mf']);
  assert.equal(existsSync(join(f.tokens.JOB_DIR, 'parts', 'model.3mf')), true);
});

// A user who already has geometry must not be pushed through authentication or a balance check.
const localPending = pendingUntil('mesh', 'prepare-print') || pendingUntil('slicer', 'detect');
test('the documented local-only route runs with no credential, makes no request, and prepares a Z-up file at the asked height', { skip: localPending }, async t => {
  const f = await harness(t, (req, res) => json(res, 500, { message: 'local work must not call the API' }), { apiKey: null, dirs: ['我的模型'] });
  const source = join(f.cwd, 'my cat.obj');
  await writeFile(source, OBJ);
  const ready = join(f.cwd, 'cat-75mm.obj');
  const detect = output(await f.run(argv(recipe('slicer detect'))));
  assert.equal(detect.ok, true, 'an empty slicer list is still a successful answer');
  output(await f.run(argv(recipe('mesh prepare-print '), { SOURCE_OBJ: source, OUTPUT_FILE: ready, WORKSPACE: f.cwd })));
  assert.equal(await readFile(source, 'utf8'), OBJ, 'the source is not overwritten');
  const vertices = (await readFile(ready, 'utf8')).split('\n').filter(line => line.startsWith('v '))
    .map(line => line.split(/\s+/).slice(1).map(Number));
  const bounds = [0, 1, 2].map(axis => [Math.min(...vertices.map(v => v[axis])), Math.max(...vertices.map(v => v[axis]))]);
  assert.deepEqual(bounds, [[-18.75, 18.75], [-56.25, 56.25], [0, 75]], 'Y-up becomes Z-up, centred, grounded and 75 mm tall');
  assert.deepEqual(f.requests, [], 'no API call, no balance check, no login is triggered by local work');
});

// creative-lab.md. The command shapes follow the CLI's Creative Lab commands; these tests run once the CLI has them.
const creativePending = pendingUntil('creative-lab');

test('the documented Creative Lab creates submit one request each with the product payload', { skip: creativePending }, async t => {
  const f = await fixture(t);
  const creates = creative.filter(line => argv(line).includes('create'));
  let count = 0;
  for (const line of creates) {
    for (const product of line.includes('PRODUCT') ? PRODUCTS : [null]) {
      const before = f.posts().length;
      const result = await f.ok(argv(line, { ...f.tokens, PRODUCT: product }));
      assert.equal(result.result.submission.state, 'accepted');
      assert.equal(f.posts().length, before + 1, 'one documented create is exactly one submission');
      const { path, payload: p } = f.posts().at(-1);
      const args = argv(line, { PRODUCT: product });
      const name = args[1], stage = args[2];
      assert.match(path, new RegExp(`/creative-lab/${name}\\b`), line);
      if (name === 'fidget-collapsible' || stage === 'prototype') {
        assert.match(p.image_url, /^data:image\/png;base64,/);
        if (name === 'fidget-pixel') assert.equal(p.type, 'person');
      } else {
        assert.equal(p.input_task_id, 'prototype-task');
        if (name === 'figure') { assert.equal(p.output, undefined); assert.equal(p.options, undefined); }
        if (name === 'lamp') assert.deepEqual(p.options, { diameter_mm: 180, light_source_preset: 'none' });
        if (name === 'keychain') assert.equal(p.options.size_mm, 50);
        if (name === 'fridge-magnet') assert.equal(p.options.size_mm, 60);
        if (name === 'keycap') assert.equal(p.candidate_id, 'CANDIDATE_ID');
      }
      count++;
    }
  }
  assert.equal(count, 15, 'all documented Creative Lab create variants were exercised');
});

test('Creative Lab downloads pick the listed key: optional lamp base, bundles and relief OBJ archives', { skip: creativePending }, async t => {
  const f = await fixture(t);
  for (const variant of ['lamp-none', 'lamp-zip', 'keychain']) {
    const product = variant.startsWith('lamp') ? 'lamp' : variant;
    const create = argv(recipe(`creative-lab ${product} build create `), f.tokens);
    if (variant === 'lamp-zip') { create[create.indexOf('--model-format') + 1] = 'zip'; create.splice(-2, 0, '--include-result-json'); }
    const id = (await f.ok(create)).result.submission.task_id;
    const tokens = { ...f.tokens, PRODUCT: product, BUILD_ID: id };
    await f.ok(argv(recipe('creative-lab PRODUCT build wait '), tokens));
    const list = await f.ok(argv(recipe('creative-lab PRODUCT build download BUILD_ID --list '), tokens));
    const keys = list.result.files.map(file => file.key);
    if (variant === 'lamp-none') assert.ok(!keys.some(key => key.endsWith('base_stl')), 'a sealed shade lists no fixture mount');
    const pickKey = suffix => keys.find(key => key.endsWith(suffix));
    const download = argv(recipe('creative-lab lamp build download BUILD_ID --asset '), { ...tokens, LAMP_STL_KEY: pickKey(variant === 'lamp-zip' ? 'bundle_zip' : product === 'lamp' ? 'lamp_stl' : 'obj') });
    download[1] = product;
    download[download.indexOf('-o') + 1] = join(f.tokens.JOB_DIR, variant);
    const files = (await f.ok(download)).result.downloads.files;
    assert.equal(files.length, 1);
  }
});

test('Creative Lab keeps the job\'s own key, or takes the file a signed-in user saved; its lists are per stage, and a lamp build is previewed through its prototype', { skip: creativePending }, async t => {
  const f = await fixture(t);
  const sent = () => f.requests.slice(-1).map(r => [r.method, r.path, r.auth])[0];
  const check = recipe('creative-lab PRODUCT prototype list --page-size 1 ');
  const singleCheck = recipe('creative-lab fidget-collapsible list --page-size 1 ');
  // creative-lab.md: a job already on an API key (here the environment's) runs the checks as written.
  await f.ok(argv(check, { PRODUCT: 'figure' }));
  assert.deepEqual(sent(), ['GET', '/openapi/creative-lab/figure/v1/prototype?page_size=1', 'Bearer msy_synthetic_printing_key']);
  await f.ok(argv(singleCheck));
  assert.deepEqual(sent(), ['GET', '/openapi/creative-lab/fidget-collapsible/v1?page_size=1', 'Bearer msy_synthetic_printing_key']);

  // A signed-in job: the file the user wrote supplies the key, on every command of the page.
  delete f.env.MESHY_API_KEY;
  const keyFile = join(f.cwd, 'meshy key.env');
  await writeFile(keyFile, 'MESHY_API_KEY=msy_synthetic_file_key\n');
  const key = 'Bearer msy_synthetic_file_key';
  // creative-lab.md: the key file plus the job's own site, the base_url its auth status reported.
  const base = output(await f.run(['auth', 'status', '--api-key-file', keyFile, '--format', 'json'])).result.base_url;
  assert.equal(base, f.env.MESHY_BASE_URL_V2);
  const withKey = args => [...args, '--api-key-file', keyFile, '--base-url-v2', base];
  const before = f.requests.length;
  await f.ok(withKey(argv(check, { PRODUCT: 'figure' })));
  const reconcile = recipe('creative-lab PRODUCT STAGE list ');
  await f.ok(withKey(argv(reconcile, { PRODUCT: 'lamp', STAGE: 'build' })));
  await f.ok(withKey(argv(reconcile, { PRODUCT: 'fidget-collapsible' }).filter(word => word !== 'STAGE')));
  assert.deepEqual(f.requests.slice(before).map(r => [r.method, r.path, r.auth]), [
    ['GET', '/openapi/creative-lab/figure/v1/prototype?page_size=1', key],
    ['GET', '/openapi/creative-lab/lamp/v1/build?page_size=50', key],
    ['GET', '/openapi/creative-lab/fidget-collapsible/v1?page_size=50', key],
  ]);
  // creative-lab.md: never --profile next to the key file; the CLI refuses it before any request.
  output(await f.run(withKey(argv(reconcile, { PRODUCT: 'lamp', STAGE: 'build' })).concat('--profile', 'signed-in')), 2);
  assert.equal(f.requests.length, before + 3);

  // A lamp STL build lists no image: its preview comes from the prototype it was built from.
  const prototype = (await f.ok(withKey(argv(recipe('creative-lab PRODUCT prototype create '), { ...f.tokens, PRODUCT: 'lamp' })))).result.submission.task_id;
  const build = (await f.ok(withKey(argv(recipe('creative-lab lamp build create '), { ...f.tokens, PROTOTYPE_ID: prototype })))).result.submission.task_id;
  const list = argv(recipe('creative-lab PRODUCT STAGE download TASK_ID --list '), { PRODUCT: 'lamp' });
  const files = async (stage, id) => (await f.ok(withKey(list.map(word => word === 'STAGE' ? stage : word === 'TASK_ID' ? id : word)))).result.files.map(file => file.key);
  assert.ok(!(await files('build', build)).some(k => /image|thumbnail/.test(k)), 'the build has no image of its own');
  const image = (await files('prototype', prototype)).find(k => k.startsWith('image_urls'));
  assert.ok(image, 'the prototype lists its concept image');
  const save = argv(recipe('creative-lab PRODUCT STAGE download TASK_ID --asset '), { ...f.tokens, PRODUCT: 'lamp', STAGE: 'prototype', TASK_ID: prototype, IMAGE_KEY: image });
  const saved = (await f.ok(withKey(save))).result.downloads.files;
  assert.equal(saved.length, 1);
  assert.ok(saved[0].path.endsWith(join('job output', 'meshy_output', 'owl', `preview-${prototype}.png`)), 'the preview lands at the documented path in the workspace');
  // creative-lab.md: the preview write carries --workspace, so a path outside it is refused.
  const outside = save.map(word => word.startsWith(f.tokens.JOB_DIR) ? join(f.root, 'elsewhere.png') : word);
  output(await f.run(withKey(outside)), 11);

  // A job on a key stored in a profile that is not the active one keeps its --profile: without it
  // the command takes the active profile's key, another account's.
  output(await f.run(['auth', 'login', '--with-key', 'msy_synthetic_job_key', '--profile', 'job-key', '--format', 'json']));
  output(await f.run(['auth', 'login', '--with-key', 'msy_synthetic_other_key', '--profile', 'other', '--format', 'json']));
  await f.ok([...argv(check, { PRODUCT: 'figure' }), '--profile', 'job-key']);
  assert.deepEqual(sent(), ['GET', '/openapi/creative-lab/figure/v1/prototype?page_size=1', 'Bearer msy_synthetic_job_key']);
  await f.ok(argv(check, { PRODUCT: 'figure' }));
  assert.deepEqual(sent(), ['GET', '/openapi/creative-lab/figure/v1/prototype?page_size=1', 'Bearer msy_synthetic_other_key']);
});
