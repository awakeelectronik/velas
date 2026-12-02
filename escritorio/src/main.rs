// Velas para escritorio (Linux, Windows y Mac): una ventana propia que abre el sitio publicado,
// como la app de Play. Cada ./deploy/deploy.sh le llega sin instalar otra versión. Lo guardado
// (lista, pestañas, dibujos, ajustes) queda en la carpeta de datos de com.micapi.velas:
// ~/.local/share en Linux, %LOCALAPPDATA% en Windows y ~/Library/WebKit en Mac.
//
// El sitio corre sin ningún permiso de Tauri: no hay capabilities, así que ninguna página (ni la
// remota ni la portada local) puede llamar comandos de la cáscara.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::webview::NewWindowResponse;
use tauri::window::Color;
use tauri::{Manager, Url, WebviewUrl, WebviewWindowBuilder};

// La dirección va dentro del paquete: cambiarla es sacar otra versión, y quien ya tenía la app
// arranca sin lo guardado (el almacenamiento del navegador es por dominio). Se puede fijar otra al
// compilar con VELAS_SITIO=https://… ./escritorio/construir.sh.
const SITIO: &str = match option_env!("VELAS_SITIO") {
    Some(s) if !s.is_empty() => s,
    _ => "https://velas.andino.trade/",
};

// Corre antes que cada página, la portada local y el sitio:
// - `velasEscritorio` le dice al sitio que está dentro de la app (no ofrece instalarse) y a la
//   portada qué dirección abrir.
// - F5 y Ctrl+R (Cmd+R en Mac) recargan, como en el navegador: así se ve una versión recién
//   publicada.
// - Un enlace que pide otra ventana (target=_blank), que va a otro sitio o que es una descarga se
//   convierte en una navegación de esta ventana: así pasa por `on_navigation`, que es quien decide
//   qué se queda y qué se abre fuera, sin depender de que el motor deje abrir ventanas.
fn guion_inicial() -> String {
    format!(
        r#"(() => {{
  window.velasEscritorio = {{ version: "{version}", sitio: "{sitio}" }};
  addEventListener('keydown', (e) => {{
    const r = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'r';
    if (e.key === 'F5' || r) {{ e.preventDefault(); e.stopPropagation(); location.reload(); }}
  }}, true);
  addEventListener('click', (e) => {{
    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || e.button !== 0) return;
    if (a.target === '_blank' || a.origin !== location.origin || a.hasAttribute('download')) {{
      e.preventDefault();
      location.href = a.href;
    }}
  }}, true);
}})();"#,
        version = env!("CARGO_PKG_VERSION"),
        sitio = SITIO,
    )
}

// Mismo origen que SITIO: mismo esquema, mismo host y mismo puerto. Nada de http si el sitio es
// https, ni otro puerto, ni subdominios. Los instaladores (/descargas/) son del sitio pero no se
// abren en la ventana: los baja el navegador del sistema.
fn es_el_sitio(url: &Url, sitio: &Url) -> bool {
    url.scheme() == sitio.scheme()
        && url.host_str() == sitio.host_str()
        && url.port_or_known_default() == sitio.port_or_known_default()
        && !url.path().starts_with("/descargas/")
}

// Lo que no es Velas se abre en el navegador o el correo del sistema, nunca dentro de la ventana.
// Lo pide la página (un enlace, una redirección), así que se le pone límite: solo web y correo, el
// correo sin nada más que la dirección (ni asunto, ni cuerpo, ni adjuntos), y una apertura por
// segundo para que ninguna página llene el escritorio de pestañas.
fn abrir_fuera(url: &Url) {
    static ULTIMA: AtomicU64 = AtomicU64::new(0);
    let permitido = match url.scheme() {
        "http" | "https" => true,
        "mailto" => url.query().is_none() && url.fragment().is_none(),
        _ => false,
    };
    if !permitido {
        return;
    }
    let ahora = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);
    let antes = ULTIMA.swap(ahora, Ordering::Relaxed);
    if ahora.saturating_sub(antes) < 1000 {
        return;
    }
    let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
}

fn main() {
    // Con el controlador propietario de NVIDIA, WebKitGTK puede dejar la ventana en blanco al
    // componer por DMABUF. Se apaga solo ahí, y solo si quien abre la app no decidió otra cosa.
    #[cfg(target_os = "linux")]
    if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none()
        && std::path::Path::new("/proc/driver/nvidia/version").exists()
    {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }

    tauri::Builder::default()
        // Abrirla dos veces trae la ventana que ya está, no otra con las mismas pestañas.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.show();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_window_state::Builder::default().build()) // recuerda tamaño y lugar
        // De tauri-plugin-opener se usa solo la función open_url. El plugin no se registra: su guion
        // atrapa los clics en enlaces y pide abrirlos por un comando que el sitio no tiene permiso
        // de llamar, con lo que el enlace quedaría muerto.
        .setup(|app| {
            let sitio: Url = SITIO.parse().expect("SITIO es una dirección válida");
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Velas")
                .inner_size(1280.0, 800.0)
                .min_inner_size(360.0, 480.0)
                .background_color(Color(13, 17, 23, 255)) // el fondo de la app: sin destello blanco al abrir
                .theme(Some(tauri::Theme::Dark)) // la barra de título, oscura como la app
                .initialization_script(guion_inicial())
                // Ojo: en WebKitGTK esto también corre para los iframes. Hoy el sitio no tiene; uno
                // de otro dominio quedaría bloqueado y abriría el navegador en cada carga.
                .on_navigation(move |url| {
                    let propio = match url.scheme() {
                        "tauri" | "about" => true, // la portada local
                        // En Windows la portada local no va por tauri:// sino por
                        // http://tauri.localhost, que WebView2 atiende sin salir a la red. Solo esa
                        // dirección exacta: con https o con otro puerto, y en los demás sistemas,
                        // ese nombre sería un servidor de este equipo, y no se abre.
                        "http" if cfg!(windows) && url.host_str() == Some("tauri.localhost") && url.port().is_none() => true,
                        _ => es_el_sitio(url, &sitio),
                    };
                    if !propio {
                        abrir_fuera(url);
                    }
                    propio
                })
                .on_new_window(|url, _| {
                    abrir_fuera(&url);
                    NewWindowResponse::Deny
                })
                // El título de la página trae el precio en vivo, como la pestaña del navegador.
                .on_document_title_changed(|ventana, titulo| {
                    let _ = ventana.set_title(&titulo);
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("no se pudo abrir Velas");
}
