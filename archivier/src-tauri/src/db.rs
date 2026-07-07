use rusqlite::{params, Connection};
use std::path::Path;

use crate::{ArchiveItem, Tag};

pub fn initialize(db_path: &Path) -> Result<(), rusqlite::Error> {
    let conn = Connection::open(db_path)?;

    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS items (
            id          TEXT PRIMARY KEY,
            item_type   TEXT NOT NULL DEFAULT 'note',
            title       TEXT NOT NULL DEFAULT '',
            description TEXT,
            ai_summary  TEXT,
            source_url  TEXT,
            file_path   TEXT,
            text_content TEXT,
            tags_json   TEXT NOT NULL DEFAULT '[]',
            created_at  TEXT NOT NULL,
            updated_at  TEXT NOT NULL,
            deleted_at  TEXT
        );

        CREATE VIRTUAL TABLE IF NOT EXISTS items_fts USING fts5(
            title,
            description,
            ai_summary,
            text_content,
            content='items',
            content_rowid='rowid',
            tokenize='unicode61'
        );

        CREATE INDEX IF NOT EXISTS idx_items_type ON items(item_type);
        CREATE INDEX IF NOT EXISTS idx_items_created ON items(created_at);
        CREATE INDEX IF NOT EXISTS idx_items_deleted ON items(deleted_at);
        ",
    )?;

    Ok(())
}

/// Escape user input for FTS5 MATCH queries
fn escape_fts(query: &str) -> String {
    // Wrap in double quotes and escape embedded double quotes
    let escaped = query.replace('"', "\"\"");
    format!("\"{}\"", escaped)
}

fn parse_tags(tags_json: &str) -> Vec<Tag> {
    serde_json::from_str(tags_json).unwrap_or_default()
}

fn row_to_item(row: &rusqlite::Row) -> rusqlite::Result<ArchiveItem> {
    let tags_json: String = row.get(8)?;
    Ok(ArchiveItem {
        id: row.get(0)?,
        item_type: row.get(1)?,
        title: row.get(2)?,
        description: row.get(3)?,
        ai_summary: row.get(4)?,
        source_url: row.get(5)?,
        file_path: row.get(6)?,
        text_content: row.get(7)?,
        tags: parse_tags(&tags_json),
        created_at: row.get(9)?,
        updated_at: row.get(10)?,
    })
}

pub fn insert_item(db_path: &Path, item: &ArchiveItem) -> Result<(), rusqlite::Error> {
    let conn = Connection::open(db_path)?;
    let tags_json = serde_json::to_string(&item.tags).unwrap_or_else(|_| "[]".into());

    conn.execute(
        "INSERT INTO items (id, item_type, title, description, ai_summary, source_url, file_path, text_content, tags_json, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        params![
            item.id,
            item.item_type,
            item.title,
            item.description,
            item.ai_summary,
            item.source_url,
            item.file_path,
            item.text_content,
            tags_json,
            item.created_at,
            item.updated_at,
        ],
    )?;

    // 同步 FTS 索引
    conn.execute(
        "INSERT INTO items_fts(rowid, title, description, ai_summary, text_content)
         SELECT rowid, title, description, ai_summary, text_content FROM items WHERE id = ?1",
        params![item.id],
    )?;

    Ok(())
}

pub fn search_items(db_path: &Path, query: &str) -> Result<Vec<ArchiveItem>, rusqlite::Error> {
    let conn = Connection::open(db_path)?;
    let escaped = escape_fts(query);

    let mut stmt = conn.prepare(
        "SELECT i.id, i.item_type, i.title, i.description, i.ai_summary,
                i.source_url, i.file_path, i.text_content, i.tags_json,
                i.created_at, i.updated_at
         FROM items_fts fts
         JOIN items i ON fts.rowid = i.rowid
         WHERE items_fts MATCH ?1 AND i.deleted_at IS NULL
         ORDER BY i.created_at DESC
         LIMIT 100",
    )?;

    let items: Result<Vec<_>, _> = stmt
        .query_map(params![escaped], |row| row_to_item(row))?
        .collect();

    items
}

pub fn list_items(
    db_path: &Path,
    item_type: Option<&str>,
    offset: u32,
    limit: u32,
) -> Result<Vec<ArchiveItem>, rusqlite::Error> {
    let conn = Connection::open(db_path)?;

    let query = if item_type.is_some() {
        "SELECT i.id, i.item_type, i.title, i.description, i.ai_summary,
                i.source_url, i.file_path, i.text_content, i.tags_json,
                i.created_at, i.updated_at
         FROM items i
         WHERE i.deleted_at IS NULL AND i.item_type = ?1
         ORDER BY i.created_at DESC
         LIMIT ?2 OFFSET ?3"
    } else {
        "SELECT i.id, i.item_type, i.title, i.description, i.ai_summary,
                i.source_url, i.file_path, i.text_content, i.tags_json,
                i.created_at, i.updated_at
         FROM items i
         WHERE i.deleted_at IS NULL
         ORDER BY i.created_at DESC
         LIMIT ?1 OFFSET ?2"
    };

    let mut stmt = conn.prepare(query)?;
    let items: Result<Vec<_>, _> = if let Some(t) = item_type {
        stmt.query_map(params![t, limit, offset], |row| row_to_item(row))?
            .collect()
    } else {
        stmt.query_map(params![limit, offset], |row| row_to_item(row))?
            .collect()
    };

    items
}

pub fn soft_delete(db_path: &Path, id: &str) -> Result<(), rusqlite::Error> {
    let conn = Connection::open(db_path)?;
    let now = chrono::Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE items SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2 AND deleted_at IS NULL",
        params![now, id],
    )?;
    Ok(())
}

pub fn permanent_delete(db_path: &Path, id: &str) -> Result<(), rusqlite::Error> {
    let conn = Connection::open(db_path)?;
    conn.execute("DELETE FROM items WHERE id = ?1", params![id])?;
    conn.execute(
        "DELETE FROM items_fts WHERE rowid = (SELECT rowid FROM items WHERE id = ?1)",
        params![id],
    )?;
    // Note: file cleanup is left to the caller
    Ok(())
}

pub fn restore_item(db_path: &Path, id: &str) -> Result<(), rusqlite::Error> {
    let conn = Connection::open(db_path)?;
    let now = chrono::Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE items SET deleted_at = NULL, updated_at = ?1 WHERE id = ?2",
        params![now, id],
    )?;
    Ok(())
}
