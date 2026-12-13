// La landing (landing/), que se publica en https://velas.micapi.com.
// Sirve landing/ en http://localhost:8767 y prueba además el relevo del service worker que dejó la
// app cuando vivió en esa dirección. Con VELAS_LANDING_URL=https://velas.micapi.com/ prueba la
// publicada: ahí revisa lo que pone el servidor (cabeceras, tipos, descargas y sus sumas) y que
// awakesoft.tech, que comparte el archivo de nginx, siga sirviendo la app.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, ok, done, J, MOUSE, TMP } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const remote = process.env.VELAS_LANDING_URL;
const base = remote || 'http://localhost:8767/';
const server = remote ? null : spawn('python3', ['-m', 'http.server', '8767', '--bind', '127.0.0.1'], { cwd: path.join(ROOT, 'landing'), stdio: 'ignore' });
if (server) await new Promise((r) => setTimeout(r, 900));

const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'escritorio/tauri.conf.json'), 'utf8')).version;
// Las tiendas con ficha publicada (deploy/tiendas.sh las enciende): lo que diga landing.js es lo que se espera ver.
const [, TW, TA] = fs.readFileSync(path.join(ROOT, 'landing/landing.js'), 'utf8').match(/const TIENDAS = \{ windows: '([^']*)', android: '([^']*)' \};/);
const REPO = 'https://github.com/awakeelectronik/velas';
const APP = 'app/'; // la app vive en una carpeta del mismo dominio
const UA = {
  windows: ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', 'Win32'],
  mac: ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15', 'MacIntel'],
  android: ['Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36', 'Linux armv81'],
  ios: ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1', 'iPhone'],
};
const estado = `(() => {
  const v = (id) => { const e = document.getElementById(id); return !!e && !e.hidden && e.getClientRects().length > 0; };
  const s = [...document.querySelectorAll('#sistemas [data-so]')];
  const cta = document.getElementById('ctaPrincipal');
  return { primero: s[0].dataset.so, mio: s.filter((x) => x.classList.contains('mio')).map((x) => x.dataset.so).join(),
    cta: document.getElementById('ctaTexto').textContent, href: cta.getAttribute('href'), baja: cta.hasAttribute('download'),
    tiendaWin: v('tiendaWin'), tiendaAnd: v('tiendaAnd'), revWin: v('revWin'), revAnd: v('revAnd'),
    macAbierta: document.getElementById('macPrimera').open, nota: document.getElementById('ctaNota').textContent,
    portada: (document.querySelector('.hero img').currentSrc || '').split('/').pop(), barra: document.querySelector('.hero .barra').getClientRects().length > 0 };
})()`;

try {
  // ---- la página, vista desde este PC (Linux) ----
  let b = await launch(base, { port: 9480, w: 1440, h: 900, args: MOUSE });
  try {
    await b.sleep(1800);
    const meta = await b.eval(`(() => { const m = (s) => (document.querySelector(s) || {}).content || ''; let ld = null; try { ld = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent); } catch (e) { ld = String(e); }
      return { title: document.title, desc: m('meta[name=description]'), canon: (document.querySelector('link[rel=canonical]') || {}).href, og: m('meta[property="og:image"]'), robots: m('meta[name=robots]'), lang: document.documentElement.lang,
        h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.trim()), ld: ld && ld['@type'], precio: ld && ld.offers && ld.offers.price, version: ld && ld.softwareVersion }; })()`);
    ok('se presenta a los buscadores: título, descripción, dirección canónica e imagen', /Velas/.test(meta.title) && meta.title.length <= 65 && meta.desc.length >= 110 && meta.desc.length <= 170
      && meta.canon === 'https://velas.micapi.com/' && /\/img\/og\.png$/.test(meta.og) && !/noindex/.test(meta.robots) && meta.lang === 'es', J(meta));
    ok('   con un solo titular y la ficha de aplicación gratuita', meta.h1.length === 1 && meta.ld === 'SoftwareApplication' && meta.precio === '0', J(meta));

    let s = await b.eval(estado);
    ok('el sistema de quien mira va primero y el botón de arriba lleva a su descarga', s.primero === 'linux' && s.mio === 'linux' && /Linux/.test(s.cta) && s.href === '#linux', J(s));
    ok('   la portada muestra la captura del escritorio, en su ventana', /^escritorio-btc\./.test(s.portada) && s.barra, J(s));
    ok('   cada tienda se ofrece solo si ya tiene ficha publicada; si no, dice «en revisión»', s.tiendaWin === !!TW && s.revWin === !TW && s.tiendaAnd === !!TA && s.revAnd === !TA, J({ TW, TA, s }));

    const links = await b.eval(`(() => { const a = [...document.querySelectorAll('a[href]')].map((x) => x.getAttribute('href'));
      return { bajar: [...new Set(a.filter((h) => h.startsWith('descargas/')))], fuera: [...new Set(a.filter((h) => /^https?:/.test(h)))], correo: a.filter((h) => h.startsWith('mailto:')),
        anclas: [...new Set(a.filter((h) => h.startsWith('#') && h.length > 1))].filter((h) => !document.getElementById(h.slice(1))), otras: [...new Set(a.filter((h) => !/^(https?:|mailto:|#|descargas\\/)/.test(h)))] }; })()`);
    const nombres = links.bajar.map((h) => path.basename(h)).sort();
    ok('ofrece el instalador de Windows, el de Mac, los tres de Linux y sus sumas', nombres.length === 6 && nombres.filter((n) => /-setup\.exe$|\.dmg$|\.deb$|\.rpm$|\.AppImage$|^SHA256SUMS$/.test(n)).length === 6, J(nombres));
    ok('   todos de la versión de escritorio/tauri.conf.json, la misma que anuncia la página', nombres.every((n) => n === 'SHA256SUMS' || n.includes(VERSION)) && meta.version === VERSION && s.nota.includes('Versión ' + VERSION), J({ VERSION, nombres, ld: meta.version, nota: s.nota }));
    const dist = path.join(ROOT, 'dist/escritorio');
    if (fs.existsSync(dist)) { // los nombres llevan la versión: que la página no se quede atrás de lo compilado
      const falta = nombres.filter((f) => f !== 'SHA256SUMS' && !fs.existsSync(path.join(dist, f)));
      ok('   y esos archivos son los que hay compilados en dist/escritorio', falta.length === 0, J(falta) + ' vs ' + J(fs.readdirSync(dist)));
    }
    const hosts = [...new Set(links.fuera.map((h) => new URL(h).host))].sort();
    const esperados = [...new Set(['github.com', 'micapi.com', 'www.tradingview.com'].concat(TW ? [new URL(TW).host] : [], TA ? [new URL(TA).host] : []))].sort();
    ok('enlaza el código, la app y nada inesperado', links.fuera.includes(REPO) && links.otras.includes(APP) && links.anclas.length === 0
      && J(hosts) === J(esperados) && J(links.otras.sort()) === J(['./', 'alternativa-tradingview.html', 'alternativas-gratis-tradingview.html', 'app/', 'app/instalar.html', 'cambios.html', 'en/', 'privacidad.html']), J({ hosts, links }));

    await b.eval(`document.querySelectorAll('img[loading=lazy]').forEach((i) => { i.loading = 'eager'; })`); await b.sleep(1200);
    const imgs = await b.eval(`[...document.querySelectorAll('img')].map((i) => ({ src: i.currentSrc.split('/').pop(), alt: i.getAttribute('alt'), w: i.getAttribute('width'), h: i.getAttribute('height'), ok: i.complete && i.naturalWidth > 0, deco: !!i.closest('.logo') }))`);
    ok('las imágenes cargan, reservan su espacio y se describen', imgs.length >= 5 && imgs.every((i) => i.ok && i.w && i.h && (i.deco ? i.alt === '' : (i.alt || '').length > 25)), J(imgs));
    const ajenos = await b.eval(`performance.getEntriesByType('resource').map((r) => r.name).filter((n) => new URL(n).origin !== location.origin)`);
    ok('no pide nada a otros sitios (ni fuentes, ni medidores, ni guiones)', ajenos.length === 0, J(ajenos));
    const errs = b.errors();
    ok('   sin errores en consola', errs.length === 0, J(errs));

    if (remote) { // desde aquí y no desde la página: su política de contenido no la deja pedir nada
      const pide = async (f, opts = {}) => { const r = await fetch(new URL(f, base), { redirect: 'manual', ...opts }); return { f, st: r.status, tipo: r.headers.get('content-type') || '', r }; };
      const cab = (await pide('./')).r.headers;
      ok('publicada: el servidor no la esconde de los buscadores y le pone su política de contenido', !cab.get('x-robots-tag') && /default-src 'none'/.test(cab.get('content-security-policy') || '') && cab.get('x-content-type-options') === 'nosniff', J([...cab]));
      const fijos = await Promise.all(['privacidad.html', 'robots.txt', 'sitemap.xml', 'landing.js', 'sw.js', 'favicon.ico', 'img/og.png', 'img/escritorio-btc.avif', 'descargas/SHA256SUMS'].map((f) => pide(f, { method: 'HEAD' })));
      const tipos = { 'img/og.png': /^image\/png/, 'img/escritorio-btc.avif': /^image\/avif/, 'descargas/SHA256SUMS': /^text\/plain/, 'landing.js': /javascript/, 'sw.js': /javascript/ };
      ok('   responden la política de privacidad y lo que leen los buscadores, cada cosa con su tipo', fijos.every((x) => x.st === 200 && (!tipos[x.f] || tipos[x.f].test(x.tipo))), J(fijos.map((x) => [x.f, x.st, x.tipo])));
      const sumas = Object.fromEntries((await (await pide('descargas/SHA256SUMS')).r.text()).trim().split('\n').map((l) => l.trim().split(/\s+/).reverse()));
      const bajadas = [];
      for (const h of links.bajar.filter((x) => !x.endsWith('SHA256SUMS'))) {
        const n = path.basename(h);
        if (n.endsWith('.AppImage')) { const x = await pide(h, { method: 'HEAD' }); bajadas.push([n, x.st, n in sumas ? 'en la lista' : 'FALTA en SHA256SUMS']); continue; } // 77 MB: no se baja
        const x = await pide(h); const suma = crypto.createHash('sha256').update(Buffer.from(await x.r.arrayBuffer())).digest('hex');
        bajadas.push([n, x.st, suma === sumas[n] ? 'suma ok' : 'SUMA DISTINTA']);
      }
      ok('   cada instalador baja y coincide con su suma de comprobación', bajadas.length === 5 && bajadas.every((x) => x[1] === 200 && /ok|en la lista/.test(x[2])), J(bajadas));
      if (new URL(base).host === 'velas.micapi.com') {
        const api = await pide('api/klines?symbol=AAPL&interval=1d');
        const otra = await pide('https://awakesoft.tech/'); const texto = await otra.r.text();
        const app = await pide('app/'); const appTexto = await app.r.text(); const salud = await pide('app/api/health'); const sinBarra = await pide('app');
        ok('   la app vive en app/: responden ella y su API, sin dejarse indexar y sin la política de contenido de la landing', app.st === 200 && /<title>Velas<\/title>/.test(appTexto)
          && /noindex/.test(app.r.headers.get('x-robots-tag') || '') && !app.r.headers.get('content-security-policy') && salud.st === 200 && sinBarra.st === 301,
          J({ app: app.st, robots: app.r.headers.get('x-robots-tag'), csp: app.r.headers.get('content-security-policy'), salud: salud.st, sinBarra: sinBarra.st }));
        ok('   la landing no expone la API, y awakesoft.tech sigue sirviendo la app sin dejarse indexar', api.st === 404 && otra.st === 200 && /<title>Velas<\/title>/.test(texto) && /noindex/.test(otra.r.headers.get('x-robots-tag') || ''), J({ api: api.st, otra: otra.st, robots: otra.r.headers.get('x-robots-tag') }));
      }
    }

    // ---- otros sistemas ----
    const espera = {
      windows: (x) => (TW ? /Microsoft Store/.test(x.cta) && x.href === TW && !x.baja : /Windows/.test(x.cta) && /-setup\.exe$/.test(x.href) && x.baja),
      mac: (x) => /Mac/.test(x.cta) && /\.dmg$/.test(x.href) && x.baja && x.macAbierta,
      android: (x) => (TA ? /Google Play/.test(x.cta) && x.href === TA : /Android/.test(x.cta) && x.href === '#android'),
      ios: (x) => /iPhone/.test(x.cta) && x.href === '#ios',
    };
    for (const [so, [userAgent, platform]] of Object.entries(UA)) {
      await b.send('Emulation.setUserAgentOverride', { userAgent, platform });
      await b.send('Page.reload'); await b.sleep(900);
      s = await b.eval(estado);
      ok(`   desde ${so}: su tarjeta va primero y el botón de arriba es el suyo`, s.primero === so && s.mio === so && espera[so](s), J(s));
    }
    await b.shot('landing');
  } finally { await b.close(); }

  // ---- en un teléfono angosto ----
  b = await launch(base, { port: 9481, phone: { w: 360, h: 800, dpr: 2 } });
  try {
    await b.sleep(1800);
    const t = await b.eval(`(() => { const vis = (s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; };
      return { ancho: document.documentElement.scrollWidth, vista: innerWidth, portada: (document.querySelector('.hero img').currentSrc || '').split('/').pop(), barra: vis('.hero .barra'), nav: vis('header.top nav'), abrir: vis('header.top .btn'),
        chicos: [...document.querySelectorAll('a.btn')].filter((a) => a.getClientRects().length && a.getBoundingClientRect().height < 40).map((a) => a.textContent.trim().slice(0, 20)) }; })()`);
    ok('en el teléfono no se desborda a lo ancho y la portada muestra la captura del teléfono', t.ancho <= t.vista && /^telefono-btc\./.test(t.portada) && !t.barra && !t.nav && t.abrir, J(t));
    ok('   y los botones tienen alto para el dedo', t.chicos.length === 0, J(t.chicos));
    await b.shot('landing-telefono');
  } finally { await b.close(); }

  // ---- el relevo: quien tenía la app instalada en esta dirección termina viendo la landing ----
  if (!remote) {
    const prof = path.join(TMP, 'prof-relevo-' + process.pid);
    // Sirve como nginx en producción (Cache-Control no-cache) y sin el 304 por fecha de http.server: ese
    // responde «sin cambios» a todo If-Modified-Since igual o posterior al archivo, y como la app y la
    // landing comparten «/», si el index.html de la app era más nuevo el navegador se quedaba con ella.
    const NGINX = `import http.server as h
class H(h.SimpleHTTPRequestHandler):
    def send_head(self):
        del self.headers['If-Modified-Since']
        return super().send_head()
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()
h.ThreadingHTTPServer(('127.0.0.1', 8769), H).serve_forever()`;
    const sirve = (dir) => spawn('python3', ['-c', NGINX], { cwd: dir, stdio: 'ignore' });
    let viejo = sirve(ROOT); await new Promise((r) => setTimeout(r, 900));
    try {
      b = await launch('http://localhost:8769/', { port: 9482, args: MOUSE, profile: prof });
      let antes = null;
      for (let i = 0; i < 40 && !(antes && antes.sw && antes.caches); i++) { await b.sleep(500); antes = await b.eval(`(async () => ({ titulo: document.title, sw: !!(await navigator.serviceWorker.getRegistration() || {}).active, caches: (await caches.keys()).length }))()`); }
      await b.close();
      ok('relevo: primero la app deja su service worker y su caché, como en quien la abrió aquí', !!antes && antes.sw && antes.caches > 0, J(antes));
      viejo.kill(); await new Promise((r) => setTimeout(r, 400));
      viejo = sirve(path.join(ROOT, 'landing')); await new Promise((r) => setTimeout(r, 900));
      b = await launch('http://localhost:8769/', { port: 9483, args: MOUSE, profile: prof });
      let despues = null;
      for (let i = 0; i < 40 && !(despues && despues.regs === 0 && despues.caches === 0 && /gratis/.test(despues.titulo)); i++) { await b.sleep(500); despues = await b.eval(`(async () => ({ titulo: document.title, regs: (await navigator.serviceWorker.getRegistrations()).length, caches: (await caches.keys()).length, h1: (document.querySelector('h1') || {}).textContent }))()`); }
      await b.close();
      ok('   y al volver ve la landing, sin service worker y sin la caché vieja', !!despues && despues.regs === 0 && despues.caches === 0 && /gratis/.test(despues.titulo) && /sin ruido/.test(despues.h1 || ''), J(despues));
    } finally { viejo.kill(); fs.rmSync(prof, { recursive: true, force: true }); }
  }
} finally { if (server) server.kill(); }
done();
