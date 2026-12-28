// Velas en inglés. La app se escribe en español; quien no tenga el navegador en español la ve en
// inglés. Manda ?lang=en|es en la dirección (y queda guardado), luego lo guardado (velas.lang) y al
// final el idioma del navegador. En español no se toca nada: t() devuelve el texto tal cual.
// Lo fijo de index.html se traduce aquí al cargar (textos y los atributos de ATTRS); lo que arma
// app.js pasa por t(). Lo que no está en EN se queda como está (símbolos, nombres propios).
(() => {
  'use strict';
  const KEY = 'velas.lang';
  const ok = (x) => x === 'en' || x === 'es';
  let lang = null;
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (ok(q)) { lang = q; localStorage.setItem(KEY, q); }
    else { const s = localStorage.getItem(KEY); if (ok(s)) lang = s; }
  } catch { /* sin almacenamiento: vale el del navegador */ }
  if (!lang) lang = /^es(-|$)/i.test(navigator.language || '') ? 'es' : 'en';
  document.documentElement.lang = lang;

  // Español → inglés. Las llaves son el texto exacto (sin espacios a los lados); {x} se reemplaza.
  const EN = {
    // Aviso de versión nueva (velas.andino.trade)
    'Hay una versión nueva de Velas.': 'A new version of Velas is available.',
    'Actualizar': 'Update',
    'Cerrar aviso': 'Close notice',
    'Ir a la dirección nueva': 'Go to the new address',
    // Pestañas
    'Pestañas': 'Tabs',
    'Pestaña nueva, con BTC (Alt+N)': 'New tab, with BTC (Alt+N)',
    'Pestaña nueva': 'New tab',
    'Cerrar la pestaña (Alt+W)': 'Close tab (Alt+W)',
    'Ya hay {n} pestañas abiertas: cierra alguna.': '{n} tabs are already open: close one first.',
    'Abrir en una pestaña nueva': 'Open in a new tab',
    // Barra
    'Símbolo': 'Symbol',
    'Cripto de Binance o símbolo de la bolsa. Escribe el símbolo o el nombre y elige de la lista; Enter abre el primero (sol → SOLUSDT, aapl → $AAPL)':
      'Binance crypto or stock market symbol. Type the symbol or the name and pick from the list; Enter opens the first one (sol → SOLUSDT, aapl → $AAPL)',
    'Agregar a la lista o quitar de ella': 'Add to or remove from the watchlist',
    'Acciones, índices, materias primas y divisas': 'Stocks, indices, commodities and currencies',
    'Acciones, índices, materias primas y divisas, con datos de la bolsa': 'Stocks, indices, commodities and currencies, with stock market data',
    'Acciones ▾': 'Stocks ▾',
    'Acciones': 'Stocks',
    'Índices': 'Indices',
    'Materias primas': 'Commodities',
    'Divisas': 'Currencies',
    'Cripto': 'Crypto',
    'SPX · S&P 500 futuros': 'SPX · S&P 500 futures',
    'VIX · Volatilidad': 'VIX · Volatility',
    'DXY · Índice dólar': 'DXY · Dollar index',
    'SMH · ETF semiconductores': 'SMH · ETF Semiconductors',
    'GOLD · Oro': 'GOLD · Gold',
    'SILVER · Plata': 'SILVER · Silver',
    'PLATINUM · Platino': 'PLATINUM · Platinum',
    'COPPER · Cobre': 'COPPER · Copper',
    'USOIL · Petróleo WTI': 'USOIL · WTI crude oil',
    'UKOIL · Petróleo Brent': 'UKOIL · Brent crude oil',
    'NATGAS · Gas natural': 'NATGAS · Natural gas',
    'USDCOP · Dólar en pesos': 'USDCOP · Dollar in Colombian pesos',
    'USDMXN · Dólar en pesos mexicanos': 'USDMXN · Dollar in Mexican pesos',
    'USDBRL · Dólar en reales': 'USDBRL · Dollar in Brazilian reais',
    'Temporalidad': 'Timeframe',
    'Otra temporalidad': 'Custom timeframe',
    'Ver': 'Go',
    'm minuto · h hora · D día · S semana · M mes · A año': 'm minute · h hour · D day · W week · M month · Y year',
    'Guardadas:': 'Saved:',
    'Sin guardar: "+" para dejarla en la barra': 'Not saved: "+" to keep it on the bar',
    'Guardar {iv} en la barra': 'Save {iv} to the bar',
    'Quitar {iv} de la barra': 'Remove {iv} from the bar',
    'Escribe un número y su unidad: 45m, 2h, 3D, 2S, 6M, 2A.': 'Type a number and a unit: 45m, 2h, 3D, 2W, 6M, 2Y.',
    '{iv} no se puede armar para {sym}.': '{iv} can\'t be built for {sym}.',
    'Reiniciar vista: escalas, zoom y paneles (tecla R)': 'Reset view: scales, zoom and panes (R key)',
    'Escala logarítmica': 'Logarithmic scale',
    'Mostrar u ocultar la lista de seguimiento': 'Show or hide the watchlist',
    'Lista': 'Watchlist',
    'Indicadores': 'Indicators',
    // Estado de la conexión
    'cargando': 'loading',
    'sin conexión': 'offline',
    'sin datos': 'no data',
    'en vivo': 'live',
    'reconectando': 'reconnecting',
    'cada 10 s': 'every 10 s',
    'mercado cerrado': 'market closed',
    'dato de hace {n} min': 'data {n} min old',
    // Avisos
    'No encontré {sym}.': 'Couldn\'t find {sym}.',
    'No pude traer las velas. Reintento en 5 s.': 'Couldn\'t load the candles. Retrying in 5 s.',
    'No pude consultar. Revisa la conexión.': 'Couldn\'t check. Check your connection.',
    'No encontré {sym} en Binance ni en la bolsa.': 'Couldn\'t find {sym} on Binance or the stock market.',
    'No se pudo guardar en este aparato: lo que cambies se pierde al cerrar.': 'Couldn\'t save on this device: your changes will be lost when you close.',
    'Lo guardado no se pudo leer: se abrió la última copia.': 'Your saved data couldn\'t be read: the latest copy was opened.',
    'Lo guardado no se pudo leer: se abrió como nueva.': 'Your saved data couldn\'t be read: starting fresh.',
    // Deshacer
    'Deshacer': 'Undo',
    'No hay nada que deshacer.': 'Nothing to undo.',
    'No hay nada que rehacer.': 'Nothing to redo.',
    'Deshecho en {sym}.': 'Undone on {sym}.',
    'Rehecho en {sym}.': 'Redone on {sym}.',
    '{sym} salió de la lista.': '{sym} removed from the watchlist.',
    'Sección «{name}» borrada.': 'Section “{name}” deleted.',
    'Dibujo borrado.': 'Drawing deleted.',
    'Pestaña de {sym} cerrada.': '{sym} tab closed.',
    'Ajustes de fábrica.': 'Settings back to default.',
    // Compartir
    'Compartir': 'Share',
    'Compartir: enlace o imagen': 'Share: link or image',
    'Copiar enlace': 'Copy link',
    'Compartir enlace': 'Share link',
    'Copiar imagen': 'Copy image',
    'Compartir imagen': 'Share image',
    'Guardar imagen': 'Save image',
    'Enlace copiado.': 'Link copied.',
    'Imagen copiada: pégala donde quieras.': 'Image copied: paste it anywhere.',
    'Imagen guardada en tus descargas.': 'Image saved to your downloads.',
    'Imagen de la gráfica': 'Chart image',
    'Guarda o copia la imagen con el botón derecho, o dejando el dedo sobre ella.': 'Save or copy the image with a right-click, or by holding your finger on it.',
    // Copia de lo guardado
    'Tus datos': 'Your data',
    'Tu lista, tus dibujos y tus ajustes están solo en este aparato. Con una copia los pasas a otro.': 'Your watchlist, drawings and settings live only on this device. Use a backup to move them to another.',
    'Guardar copia': 'Save backup',
    'Traer copia': 'Load backup',
    'Pega aquí la copia, o elige el archivo': 'Paste the backup here, or choose the file',
    'Copia para traer': 'Backup to load',
    'Traer lo pegado': 'Load pasted text',
    'Elegir archivo': 'Choose file',
    'Archivo de la copia': 'Backup file',
    'Borrar lista, dibujos y ajustes': 'Delete watchlist, drawings and settings',
    '¿Borrar todo? Toca otra vez': 'Delete everything? Tap again',
    'Copia guardada en tus descargas.': 'Backup saved to your downloads.',
    'Copia en el portapapeles: pégala en un archivo de texto o en un correo para ti.': 'Backup copied: paste it into a text file or an email to yourself.',
    'No se pudo copiar.': 'Couldn\'t copy.',
    'Eso no es una copia de Velas.': 'That is not a Velas backup.',
    'Copia traída.': 'Backup loaded.',
    'Volver a lo que había antes de la copia': 'Go back to what was here before the backup',
    // Leyenda
    'A {o}  Máx {h}  Mín {l}  C {c}': 'O {o}  H {h}  L {l}  C {c}',
    'en compresión': 'squeeze on',
    'liberado': 'fired',
    'sin compresión': 'no squeeze',
    'Ocultar {x}': 'Hide {x}',
    'Mostrar {x}': 'Show {x}',
    'Squeeze y ADX': 'Squeeze and ADX',
    'Ir a la última vela': 'Go to the latest candle',
    'Ir a la última vela (tecla Fin)': 'Go to the latest candle (End key)',
    // Buscador
    'Símbolos que coinciden': 'Matching symbols',
    'Índice': 'Index',
    'Futuro': 'Future',
    'Divisa': 'Currency',
    'Fondo': 'Fund',
    'Perpetuo': 'Perpetual',
    'Bolsa': 'Stock market',
    // Lista de seguimiento
    'Lista de seguimiento': 'Watchlist',
    'Crear una sección nueva': 'Create a new section',
    '+ sección': '+ section',
    'Agregar un símbolo a esta sección': 'Add a symbol to this section',
    'Cambiar el nombre': 'Rename',
    'Borrar la sección': 'Delete section',
    'Quitar de la lista': 'Remove from the watchlist',
    '¿borrar?': 'delete?',
    'símbolo o nombre': 'symbol or name',
    'nombre': 'name',
    'Nueva': 'New',
    // Dibujo
    'Dibujo': 'Drawing',
    'Línea de A a B (Alt+T): un clic en cada extremo, o arrastra. Con Mayús queda horizontal': 'Line from A to B (Alt+T): click each end, or drag. Hold Shift to keep it horizontal',
    'Línea': 'Line',
    'Línea horizontal (Alt+H): un clic en el precio': 'Horizontal line (Alt+H): click the price',
    'Línea horizontal': 'Horizontal line',
    'Rectángulo (Alt+C): un clic en cada esquina, o arrastra': 'Rectangle (Alt+C): click each corner, or drag',
    'Rectángulo': 'Rectangle',
    'Texto (Alt+X): un clic donde va y se escribe ahí mismo': 'Text (Alt+X): click where it goes and type right there',
    'Texto': 'Text',
    'Regla (Alt+M): mide de A a B el cambio de precio, su porcentaje, las velas y el tiempo': 'Ruler (Alt+M): measures the price change from A to B, its percentage, the candles and the time',
    'Regla': 'Ruler',
    'Retroceso de Fibonacci (Alt+F): un clic en cada extremo, o arrastra': 'Fibonacci retracement (Alt+F): click each end, or drag',
    'Retroceso de Fibonacci': 'Fibonacci retracement',
    'PHY, extensiones de Fibonacci (Alt+P): un clic en cada extremo, o arrastra': 'PHY, Fibonacci extensions (Alt+P): click each end, or drag',
    'Posición larga (Alt+L): un clic en la entrada; después se arrastran el objetivo, el stop y el final': 'Long position (Alt+L): click the entry; then drag the target, the stop and the end',
    'Posición larga': 'Long position',
    'Posición corta (Alt+S): un clic en la entrada; después se arrastran el objetivo, el stop y el final': 'Short position (Alt+S): click the entry; then drag the target, the stop and the end',
    'Posición corta': 'Short position',
    'Opciones del dibujo seleccionado (o doble clic sobre él)': 'Options for the selected drawing (or double-click it)',
    'Opciones del dibujo': 'Drawing options',
    'Borrar el dibujo seleccionado (Supr)': 'Delete the selected drawing (Del)',
    'Borrar el dibujo': 'Delete drawing',
    'Cerrar': 'Close',
    'Se ve en': 'Shown on',
    'Etiquetas de nivel': 'Level labels',
    'Línea entre los dos puntos': 'Line between the two points',
    'Sombreado entre niveles': 'Shading between levels',
    'Grosor': 'Width',
    'Tamaño': 'Size',
    'Precio sobre la línea': 'Price on the line',
    'Relleno': 'Fill',
    'Extender a la derecha': 'Extend right',
    'Entrada': 'Entry',
    'Objetivo': 'Target',
    'Riesgo hasta el stop, %': 'Risk to stop, %',
    'Riesgo en porcentaje del capital': 'Risk as a percentage of capital',
    'La cantidad sale de ahí: perder en el stop justo ese % del capital.': 'The quantity is sized so that hitting the stop loses exactly that % of capital.',
    'Texto del dibujo': 'Drawing text',
    '{n} vela': '{n} candle',
    '{n} velas': '{n} candles',
    'Largo': 'Long',
    'Corto': 'Short',
    'Cant. {q} · {v}': 'Qty {q} · {v}',
    'Objetivo alcanzado · {p}': 'Target hit · {p}',
    'Stop tocado · {p}': 'Stop hit · {p}',
    'Objetivo y stop en la misma vela': 'Target and stop in the same candle',
    'Abierta': 'Open',
    'Sin entrar todavía': 'Not filled yet',
    'No entró': 'Never filled',
    'Terminó sin tocar': 'Ended without a hit',
    'Objetivo {p} · {pct} · {amt}': 'Target {p} · {pct} · {amt}',
    // Indicadores
    'Medias móviles': 'Moving averages',
    'Media {n}': 'Average {n}',
    'Longitud': 'Length',
    'Valor': 'Value',
    'Nivel {n}': 'Level {n}',
    'Panel de abajo': 'Lower pane',
    'Indicador del panel de abajo': 'Lower pane indicator',
    'Squeeze Momentum y ADX': 'Squeeze Momentum and ADX',
    'Nivel alto': 'Upper level',
    'Nivel bajo': 'Lower level',
    'Rápida': 'Fast',
    'Lenta': 'Slow',
    'Señal': 'Signal',
    'BB longitud': 'BB length',
    'KC longitud': 'KC length',
    'Usar True Range (KC)': 'Use True Range (KC)',
    'El script publicado por LazyBear calcula las Bollinger con el multiplicador de Keltner.': 'LazyBear\'s published script computes the Bollinger Bands with the Keltner multiplier.',
    'Idéntico al script de LazyBear': 'Same as LazyBear\'s script',
    'Longitud DI': 'DI length',
    'Suavizado': 'Smoothing',
    'Nivel': 'Level',
    'Método': 'Method',
    'Wilder (clásico)': 'Wilder (classic)',
    'ADX and DI (media simple)': 'ADX and DI (simple average)',
    'Mostrar +DI y −DI': 'Show +DI and −DI',
    'Retroceso': 'Retracement',
    'Gráfica': 'Chart',
    'Volumen': 'Volume',
    'Tiempo para el cierre de la vela (cripto)': 'Time to candle close (crypto)',
    'Colores': 'Colors',
    'Verde y rojo': 'Green and red',
    'Azul y naranja (daltonismo)': 'Blue and orange (color-blind)',
    'Velas huecas cuando suben': 'Hollow candles when rising',
    'Acerca de': 'About',
    'Idioma': 'Language',
    'Velas es de MiCapi S.A.S. Es informativa: no es asesoría financiera ni una recomendación de inversión.': 'Velas is made by MiCapi S.A.S. It is for information only: it is not financial advice or an investment recommendation.',
    'Es gratis y su código es público. Si te sirve,': 'It\'s free and its source code is public. If you find it useful,',
    'dale una estrella en GitHub ★': 'give it a star on GitHub ★',
    'Gráficas: TradingView Lightweight Charts™, Copyright (c) 2025 TradingView, Inc.,': 'Charts: TradingView Lightweight Charts™, Copyright (c) 2025 TradingView, Inc.,',
    '(licencia Apache-2.0).': '(Apache-2.0 license).',
    'Instalar Velas en este equipo': 'Install Velas on this device',
    'Política de privacidad': 'Privacy policy',
    'Datos: Binance Vision y Yahoo Finance': 'Data: Binance Vision and Yahoo Finance',
    'Restablecer': 'Reset',
  };
  const en = lang === 'en';
  const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s);
  const t = (s, vars) => fill(en && Object.hasOwn(EN, s) ? EN[s] : s, vars);
  let back = null; // inglés → español, para lo que app.js lee ya traducido de la página
  const orig = (s) => {
    if (!en) return s;
    if (!back) { back = {}; for (const k of Object.keys(EN)) back[EN[k]] = k; }
    return Object.hasOwn(back, s) ? back[s] : s;
  };
  const ATTRS = ['title', 'placeholder', 'aria-label', 'alt', 'label'];
  function translate(root) { // los textos y atributos de root que estén en EN
    if (!en) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (/^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName) || !n.nodeValue.trim() ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const v = n.nodeValue, s = v.trim();
      if (Object.hasOwn(EN, s)) n.nodeValue = v.replace(s, EN[s]);
    }
    for (const e of root.querySelectorAll(ATTRS.map((a) => `[${a}]`).join())) {
      for (const a of ATTRS) { const v = e.getAttribute(a); if (v && Object.hasOwn(EN, v.trim())) e.setAttribute(a, EN[v.trim()]); }
    }
  }
  // Cambia de idioma: queda guardado y la app vuelve a abrir. ?lang= se quita, que si no mandaría
  // (sin almacenamiento, al revés: solo queda ?lang=).
  function set(l) {
    if (!ok(l) || l === lang) return;
    let saved = false;
    try { localStorage.setItem(KEY, l); saved = localStorage.getItem(KEY) === l; } catch { /* modo privado */ }
    const u = new URL(location.href);
    if (saved) u.searchParams.delete('lang'); else u.searchParams.set('lang', l);
    if (u.href === location.href) location.reload(); else location.replace(u.href);
  }
  window.I18N = { lang, t, orig, translate, set };
  translate(document.body);
})();
