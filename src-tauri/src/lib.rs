mod db;

use std::sync::Mutex;
use tauri::{Manager, State};

struct DbState(Mutex<rusqlite::Connection>);

#[tauri::command]
fn storage_get_all(state: State<'_, DbState>) -> Result<Vec<(String, String)>, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    db::get_all(&conn).map_err(|e| e.to_string())
}

#[tauri::command]
fn storage_set(state: State<'_, DbState>, key: String, value: String) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    db::set(&conn, &key, &value).map_err(|e| e.to_string())
}

#[tauri::command]
fn storage_delete(state: State<'_, DbState>, key: String) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    db::delete(&conn, &key).map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app
                .path()
                .app_data_dir()
                .expect("app data dir must resolve");
            std::fs::create_dir_all(&dir).expect("create app data dir");
            let conn = db::open(&dir.join("tessera.sqlite3")).expect("open tessera.sqlite3");
            app.manage(DbState(Mutex::new(conn)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            storage_get_all,
            storage_set,
            storage_delete
        ])
        .run(tauri::generate_context!())
        .expect("error while running Tessera");
}
