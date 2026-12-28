// Mini cliente CDP para probar la interfaz: lanza Chromium headless con un perfil temporal y
// expone send/eval/shot y gestos de mouse y de dedo. Los perfiles y las capturas van a TMP.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const TMP = process.env.VELAS_TMP || path.join(os.homedir(), '.cache', 'velas-ui');
export const SHOTS = path.join(TMP, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
export const LOCAL = 'file://' + path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../index.html');
export const URL_ = process.env.VELAS_URL || LOCAL;
// El headless se declara sin mouse (hover: none): para probar como PC se le dice que tiene uno.
export const MOUSE = ['--blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4'];
export const J = (x) => JSON.stringify(x);

let fails = 0;
export const ok = (name, cond, extra = '') => { if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name} ${cond && !process.env.VERBOSE ? '' : extra}`); return !!cond; };
export const done = () => { console.log(fails ? `\n${fails} FALLARON` : '\nTODO PASA'); process.exitCode = fails ? 1 : 0; };

// phone = { w, h, dpr }: emula un teléfono táctil de ese tamaño. profile = carpeta de perfil que se
// conserva entre lanzamientos (para probar lo que queda guardado: service worker y caché). lang = el
// idioma del navegador: español, salvo que se pida otro (el headless dice en-US y la app saldría en inglés).
const MAS = +(process.env.VELAS_PUERTO || 0); // corre los puertos, para probar dos versiones a la vez
export async function launch(url = URL_, { port = 9377, w = 1400, h = 900, preload = '', args = [], phone = null, profile = null, lang = 'es' } = {}) {
  port += MAS;
  if (phone) { w = phone.w; h = phone.h; }
  const prof = profile || fs.mkdtempSync(path.join(TMP, 'prof-'));
  if (profile) fs.mkdirSync(profile, { recursive: true });
  const proc = spawn('/usr/bin/chromium', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`,
    `--window-size=${w},${h}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', `--accept-lang=${lang}`, ...args, 'about:blank'], { stdio: 'ignore' });
  let target;
  for (let i = 0; i < 60 && !target; i++) {
    await new Promise((r) => setTimeout(r, 250));
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'); } catch { /* aún no abre */ }
  }
  if (!target) { proc.kill(); throw new Error('chromium no arrancó'); }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const pend = new Map(); const logs = []; const subs = {};
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); return; }
    if (m.method && subs[m.method]) subs[m.method](m.params);
    if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) logs.push('CONSOLE ' + m.params.type + ' ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
    if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(m.params.entry.level)) logs.push('LOG ' + m.params.entry.text + ' ' + (m.params.entry.url || ''));
  };
  const send = (method, params = {}) => new Promise((res) => { pend.set(++id, res); ws.send(JSON.stringify({ id, method, params })); });
  for (const d of ['Runtime', 'Log', 'Page']) await send(d + '.enable');
  const metrics = (mw, mh, dpr = 1, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width: mw, height: mh, deviceScaleFactor: dpr, mobile, screenOrientation: mobile ? { type: mw > mh ? 'landscapePrimary' : 'portraitPrimary', angle: mw > mh ? 90 : 0 } : undefined });
  await metrics(w, h, phone ? phone.dpr || 3 : 1, !!phone);
  if (phone) {
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36', platform: 'Android', acceptLanguage: lang });
  }
  if (preload) await send('Page.addScriptToEvaluateOnNewDocument', { source: preload });
  await send('Page.navigate', { url });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const evalJs = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (!r.result) return 'EVAL-ERR ' + J(r.error || 'sin respuesta');
    if (r.result.exceptionDetails) return 'EVAL-ERR ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
    return r.result.result.value;
  };
  const box = (sel) => evalJs(`(() => { const e = document.querySelector(${J(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.left, t: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; })()`);
  const at = async (target) => (typeof target === 'string' ? box(target) : target);
  const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'none', ...extra });
  const touch = (type, pts) => send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const api = {
    send, logs, prof, sleep, box, mouse, touch, metrics, eval: evalJs,
    on: (method, fn) => { subs[method] = fn; },
    async shot(name, clip) {
      const r = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
      const file = path.join(SHOTS, name + '.png');
      fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
      return file;
    },
    async click(target, { button = 'left', modifiers = 0, wait = 150 } = {}) {
      const p = await at(target);
      await mouse('mouseMoved', p.x, p.y, { modifiers }); await sleep(30);
      await mouse('mousePressed', p.x, p.y, { button, buttons: button === 'left' ? 1 : button === 'right' ? 2 : 4, clickCount: 1, modifiers });
      await mouse('mouseReleased', p.x, p.y, { button, clickCount: 1, modifiers }); await sleep(wait);
    },
    async tap(target, hold = 0, wait = 300) { // un toque; con hold (ms), el dedo se queda quieto
      const p = await at(target);
      await touch('touchStart', [{ x: p.x, y: p.y }]); if (hold) await sleep(hold);
      await touch('touchEnd', []); await sleep(wait);
    },
    async swipe(a, c, steps = 8, wait = 400) {
      await touch('touchStart', [{ x: a.x, y: a.y }]);
      for (let k = 1; k <= steps; k++) await touch('touchMove', [{ x: a.x + (c.x - a.x) * k / steps, y: a.y + (c.y - a.y) * k / steps }]);
      await touch('touchEnd', []); await sleep(wait);
    },
    async type(text) { for (const ch of text) { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: ch, text: ch }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ch }); } },
    async key(key, code, vk, modifiers = 0) {
      await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: vk, modifiers });
      if (key === 'Enter') await send('Input.dispatchKeyEvent', { type: 'char', text: '\r' });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, modifiers }); await sleep(120);
    },
    errors: (ignore = /Ping received after close/) => logs.filter((x) => !ignore.test(x)),
    close() { // cierra el navegador; con perfil propio espera a que termine, para que lo guardado quede en disco
      try { ws.close(); } catch { /* ya cerrado */ }
      const gone = new Promise((r) => proc.once('exit', r));
      proc.kill();
      if (!profile) setTimeout(() => fs.rmSync(prof, { recursive: true, force: true }), 500);
      return gone;
    },
  };
  return api;
}
