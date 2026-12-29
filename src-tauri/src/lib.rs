mod db;

use serde::Serialize;
use std::fmt;
use std::sync::{Arc, Mutex};
use tauri::{Manager, State};

#[derive(Debug, Serialize)]
#[serde(tag = "kind", content = "message", rename_all = "snake_case")]
enum StorageError {
    Db(String),
    LockPoisoned,
    TaskJoin(String),
}

impl fmt::Display for StorageError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            StorageError::Db(msg) => write!(f, "database error: {msg}"),
            StorageError::LockPoisoned => write!(f, "database lock poisoned"),
            StorageError::TaskJoin(msg) => write!(f, "background task error: {msg}"),
        }
    }
}

impl std::error::Error for StorageError {}

impl From<rusqlite::Error> for StorageError {
    fn from(err: rusqlite::Error) -> Self {
        Self::Db(err.to_string())
    }
}

struct DbState(Arc<Mutex<rusqlite::Connection>>);

async fn with_db<T, F>(state: State<'_, DbState>, f: F) -> Result<T, StorageError>
where
    T: Send + 'static,
    F: FnOnce(&rusqlite::Connection) -> rusqlite::Result<T> + Send + 'static,
{
    let db = Arc::clone(&state.0);
    tauri::async_runtime::spawn_blocking(move || {
        let conn = db.lock().map_err(|_| StorageError::LockPoisoned)?;
        f(&conn).map_err(StorageError::from)
    })
    .await
    .map_err(|e| StorageError::TaskJoin(e.to_string()))?
}

#[tauri::command]
async fn storage_get_all(state: State<'_, DbState>) -> Result<Vec<(String, String)>, StorageError> {
    with_db(state, db::get_all).await
}

#[tauri::command]
async fn storage_set(
    state: State<'_, DbState>,
    key: String,
    value: String,
) -> Result<(), StorageError> {
    with_db(state, move |conn| db::set(conn, &key, &value)).await
}

#[tauri::command]
async fn storage_delete(state: State<'_, DbState>, key: String) -> Result<(), StorageError> {
    with_db(state, move |conn| db::delete(conn, &key)).await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let conn = db::open(&dir.join("tessera.sqlite3"))?;
            app.manage(DbState(Arc::new(Mutex::new(conn))));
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn storage_error_display_messages_are_clear() {
        assert_eq!(
            StorageError::LockPoisoned.to_string(),
            "database lock poisoned"
        );
        assert_eq!(
            StorageError::Db("boom".to_string()).to_string(),
            "database error: boom"
        );
        assert_eq!(
            StorageError::TaskJoin("panic".to_string()).to_string(),
            "background task error: panic"
        );
    }

    #[test]
    fn storage_error_from_rusqlite_preserves_db_variant() {
        let err = StorageError::from(rusqlite::Error::InvalidQuery);
        assert!(matches!(err, StorageError::Db(_)));
    }
}
