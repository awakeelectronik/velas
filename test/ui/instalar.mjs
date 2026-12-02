// La página «Instalar» (instalar.html) y su enlace desde Indicadores → Acerca de.
// Sirve esta carpeta en http://localhost:8766; con VELAS_URL=https://… prueba el sitio publicado.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, ok, done, J, MOUSE } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const remote = process.env.VELAS_URL;
const base = remote || 'http://localhost:8766/';
const server = remote ? null : spawn('python3', ['-m', 'http.server', '8766', '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
if (server) await new Promise((r) => setTimeout(r, 900));

const UA = {
  windows: ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', 'Win32'],
  mac: ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15', 'MacIntel'],
  android: ['Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36', 'Linux armv81'],
  ios: ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1', 'iPhone'],
};
const estado = `(() => { const v = (id) => !document.getElementById(id).hidden; const s = [...document.querySelectorAll('#sistemas section')]; return { primero: s[0].dataset.so, mio: s.filter((x) => x.classList.contains('mio')).map((x) => x.dataset.so).join(), ya: v('ya'), directo: v('directo'), tiendaWin: v('tiendaWin'), tiendaAnd: v('tiendaAnd'), msg: document.getElementById('instMsg').textContent }; })()`;

try {
  // ---- la página, vista desde este PC (Linux) ----
  let b = await launch(base + 'instalar.html', { port: 9460, args: MOUSE });
  try {
    await b.sleep(1500);
    let s = await b.eval(estado);
    ok('abre con el sistema de quien mira primero y resaltado', s.primero === 'linux' && s.mio === 'linux', J(s));
    // (El botón «Instalar Velas» puede estar ya a la vista: este Chromium también ofrece instalarla.)
    const [, TW, TA] = fs.readFileSync(path.join(ROOT, 'instalar.html'), 'utf8').match(/const TIENDAS = \{ windows: '([^']*)', android: '([^']*)' \};/);
    ok('   cada tienda sale solo si ya tiene ficha publicada, y sin darla por instalada', s.tiendaWin === !!TW && s.tiendaAnd === !!TA && !s.ya, J({ TW, TA, s }));
    const page = await b.eval(`({ so: [...document.querySelectorAll('#sistemas section')].map((x) => x.dataset.so).sort().join(), manifest: !!document.querySelector('link[rel=manifest]'), files: [...document.querySelectorAll('.files a')].map((a) => a.getAttribute('href')), otros: ['dlWin', 'dlMac'].map((id) => document.getElementById(id).getAttribute('href')), sums: !!document.querySelector('a[href="descargas/SHA256SUMS"]'), volver: !!document.querySelector('a[href="./"]'), priv: !!document.querySelector('a[href="privacidad.html"]') })`);
    ok('   trae los cinco sistemas, el manifiesto y cómo volver', page.so === 'android,ios,linux,mac,windows' && page.manifest && page.volver && page.priv, J(page));
    ok('   Linux ofrece .deb, .rpm y AppImage, con sus sumas', page.files.length === 3 && /\.deb$/.test(page.files[0]) && /\.rpm$/.test(page.files[1]) && /\.AppImage$/.test(page.files[2]) && page.sums, J(page.files));
    ok('   Windows ofrece su .exe y Mac su .dmg', /-setup\.exe$/.test(page.otros[0]) && /\.dmg$/.test(page.otros[1]), J(page.otros));
    const dist = path.join(ROOT, 'dist/escritorio');
    if (fs.existsSync(dist)) { // los nombres llevan la versión: que la página no se quede atrás de lo compilado
      const falta = page.files.concat(page.otros).map((f) => path.basename(f)).filter((f) => !fs.existsSync(path.join(dist, f)));
      ok('   y esos archivos son los que dejó escritorio/construir.sh', falta.length === 0, J(falta) + ' vs ' + J(fs.readdirSync(dist)));
    }
    if (remote) {
      const dl = await b.eval(`Promise.all(${J(page.files.concat(page.otros, 'descargas/SHA256SUMS'))}.map((f) => fetch(f, { method: 'HEAD' }).then((r) => r.status + ' ' + f)))`);
      ok('   publicados: cada descarga responde', dl.every((x) => x.startsWith('200 ')), J(dl));
    }

    // ---- el navegador ofrece instalarla (Chrome, Edge, Brave) ----
    await b.eval(`(() => { window.__p = 0; const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.__p++; }; e.userChoice = Promise.resolve({ outcome: 'dismissed' }); dispatchEvent(e); window.__def = e.defaultPrevented; })()`);
    s = await b.eval(estado);
    ok('cuando el navegador puede instalarla aparece el botón (y su aviso propio no sale solo)', s.directo && await b.eval('__def === true'), J(s));
    await b.click('#instBtn'); await b.sleep(200); s = await b.eval(estado);
    ok('   el botón abre el aviso del navegador; si se cierra, dice dónde queda la opción', await b.eval('__p') === 1 && /barra de direcciones/.test(s.msg), J(s));
    await b.click('#instBtn'); await b.sleep(200);
    ok('   y no intenta usar dos veces el mismo aviso', await b.eval('__p') === 1);
    await b.eval(`(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.__p++; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); dispatchEvent(e); })()`);
    await b.click('#instBtn'); await b.sleep(200); s = await b.eval(estado);
    ok('   aceptada: avisa que está instalando', await b.eval('__p') === 2 && s.msg === 'Instalando…', J(s));
    await b.eval(`dispatchEvent(new Event('appinstalled'))`); s = await b.eval(estado);
    ok('   instalada: el botón se va y queda «Ya la tienes instalada»', s.ya && !s.directo, J(s));
    const errs = b.errors();
    ok('   sin errores en consola', errs.length === 0, J(errs));

    // ---- otros sistemas ----
    for (const [so, [userAgent, platform]] of Object.entries(UA)) {
      await b.send('Emulation.setUserAgentOverride', { userAgent, platform });
      await b.send('Page.reload'); await b.sleep(900);
      s = await b.eval(estado);
      ok(`   desde ${so}: sus pasos van primero`, s.primero === so && s.mio === so, J(s));
    }
    await b.shot('instalar');
  } finally { await b.close(); }

  // ---- dentro de la app de escritorio no hay nada que instalar ----
  const dentro = `window.velasEscritorio = { version: '1.0.0', sitio: ${J(base)} };`;
  b = await launch(base + 'instalar.html', { port: 9461, args: MOUSE, preload: dentro });
  try {
    await b.sleep(1200);
    await b.eval(`(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => {}; e.userChoice = Promise.resolve({ outcome: 'dismissed' }); dispatchEvent(e); })()`);
    const s = await b.eval(estado);
    ok('dentro de la app de escritorio la página dice que ya está instalada y no ofrece el botón', s.ya && !s.directo, J(s));
  } finally { await b.close(); }

  // ---- el enlace desde Indicadores → Acerca de ----
  const enlace = `(() => { const p = document.getElementById('instalarP'); const a = p.querySelector('a'); return { hidden: p.hidden, href: a.getAttribute('href'), dentro: !!p.closest('#cfg') }; })()`;
  b = await launch(base, { port: 9462, args: MOUSE });
  try {
    await b.sleep(2500);
    const l = await b.eval(enlace);
    ok('en el navegador, Acerca de ofrece instalar Velas', !l.hidden && l.href === 'instalar.html' && l.dentro, J(l));
  } finally { await b.close(); }
  b = await launch(base, { port: 9463, args: MOUSE, preload: dentro });
  try {
    await b.sleep(2500);
    const l = await b.eval(enlace);
    ok('   y dentro de la app de escritorio no', l.hidden, J(l));
  } finally { await b.close(); }
} finally { if (server) server.kill(); }
done();
