# Velas

**English:** Velas is a free, lightweight candlestick charting app for crypto, stocks, indices,
commodities and forex: a simple TradingView alternative with no account and no ads. Moving averages,
Squeeze Momentum, ADX, Fibonacci and a long/short position tool. Web, Windows, Mac, Linux and Android,
in English and Spanish. Website: https://velas.micapi.com/en/ · Changelog: [CHANGELOG.md](CHANGELOG.md).
The rest of this README is in Spanish.

Gráfica de velas liviana para cripto, acciones, índices, materias primas y divisas: medias móviles
(EMA/SMA), Squeeze Momentum (LazyBear) y ADX. Cripto de Binance en vivo; lo demás, de la bolsa
(Yahoo Finance) a través de un servidor propio mínimo. Sin cuenta y sin build.

Velas es un subproducto de [MiCapi](https://micapi.com). Usarla es gratis para todos. El código es
abierto: está aquí completo y es gratis para uso personal y sin fines de lucro; reutilizarlo con fines
comerciales requiere licencia (ver [Licencia](#licencia)).

## Abrir

    ./velas                # PC: ventana propia dentro de Brave, desde estos archivos
    https://velas.micapi.com/app/ # teléfono y web: la misma app, publicada en pulsar
    https://velas.micapi.com/     # la página del producto: qué es y dónde se descarga

En Android: abrir la dirección en Brave o Chrome → menú ⋮ → "Agregar a pantalla principal" /
"Instalar app". En iPhone: Safari → Compartir → "Agregar a inicio". Queda como app a pantalla
completa. En el PC (Windows, Mac o Linux) también se instala: los instaladores y los pasos de cada
sistema están en https://velas.micapi.com/ (ver [Escritorio](#escritorio-windows-mac-y-linux)). La
lista, las pestañas y los ajustes se guardan por aparato (no se sincronizan entre PC y teléfono).

En el teléfono: un dedo desplaza la gráfica, dos la amplían y el dedo quieto saca el cursor con
precio y fecha. El gesto o botón de atrás cierra lo que esté abierto (menú, herramienta armada,
opciones de un dibujo, indicadores, lista) antes de salir. Apaisado, las herramientas de dibujo van
en dos columnas. Instalada, abre también sin red (la app; las velas necesitan conexión).

## Uso

- Escribe un símbolo o un nombre en cualquier parte: debajo del campo sale lo que coincide (tu
  lista primero, cripto de Binance por volumen, y acciones, índices y demás por símbolo o por
  nombre: `coca cola`, `bitcoin`, `petroleo`). Se elige con un clic o un toque, o con ↑ ↓ y Enter;
  Ctrl + clic o el botón del medio lo abren en una pestaña nueva. Enter sin elegir abre lo escrito
  (`sol` → SOLUSDT, `ethbtc` → ETHBTC) y, si eso no existe, lo primero de la lista.
- Acciones, índices, materias primas y divisas: menú **Acciones** o escribe el símbolo (`aapl`,
  `lmnd`, `spx`, `dxy`, `vix`, `gold`, `usoil`, `usdcop`, `ecopetrol.cl`). Vienen de la bolsa y se
  nombran con `$` ($AAPL). Lo escrito se busca primero como cripto de Binance, luego en la bolsa y
  al final como perpetuo de Binance: `$eth` fuerza la bolsa y `xau.p` o `btc.p`, el perpetuo.
- **Pestañas** (arriba, como en el navegador): cada una es una gráfica con su símbolo y su
  temporalidad; lo que se escribe o se elige cambia la pestaña que se ve.
  - `+` (Alt+N) abre una con BTC y la temporalidad de la actual. Desde la lista: clic derecho
    sobre un símbolo → "Abrir en una pestaña nueva" (en el teléfono, dejar el dedo sobre él), o de
    una vez con el botón del medio o Ctrl + clic.
  - `×`, el botón del medio sobre la pestaña o Alt+W la cierran (la última no se cierra).
    Alt+1…9 va a esa pestaña (9 = la última) y arrastrándolas se reordenan.
  - Al volver a una pestaña aparece como se dejó (zoom, desplazamiento y escala de precio; en
    escala logarítmica la de precio vuelve en automático) y se pone al día. Solo la que se ve
    recibe datos: las demás no gastan red ni procesador, y sus velas ocupan ~0,2 MB cada una.
  - Se guardan en el navegador (qué símbolo y qué temporalidad, no el encuadre); techo: 20. Los
    dibujos son del símbolo, así que dos pestañas del mismo símbolo los comparten.
- **Lista** (panel derecho, se oculta con el botón Lista): secciones con símbolos; un clic abre.
  - Agregar: `+` en el título de una sección y escribe el símbolo, o ☆ con el que estás viendo.
  - Quitar: `×` al pasar el mouse. Ordenar: arrastra un símbolo a otra posición o sección.
  - Secciones: `+ sección` crea, `✎` renombra, `×` borra (si tiene símbolos pide un segundo clic),
    clic en el título la pliega y arrastrando el título se mueve entera.
- **Dibujo** (paleta sobre el borde izquierdo de la gráfica): línea (Alt+T), línea horizontal
  (Alt+H), rectángulo (Alt+C), texto (Alt+X), regla (Alt+M), Fib (Alt+F), PHY (Alt+P) y posición
  larga (Alt+L) o corta (Alt+S). Las de dos puntos se ponen con un clic en cada extremo o con un
  solo arrastre; la línea horizontal, el texto y la posición, con un clic.
  - Línea: de A a B, de tendencia, de soporte o la que haga falta; con Mayús queda horizontal.
  - Línea horizontal: cruza toda la gráfica en ese precio y lo muestra a la derecha.
  - Rectángulo: marca una zona. Se toma por el borde; por dentro se sigue arrastrando la gráfica.
  - Texto: se escribe ahí mismo; Intro (o un clic fuera) lo deja y Esc lo descarta. Después se
    cambia en sus opciones.
  - Regla: de A a B, el cambio de precio, su porcentaje, las velas y el tiempo. Queda en la
    gráfica hasta que se borre; recién puesta está seleccionada, así que Supr la quita.
  - Posición larga o corta: un clic pone la entrada, con el objetivo al doble de distancia que el
    stop. Sus asas mueven el objetivo, el stop, la entrada (y desde qué vela) y el final; tomada por
    dentro se mueve entera. Muestra el % y el monto en el objetivo y en el stop, la relación
    riesgo/beneficio, la cantidad para perder en el stop justo el % del capital elegido (y el
    apalancamiento si la posición supera el capital) y qué pasó con las velas siguientes a la
    entrada: objetivo alcanzado, stop tocado, los dos en la misma vela (no se sabe cuál fue primero),
    o cómo va si sigue abierta. Si el precio no ha tocado la entrada, dice que no ha entrado; y si las
    velas a la vista no alcanzan a saberlo (empieza antes de la historia cargada), no dice nada. Precios exactos, capital y riesgo, en sus opciones (⚙); el capital
    y el riesgo quedan para las siguientes.
  - Fib y PHY: como en TradingView, el nivel 0 queda en el segundo punto y el 1 en el primero. Fib
    es el retroceso (0.236, 0.382, 0.618, 0.786) y PHY las extensiones (1.272 y 1.618): para
    proyectarlas más allá de un máximo se dibuja del máximo al mínimo. Niveles y colores, en
    Indicadores.
  - El punto se pega al máximo o al mínimo de la vela si cae cerca (con Ctrl no se pega; el texto
    nunca).
  - Clic en un dibujo lo selecciona: los extremos se arrastran y, tomándolo del trazo, se mueve
    entero. Supr o ✕ lo borra; Esc suelta la herramienta. En el teléfono primero se toca para
    seleccionarlo y después se arrastra (sin seleccionar, el dedo desplaza la gráfica).
  - Opciones de cada dibujo (⚙ con el dibujo seleccionado, o doble clic sobre él): en qué
    temporalidades se ve y, según la clase, color y grosor (líneas y rectángulo), precio a la
    vista (línea horizontal), relleno (rectángulo), lo escrito y su tamaño (texto), etiquetas de
    nivel y línea entre los dos puntos (Fibonacci), sombreado azul entre niveles (PHY) y extender
    a la derecha (línea, rectángulo y Fibonacci). El siguiente dibujo de la misma clase nace con las últimas opciones usadas, salvo
    las temporalidades. Un dibujo oculto en la temporalidad actual se reactiva desde una en la
    que sí se vea.
  - Se guardan por símbolo y por aparato.
- Temporalidades: 1m a 1S.
- **Indicadores**: longitudes, tipo y color de las medias, parámetros del Squeeze y del ADX.
- **Panel de abajo**: Squeeze Momentum y ADX (de fábrica), RSI o MACD; se elige en Indicadores.
- **Compartir** (arriba a la derecha): un enlace a la gráfica que se ve (`…/app/#s=ETHUSDT&iv=1h`; quien lo
  abre conserva sus pestañas) o una imagen con los dibujos y las leyendas, donde las posiciones van sin
  cantidad ni montos. En el teléfono salen por el menú del sistema; en el computador se copian o se guardan.
- **Deshacer**: Ctrl+Z (Cmd+Z) y, para rehacer, Ctrl+Mayús+Z o Ctrl+Y: dibujos, lista e indicadores, hasta 50
  pasos mientras la ventana siga abierta. Lo que borra ofrece además «Deshacer» en el aviso.
- **Tus datos** (Indicadores): guardar una copia de todo en un archivo, traerla en otro aparato y borrar
  lista, dibujos y ajustes. «Restablecer» solo devuelve los ajustes de los indicadores y la gráfica.
- Bajo el precio, en cripto, cuánto falta para que cierre la vela. En la leyenda, el volumen y cuántas
  veces es el promedio de las 20 velas anteriores. Las dos cosas se apagan en Indicadores → Gráfica, donde
  también están los colores para daltonismo (azul y naranja) y las velas huecas.
- Al ir atrás en la historia sale **»**, que vuelve a la última vela con el mismo zoom (o la tecla Fin).
- Arrastrar a la izquierda trae más historia (techo: 5000 velas en memoria).
- A la derecha de la última vela el eje y el cursor también dan la fecha: la que tendrá cada vela.
  En cripto es exacta (una vela tras otra). En la bolsa se repite el horario de la última semana,
  así se saltan noches y fines de semana; los festivos que vienen no se conocen, de modo que tras
  uno las fechas se corren un día hasta que llegan las velas reales. Un dibujo puesto en el futuro
  guarda esa misma hora.
- Squeeze y ADX van sobrepuestos en su panel: el eje derecho es del ADX y el histograma
  usa una escala propia sin eje (su valor sale en la leyenda). El ojo junto a su leyenda oculta el
  panel y el precio ocupa todo el alto; el mismo ojo, que queda abajo a la izquierda, lo devuelve.
- El separador entre paneles y las escalas se arrastran. **R** (o el botón ↺) reinicia la vista:
  escalas en automático, zoom por defecto, últimas velas y alto de paneles. Cambiar de par o de
  temporalidad reinicia escalas y zoom solo.
- Para un par que empieza por R, escribe seguido (`rune`) o haz clic en el campo.
- Los ajustes se guardan en el navegador (`velas.cfg.v1`). Con varias ventanas abiertas, los cambios de una
  llegan a las otras. Una vez al día queda una copia (`velas.cfg.ayer`) por si lo guardado no se pudiera leer.
- Idioma: español si el navegador está en español; si no, inglés. `?lang=en` o `?lang=es` en la
  dirección lo fija (y queda guardado, `velas.lang`), igual que Español / English en Indicadores →
  Acerca de. Solo la app: la landing, `instalar.html` y `privacidad.html` siguen en español.

## Archivos

- `indicators.js`: cálculo, misma semántica que Pine Script.
- `i18n.js`: el inglés. Diccionario español → inglés; traduce lo fijo de `index.html` al cargar y
  `app.js` pasa lo suyo por `tr()`. En español no toca nada. Un texto nuevo de la interfaz va con
  su traducción ahí (lo que falte sale en español; `test/ui/idioma.mjs` lo nota en las pantallas que recorre).
- `app.js`: datos (Binance al contado y futuros por REST + WebSocket; bolsa por la API propia),
  gráfica, buscador, pestañas, lista, dibujo y ajustes.
- `server/velas_api.py`: la API de la bolsa (velas y buscador de símbolos). Pruebas:
  `python3 -m unittest discover -s server`.
- `deploy/`: unit de systemd, nginx y `deploy.sh`.
- `manifest.webmanifest`, `sw.js`, `icons/`: para instalarla como app en el teléfono.
- `instalar.html`: cómo instalarla en cada sistema; se llega desde Indicadores → Acerca de (dentro
  de la app ya instalada el enlace no sale). `privacidad.html`: la política de privacidad.
- `escritorio/`: la app de Linux, Windows y Mac, y el guion del paquete de Microsoft Store (ver
  [Escritorio](#escritorio-windows-mac-y-linux)).
- `landing/`: la página del producto, la que se promociona (https://velas.micapi.com/): qué trae,
  descargas de cada sistema y enlace al código. Sin build ni nada de otros sitios; `landing.js`
  pone primero el sistema de quien mira y enciende los botones de las tiendas cuando haya ficha
  (`TIENDAS`). `sw.js` solo da de baja el service worker que dejó la app cuando vivió en esa
  dirección.
- `vendor/`: lightweight-charts 5.3.0 (Apache-2.0, de TradingView).
- `test/`: `node --test test/indicators.test.cjs`. El Squeeze se compara contra numpy y el ADX
  contra el paquete `technicalindicators`, sobre 1000 velas reales guardadas en `fixture.json`.
- `test/ui/`: la interfaz, manejando un Chromium sin ventana (necesita `/usr/bin/chromium` y red;
  no se publican). `node test/ui/escritorio.mjs` (mouse y teclado), `telefono.mjs` (táctil, 360x800
  y 412x915, vertical y apaisado), `temporalidades.mjs` (mes, año y las escritas a mano, armadas sumando velas), `buscador.mjs` (la lista de sugerencias, con mouse y con el dedo; el buscador de la bolsa va simulado, salvo contra el sitio publicado), `posicion.mjs` (posición larga y corta con el dedo), `datos.mjs` (horario de verano, servidores que no contestan, cierres y cripto sin stream), `guardado.mjs` (dos ventanas a la vez, deshacer, memoria llena), `grafica.mjs` (RSI, MACD, volumen, cuenta regresiva, colores, posición sin entrar, apaisado), `compartir.mjs` (enlace, imagen, copia y borrado; estas cuatro corren contra un Binance de mentira, `falso.mjs`, sin red), `idioma.mjs` (la app en inglés sin restos en español, en español como siempre, y el cambio de idioma; las demás lanzan el navegador en español) e `instalable.mjs` (manifiesto, íconos, service worker y abrir sin
  red; sirve la carpeta en localhost:8765) e `instalar.mjs` (la página de instalación). Con `VELAS_URL=https://velas.micapi.com/app/` prueban el
  sitio publicado. `landing.mjs` prueba la landing (con `VELAS_LANDING_URL=https://velas.micapi.com/`,
  la publicada). `ver.mjs` deja capturas del teléfono en `~/.cache/velas-ui/shots/`.

## Android (Play Store)

- `android/`: la app de Play es una Trusted Web Activity: abre https://velas.micapi.com/app/?tienda=play
  a pantalla completa (hasta la 1.1, https://velas.andino.trade/; ver «Mudanza» abajo), así que cada
  `./deploy/deploy.sh` ya le llega sin subir otra versión. Paquete
  `com.micapi.velas` (no se puede cambiar una vez subido), Android 7.0 o más nuevo. Se generó
  con `android/generar.cjs` (`@bubblewrap/core`); no hace falta volver a generarla.
- Versión nueva para Play (solo si cambia la cáscara Android: ícono, nombre, colores): subir
  `versionCode` en `android/app/build.gradle` y
  `cd android && JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64 ./gradlew bundleRelease`; firmar
  `app/build/outputs/bundle/release/app-release.aab` con `jarsigner` y la llave de subida, que
  vive fuera del repo (alias `velas`). Queda en `dist/`.
- `/.well-known/assetlinks.json` de velas.micapi.com y de velas.andino.trade (`assetlinks.json`, lo
  sirve nginx) dice qué apps y llaves pueden abrir el sitio como app (`com.micapi.velas`): sin una
  huella que coincida con la firma del APK, Android muestra la barra de la dirección arriba. Tiene
  la llave de subida, la de depuración de este PC (`./gradlew assembleDebug`, para instalar por adb)
  y la con que Play firma la app (Play Console → Integridad de la app).

## Escritorio (Windows, Mac y Linux)

En los tres es la misma Velas del sitio en una ventana propia, así que cada `./deploy/deploy.sh` les
llega sin instalar otra versión. `escritorio/` es una cáscara de [Tauri](https://tauri.app) 2 (Rust;
usa el navegador que ya trae cada sistema, por eso los instaladores pesan entre 1 y 3 MB). Abre
https://velas.micapi.com/app/ (la dirección va en `escritorio/src/main.rs`, o en
`VELAS_SITIO=https://…` al compilar: cambiarla es sacar otra versión, y quien ya la tenía arranca
sin lo guardado; la 1.0.0 abría velas.andino.trade). Dentro de la ventana solo carga lo que cuelga
de esa dirección, y sin ningún permiso sobre el equipo; la landing, los enlaces a otros sitios y el
correo se abren en el navegador del sistema (lo prueba `docker build --target pruebas escritorio/`,
que `construir.sh` corre antes de compilar). F5 o Ctrl+R (Cmd+R)
recargan; abrirla dos veces trae la ventana que ya está.

Los instaladores se ofrecen en la landing (https://velas.micapi.com/) y en `instalar.html`:

- **Linux**: .deb, .rpm y AppImage. Pide WebKitGTK 4.1 y un glibc de 2022 en adelante: Debian 12,
  Ubuntu 22.04, Mint 21 o más nuevos (el .rpm se probó en Fedora 45 y openSUSE Tumbleweed). Lo
  guardado queda en `~/.local/share/com.micapi.velas`.
  - Compilar: `./escritorio/construir.sh` (dentro de Docker, sobre Ubuntu 22.04; en este PC no
    instala nada). Los deja en `dist/escritorio/`.
- **Windows**: `Velas_…_x64-setup.exe` (NSIS; instala por usuario, sin administrador; usa WebView2,
  que Windows 10 y 11 ya traen). No lleva firma de pago, así que SmartScreen muestra «Windows
  protegió su PC» → «Más información» → «Ejecutar de todas formas». El camino sin aviso es
  Microsoft Store (abajo).
- **Mac**: `Velas_…_universal.dmg` (Apple Silicon e Intel), con firma local (ad hoc). Sin la cuenta
  de Apple Developer (US$99 al año) no se puede firmar ni notarizar, ni publicar en la Mac App
  Store: la primera vez hay que abrirla desde Ajustes del Sistema → Privacidad y seguridad → «Abrir
  igualmente». Sin descargar nada: Safari → Archivo → "Agregar al Dock" (macOS 14 o más nuevo).
  - Compilar Windows y Mac: los compila GitHub (`.github/workflows/escritorio.yml`), que además
    instala cada uno, lo abre y espera a que la ventana muestre el sitio. Se lanza en Actions →
    Escritorio → Run workflow, o subiendo una etiqueta `escritorio-v*` o una rama `ci/…`.
    `./escritorio/traer-windows-mac.sh` baja los dos instaladores (y una captura de cada prueba)
    a `dist/escritorio/`.
- Publicar: `./deploy/subir-escritorio.sh` sube lo que haya en `dist/escritorio/` a
  `/var/www/velas/descargas/`, con su `SHA256SUMS`.
- Versión nueva (solo si cambia la cáscara; no trae actualizador, así que quien la tenga debe
  instalar la nueva): subir `version` en `escritorio/Cargo.toml` y `escritorio/tauri.conf.json`, y
  en `landing/index.html` (nombres de archivo, «Versión …» de la portada y `softwareVersion`) e
  `instalar.html` (nombres de archivo). `test/ui/landing.mjs` e `instalar.mjs` fallan si las páginas
  y lo compilado no coinciden.

**Microsoft Store**: la Store firma el paquete, así que instala sin avisos. El producto es «Velas»,
del editor MiCapi S.A.S., con Store ID `9N6BXXMV1015`: su ficha es
https://apps.microsoft.com/detail/9N6BXXMV1015 y se administra en
https://partner.microsoft.com/dashboard/products/9N6BXXMV1015/overview. El paquete solo aloja el
sitio dentro de Edge, así que cada `./deploy/deploy.sh` le llega sin otro envío. La 1.0.1 (gratis,
todos los países, ficha en español) abría velas.andino.trade y se publicó el 2026-12-07; desde la
1.0.3 abre https://velas.micapi.com/app/?tienda=windows. Si alguna vez hay que volver a esconder un
botón de tienda, `./deploy/tiendas.sh` pone en `TIENDAS` de `landing/landing.js` y de
`instalar.html` la dirección de cada ficha que responde (vacía, las páginas dicen «en revisión»);
`./deploy/tiendas-auto.sh instalar` lo revisaba cada hora mientras las dos estaban en revisión.

- Paquete: `./escritorio/paquete-windows.sh <versión>` lo pide al servicio de
  https://www.pwabuilder.com con la identidad del producto y lo deja en
  `dist/tienda-windows/paquete/`, junto a la ficha (`ficha.txt`) y las capturas. Solo hace falta
  otro si cambia el nombre, el ícono o la dirección que abre.

## Cripto: por dónde llega

- Velas de Binance por consulta y, en vivo, por WebSocket. Si el WebSocket no abre (redes de oficina,
  antivirus) o calla, se pregunta cada 10 s y el estado lo dice. Si un servidor no
  empieza a contestar en 8 s se prueba el otro.
- En el teléfono, el WebSocket se suelta tras un minuto con la app fuera de la vista.

## Bolsa: qué se está viendo

- Fuente: el endpoint de gráficas de Yahoo Finance (no oficial: puede cambiar o limitar sin aviso).
  Yahoo no acepta llamadas directas del navegador, por eso pasa por `server/velas_api.py` en pulsar,
  que además las traduce a la forma de las velas de Binance.
- No hay stream: con el mercado abierto la app vuelve a pedir la cola cada 5 s (el servidor consulta
  a Yahoo como mucho cada 3 s por símbolo); cerrado, cada minuto, y el estado dice "mercado cerrado".
  Si el último negocio tiene más de 3 minutos dice "dato de hace N min" (pasa en futuros y divisas,
  que Yahoo entrega con retraso, y en acciones poco líquidas). Los futuros de CME, COMEX y NYMEX
  (`spx`, `gold`, `usoil`…) usan el horario de Globex: abiertos del domingo 18:00 al viernes 17:00 de
  Nueva York, con pausa diaria de 17 a 18 (los festivos no los conoce).
- Si Yahoo falla, cada serie espera 2, 4, 8… hasta 30 s antes de volver a preguntar y entretanto se sirve lo
  que hay; si limita (429) en sus dos servidores, se le deja de preguntar entre 30 s y 5 minutos.
- Historia: 1m, 7 días; 5m y 15m, 60 días; 1h y 4h, 2 años; 1D, 20 años; 1S, 40 años. Sin pre ni
  post mercado. Las velas de 4h son 9:30–13:30 y 13:30–16:00 (hora de Nueva York), como en TradingView.
- Alias: `spx`/`es`/`spx500usd` → S&P 500 en futuros (E-mini `ES=F`: abre el domingo 18:00 ET y corre
  de noche); `gspc` → el índice de contado (solo 9:30–16:00). `ndx`, `dji`, `rut`, `vix`, `dxy`, `gold`, `silver`, `usoil`,
  `ukoil`, `natgas`, `copper`, `usdcop`, `eurusd`… (tabla `ALIASES` del servidor). Cualquier otro
  símbolo va tal cual lo conoce Yahoo (`BRK-B`, `ECOPETROL.CL`, `^IXIC`, `GC=F`).
- Perpetuos de Binance (`aapl.p`, `xau.p`): siguen ahí; operan 24/7 con stream, pero su historia
  empieza en 2026 y su precio se aparta ~0,15 % del de la bolsa.
- Buscador: `GET /search?q=` le pregunta al buscador de símbolos de Yahoo (también no oficial) y
  devuelve solo lo que la app sabe graficar, con el alias de la app cuando lo hay (`GC=F` sale como
  `GOLD`). Cada consulta se guarda un día en memoria (techo: 4.000) y una hora en el navegador. El
  catálogo de cripto no pasa por el servidor: la app lo baja de Binance una vez al día (lo negociado
  en las últimas 24 h, por volumen) y lo guarda en el aparato (`velas.cat.v1`).
- No están: series económicas (M2SL) ni razones entre símbolos (BTCUSDT/VIX).

## Servidor (pulsar)

- Estáticos en `/var/www/velas`; API en `/opt/velas/velas_api.py`, servicio `velas-api` (systemd,
  usuario efímero, 127.0.0.1:8099, techo de 128 MB, no escribe en disco). Solo biblioteca estándar.
- La app se sirve en dos direcciones, con los mismos archivos y la misma API:
  https://velas.micapi.com/app/ (la que se enlaza y la que abren las apps de escritorio desde la
  1.0.1, y las de tienda desde Play 1.2 y Store 1.0.3) y https://velas.andino.trade/ (la que abrían
  las versiones anteriores). Lo que cada quien guarda (lista, dibujos, ajustes) es por dirección.
- nginx: el sitio `/etc/nginx/sites-available/velas.andino.trade` (HTTPS con certbot), el de
  `velas.micapi.com` (abajo) y `/etc/nginx/conf.d/limit_req_velas.conf` (5 consultas/s por IP).
  Copias en `deploy/`.
- Publicar cambios: `./deploy/deploy.sh` (corre las pruebas, sube estáticos y reinicia la API solo si
  cambió). Los instaladores van aparte, con `./deploy/subir-escritorio.sh`, a
  `/var/www/velas/descargas/` (deploy.sh no los toca; `./deploy/subir-escritorio.sh limpiar` borra
  del servidor los de versiones anteriores), y la landing, con `./deploy/landing.sh`. Logs: `ssh pulsar journalctl -u velas-api -n 30`.
- Retirar: `systemctl disable --now velas-api`; borrar `/etc/systemd/system/velas-api.service`,
  `/opt/velas`, `/var/www/velas`, los archivos de nginx (sitio, symlink y límite) y el
  certificado (`certbot delete --cert-name velas.andino.trade`); `nginx -t && systemctl reload nginx`. La landing
  es aparte: `/var/www/velas-landing` y el sitio `velas.micapi.com` (con su symlink y su
  certificado, `certbot delete --cert-name velas.micapi.com`).
- DNS: un registro A `velas` (andino.trade) hacia el servidor.
- La landing vive en https://velas.micapi.com (estáticos en `/var/www/velas-landing`) y se publica
  con `./deploy/landing.sh`, que además instala el sitio de nginx si cambió
  (`deploy/nginx-velas.micapi.com.conf` → `/etc/nginx/sites-available/velas.micapi.com`; prueba con
  `nginx -t` antes de recargar y, si falla, deja el anterior). Sus descargas son las mismas de
  `/var/www/velas/descargas/`. Es la única dirección que se deja indexar: la app lleva `noindex`.
  Ese mismo sitio de nginx sirve la app en `/app/` (y su API en `/app/api/`), con las cabeceras de
  la app y no las de la landing.
- Conteo de uso: no hay analítica ni identificadores. Una vez al día (el de Colombia) la app publicada
  pide `/app/api/uso?v=nueva` (primera vez en ese aparato) o `?v=vuelve&semana=N` (semanas desde esa
  primera vez); nginx contesta 204 y lo que cuenta es la línea del registro. Está en `app.js`
  («Conteo de uso»), lo explica `privacidad.html` y lo prueba `test/ui/uso.mjs`.
- https://awakesoft.tech (y www) sirve la app, igual que velas.andino.trade y sin redirigir, desde
  ese mismo archivo de nginx. Los tres nombres comparten un certificado (`--cert-name
  velas.micapi.com`). DNS: A `velas` (micapi.com), A `@` y CNAME `www` (awakesoft.tech).
- Mudanza: la app de Play hasta la 1.1, la de Microsoft Store 1.0.1 y las de escritorio 1.0.0
  abrían velas.andino.trade; las de tienda nuevas (Play 1.2, Store 1.0.3) abren
  velas.micapi.com/app/?tienda=. La primera vez que abren, pasan por `mudanza.html` de
  velas.andino.trade, que las devuelve con lo guardado allá (ver «Mudanza» al principio de `app.js`;
  prueba: `test/ui/mudanza.mjs`). Mientras queden copias viejas instaladas, no redirigir
  velas.andino.trade ni mover la app de esas rutas; después puede quedar solo redirigiendo, menos
  `mudanza.html`.

## Notas de cálculo

- El Squeeze reproduce el script publicado de LazyBear, que calcula las Bollinger con el
  multiplicador de Keltner. Se puede apagar en Indicadores.
- ADX: por defecto el de TradingView (Wilder). La variante "ADX and DI" promedia el DX con media simple.
- Se cargan 1000 velas. Al comienzo de esa historia los valores aún no convergen (EMA 55 y ADX
  desde la vela ~115, EMA 200 desde la ~530); en las velas recientes dan lo mismo que calculando
  sobre 5000 (EMA 200 dentro de 0,002 %, el resto idéntico). Cargar más historia lo corrige atrás.

## Licencia

**Usar Velas es gratis para todos y para cualquier fin**, también profesional o comercial: el sitio,
los instaladores de https://velas.micapi.com y las versiones de las tiendas, tal como los publica
MiCapi S.A.S., titular del código (el permiso está al comienzo de [LICENSE](LICENSE)).

**El código** se publica bajo la [PolyForm Noncommercial License 1.0.0](LICENSE): se puede estudiar,
compilar, cambiar y compartir gratis para fines no comerciales (uso personal, aprendizaje,
investigación, organizaciones sin ánimo de lucro, instituciones educativas). No es una licencia de
software libre aprobada por la OSI: no permite el uso comercial del código.

**Uso comercial del código** (publicarlo o integrarlo en un producto o servicio con publicidad, cobro
o fines de lucro, revenderlo, ofrecerlo a clientes) requiere una licencia comercial del titular. Para
pedirla, abre un issue en este repositorio.

Incluye [Lightweight Charts](https://github.com/tradingview/lightweight-charts) de TradingView, Inc.
(Apache-2.0, `vendor/LICENSE-lightweight-charts`), que conserva su propia licencia y su enlace de
atribución visible en la gráfica.

## Aportes

Solo se aceptan aportes bajo los términos de [CONTRIBUTING.md](CONTRIBUTING.md): quien aporta conserva
su autoría y le da al titular el derecho de distribuir el aporte también bajo licencias comerciales.
