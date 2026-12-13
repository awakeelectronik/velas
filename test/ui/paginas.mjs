// Las páginas de la landing para buscadores y agentes de IA: la portada en inglés, la comparación con
// TradingView, los cambios (español e inglés), el sitemap y llms.txt.
// Sirve landing/ en http://localhost:8771; con VELAS_LANDING_URL=https://velas.micapi.com/ prueba las
// publicadas (y ahí también los enlaces a la app, a privacidad.html y a las descargas, que en local no están).
import { spawn, execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, ok, done, J, MOUSE } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITIO = 'https://velas.micapi.com';
const remote = process.env.VELAS_LANDING_URL;
const base = (remote || 'http://localhost:8771/').replace(/\/$/, '');
execFileSync('node', [path.join(ROOT, 'deploy/paginas.mjs')], { stdio: 'ignore' }); // lo generado, al día
const server = remote ? null : spawn('python3', ['-m', 'http.server', '8771', '--bind', '127.0.0.1'], { cwd: path.join(ROOT, 'landing'), stdio: 'ignore' });
if (server) await new Promise((r) => setTimeout(r, 900));
const local = (u) => u.replace(SITIO, base);
const noLocal = (u) => !remote && /\/(app\/|descargas\/|privacidad\.html)/.test(u); // fuera de landing/: solo en producción

try {
  // sitemap: cada dirección responde y es la canónica de su página; los pares de idioma se nombran entre sí.
  const sm = await (await fetch(base + '/sitemap.xml')).text();
  const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  ok('el sitemap lista las páginas nuevas', ['/en/', '/alternativa-tradingview.html', '/en/tradingview-alternative.html', '/cambios.html', '/en/changelog.html'].every((u) => locs.includes(SITIO + u)), J(locs));
  const paginas = {};
  for (const u of locs.filter((u) => !noLocal(u))) {
    const r = await fetch(local(u)); const html = await r.text();
    const m = (re) => (html.match(re) || [])[1] || '';
    paginas[u] = { status: r.status, lang: m(/<html lang="([^"]+)"/), title: m(/<title>([^<]*)</), desc: m(/<meta name="description" content="([^"]*)"/),
      canon: m(/<link rel="canonical" href="([^"]+)"/), h1: (html.match(/<h1[\s>]/g) || []).length,
      alt: Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((x) => [x[1], x[2]])), html };
  }
  for (const [u, p] of Object.entries(paginas)) {
    const idioma = u.includes('/en/') ? 'en' : 'es';
    ok(`${u.replace(SITIO, '') || '/'}: responde, canónica, idioma, un titular, título y descripción a la medida`, p.status === 200 && p.canon === u && p.lang === idioma && p.h1 === 1
      && p.title.length >= 25 && p.title.length <= 70 && p.desc.length >= 90 && p.desc.length <= 170, J({ ...p, html: undefined }));
    const pares = Object.entries(p.alt).filter(([l]) => l !== 'x-default');
    if (!u.endsWith('/privacidad.html')) ok('   y nombra su par en el otro idioma, que la nombra de vuelta', pares.length === 2 && p.alt[idioma] === u
      && pares.every(([, o]) => !paginas[o] || paginas[o].alt[idioma] === u), J(p.alt));
  }

  // enlaces internos de cada página: todos responden (los de fuera de landing/, solo contra producción).
  const rotos = [];
  for (const [u, p] of Object.entries(paginas)) {
    for (const [, href] of p.html.matchAll(/href="([^"#]+)(?:#[^"]*)?"/g)) {
      if (/^(https?:|mailto:)/.test(href)) continue;
      const abs = new URL(href, u).href.replace(/\?.*$/, '');
      if (noLocal(abs)) continue;
      const r = await fetch(local(abs), { method: 'HEAD' });
      if (r.status !== 200) rotos.push(`${u} → ${href} (${r.status})`);
    }
  }
  ok('ningún enlace interno roto', rotos.length === 0, J(rotos));

  // llms.txt: texto plano, con enlaces solo a páginas del sitemap o fuera del sitio.
  const r = await fetch(base + '/llms.txt'); const llms = await r.text();
  const enlaces = [...llms.matchAll(/\]\((https:[^)]+)\)/g)].map((x) => x[1]);
  ok('llms.txt responde como texto y enlaza las páginas del sitemap', r.status === 200 && /^text\/plain/.test(r.headers.get('content-type') || '') && llms.startsWith('# Velas\n')
    && enlaces.filter((e) => e.startsWith(SITIO) && !e.includes('/app/') && !e.includes('#')).every((e) => locs.includes(e)), J(enlaces));
  ok('   y dice qué no tiene frente a TradingView', /does NOT have/.test(llms) && /Pine Script/.test(llms), '');

  // la portada en inglés: el guion de la landing habla inglés y apunta a la app en inglés.
  const b = await launch(base + '/en/', { port: 9490, w: 1440, h: 900, args: MOUSE, lang: 'en-US' });
  try {
    await b.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36', platform: 'Win32' });
    await b.send('Page.reload'); await b.sleep(1800);
    const e = await b.eval(`({ cta: document.getElementById('ctaTexto').textContent, nota: document.getElementById('ctaNota').textContent, primero: document.querySelector('#sistemas [data-so]').dataset.so,
      apps: [...document.querySelectorAll('a[href*="app/"]')].map((a) => a.getAttribute('href')), css: getComputedStyle(document.body).backgroundColor })`);
    ok('en/: desde Windows, botón y nota en inglés', e.primero === 'windows' && /Microsoft Store|Download for Windows/.test(e.cta) && /^Version \d/.test(e.nota) && /other systems/.test(e.nota), J(e));
    ok('   la app se abre en inglés y la página toma los estilos compartidos', e.apps.length >= 5 && e.apps.filter((h) => /app\/(\?|$)/.test(h)).every((h) => h.endsWith('?lang=en')) && e.css === 'rgb(13, 17, 23)', J(e));
    const errs = b.errors();
    ok('   sin errores en consola', errs.length === 0, J(errs));
  } finally { await b.close(); }
} finally { if (server) server.kill(); }
done();
