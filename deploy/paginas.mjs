// Genera, desde cambios.json, lo que la landing publica para buscadores y agentes de IA:
//   landing/cambios.html y landing/en/changelog.html (la lista de cambios, en español e inglés),
//   CHANGELOG.md (la misma lista en el repositorio), landing/sitemap.xml y landing/llms.txt.
// La corre deploy/landing.sh antes de subir; a mano: node deploy/paginas.mjs.
// Un cambio nuevo se agrega arriba en cambios.json, con su fecha y su texto en los dos idiomas.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITIO = 'https://velas.micapi.com';
const REPO = 'https://github.com/awakeelectronik/velas';
const leer = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const escribir = (f, s) => { fs.writeFileSync(path.join(ROOT, f), s); console.log('escrito', f); };
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const cambios = JSON.parse(leer('cambios.json'));
for (const c of cambios) if (!/^\d{4}-\d{2}-\d{2}$/.test(c.fecha) || !c.es || !c.en) throw new Error('cambios.json: entrada incompleta ' + JSON.stringify(c));
const ultimo = cambios[0].fecha;
const desde = cambios[cambios.length - 1].fecha;
const version = JSON.parse(leer('escritorio/tauri.conf.json')).version;
const MESES = { es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] };
const fechaLarga = (f, l) => { const [a, m, d] = f.split('-').map(Number); return l === 'es' ? `${d} de ${MESES.es[m - 1]} de ${a}` : `${MESES.en[m - 1]} ${d}, ${a}`; };

// Lista de cambios: una página por idioma, con el mismo marco que las demás de la landing.
const T = {
  es: { archivo: 'landing/cambios.html', url: `${SITIO}/cambios.html`, otra: `${SITIO}/en/changelog.html`, pre: '', lang: 'es', locale: 'es_419',
    titulo: 'Cambios de Velas: qué hay de nuevo', h1: 'Cambios', kicker: 'Desarrollo activo',
    desc: 'Lo que cambió en Velas, la app gratuita de gráficas de velas para cripto y acciones, fecha por fecha. Desarrollo activo desde noviembre de 2026.',
    lead: `Velas se desarrolla desde noviembre de 2026 y cada cambio llega solo a la web, a las apps de las tiendas y al escritorio. Último cambio: ${fechaLarga(ultimo, 'es')}. El detalle de cada uno está en el <a href="${REPO}/commits/main">historial de GitHub</a>.`,
    skip: 'Saltar al contenido', inicio: 'Velas, inicio', secciones: 'Secciones', abrirNav: 'Abrir en el navegador', app: 'app/',
    nav: [['./#descargar', 'Descargar'], ['alternativa-tradingview.html', 'vs TradingView']], idioma: ['en/changelog.html', 'en', 'English'],
    pie: [['./', 'Velas'], ['app/', 'Abrir Velas'], ['./#descargar', 'Descargas'], [REPO, 'Código en GitHub'], ['privacidad.html', 'Privacidad']], enlaces: 'Enlaces' },
  en: { archivo: 'landing/en/changelog.html', url: `${SITIO}/en/changelog.html`, otra: `${SITIO}/cambios.html`, pre: '../', lang: 'en', locale: 'en_US',
    titulo: "Velas changelog: what's new", h1: 'Changelog', kicker: 'Actively developed',
    desc: 'What changed in Velas, the free candlestick charting app for crypto and stocks, date by date. Actively developed since November 2026.',
    lead: `Velas has been in development since November 2026, and every change reaches the web, the store apps and the desktop app on its own. Latest change: ${fechaLarga(ultimo, 'en')}. Each change in detail is in the <a href="${REPO}/commits/main">GitHub history</a> (commit messages in Spanish).`,
    skip: 'Skip to content', inicio: 'Velas, home', secciones: 'Sections', abrirNav: 'Open in your browser', app: '../app/?lang=en',
    nav: [['./#download', 'Download'], ['tradingview-alternative.html', 'vs TradingView']], idioma: ['../cambios.html', 'es', 'Español'],
    pie: [['./', 'Velas'], ['../app/?lang=en', 'Open Velas'], ['./#download', 'Downloads'], [REPO, 'Code on GitHub'], ['../privacidad.html', 'Privacy']], enlaces: 'Links' },
};
const enlace = ([href, txt]) => `<a href="${href}">${txt}</a>`;
for (const l of ['es', 'en']) {
  const t = T[l];
  const ld = { '@context': 'https://schema.org', '@type': 'WebPage', name: t.titulo, inLanguage: l, url: t.url, dateModified: ultimo,
    about: { '@type': 'SoftwareApplication', name: 'Velas', url: `${SITIO}/${l === 'en' ? 'en/' : ''}`, softwareVersion: version, codeRepository: REPO } };
  escribir(t.archivo, `<!doctype html>
<html lang="${t.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t.titulo}</title>
<meta name="description" content="${t.desc}">
<meta name="theme-color" content="#0d1117">
<link rel="canonical" href="${t.url}">
<link rel="alternate" hreflang="es" href="${T.es.url}">
<link rel="alternate" hreflang="en" href="${T.en.url}">
<link rel="icon" href="${t.pre}icon.svg" type="image/svg+xml">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Velas">
<meta property="og:locale" content="${t.locale}">
<meta property="og:url" content="${t.url}">
<meta property="og:title" content="${t.titulo}">
<meta property="og:description" content="${t.desc}">
<meta property="og:image" content="${SITIO}/img/og.png">
<script type="application/ld+json">
${JSON.stringify(ld, null, 2)}
</script>
<link rel="stylesheet" href="${t.pre}landing.css">
</head>
<body>
<!-- Generada por deploy/paginas.mjs desde cambios.json: no se edita a mano. -->
<a class="skip" href="#contenido">${t.skip}</a>

<header class="top">
  <div class="wrap">
    <a class="logo" href="./" aria-label="${t.inicio}"><img src="${t.pre}icon.svg" alt="" width="30" height="30">Velas</a>
    <nav aria-label="${t.secciones}">
      ${t.nav.map(enlace).join('\n      ')}
      <a class="idioma" href="${t.idioma[0]}" hreflang="${t.idioma[1]}" lang="${t.idioma[1]}">${t.idioma[2]}</a>
    </nav>
    <a class="btn sec" href="${t.app}">${t.abrirNav}</a>
  </div>
</header>

<main id="contenido">
<section>
  <div class="wrap articulo">
    <p class="kicker">${t.kicker}</p>
    <h1>${t.h1}</h1>
    <p class="lead" style="margin-top:20px">${t.lead}</p>
    <ol class="cambios" reversed>
${cambios.map((c) => `      <li><time datetime="${c.fecha}">${c.fecha}</time><span>${esc(c[l])}</span></li>`).join('\n')}
    </ol>
  </div>
</section>
</main>

<footer>
  <div class="wrap">
    <nav aria-label="${t.enlaces}">
      ${t.pie.map(enlace).join('\n      ')}
    </nav>
  </div>
</footer>
</body>
</html>
`);
}

escribir('CHANGELOG.md', `# Changelog / Cambios

Generated from \`cambios.json\` by \`deploy/paginas.mjs\`. Also on the web: [English](${T.en.url}) · [Español](${T.es.url}).

${cambios.map((c) => `## ${c.fecha}\n\n- ${c.en}\n- ${c.es}\n`).join('\n')}`);

// Sitemap: cada página con la fecha de su último commit (o la de hoy si tiene cambios sin commit).
const hoy = new Date().toISOString().slice(0, 10);
const fechaDe = (f) => {
  try {
    if (execFileSync('git', ['status', '--porcelain', '--', f], { cwd: ROOT, encoding: 'utf8' }).trim()) return hoy;
    return execFileSync('git', ['log', '-1', '--format=%cs', '--', f], { cwd: ROOT, encoding: 'utf8' }).trim() || hoy;
  } catch { return hoy; }
};
const PAGINAS = [ // [url, archivo, la del otro idioma]
  ['/', 'landing/index.html', '/en/'], ['/en/', 'landing/en/index.html', '/'],
  ['/alternativa-tradingview.html', 'landing/alternativa-tradingview.html', '/en/tradingview-alternative.html'],
  ['/en/tradingview-alternative.html', 'landing/en/tradingview-alternative.html', '/alternativa-tradingview.html'],
  ['/alternativas-gratis-tradingview.html', 'landing/alternativas-gratis-tradingview.html', '/en/free-tradingview-alternatives.html'],
  ['/en/free-tradingview-alternatives.html', 'landing/en/free-tradingview-alternatives.html', '/alternativas-gratis-tradingview.html'],
  ['/cambios.html', 'cambios.json', '/en/changelog.html'], ['/en/changelog.html', 'cambios.json', '/cambios.html'],
  ['/privacidad.html', 'privacidad.html', null],
];
const lang = (u) => (u.startsWith('/en/') ? 'en' : 'es');
escribir('landing/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${PAGINAS.map(([u, f, o]) => `  <url><loc>${SITIO}${u}</loc><lastmod>${fechaDe(f)}</lastmod>${o ? `
    <xhtml:link rel="alternate" hreflang="${lang(u)}" href="${SITIO}${u}"/><xhtml:link rel="alternate" hreflang="${lang(o)}" href="${SITIO}${o}"/>` : ''}</url>`).join('\n')}
</urlset>
`);

// llms.txt (llmstxt.org): lo que un agente de IA necesita saber de Velas, en texto plano.
escribir('landing/llms.txt', `# Velas

> Velas is a free candlestick charting app for crypto, stocks, indices, commodities and forex: a lightweight, free alternative to TradingView for everyday chart reading. No account, no ads, no paid plans. Runs on Windows, macOS, Linux, Android (Google Play), iPhone/iPad (via Safari) and any modern browser. Available in English and Spanish. Made by MiCapi S.A.S.; source code published on GitHub.

- Current desktop version: ${version}. In development since ${desde}; latest change: ${ultimo} (see the changelog).
- Data: crypto streams live from Binance (spot and perpetual futures); stocks, indices, commodities and forex come via Velas's own server from stock market data and may be a few minutes delayed.
- Indicators: three moving averages (EMA or SMA), Squeeze Momentum (LazyBear), ADX (Wilder), RSI, MACD, volume, logarithmic scale.
- Drawing tools: trend line, horizontal line, rectangle, text, ruler, Fibonacci retracement and extension, long and short position with risk/reward and position sizing.
- Tabs (one chart per tab), a watchlist grouped in sections, timeframes from 1 minute to 1 year plus custom ones.
- Privacy: no sign-up; the watchlist, drawings and settings are stored on the device and are not synced between devices.
- What it does NOT have (vs TradingView): Pine Script or custom indicators, alerts, a screener, cross-device sync, broker trading, real-time stock data.
- License: the app is free to use for any purpose. The source code is under PolyForm Noncommercial 1.0.0 (free for non-commercial use; not an OSI open-source license).
- Velas is informational only; it is not financial advice.

## Pages

- [Velas (English)](${SITIO}/en/): what it is, features and downloads for every system
- [Velas (Español)](${SITIO}/): la página del producto en español
- [Free TradingView alternative: honest comparison](${SITIO}/en/tradingview-alternative.html): what Velas has and lacks next to TradingView
- [Alternativa gratis a TradingView](${SITIO}/alternativa-tradingview.html): la comparación en español
- [Free TradingView alternatives in 2026](${SITIO}/en/free-tradingview-alternatives.html): eight free charting tools compared, Velas included (disclosed)
- [Changelog](${SITIO}/en/changelog.html): dated list of changes
- [Open the app](${SITIO}/app/?lang=en): runs in the browser, nothing to install

## Get it

- [Google Play](https://play.google.com/store/apps/details?id=com.micapi.velas)
- [Microsoft Store](https://apps.microsoft.com/detail/9N6BXXMV1015)
- [Installers for Windows, Mac and Linux](${SITIO}/en/#download)
- [Source code on GitHub](${REPO})

## Optional

- [Privacy policy (Spanish)](${SITIO}/privacidad.html)
`);
