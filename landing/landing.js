// Landing de Velas: muestra primero el sistema de quien mira y enciende los botones de las tiendas.
(() => {
  'use strict';
  // Tiendas: mientras estén vacías se ve «en revisión». Al publicar, pegar aquí la dirección de la ficha.
  const TIENDAS = { windows: 'https://apps.microsoft.com/detail/9N6BXXMV1015', android: 'https://play.google.com/store/apps/details?id=com.micapi.velas' };
  const $ = (id) => document.getElementById(id);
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
  const version = 'Versión ' + ($('dlWin').getAttribute('href').match(/_(\d+\.\d+\.\d+)_/) || ['', ''])[1]; // la del instalador
  const otras = ' · <a href="#descargar">otros sistemas</a>';
  if (so === 'windows') {
    cta.href = TIENDAS.windows || $('dlWin').getAttribute('href');
    if (!TIENDAS.windows) cta.setAttribute('download', '');
    texto.textContent = TIENDAS.windows ? 'Obtener en Microsoft Store' : 'Descargar para Windows';
    nota.innerHTML = version + ' · Windows 10 y 11' + otras;
  } else if (so === 'mac') {
    cta.href = $('dlMac').getAttribute('href'); cta.setAttribute('download', '');
    texto.textContent = 'Descargar para Mac';
    nota.innerHTML = version + ' · Apple Silicon e Intel · <a href="#mac">cómo abrirla la primera vez</a>' + otras;
  } else if (so === 'linux') {
    cta.href = '#linux';
    texto.textContent = 'Descargar para Linux';
    nota.innerHTML = version + ' · .deb, .rpm y AppImage' + otras;
  } else if (so === 'android') {
    cta.href = TIENDAS.android || '#android';
    texto.textContent = TIENDAS.android ? 'Obtener en Google Play' : 'Instalar en Android';
    nota.innerHTML = 'Gratis' + otras;
  } else if (so === 'ios') {
    cta.href = '#ios';
    texto.textContent = 'Instalar en iPhone';
    nota.innerHTML = 'Gratis, desde Safari' + otras;
  }
})();
