//! Tessera SQLite storage — Rust owns the schema.
//!
//! One kv table holds JSON-encoded values (stats, achievements, settings),
//! keyed by the same storage keys the web build uses, so the sql.js/PWA
//! database and this native database are interchangeable in shape.
//! `PRAGMA user_version` tracks schema migrations.

use rusqlite::{params, Connection};
use std::path::Path;

pub const SCHEMA_VERSION: i64 = 1;

pub fn open(path: &Path) -> rusqlite::Result<Connection> {
    let conn = Connection::open(path)?;
    init(&conn)?;
    Ok(conn)
}

pub fn init(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS kv (
            key   TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );",
    )?;
    let version: i64 = conn.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version < SCHEMA_VERSION {
        // v1 is the initial schema; future migrations step from here.
        conn.pragma_update(None, "user_version", SCHEMA_VERSION)?;
    }
    Ok(())
}

pub fn get_all(conn: &Connection) -> rusqlite::Result<Vec<(String, String)>> {
    let mut stmt = conn.prepare("SELECT key, value FROM kv ORDER BY key")?;
    let rows = stmt.query_map([], |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
    })?;
    rows.collect()
}

pub fn set(conn: &Connection, key: &str, value: &str) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO kv(key, value) VALUES(?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )?;
    Ok(())
}

pub fn delete(conn: &Connection, key: &str) -> rusqlite::Result<()> {
    conn.execute("DELETE FROM kv WHERE key = ?1", params![key])?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn memory_db() -> Connection {
        let conn = Connection::open_in_memory().expect("in-memory db");
        init(&conn).expect("schema init");
        conn
    }

    #[test]
    fn schema_sets_user_version() {
        let conn = memory_db();
        let version: i64 = conn
            .query_row("PRAGMA user_version", [], |row| row.get(0))
            .unwrap();
        assert_eq!(version, SCHEMA_VERSION);
    }

    #[test]
    fn set_get_all_round_trip() {
        let conn = memory_db();
        set(&conn, "tessera_gh_stats_v1", r#"{"standard":1200}"#).unwrap();
        set(&conn, "tessera_gh_settings_v1", r#"{"muted":true}"#).unwrap();
        let all = get_all(&conn).unwrap();
        assert_eq!(all.len(), 2);
        assert_eq!(all[0].0, "tessera_gh_settings_v1");
        assert_eq!(all[1].1, r#"{"standard":1200}"#);
    }

    #[test]
    fn set_overwrites_existing_key() {
        let conn = memory_db();
        set(&conn, "k", "1").unwrap();
        set(&conn, "k", "2").unwrap();
        let all = get_all(&conn).unwrap();
        assert_eq!(all, vec![("k".to_string(), "2".to_string())]);
    }

    #[test]
    fn delete_removes_key_and_tolerates_missing() {
        let conn = memory_db();
        set(&conn, "k", "1").unwrap();
        delete(&conn, "k").unwrap();
        delete(&conn, "never-existed").unwrap();
        assert!(get_all(&conn).unwrap().is_empty());
    }

    #[test]
    fn init_is_idempotent_and_preserves_data() {
        let conn = memory_db();
        set(&conn, "k", "v").unwrap();
        init(&conn).unwrap();
        assert_eq!(get_all(&conn).unwrap().len(), 1);
    }
}
