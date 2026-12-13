// Landing de Velas: muestra primero el sistema de quien mira y enciende los botones de las tiendas.
(() => {
  'use strict';
  // Tiendas: mientras estén vacías se ve «en revisión». Al publicar, pegar aquí la dirección de la ficha.
  const TIENDAS = { windows: 'https://apps.microsoft.com/detail/9N6BXXMV1015', android: 'https://play.google.com/store/apps/details?id=com.micapi.velas' };
  const $ = (id) => document.getElementById(id);
  // La misma página en inglés (en/index.html) usa este guion: los textos salen del idioma de la página.
  const T = document.documentElement.lang === 'en' ? {
    version: 'Version ', otras: 'other systems', msStore: 'Get it from Microsoft Store', win: 'Download for Windows', win1011: 'Windows 10 and 11',
    mac: 'Download for Mac', macNota: 'Apple Silicon and Intel', macPrimera: 'how to open it the first time', linux: 'Download for Linux',
    linuxNota: '.deb, .rpm and AppImage', play: 'Get it on Google Play', android: 'Install on Android', gratis: 'Free', ios: 'Install on iPhone', iosNota: 'Free, from Safari',
  } : {
    version: 'Versión ', otras: 'otros sistemas', msStore: 'Obtener en Microsoft Store', win: 'Descargar para Windows', win1011: 'Windows 10 y 11',
    mac: 'Descargar para Mac', macNota: 'Apple Silicon e Intel', macPrimera: 'cómo abrirla la primera vez', linux: 'Descargar para Linux',
    linuxNota: '.deb, .rpm y AppImage', play: 'Obtener en Google Play', android: 'Instalar en Android', gratis: 'Gratis', ios: 'Instalar en iPhone', iosNota: 'Gratis, desde Safari',
  };
  if (TIENDAS.windows) { $('tiendaWin').href = TIENDAS.windows; $('tiendaWin').hidden = false; $('revWin').hidden = true; }
  if (TIENDAS.android) { $('tiendaAnd').href = TIENDAS.android; $('tiendaAnd').hidden = false; $('revAnd').hidden = true; }

  // El sistema de quien mira va primero y resaltado, y el botón de arriba baja su instalador.
  const ua = navigator.userAgent;
  const so = /Android/.test(ua) ? 'android'
    : /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ios'
    : /Windows/.test(ua) ? 'windows'
    : /Macintosh|Mac OS X/.test(ua) ? 'mac'
    : /Linux|X11/.test(ua) && !/CrOS|aarch64|armv\d/.test(ua) ? 'linux' : null; // los instaladores de Linux son x86_64
  const mia = so && document.querySelector(`[data-so="${so}"]`);
  if (mia) { mia.classList.add('mio'); $('sistemas').prepend(mia); }
  if (so === 'mac') $('macPrimera').open = true; // lo primero que necesita saber quien la baja en un Mac

  const cta = $('ctaPrincipal'), texto = $('ctaTexto'), nota = $('ctaNota');
  const version = T.version + ($('dlWin').getAttribute('href').match(/_(\d+\.\d+\.\d+)_/) || ['', ''])[1]; // la del instalador
  const otras = ` · <a href="#${$('sistemas').closest('section').id}">${T.otras}</a>`;
  if (so === 'windows') {
    cta.href = TIENDAS.windows || $('dlWin').getAttribute('href');
    if (!TIENDAS.windows) cta.setAttribute('download', '');
    texto.textContent = TIENDAS.windows ? T.msStore : T.win;
    nota.innerHTML = version + ' · ' + T.win1011 + otras;
  } else if (so === 'mac') {
    cta.href = $('dlMac').getAttribute('href'); cta.setAttribute('download', '');
    texto.textContent = T.mac;
    nota.innerHTML = version + ` · ${T.macNota} · <a href="#mac">${T.macPrimera}</a>` + otras;
  } else if (so === 'linux') {
    cta.href = '#linux';
    texto.textContent = T.linux;
    nota.innerHTML = version + ' · ' + T.linuxNota + otras;
  } else if (so === 'android') {
    cta.href = TIENDAS.android || '#android';
    texto.textContent = TIENDAS.android ? T.play : T.android;
    nota.innerHTML = T.gratis + otras;
  } else if (so === 'ios') {
    cta.href = '#ios';
    texto.textContent = T.ios;
    nota.innerHTML = T.iosNota + otras;
  }
})();
