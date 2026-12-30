import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { argv, bytes, cliDoc, cliSkillPending, glb, harness, json, output, pendingUntil, pick, png, readDoc, shellLines, skip } from './harness.mjs';

// The command text comes from the shipped recipes; the CLI under test sends it to a loopback API.
const markdown = ['pipelines.md', 'animation.md'].map(name => readDoc(`meshy-3d-generation/references/${name}`)).join('\n');
const commands = shellLines(markdown);
const deliveryCommands = shellLines(readDoc('meshy-3d-generation/references/delivery.md'));
const viewCommands = shellLines(readDoc('meshy-3d-generation/references/visual-hosts.md'));
const recipe = predicate => pick(commands, predicate, 'pipeline recipe');
const delivered = predicate => pick(deliveryCommands, predicate, 'delivery recipe');
const imageUri = `data:image/png;base64,${png.toString('base64')}`;
// Distinct bytes per view, so the request shows which photo went where.
const VIEWS = ['front', 'side', 'back'];
const viewImage = view => Buffer.concat([png, Buffer.from(view)]);
const viewUri = view => `data:image/png;base64,${viewImage(view).toString('base64')}`;
// Fields the v1 API took that v2 refuses; a recipe must never send them again.
const V1_ONLY = ['model_type', 'text_style_prompt', 'enable_original_uv', 'image_style_url', 'remove_background'];

// A v2 task object, as GET /openapi/v2/tasks/{id} returns it.
const task = (id, output = null, status = 'SUCCEEDED') => ({
  id, type: 'text-to-3d-preview', status, progress: status === 'SUCCEEDED' ? 100 : 40, input: {}, output,
});

async function fixture(t, respond) {
  const f = await harness(t, respond, { dirs: ['working directory'] });
  // The default job location; a user-named path is exercised by its own test below.
  const workspace = join(f.cwd, 'meshy_output');
  const image = join(f.cwd, 'reference photo.png');
  await writeFile(image, png);
  const view = name => join(f.cwd, `${name} view.png`);
  await Promise.all(VIEWS.map(name => writeFile(view(name), viewImage(name))));
  const replacements = {
    PHOTO_PATH: image, IMAGE_PATH: image, FRONT_PATH: view('front'), SIDE_PATH: view('side'), BACK_PATH: view('back'),
    VIDEO: 'https://example.com/dance.mp4', ACTION_ID: '1', ACTION_IDS: '10,25,92', TASK_ID: 'source', SOURCE_ID: 'source', TEXTURED_ID: 'source',
    WORKSPACE: workspace, JOB_DIR: join(workspace, 'job'), OUTPUT_FILE: join(workspace, 'model.glb'),
  };
  // The documented workspace/job-folder pair for a location the user named themselves.
  async function userLocation(directory, fileName) {
    const ws = join(f.cwd, directory);
    await mkdir(ws, { recursive: true });
    return { WORKSPACE: ws, JOB_DIR: join(ws, 'meshy_output', 'job'), OUTPUT_FILE: join(ws, fileName) };
  }
  return { ...f, workspace, replacements, userLocation };
}

// The file server half of a fixture: model and preview bytes under /assets/.
function asset(req, res) {
  if (!req.path.startsWith('/assets/')) return false;
  bytes(res, req, req.path.endsWith('.png') ? png : glb());
  return true;
}

const route = args => `/openapi/v2/${args[0] === 'print' || args[1] === 'check' ? `${args[0]}/${args[1]}` : args[0]}`;

test('every documented generation create submits once, with the intended payload, models and route', { skip }, async t => {
  let accepted = 0;
  const f = await fixture(t, (req, res) => {
    if (req.method !== 'POST') return json(res, 500, { message: 'a create must not read anything' });
    accepted++;
    json(res, 202, { id: `accepted-${accepted}`, type: req.path.split('/').at(-1), status: 'PENDING', progress: 0, input: req.payload, output: null });
  });
  const creates = commands.filter(line => /^meshy \S+ (check )?create /.test(line));
  assert.equal(creates.length, 25, 'review workflow coverage when adding/removing a recipe');
  const pairs = new Set(); // geometry + texture model of each image recipe, checked against the guide below
  const sized = []; // the sized-delivery pair, in document order
  for (const line of creates) {
    const args = argv(line, f.replacements);
    const count = f.requests.length;
    const result = output(await f.run(args));
    assert.equal(f.requests.length, count + 1, `one request, no polling: ${line}`);
    const request = f.requests[count];
    assert.equal(request.method, 'POST', line);
    assert.equal(request.path, route(args), line);
    assert.equal(result.result.submission.state, 'accepted');
    assert.equal(result.result.submission.task_id, `accepted-${accepted}`);
    assert.equal(result.result.task.id, `accepted-${accepted}`, 'result.task is the accepted task object');
    assert.equal(result.result.task.status, 'PENDING', 'a create returns as soon as the task is accepted');
    const p = request.payload;
    for (const field of V1_ONLY) assert.equal(field in p, false, `${field} is a v1 field: ${line}`);
    switch (args[0]) {
      case 'text-to-3d':
        assert.deepEqual(p.target_formats, ['glb']);
        // One call on the default geometry model, textured like the image hero recipe; the
        // deprecated preview/refine pair (mode, preview_task_id) is not sent.
        assert.equal(p.mode, undefined, `no deprecated mode: ${line}`); assert.equal(p.preview_task_id, undefined, line);
        assert.equal(p.prompt, 'MODEL_DESCRIPTION'); assert.equal(p.ai_model, undefined, line);
        assert.equal(p.texture_model, 'meshy-7', `a textured create names its texture model: ${line}`);
        assert.equal(p.enable_pbr, true); assert.equal(p.texture_resolution, '4k');
        break;
      case 'image-to-3d':
        assert.deepEqual(p.target_formats, ['glb']);
        if (p.input_task_id) {
          assert.equal(p.input_task_id, 'IMAGE_TASK_ID'); assert.equal(p.should_texture, false);
          assert.equal(p.texture_model, undefined, 'an untextured model names no texture model'); assert.equal(p.ai_model, undefined);
          break;
        }
        assert.equal(p.image_url, imageUri, 'a local photo is sent inline');
        assert.notEqual(p.should_texture, false, line);
        assert.ok(p.texture_model, `a textured create names its texture model: ${line}`);
        if (p.ai_model === 'meshy-t2.5' || p.ai_model === 'meshy-smart-topology-latest') {
          // The game rows: Smart Topology painted by Meshy N1, a 2k base color with no PBR maps.
          assert.equal(p.texture_model, 'meshy-n1', line);
          assert.notEqual(p.enable_pbr, true, 'Meshy N1 makes no PBR maps');
          assert.ok([undefined, '2k'].includes(p.texture_resolution), 'Meshy N1 makes 2k only');
          if (p.ai_model === 'meshy-t2.5') { assert.equal(p.target_polycount, 10000); assert.equal(p.pose_mode, 'a-pose', 'the character to rig is posed'); }
          // The default low-poly model is Meshy T3 Preview, which makes quads unless told otherwise.
          // Meshy N1 paints those quads too; the price list prices Meshy N1 on its triangles.
          else assert.equal(p.topology, 'triangle', `the default low-poly model with Meshy N1 asks for the triangles the price list prices: ${line}`);
          pairs.add(`image-to-3d ${p.ai_model} ${p.texture_model}`);
        } else if (p.ai_model === 'meshy-6-lite') {
          assert.equal(p.texture_model, 'meshy-6-lite');
          assert.ok([undefined, '2k'].includes(p.texture_resolution), 'Meshy 6 Lite makes 2k only');
          pairs.add(`image-to-3d ${p.ai_model} ${p.texture_model}`);
        } else {
          assert.equal(p.ai_model, undefined, `the hero recipe runs the default model, meshy-7.5: ${line}`);
          assert.equal(p.texture_model, 'meshy-7'); assert.equal(p.enable_pbr, true); assert.equal(p.texture_resolution, '4k');
          pairs.add(`image-to-3d meshy-7.5 ${p.texture_model}`);
        }
        break;
      case 'multi-image-to-3d':
        assert.deepEqual(p.target_formats, ['glb']);
        if (p.input_task_id) { assert.equal(p.input_task_id, 'VIEWS_TASK_ID'); assert.equal(p.should_texture, false); assert.equal(p.image_urls, undefined); assert.equal(p.texture_model, undefined); break; }
        assert.deepEqual(p.image_urls, VIEWS.map(viewUri), 'one repeated flag per photo, front view first');
        assert.equal(p.ai_model, undefined, 'the default model, meshy-7.5'); assert.equal(p.texture_model, 'meshy-7'); assert.equal(p.enable_pbr, true); assert.equal(p.texture_resolution, '4k');
        pairs.add(`multi-image-to-3d meshy-7.5 ${p.texture_model}`);
        break;
      case 'retexture':
        assert.equal(p.input_task_id, 'source'); assert.equal(p.texture_model, 'meshy-7'); assert.equal(p.texture_prompt, 'TEXTURE_DESCRIPTION');
        assert.equal(p.enable_pbr, true); assert.equal(p.texture_resolution, '4k'); assert.deepEqual(p.target_formats, ['glb']);
        break;
      case 'remesh': assert.equal(p.input_task_id, 'source'); assert.equal(p.target_polycount, 30000); assert.equal(p.topology, 'triangle'); assert.deepEqual(p.target_formats, ['glb']); break;
      case 'convert':
        // "Ready for where it goes": a sized FBX is a convert of the resize task, which keeps its size.
        if (p.input_task_id === 'RESIZE_ID') { assert.deepEqual(p, { input_task_id: 'RESIZE_ID', target_formats: ['fbx'] }); sized.push('convert'); break; }
        assert.equal(p.input_task_id, 'source'); assert.deepEqual(p.target_formats, ['fbx', 'obj']); break;
      case 'resize':
        // One size per resize, in metres, with the origin under the model.
        assert.equal(p.input_task_id, 'source'); assert.equal(p.origin_at, 'bottom');
        if (p.resize_longest_side !== undefined) { assert.deepEqual(p, { input_task_id: 'source', resize_longest_side: 0.3, origin_at: 'bottom' }); sized.push('resize'); break; }
        assert.equal(p.resize_height, 0.15); break;
      case 'uv-unwrap': assert.deepEqual(p, { input_task_id: 'source' }); break;
      case 'rigging':
        if (args[1] === 'check') { assert.deepEqual(p, { input_task_id: 'source' }); break; }
        assert.deepEqual(p, { input_task_id: 'source', height_meters: 1.7 }); break;
      case 'animations':
        assert.equal(p.rig_task_id, 'RIG_ID');
        if (p.action_ids) { assert.deepEqual(p.action_ids, [10, 25, 92]); assert.equal(p.action_id, undefined); }
        else if (p.motion_task_id) { assert.equal(p.motion_task_id, 'MOTION_ID'); assert.equal(p.action_id, undefined); }
        else assert.equal(p.action_id, 1);
        break;
      case 'text-to-image':
        assert.equal(p.ai_model, 'gpt-image-2-5-flare');
        if (p.generate_multi_view) { assert.equal(p.generate_multi_view, true); assert.equal(p.aspect_ratio, undefined, 'multi-view excludes a ratio'); assert.equal(p.prompt, 'VIEWS_DESCRIPTION'); }
        else { assert.equal(p.aspect_ratio, '1:1'); assert.equal(p.prompt, 'DESIGN_DESCRIPTION'); }
        break;
      case 'image-to-image': assert.equal(p.ai_model, 'gpt-image-2-5-flare'); assert.deepEqual(p.reference_image_urls, [imageUri]); assert.equal(p.prompt, 'EDIT_DESCRIPTION'); break;
      case 'text-to-motion': assert.equal(p.mode, 'prime'); assert.equal(p.duration, 3); assert.equal(p.prompt, 'MOTION_DESCRIPTION'); break;
      case 'video-to-motion': assert.deepEqual(p, { video_url: 'https://example.com/dance.mp4' }); break;
      default: assert.fail(`unreviewed recipe resource: ${args[0]}`);
    }
  }
  assert.equal(f.requests.filter(req => req.method === 'POST').length, 25);
  assert.deepEqual(sized, ['resize', 'convert'], 'the resize comes before the convert that keeps its size');
  // Every digital row of the models guide has a recipe; the print row lives in the print workflow.
  assert.deepEqual([...pairs].sort(), [
    'image-to-3d meshy-6-lite meshy-6-lite', 'image-to-3d meshy-7.5 meshy-7',
    'image-to-3d meshy-smart-topology-latest meshy-n1', 'image-to-3d meshy-t2.5 meshy-n1',
    'multi-image-to-3d meshy-7.5 meshy-7',
  ]);
});

test('a description is routed to an approved reference image first, with text-to-3d as the quicker alternative', () => {
  const doc = readDoc('meshy-3d-generation/references/pipelines.md');
  const table = doc.slice(doc.indexOf('## Pick the route from the intent'), doc.indexOf('## Start from an image'));
  const row = table.split('\n').find(line => line.startsWith('| A model from a description |'));
  assert.ok(row, 'the description row exists');
  assert.ok(row.indexOf('text-to-image') < row.indexOf('text-to-3d'), 'the image route is offered first');
  assert.match(table, /\| A model from a sketch, silhouette, line drawing or logo \| image-to-image/);
  assert.doesNotMatch(doc, /only when offered and accepted|does not need a 2D concept/);
});

// What decides whether an agent reaches for the skill, finishes the asset and gets through a run
// with nobody to ask. These are instructions, not commands, so the test only keeps them in place.
test('the skills name the user\'s situation, the finish for the destination and the unattended defaults', () => {
  const skillDoc = name => readDoc(`${name}/SKILL.md`);
  const description = doc => doc.match(/^description: "(.*)"$/m)[1];
  const generation = skillDoc('meshy-3d-generation'), printing = skillDoc('meshy-3d-printing');
  // The description is all an agent sees before choosing a tool: it names what the user holds and needs.
  for (const word of ['concept art', 'turnaround', 'sketch', 'product photos', 'proxy', 'blockout', 'placeholder', 'real-world size'])
    assert.ok(description(generation).includes(word), `generation description names "${word}"`);
  for (const word of ['drawing', 'millimetres', 'will not slice', 'fit the bed', 'slicer'])
    assert.ok(description(printing).includes(word), `printing description names "${word}"`);
  for (const doc of [description(generation), description(printing)]) assert.ok(doc.length <= 1024, 'a description fits the 1024-character limit');

  const pipelines = readDoc('meshy-3d-generation/references/pipelines.md');
  const routes = pipelines.slice(pipelines.indexOf('## Pick the route from the intent'), pipelines.indexOf('## Start from an image'));
  for (const row of ['| A stand-in for a specific character, creature or object', '| A model from a sheet that shows several views', '| Several objects out of one scene image'])
    assert.ok(routes.includes(row), `route row: ${row}`);
  const ready = pipelines.split('## Ready for where it goes')[1]?.split('\n## ')[0];
  assert.ok(ready, 'pipelines.md has a "Ready for where it goes" section');
  for (const part of ['**Size.**', '**Origin.**', '**Order.**', '**Faces.**', '**Texture.**', '| Requirement | Read from `result` |']) assert.ok(ready.includes(part), part);
  assert.ok(generation.includes('*Ready for where it goes*'), 'the generation skill sends a size or a destination there');

  // The shared delivery reference carries the defaults, and both skills point at them.
  for (const name of ['meshy-3d-generation', 'meshy-3d-printing']) {
    const delivery = readDoc(`${name}/references/delivery.md`);
    const unattended = delivery.split('## When nobody can answer')[1]?.split('\n## ')[0];
    assert.ok(unattended?.includes('| What you would have asked | Without an answer |'), `${name}: delivery.md lists the defaults`);
    assert.ok(delivery.includes('Bytes, a file path or an error instead of a picture'), `${name}: an unseen preview is not described`);
    assert.ok(skillDoc(name).includes('*When nobody can answer*'), `${name}: SKILL.md points at the defaults`);
  }
});

// The "choose models by project" rows follow the Models page: changes to them go
// through the Models page owners, not one integration. The page's quad and low-poly rows have no
// recipe here and are left to its link. No CLI needed.
test('pipelines.md carries the Models page rows it has recipes for, and links the page for the rest', () => {
  const section = markdown.split('## Choose the models by project')[1]?.split('\n## ')[0];
  assert.ok(section, 'pipelines.md has a "Choose the models by project" section');
  assert.ok(section.includes('Choose models by project (geometry `ai_model` + `texture_model`):'));
  const rows = section.split('\n').filter(line => line.startsWith('| ') && !line.startsWith('| Project'))
    .map(line => line.split('|').slice(1, -1).map(cell => cell.trim()));
  assert.deepEqual(rows, [
    ['Detailed hero asset, product render, cinematic prop', '`meshy-7.5`', '`meshy-7` (PBR, up to 8K)'],
    ['Game character to rig and animate', '`meshy-t2.5` (smart topology, set `target_polycount`)', '`meshy-n1`'],
    ['An indie game asset, many props for a game scene, or user-generated content', '`meshy-smart-topology-latest` (the default low-poly model), with `topology: triangle`', '`meshy-n1`'],
    ['A real object from 2 to 4 photos', '`meshy-7.5` on Multi-Image to 3D', '`meshy-7`'],
    ['A model to 3D print', '`meshy-7.1`', 'none, or `meshy-7` to print in color'],
    ['Many drafts at a low cost', '`meshy-6-lite`', '`meshy-6-lite`'],
  ]);
  assert.ok(section.includes('More, including quad and low-poly models: <https://docs.meshy.ai/en/api/v2/models>'));
});

test('a documented download refuses a target outside its explicit workspace', { skip }, async t => {
  const f = await fixture(t, (req, res) => asset(req, res) || json(res, 200, task('source', { thumbnail_url: `${f.origin}/assets/thumbnail.png` })));
  const outside = join(f.root, 'outside');
  await mkdir(outside);
  const line = delivered(command => command.includes('--asset thumbnail_url'));
  const result = await f.run(argv(line, { ...f.replacements, JOB_DIR: outside }));
  assert.notEqual(result.code, 0, 'removing --workspace must make this test fail');
  assert.equal(JSON.parse(result.stdout).ok, false);
  assert.equal(existsSync(join(outside, 'preview-source.png')), false);
  assert.ok(f.requests.every(req => req.method !== 'POST'), 'a refused download never creates a task');
});

test('a timed-out documented wait resumes the accepted task without another submission', { skip }, async t => {
  const f = await fixture(t, (req, res) => (req.method === 'POST'
    ? json(res, 202, { ...task('accepted-task', null, 'PENDING'), progress: 0 })
    : json(res, 200, task('accepted-task', null, 'IN_PROGRESS'))));
  const create = recipe(line => line.startsWith('meshy text-to-3d create --prompt '));
  const accepted = output(await f.run(argv(create, f.replacements))).result.submission.task_id;
  const args = argv(recipe(line => line.startsWith('meshy tasks wait ')), { ...f.replacements, TASK_ID: accepted });
  args[args.indexOf('--timeout') + 1] = '0'; // Deterministic one-query deadline; no sleeps.
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = output(await f.run(args), 8);
    assert.equal(result.error.code, 'timed_out');
    assert.equal(result.result.task.id, accepted);
    // The run chose its API base by MESHY_BASE_URL_V2, so the printed command carries it.
    assert.equal(result.error.recovery.command, `meshy tasks wait ${accepted} --base-url-v2 ${f.env.MESHY_BASE_URL_V2}`, 'the recovery waits on the same task');
  }
  assert.deepEqual(f.requests.map(req => req.method), ['POST', 'GET', 'GET']);
  assert.ok(f.requests.slice(1).every(req => req.path === `/openapi/v2/tasks/${accepted}`), 'tasks wait reads the task by its ID alone');
});

test('an uncertain response to a documented create preserves unknown state and is never retried', { skip }, async t => {
  const f = await fixture(t, (req, res) => json(res, 500, { message: 'synthetic uncertain upstream failure' }));
  const line = recipe(command => command.startsWith('meshy text-to-3d create --prompt '));
  const result = output(await f.run(argv(line, f.replacements)), 10);
  assert.equal(result.error.code, 'submission_unknown');
  assert.equal(result.error.recovery.command, `meshy tasks list --base-url-v2 ${f.env.MESHY_BASE_URL_V2}`, "meshy-cli's troubleshooting.md: look for the task first");
  assert.equal(result.result.submission.state, 'unknown');
  assert.equal(result.result.submission.task_id, null);
  assert.equal(f.requests.length, 1);
  assert.equal(f.requests[0].method, 'POST');
});

// pipelines.md, "Flags and refusals": what the CLI refuses before sending, what it sends with a
// warning, and how a combination the API refuses comes back.
test('the CLI refuses bad flags before sending, sends unknown values with a warning, and an API refusal is exit 4 with no task', { skip }, async t => {
  let refuse = false;
  const f = await fixture(t, (req, res) => (refuse
    ? json(res, 400, { type: 'invalid_request_error', code: 'parameter_invalid_value', message: 'texture_resolution is not supported by meshy-n1', doc_url: null })
    : json(res, 202, { ...task('accepted', null, 'PENDING'), progress: 0 })));
  const photo = f.replacements.PHOTO_PATH;
  const json_ = ['--format', 'json'];
  for (const args of [
    ['image-to-3d', 'create', '--image-url', photo, '--texture-model', 'meshy-7', '--enable-pbr', 'true'],
    ['retexture', 'create', '--input-task-id', 'source', '--texture-model', 'meshy-7', '--texture-prompt', 'worn', '--texture-image-url', photo],
    ['image-to-3d', 'create', '--image-url', photo, '--model-type', 'standard'],
  ]) {
    const refused = output(await f.run([...args, ...json_]), 2);
    assert.equal(refused.error.code, 'usage', args.join(' '));
  }
  assert.equal(f.requests.length, 0, 'a usage error sends nothing');

  // pipelines.md: a value the CLI does not know, such as a model name newer than it, is sent with a warning.
  const text = recipe(line => line.startsWith('meshy text-to-3d create --prompt '));
  const warned = output(await f.run([...argv(text, f.replacements), '--ai-model', 'meshy-99']));
  assert.deepEqual(warned.warnings.map(w => w.code), ['unknown_value']);
  assert.equal(f.requests.at(-1).payload.ai_model, 'meshy-99', 'an unknown value is still sent as asked');

  refuse = true;
  const posts = f.requests.length;
  const rejected = output(await f.run(['image-to-3d', 'create', '--image-url', photo, '--texture-model', 'meshy-n1', '--texture-resolution', '4k', ...json_]), 4);
  assert.equal(rejected.error.code, 'validation');
  assert.equal(rejected.error.details.code, 'parameter_invalid_value');
  assert.equal(rejected.result.submission.state, 'rejected');
  assert.equal(rejected.result.submission.task_id, null, 'no task, so nothing is charged');
  assert.equal(f.requests.length, posts + 1, 'a refused request is never resent');
});

// A location the user named — including a directory with a space and non-ASCII characters — must
// receive the exact file and its sidecar, and nothing may land in the default root.
test('a user-named output path receives the exact file and its sidecar, and rerunning the same -o is safe', { skip }, async t => {
  const f = await fixture(t, (req, res) => asset(req, res) || json(res, 200, task(req.path.split('/').at(-1), { model_urls: { glb: `${f.origin}/assets/model.glb` } })));
  const loc = await f.userLocation('资源 assets', 'chest.glb');
  const bound = { ...f.replacements, ...loc };
  const deliverLine = recipe(line => line.startsWith('meshy tasks get ') && line.includes('-o "OUTPUT_FILE"'));
  const result = output(await f.run(argv(deliverLine, bound)));
  assert.equal(existsSync(loc.OUTPUT_FILE), true, 'the requested file path is the delivered path');
  assert.deepEqual(result.result.downloads.files.map(file => realpathSync(file.path)), [realpathSync(loc.OUTPUT_FILE)]);
  assert.deepEqual(readFileSync(loc.OUTPUT_FILE), glb());
  const folder = dirname(loc.OUTPUT_FILE);
  assert.deepEqual(readdirSync(folder).sort(), ['chest.glb', 'chest_meta.json'], 'the model and its sidecar are all that is written');
  const meta = JSON.parse(readFileSync(join(folder, 'chest_meta.json'), 'utf8'));
  assert.equal(meta.task.id, 'source', 'the sidecar is the task trail: task ID');
  assert.equal(meta.task.type, 'text-to-3d-preview', 'the sidecar is the task trail: task type');
  assert.deepEqual(meta.saved_files, ['chest.glb']);
  assert.equal(existsSync(f.workspace), false, 'the default root is not used once the user named a location');

  output(await f.run(argv(deliverLine, bound))); // the same task again replaces its own files instead of failing
  assert.deepEqual(readFileSync(loc.OUTPUT_FILE), glb());
  // Another task aimed at the same path is refused before a transfer, and the files stay as they were.
  const refused = output(await f.run(argv(deliverLine, { ...bound, TASK_ID: 'another' })), 11);
  assert.equal(refused.error.code, 'local_io');
  assert.equal(refused.error.recovery.action, 'choose_path');
  assert.equal(JSON.parse(readFileSync(join(folder, 'chest_meta.json'), 'utf8')).task.id, 'source');
});

// A preview is fetched and shown when the task has one, and its absence never blocks the model.
test('the documented preview recipe downloads a thumbnail, and a task without one still lists and delivers', { skip }, async t => {
  const f = await fixture(t, (req, res) => {
    if (asset(req, res)) return;
    const withPreview = req.path.endsWith('/source');
    json(res, 200, task(withPreview ? 'source' : 'converted', {
      model_urls: { glb: `${f.origin}/assets/model.glb` },
      ...(withPreview ? { thumbnail_url: `${f.origin}/assets/thumbnail.png` } : {}),
    }));
  });
  const listed = output(await f.run(argv(delivered(line => line.includes('--list')), f.replacements)));
  assert.ok(listed.result.files.some(file => file.key === 'thumbnail_url'), 'the listing names the preview asset key');
  output(await f.run(argv(delivered(line => line.includes('--asset thumbnail_url')), f.replacements)));
  assert.deepEqual(readFileSync(join(f.replacements.JOB_DIR, 'preview-source.png')), png, 'the rendered preview is on disk for the host to display');

  // A post-processing task carries no thumbnail of its own: listing succeeds and says so.
  const converted = { ...f.replacements, TASK_ID: 'converted' };
  const second = output(await f.run(argv(delivered(line => line.includes('--list')), converted)));
  assert.equal(JSON.stringify(second.result.files).includes('thumbnail'), false, 'no preview is invented for a task without one');
  const model = output(await f.run(argv(recipe(line => line.startsWith('meshy tasks get ') && line.includes('-o "OUTPUT_FILE"')),
    { ...converted, OUTPUT_FILE: join(f.workspace, 'converted.glb') })));
  assert.equal(model.ok, true, 'a missing preview never blocks the model download');
  assert.ok(f.requests.every(request => request.method !== 'POST'), 'no paid task is created to obtain a picture');
});

test('the documented viewer serves the delivered model on 127.0.0.1 and returns at once, with no request to the API', { skip: pendingUntil('view') }, async t => {
  const f = await fixture(t, (req, res) => json(res, 500, { message: 'the viewer must not call the API' }));
  await mkdir(f.workspace, { recursive: true });
  await writeFile(f.replacements.OUTPUT_FILE, glb());
  const line = pick(viewCommands, l => l.startsWith('meshy view '), 'viewer command');
  const { result } = output(await f.run(argv(line, f.replacements)));
  t.after(() => { try { process.kill(result.pid); } catch {} });
  assert.match(result.url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
  assert.equal(result.opened, false, '--no-open leaves the user\'s browser alone');
  const page = await fetch(result.url);
  assert.equal(page.status, 200);
  const model = await fetch(new URL('model.glb', result.url));
  assert.deepEqual(Buffer.from(await model.arrayBuffer()), glb(), 'the page loads the delivered file itself');
  assert.equal(f.requests.length, 0);
});

// delivery.md quotes the estimate from a dry run, which "calls nothing and spends nothing".
test('the documented estimate names the one create and its credits without a request', { skip: pendingUntil('make') }, async t => {
  const f = await fixture(t, (req, res) => json(res, 500, { message: 'a dry run must not call the API' }));
  const { result } = output(await f.run(argv(delivered(line => line.startsWith('meshy make ')), f.replacements)));
  assert.equal(result.dry_run, true);
  assert.equal(result.route, 'text', 'a description takes the text route');
  assert.equal(result.command, 'text-to-3d create', 'one create, as delivery.md says');
  assert.equal(result.request.body.prompt, 'MODEL_DESCRIPTION');
  assert.equal(result.request.body.mode, undefined, 'one call, not the deprecated preview and refine');
  assert.ok(Number.isFinite(result.estimated_credits), 'estimated_credits is the number to quote');
  assert.equal(f.requests.length, 0);
});

// A GLB whose JSON declares `triangles` triangles in one mesh; the face counter reads accessor counts only.
const glbWithTriangles = triangles => glb({
  asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
  accessors: [{ count: triangles * 3 }, { count: triangles * 3 }],
});

// The API reports no face count, so the UV-unwrap and rigging gates measure the downloaded GLB.
test('the documented face gates download the model and count it locally; a task response alone stays unknown', { skip: pendingUntil('inspect', 'faces') }, async t => {
  const f = await fixture(t, (req, res) => {
    if (req.path.startsWith('/assets/')) return bytes(res, req, glbWithTriangles(1000));
    json(res, 200, task('source', { model_urls: { glb: `${f.origin}/assets/model.glb` } }));
  });
  const bound = f.replacements;
  for (const [file, saved, limit] of [['source-SOURCE_ID.glb', 'source-source.glb', '40000'], ['textured-TEXTURED_ID.glb', 'textured-source.glb', '380000']]) {
    const download = output(await f.run(argv(recipe(line => line.startsWith('meshy download ') && line.includes(file)), bound)));
    assert.equal(download.result.downloads.files.length, 1);
    assert.equal(existsSync(join(bound.JOB_DIR, saved)), true);
    const gate = recipe(line => line.startsWith('meshy inspect faces --model') && line.includes(file));
    assert.ok(gate.includes(`--max-faces ${limit}`), gate);
    const pass = output(await f.run(argv(gate, bound)));
    assert.equal(pass.result.verdict, 'pass');
    assert.equal(pass.result.face_count, 1000);
    assert.equal(pass.result.source.kind, 'model');
    const tight = argv(gate, bound);
    tight[tight.indexOf('--max-faces') + 1] = '500';
    const fail = output(await f.run(tight), 12);
    assert.equal(fail.error.code, 'check_failed');
    assert.equal(fail.result.face_count, 1000);
  }
  const snapshot = join(f.cwd, 'task.json');
  await writeFile(snapshot, JSON.stringify(task('source', { model_urls: { glb: `${f.origin}/assets/model.glb` } })));
  const unknown = output(await f.run(['inspect', 'faces', '--task-json', snapshot, '--max-faces', '40000', '--format', 'json']), 13);
  assert.equal(unknown.error.code, 'check_unknown', 'a task without a count is unknown, never a pass');
  assert.ok(f.requests.every(request => request.method === 'GET'), 'no paid task is created to count faces');
});

// "Ready for where it goes": the delivered file is measured, and the hand-over reads these fields.
test('the documented measurement reports the delivered model\'s box, lowest point, faces, textures and rig from a copy in the job folder, without a request', { skip: pendingUntil('inspect', 'model') }, async t => {
  // A 0.3 m long, 0.12 m tall wedge that reaches 0.02 m under the ground, with no texture.
  const positions = Buffer.from(new Float32Array([-0.05, -0.02, -0.15, 0.05, -0.02, -0.15, 0, 0.1, 0.15]).buffer);
  const jsonPart = glb({
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [-0.05, -0.02, -0.15], max: [0.05, 0.1, 0.15] }],
    bufferViews: [{ buffer: 0, byteLength: positions.length }], buffers: [{ byteLength: positions.length }],
  });
  const binHeader = Buffer.alloc(8); binHeader.writeUInt32LE(positions.length, 0); binHeader.write('BIN\0', 4, 'latin1');
  const wedge = Buffer.concat([jsonPart, binHeader, positions]); wedge.writeUInt32LE(wedge.length, 8);
  const f = await fixture(t, (req, res) => {
    if (req.path.startsWith('/assets/')) return bytes(res, req, wedge);
    json(res, 200, task('candidate', { model_urls: { glb: `${f.origin}/assets/model.glb` } }));
  });
  // The candidate is saved into JOB_DIR and measured there; the requested path stays free for the final task.
  const bound = { ...f.replacements, TASK_ID: 'candidate' };
  const saved = output(await f.run(argv(recipe(command => command.startsWith('meshy download ') && command.includes('check-TASK_ID.glb')), bound)));
  const model = join(bound.JOB_DIR, 'check-candidate.glb');
  assert.equal(realpathSync(saved.result.downloads.files[0].path), realpathSync(model));
  const fetched = f.requests.length;
  const line = recipe(command => command.startsWith('meshy inspect model '));
  assert.ok(line.includes('"JOB_DIR/check-TASK_ID.glb"'), 'the measurement reads the copy the download saved');
  const { result, warnings } = output(await f.run(argv(line, bound)));
  const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} is not ${expected}`);
  assert.equal(result.units, 'm'); assert.equal(result.file.format, 'glb');
  near(result.bounds.height, 0.12); near(result.bounds.size.z, 0.3); near(result.bounds.size.x, 0.1);
  near(result.bounds.bottom, -0.02); near(result.bounds.center.x, 0); near(result.bounds.center.z, 0);
  assert.equal(result.geometry.triangles, 1);
  assert.equal(result.textures.max_dimension, null, 'no measured image is null, never a size');
  assert.equal(result.joints, 0); assert.deepEqual(result.animations, []); assert.deepEqual(warnings, []);
  // It reports and never judges: an FBX is refused by name, exit 2, and nothing reaches the API.
  const fbx = join(f.cwd, 'wedge.fbx');
  await writeFile(fbx, 'Kaydara FBX Binary');
  assert.equal(output(await f.run(['inspect', 'model', fbx, '--format', 'json']), 2).error.code, 'usage');
  assert.equal(f.requests.length, fetched, 'measuring sends nothing');
  assert.ok(f.requests.every(request => request.method === 'GET'), 'no paid task is created to measure');
  // Every field the hand-over table names is one the command returned.
  const table = readDoc('meshy-3d-generation/references/pipelines.md').split('| Requirement | Read from `result` |')[1].split('\n\n')[0];
  for (const field of ['bounds.height', 'bounds.size', 'bounds.bottom', 'bounds.center', 'geometry.triangles', 'textures.max_dimension', 'joints', 'animations', 'file.format', 'file.bytes'])
    assert.ok(table.includes(`\`${field}\``) && field.split('.').reduce((value, key) => value?.[key], result) !== undefined, field);
});

// An OBJ is measured with its materials: staged as one file it loses them, and its texture size is unknown.
test('an OBJ candidate is staged into a JOB_DIR directory, so its MTL and texture are measured with it', { skip: pendingUntil('inspect', 'model') }, async t => {
  const f = await fixture(t, (req, res) => {
    if (req.path.endsWith('.obj')) return bytes(res, req, Buffer.from('mtllib model.mtl\nv 0 0 0\nv 1 0 0\nv 0 1 0\nusemtl m\nf 1 2 3\n'));
    if (req.path.endsWith('.mtl')) return bytes(res, req, Buffer.from('newmtl m\nmap_Kd texture_0.png\n'));
    if (req.path.endsWith('.png')) return bytes(res, req, png);
    json(res, 200, task('candidate', { model_urls: { obj: `${f.origin}/assets/model.obj`, mtl: `${f.origin}/assets/model.mtl` }, texture_urls: [{ base_color: `${f.origin}/assets/texture_0.png` }] }));
  });
  const documented = recipe(command => command.startsWith('meshy download ') && command.includes('check-TASK_ID.glb'));
  const stage = target => argv(documented.replace('model_urls.glb', 'model_urls.obj').replace('check-TASK_ID.glb', target), { ...f.replacements, TASK_ID: 'candidate' });
  const measure = async saved => output(await f.run(['inspect', 'model', saved.result.downloads.files.find(file => file.path.endsWith('.obj')).path, '--format', 'json'])).result.textures.max_dimension;
  assert.equal(await measure(output(await f.run(stage('check-TASK_ID.obj')))), null, 'a single file leaves the materials out');
  assert.equal(await measure(output(await f.run(stage('check-TASK_ID')))), 1, 'the directory keeps them beside the OBJ');
});

// pipelines.md, "Asset delivery and recovery": a directory gets the primary files, the rest is listed
// as skipped, `download --all` saves everything and a file path gets the one model.
test('-o saves the primary files and lists what it leaves on the server, and download --all saves the rest', { skip }, async t => {
  const f = await fixture(t, (req, res) => asset(req, res) || json(res, 200, task('source', {
    model_urls: { glb: `${f.origin}/assets/model.glb` }, thumbnail_url: `${f.origin}/assets/thumbnail.png`,
    texture_urls: [{ base_color: `${f.origin}/assets/base.png` }],
  })));
  const common = ['--workspace', f.workspace, '--format', 'json'];
  const keys = envelope => envelope.result.downloads.files.map(file => file.key).sort();
  const dir = output(await f.run(['tasks', 'wait', 'source', '-o', join(f.workspace, 'out'), ...common]));
  assert.deepEqual(keys(dir), ['model_urls.glb', 'thumbnail_url']);
  assert.deepEqual(dir.result.downloads.skipped, [{ key: 'texture_urls.0.base_color', reason: 'embedded_textures' }]);
  assert.equal(existsSync(join(f.workspace, 'out', 'meta.json')), true, 'a directory gets meta.json');
  const all = output(await f.run(['download', 'source', '--all', '-o', join(f.workspace, 'all'), ...common]));
  assert.deepEqual(keys(all), ['model_urls.glb', 'texture_urls.0.base_color', 'thumbnail_url']);
  const file = output(await f.run(['tasks', 'get', 'source', '-o', join(f.workspace, 'chest.glb'), ...common]));
  assert.deepEqual(keys(file), ['model_urls.glb']);
  assert.equal(existsSync(join(f.workspace, 'chest.glb')), true);
  assert.ok(f.requests.every(request => request.method !== 'POST'));
});

// The meshy-cli skill's troubleshooting.md, which the 3D skills send recovery to, closes an unknown
// submission with its documented `operations` commands.
test('the documented operations commands close out an unknown submission without a hidden second create', { skip: cliSkillPending }, async t => {
  let fail = true;
  const f = await fixture(t, (req, res) => {
    if (req.method === 'GET') return json(res, 200, task(req.path.split('/').at(-1), null, 'IN_PROGRESS'));
    if (fail) return json(res, 500, { message: 'synthetic uncertain upstream failure' });
    json(res, 202, { ...task('task-new', null, 'PENDING'), progress: 0 });
  });
  const documentedOps = shellLines(cliDoc('meshy-cli/references/troubleshooting.md')).filter(line => line.startsWith('meshy operations '));
  assert.equal(documentedOps.length, 3, 'list, resolve --task-id and resolve --not-created');
  const op = predicate => pick(documentedOps, predicate, 'operations command');
  const create = argv(recipe(line => line.startsWith('meshy text-to-3d create --prompt ')), f.replacements);
  const another = create.map(arg => (arg === 'MODEL_DESCRIPTION' ? 'another model' : arg));
  const posts = () => f.requests.filter(request => request.method === 'POST').length;

  const first = output(await f.run(create), 10);
  const bound = first.result.submission.operation_id;
  assert.ok(bound, 'the error envelope names the operation to resolve');
  const listed = output(await f.run(argv(op(line => line.includes(' list ')))));
  assert.deepEqual(listed.result.operations.map(entry => entry.operation_id), [bound]);

  const found = output(await f.run(argv(op(line => line.includes('--task-id')), { OPERATION_ID: bound, TASK_ID: 'task-found' })));
  assert.equal(found.ok, true);
  const replay = output(await f.run([...create, '--operation-id', bound]));
  assert.equal(replay.result.submission.task_id, 'task-found', 'a replay returns the bound task');
  assert.equal(posts(), 1, 'binding a task sends nothing');

  const second = output(await f.run(another), 10);
  const released = second.result.submission.operation_id;
  output(await f.run(argv(op(line => line.includes('--not-created')), { OPERATION_ID: released })));
  fail = false;
  const resubmitted = output(await f.run([...another, '--operation-id', released]));
  assert.equal(resubmitted.result.submission.task_id, 'task-new');
  assert.equal(posts(), 3, 'a released ID submits again, once: that is a new paid create');
});

// pipelines.md and meshy-cli's troubleshooting.md: a part-way `-o` failure still writes its sidecar, and the printed recovery is the same `-o`.
test('a part-way -o failure keeps its sidecar, and running error.recovery.command finishes the delivery', { skip }, async t => {
  let thumbnailDown = true;
  const f = await fixture(t, (req, res) => {
    if (thumbnailDown && req.method === 'GET' && req.path.endsWith('.png')) { res.writeHead(503); res.end('busy'); return; }
    if (asset(req, res)) return;
    json(res, 200, task('source', { model_urls: { glb: `${f.origin}/assets/model.glb` }, thumbnail_url: `${f.origin}/assets/thumbnail.png` }));
  });
  const target = join(f.workspace, 'my model');
  const failed = output(await f.run(['tasks', 'get', 'source', '-o', target, '--workspace', f.workspace, '--format', 'json']), 7);
  assert.equal(failed.result.downloads.state, 'partial');
  assert.equal(existsSync(join(target, 'model.glb')), true, 'the file that landed stays');
  assert.equal(existsSync(join(target, 'meta.json')), true, 'the sidecar is written for what landed');
  const recovery = failed.error.recovery.command;
  assert.match(recovery, /^meshy tasks get source -o /, recovery);
  const args = recovery.match(/'[^']*'|\S+/g).slice(1).map(token => token.replace(/^'(.*)'$/, '$1'));
  assert.ok(args.includes(target) || args.includes(realpathSync(target)), 'the recovery names the absolute target, whatever the working directory');

  thumbnailDown = false;
  const done = output(await f.run([...args, '--format', 'json']));
  assert.deepEqual(done.result.downloads.files.map(file => file.key).sort(), ['model_urls.glb', 'thumbnail_url']);
  assert.equal(existsSync(join(target, 'thumbnail.png')), true);
  assert.ok(f.requests.every(request => request.method !== 'POST'), 'recovery never creates a task');
});
