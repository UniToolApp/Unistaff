mod engine;

use engine::Engine;
use serde_json::Value;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{Manager, RunEvent};

/// Development: `UNISTAFF_ENGINE_PYTHON` (e.g. `python`) runs `-m unistaff` from ../../engine.
/// Release: the frozen engine bundled in `<resources>/engine/unistaff-engine.exe`.
fn engine_command(app: &tauri::AppHandle) -> (PathBuf, Vec<String>) {
    if let Ok(py) = std::env::var("UNISTAFF_ENGINE_PYTHON") {
        return (PathBuf::from(py), vec!["-m".into(), "unistaff".into()]);
    }
    let dir = app.path().resource_dir().unwrap_or_default().join("engine");
    let exe = if cfg!(windows) { "unistaff-engine.exe" } else { "unistaff-engine" };
    (dir.join(exe), vec![])
}

type Eng = Arc<Engine>;

#[tauri::command]
async fn engine_call(state: tauri::State<'_, Eng>, method: String, params: Value) -> Result<Value, String> {
    // the engine call blocks; run it off the async runtime
    let engine = state.inner().clone();
    tauri::async_runtime::spawn_blocking(move || engine.call(&method, params))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
fn engine_restart(state: tauri::State<'_, Eng>) -> Result<(), String> {
    state.restart()
}

/// Open with the default program: anything inside the data folder, or an exported file the user saved.
#[tauri::command]
fn open_path(state: tauri::State<'_, Eng>, path: String) -> Result<(), String> {
    let p = std::fs::canonicalize(&path).map_err(|e| e.to_string())?;
    let root = std::fs::canonicalize(state.data_dir()).map_err(|e| e.to_string())?;
    let exported = p.is_file()
        && p.extension().and_then(|e| e.to_str()).map(|e| ["pdf", "xlsx", "zip", "csv"].contains(&e.to_ascii_lowercase().as_str())).unwrap_or(false);
    if !p.starts_with(&root) && !exported {
        return Err("not allowed".into());
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        std::process::Command::new("explorer").arg(&p).creation_flags(0x0800_0000).spawn().map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    std::process::Command::new("open").arg(&p).spawn().map_err(|e| e.to_string())?;
    #[cfg(all(unix, not(target_os = "macos")))]
    std::process::Command::new("xdg-open").arg(&p).spawn().map_err(|e| e.to_string())?;
    Ok(())
}

/// Run a downloaded installer (a plain .exe from the updates folder only), then quit.
#[tauri::command]
fn install_update(app: tauri::AppHandle, state: tauri::State<'_, Eng>, file_name: String) -> Result<(), String> {
    let ok = !file_name.is_empty()
        && file_name.ends_with(".exe")
        && file_name.chars().all(|c| c.is_ascii_alphanumeric() || "._-".contains(c));
    if !ok {
        return Err("bad installer name".into());
    }
    let path = state.data_dir().join("updates").join(&file_name);
    if !path.is_file() {
        return Err("installer not found".into());
    }
    std::process::Command::new(&path).spawn().map_err(|e| e.to_string())?;
    state.stop();
    app.exit(0);
    Ok(())
}

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            let engine = Engine::new(engine_command(app.handle()), data_dir);
            app.manage(Arc::new(engine));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![engine_call, engine_restart, open_path, install_update])
        .build(tauri::generate_context!())
        .expect("error while building UniStaff");
    app.run(|handle, event| {
        // No close animation: the window just goes, and the engine stops with it.
        if let RunEvent::Exit = event {
            handle.state::<Eng>().stop();
        }
    });
}
