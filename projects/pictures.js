// Takes the pictures for a project from the lab itself, so that they always match its blocks.
//   npm run pictures first-drive http://localhost:5173
// Needs Google Chrome, and the lab running at that address. It uses a new, empty copy of Chrome, so nobody's work is touched.
// Each project lists its pictures in resources/pictures.json.

import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { projectCalled } from '../src/path.js';

const [id, address = 'http://localhost:5173'] = process.argv.slice(2);
const project = projectCalled(id);
if (!project) throw new Error('Say which project, such as first-drive');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9378;
const folder = new URL(`./${id}/en/`, import.meta.url);
const json = async (name) => JSON.parse(await readFile(new URL(`${name}.json`, folder), 'utf8'));
const wait = (ms) => new Promise((ready) => { setTimeout(ready, ms); });

const profile = await mkdtemp(join(tmpdir(), 'lab-pictures-'));
const chrome = spawn(CHROME, ['--headless=new', `--user-data-dir=${profile}`, `--remote-debugging-port=${PORT}`, '--no-first-run', '--enable-unsafe-swiftshader', '--window-size=1280,800', 'about:blank'], { stdio: 'ignore' });
try {
  let tabs;
  for (let i = 0; i < 60 && !tabs?.length; i++) {
    await wait(250);
    tabs = await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json()).then((all) => all.filter((tab) => tab.type === 'page')).catch(() => null);
  }
  const socket = new WebSocket(tabs[0].webSocketDebuggerUrl);
  await new Promise((ready) => { socket.onopen = ready; });
  const waiting = new Map();
  let calls = 0;
  socket.onmessage = ({ data }) => { const { id: call, result, error } = JSON.parse(data); waiting.get(call)?.(error ?? result); };
  const send = (method, params = {}) => new Promise((done) => { waiting.set(++calls, done); socket.send(JSON.stringify({ id: calls, method, params })); });
  const run = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const open = async () => {
    await send('Page.navigate', { url: address });
    await wait(500);
    for (let i = 0; i < 150; i++) {
      if (await run('document.getElementById("drive")?.disabled === false && document.getElementById("splash").hidden').catch(() => false)) return;
      await wait(200);
    }
    throw new Error('The lab did not open');
  };
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await open();
  for (const { image, show, program, drive = 0, view = 'chase', vehicle = 'sedan-cockpit', map = project.map ?? 'town' } of await json('resources/pictures')) {
    const kept = { program: JSON.stringify(await json(program)), level: project.level, map, side: 'left', challenge: Object.keys(project.challenges)[0], graphics: 'better', vehicle };
    // from an empty page, as the lab saves its own blocks while it is open
    await run(`for (const [key, value] of Object.entries(${JSON.stringify(kept)})) localStorage.setItem('lab-' + key, value)`);
    await open();
    await wait(800);
    if (view !== 'chase') {
      await run(`{ const menu = document.getElementById('view'); menu.value = '${view}'; menu.dispatchEvent(new Event('change')); }`);
      await wait(2000);
    }
    if (drive) {
      await run('document.getElementById("drive").click()');
      await wait(drive * 1000);
      await run('document.getElementById("drive").click()');
    }
    if (show === 'garage') {
      await run('document.getElementById("garage-open").click()');
      await wait(1200);
    }
    if (show === 'make') {
      await run('document.getElementById("make-open").click()');
      await wait(500);
    }
    const hidden = { town: '#stage > :not(#canvas) { display: none !important }', blocks: 'header { visibility: hidden } body { background: #fff !important } .blocklyMainBackground { fill: #fff !important; stroke: none !important } .blocklyToolbox, .blocklyZoom, .blocklyTrash, .blocklyScrollbarVertical, .blocklyScrollbarHorizontal, .blocklyFlyout { display: none !important }' }[show] ?? '';
    await run(`document.head.append(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(hidden)} }))`);
    await wait(300);
    const what = { town: '#canvas', blocks: '#editor .blocklySvg > .blocklyWorkspace > .blocklyBlockCanvas', garage: '#garage', make: '#make-dialog', lab: 'body' }[show];
    const edge = show === 'blocks' ? 10 : 0;
    const clip = await run(`(() => { const r = document.querySelector('${what}').getBoundingClientRect(); return { x: r.x - ${edge}, y: r.y - ${edge}, width: r.width + ${2 * edge}, height: r.height + ${2 * edge} }; })()`);
    const { data } = await send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: show === 'blocks' ? 2 : 1 } });
    await writeFile(new URL(`images/${image}.png`, folder), Buffer.from(data, 'base64'));
    console.log(`${image}.png`, Math.round(clip.width), 'by', Math.round(clip.height));
  }
} finally {
  const closed = new Promise((ready) => { chrome.once('exit', ready); });
  chrome.kill();
  await closed;
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
