// Instalable como app en el teléfono: manifiesto, íconos, service worker y abrir sin red.
// Sin VELAS_URL sirve esta carpeta en http://localhost:8765 (y la apaga para la parte sin red);
// con VELAS_URL=https://… prueba el sitio publicado.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, ok, done, J, TMP } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const remote = process.env.VELAS_URL;
const url = remote || 'http://localhost:8765/';
const profile = path.join(TMP, 'perfil-instalable');
fs.rmSync(profile, { recursive: true, force: true });
const phone = { w: 412, h: 915, dpr: 2.625 };
const server = remote ? null : spawn('python3', ['-m', 'http.server', '8765', '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
const stop = () => new Promise((r) => { if (!server || server.exitCode !== null || server.signalCode !== null) return r(); server.once('exit', r); server.kill(); });
if (server) await new Promise((r) => setTimeout(r, 900));

try {
  // ---- con red: lo que el navegador necesita para ofrecer "Instalar app" ----
  let b = await launch(url, { port: 9450, phone, profile });
  try {
    await b.sleep(5000);
    const man = await b.send('Page.getAppManifest');
    const m = JSON.parse(man.result.data || '{}');
    ok('el manifiesto se lee sin errores', man.result.errors.length === 0 && !!man.result.url, J(man.result.errors));
    ok('   nombre, inicio, pantalla completa y colores', m.name === 'Velas' && m.short_name === 'Velas' && m.start_url === '.' && m.scope === '.' && m.display === 'standalone' && m.background_color === '#0d1117' && m.theme_color === '#0d1117' && m.orientation === 'any', J(m));
    const icons = await b.eval(`Promise.all(${J(m.icons || [])}.map((i) => new Promise((res) => { const im = new Image(); im.onload = () => res(i.sizes + ' ' + i.purpose + ' ' + im.naturalWidth + 'x' + im.naturalHeight); im.onerror = () => res(i.src + ' NO CARGA'); im.src = new URL(i.src, ${J(man.result.url)}).href; })))`);
    ok('   íconos de 192 y 512, y uno adaptable ("maskable"), del tamaño que dicen', J(icons) === J(['192x192 any 192x192', '512x512 any 512x512', '512x512 maskable 512x512']), J(icons));
    const inst = await b.send('Page.getInstallabilityErrors');
    ok('el navegador no encuentra impedimentos para instalarla', (inst.result.installabilityErrors || []).length === 0, J(inst.result.installabilityErrors));
    const head = await b.eval(`({ theme: document.querySelector('meta[name=theme-color]').content, vp: document.querySelector('meta[name=viewport]').content, touch: document.querySelector('link[rel=apple-touch-icon]').href, manifest: (document.querySelector('link[rel=manifest]') || {}).href || null })`);
    const touchOk = await b.eval(`fetch(${J(head.touch)}).then((r) => r.ok)`);
    ok('barra de estado del color de la app y página a pantalla completa', head.theme === '#0d1117' && /viewport-fit=cover/.test(head.vp) && touchOk && !!head.manifest, J(head));
    const sw = await b.eval(`navigator.serviceWorker.ready.then((r) => ({ state: r.active && r.active.state, scope: r.scope, script: r.active && r.active.scriptURL, controlled: !!navigator.serviceWorker.controller }))`);
    ok('el service worker queda activo y a cargo de la página', sw.state === 'activated' && sw.scope === new URL('.', man.result.url).href && /sw\.js$/.test(sw.script) && sw.controlled, J(sw));
    const cached = await b.eval(`caches.open('velas-v4').then((c) => c.keys()).then((ks) => ks.map((k) => k.url.replace(${J(new URL('.', url).href)}, './')).sort())`);
    const need = ['./', './app.js', './i18n.js', './indicators.js', './manifest.webmanifest', './icons/icon-192.png', './vendor/lightweight-charts.standalone.production.js'];
    ok('la cáscara queda guardada desde la primera visita', need.every((u) => cached.includes(u)), J(cached));
    ok('   y solo usa su propia caché', J(await b.eval(`caches.keys()`)) === J(['velas-v4']), J(await b.eval(`caches.keys()`)));
    await b.eval(`velas.tabs.open('ETHUSDT')`); await b.sleep(2500);
    ok('   (con red: dos pestañas abiertas y velas en pantalla)', await b.eval(`velas.cfg.tabs.length === 2 && velas.data.ms.length > 500`));
  } finally { await b.close(); }

  // ---- sin red: la app abre igual, con lo guardado ----
  await stop();
  b = await launch(url, { port: 9451, phone, profile, args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost'] });
  try {
    await b.sleep(6000);
    const off = await b.eval(`(() => typeof velas === 'undefined' ? { app: false, body: document.body ? document.body.innerText.slice(0, 80) : '' } : ({ app: true, tabs: velas.cfg.tabs.map((t) => t.s).join(), tab: velas.cfg.tab, strip: document.querySelectorAll('#tabList .tab').length, n: velas.data.ms.length, status: document.getElementById('status').textContent, toast: document.getElementById('toast').textContent, chart: !!document.querySelector('#chart canvas'), tools: document.querySelectorAll('#tools button').length, sw: !!navigator.serviceWorker.controller }))()`);
    ok('sin red la app abre (cáscara guardada), con sus pestañas', off.app && off.sw && off.strip === 2 && off.tabs === 'BTCUSDT,ETHUSDT' && off.tab === 1 && off.chart && off.tools >= 7, J(off));
    ok('   y dice que no hay conexión en vez de quedarse en blanco', off.n === 0 && off.status === 'sin conexión' && /No pude traer las velas/.test(off.toast), J(off));
    await b.shot('instalable-sin-red');
    const errs = b.errors(/ERR_NAME_NOT_RESOLVED|ERR_CONNECTION_REFUSED|ERR_INTERNET_DISCONNECTED|Failed to load resource|WebSocket connection|net::ERR/);
    ok('   sin errores propios en consola', errs.length === 0, J(errs));
  } finally { await b.close(); }

  // ---- una versión nueva entre visitas: sin red no se mezcla la página vieja con lo nuevo ----
  // Las apps de las tiendas abren ?tienda=…: esa página y la de «./» son la misma, y sin red debe
  // salir la última que se vio. Se sirve una copia de la carpeta, para poder cambiarle el index.
  if (!remote) {
    const copy = fs.mkdtempSync(path.join(TMP, 'copia-')), prof2 = path.join(TMP, 'perfil-version');
    fs.rmSync(prof2, { recursive: true, force: true });
    for (const f of ['index.html', 'instalar.html', 'app.js', 'i18n.js', 'indicators.js', 'sw.js', 'manifest.webmanifest', 'icons', 'vendor']) fs.cpSync(path.join(ROOT, f), path.join(copy, f), { recursive: true });
    const index = fs.readFileSync(path.join(copy, 'index.html'), 'utf8'), mark = (v) => fs.writeFileSync(path.join(copy, 'index.html'), index.replace('<body>', `<body data-version="${v}">`));
    const srv = spawn('python3', ['-m', 'http.server', '8766', '--bind', '127.0.0.1'], { cwd: copy, stdio: 'ignore' });
    await new Promise((r) => setTimeout(r, 900));
    const at = 'http://localhost:8766/', version = `document.body.dataset.version || location.pathname`;
    try {
      mark('vieja');
      let c = await launch(at, { port: 9452, phone, profile: prof2 });
      await c.sleep(3500); await c.close();
      mark('nueva');
      c = await launch(at + '?tienda=play', { port: 9453, phone, profile: prof2 });
      await c.sleep(3500);
      ok('con red se ve la versión nueva', await c.eval(version) === 'nueva', await c.eval(version));
      await c.eval(`fetch('instalar.html').then((r) => r.text())`); await c.sleep(300);
      await c.close();
      srv.kill(); await new Promise((r) => setTimeout(r, 400));
      c = await launch(at + '?tienda=play', { port: 9454, phone, profile: prof2 });
      await c.sleep(3500);
      ok('sin red, también, con ?tienda=', await c.eval(version) === 'nueva' && await c.eval(`typeof velas`) === 'object', await c.eval(version));
      await c.send('Page.navigate', { url: at }); await c.sleep(2500);
      ok('   y sin ?tienda=', await c.eval(version) === 'nueva', await c.eval(version));
      await c.send('Page.navigate', { url: at + 'instalar.html' }); await c.sleep(1000);
      ok('   y las otras páginas siguen siendo las suyas', /Instalar/.test(await c.eval(`document.title`)), await c.eval(`document.title`));
      await c.close();
    } finally { srv.kill(); fs.rmSync(copy, { recursive: true, force: true }); fs.rmSync(prof2, { recursive: true, force: true }); }
  }
} finally { await stop(); fs.rmSync(profile, { recursive: true, force: true }); }
done();
