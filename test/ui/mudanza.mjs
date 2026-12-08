// La mudanza de velas.andino.trade a velas.micapi.com/app/: la app instalada que abre la dirección
// nueva sin nada guardado pasa una vez por mudanza.html de la vieja y vuelve con lo suyo.
// Las dos direcciones apuntan a un servidor HTTPS local (certificado propio) con la app en / y en /app/,
// como en pulsar.
//   node test/ui/mudanza.mjs
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, ok, done, J, TMP } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const NUEVA = 'https://velas.micapi.com/app/', VIEJA = 'https://velas.andino.trade/';
const dir = fs.mkdtempSync(path.join(TMP, 'mudanza-'));
const sitio = path.join(dir, 'sitio');
fs.mkdirSync(sitio);
for (const f of fs.readdirSync(ROOT)) if (!f.startsWith('.')) fs.symlinkSync(path.join(ROOT, f), path.join(sitio, f));
fs.symlinkSync(ROOT, path.join(sitio, 'app'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=velas',
  '-addext', 'subjectAltName=DNS:velas.micapi.com,DNS:velas.andino.trade', '-keyout', path.join(dir, 'k.pem'), '-out', path.join(dir, 'c.pem')], { stdio: 'ignore' });
const server = spawn('python3', ['-c', `import http.server as h, ssl
class H(h.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()
s = h.ThreadingHTTPServer(('127.0.0.1', 8771), H)
c = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); c.load_cert_chain('${path.join(dir, 'c.pem')}', '${path.join(dir, 'k.pem')}')
s.socket = c.wrap_socket(s.socket, server_side=True)
s.serve_forever()`], { cwd: sitio, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 900));

const ARGS = ['--host-resolver-rules=MAP velas.micapi.com 127.0.0.1:8771, MAP velas.andino.trade 127.0.0.1:8771', '--ignore-certificate-errors'];
const TIENDA = NUEVA + '?tienda=play'; // así abren las apps de tienda desde la versión que se muda
const estado = (b) => b.eval(`({ href: location.href, ref: document.referrer, sym: window.velas && velas.cfg.symbol,
  guardado: localStorage.getItem('velas.cfg.v1'), antes: localStorage.getItem('velas.cfg.antes-de-mudanza'),
  mudanza: localStorage.getItem('velas.mudanza'), ida: sessionStorage.getItem('velas.mudanza.ida') })`);
const abrir = async (url, { port, profile, espera = 3500 }) => {
  const b = await launch(url, { port, args: ARGS, profile });
  await b.sleep(espera);
  return b;
};
const ir = async (b, url, espera = 3500) => { await b.eval(`location.href = ${J(url)}`); await b.sleep(espera); };

try {
  // ---- quien usaba la app de tienda: lo guardado está en la dirección vieja ----
  const prof = path.join(dir, 'prof-tienda');
  let b = await abrir(VIEJA, { port: 9601, profile: prof });
  let s = await estado(b);
  ok('en la dirección vieja la app abre normal, sin irse a ninguna parte', s.href === VIEJA && s.sym === 'BTCUSDT', J(s));
  await b.eval(`localStorage.setItem('velas.cfg.v1', JSON.stringify({ tabs: [{ s: 'ETHUSDT', iv: '1h' }], tab: 0 }))`);
  await ir(b, NUEVA); // de paso abrió la nueva en el navegador, que guarda lo de fábrica al abrir
  s = await estado(b);
  ok('en el navegador la nueva no se va a la vieja', s.href === NUEVA && s.sym === 'BTCUSDT' && !!s.guardado && !s.mudanza, J(s));
  await ir(b, TIENDA, 5000);
  s = await estado(b);
  ok('la app de tienda nueva pasa por la vieja y vuelve con lo de allá', s.href === NUEVA && s.sym === 'ETHUSDT' && /ETHUSDT/.test(s.guardado || '') && !!s.mudanza && !s.ida && s.ref === VIEJA, J(s));
  ok('   y lo que había aquí queda aparte', /"BTCUSDT"/.test(s.antes || ''), J(s.antes));
  await b.close();
  b = await abrir(TIENDA, { port: 9602, profile: prof });
  s = await estado(b);
  ok('   la siguiente vez abre directo, con lo traído', s.href === TIENDA && s.ref === '' && s.sym === 'ETHUSDT', J(s));
  await b.close();

  // ---- app de tienda recién instalada, sin nada en ninguna de las dos ----
  b = await abrir(TIENDA, { port: 9603, profile: path.join(dir, 'prof-nueva'), espera: 5000 });
  s = await estado(b);
  ok('recién instalada: va y vuelve una vez y queda con lo de fábrica', s.href === NUEVA && s.sym === 'BTCUSDT' && !!s.mudanza && !s.ida && !s.antes, J(s));
  await b.close();

  // ---- un enlace con #traer= armado afuera ----
  const armado = NUEVA + '#traer=' + encodeURIComponent(JSON.stringify({ tabs: [{ s: 'DOGEUSDT', iv: '1h' }], tab: 0 }));
  b = await abrir(armado, { port: 9604, profile: path.join(dir, 'prof-armado') });
  s = await estado(b);
  ok('un enlace con #traer= que no salió de la app no se toma', s.sym === 'BTCUSDT' && !/DOGEUSDT/.test(s.guardado || '') && !s.mudanza, J(s));
  await b.close();
} finally {
  server.kill();
  fs.rmSync(dir, { recursive: true, force: true });
}
done();
