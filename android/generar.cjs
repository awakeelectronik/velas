const { TwaManifest, TwaGenerator, ConsoleLog } = require('@bubblewrap/core');
const fs = require('fs'), path = require('path'), Color = require('color');
(async () => {
  const out = process.argv[2];
  const m = await TwaManifest.fromWebManifest('https://velas.andino.trade/manifest.webmanifest');
  m.packageId = 'com.micapi.velas';
  m.name = 'Velas'; m.launcherName = 'Velas';
  m.appVersionCode = 1; m.appVersionName = '1.0';
  m.signingKey = { path: process.env.VELAS_LLAVE || 'llave-de-subida.jks', alias: 'velas' }; // la llave vive fuera del repo
  m.navigationColor = m.navigationColorDark = new Color('#0d1117');
  m.navigationDividerColor = m.navigationDividerColorDark = new Color('#0d1117');
  m.themeColorDark = new Color('#141a23');
  m.enableNotifications = false;
  m.fallbackType = 'customtabs';
  m.generatorApp = 'bubblewrap-core';
  console.log('valida:', m.validate() || 'ok', '| inicio:', m.host + m.startUrl, '| alcance:', m.fullScopeUrl, '| íconos:', m.iconUrl, m.maskableIconUrl);
  fs.mkdirSync(out, { recursive: true });
  await new TwaGenerator().createTwaProject(out, m, new ConsoleLog('twa'));
  await m.saveToFile(path.join(out, 'twa-manifest.json'));
  console.log('proyecto en', out);
})().catch((e) => { console.error('ERROR', e); process.exit(1); });
