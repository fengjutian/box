use serde::{Deserialize, Serialize};
use tauri::Manager;

mod db;
mod fetch;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Tag {
    pub id: String,
    pub name: String,
    pub color: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ArchiveItem {
    pub id: String,
    pub item_type: String,
    pub title: String,
    pub description: Option<String>,
    pub ai_summary: Option<String>,
    pub source_url: Option<String>,
    pub file_path: Option<String>,
    pub text_content: Option<String>,
    pub tags: Vec<Tag>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize)]
pub struct ArchiveInput {
    pub content: String,
    pub tags: Option<Vec<String>>,
}

fn make_tags(names: Vec<String>) -> Vec<Tag> {
    names
        .into_iter()
        .map(|name| Tag {
            id: uuid::Uuid::new_v4().to_string(),
            name,
            color: None,
        })
        .collect()
}

fn get_db(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    app.try_state::<std::path::PathBuf>()
        .map(|p| p.inner().clone())
        .ok_or_else(|| "数据库未初始化".to_string())
}

#[tauri::command]
async fn archive_text(input: ArchiveInput, app: tauri::AppHandle) -> Result<ArchiveItem, String> {
    let content = input.content.trim().to_string();
    if content.is_empty() {
        return Err("内容不能为空".into());
    }

    let app_clone = app.clone();
    let content_clone = content.clone();

    // 类型判断 + URL 抓取（在后台线程执行）
    let (item_type, title, source_url, text_content, tags) =
        tokio::task::spawn_blocking(move || {
            let rt = tokio::runtime::Runtime::new().unwrap();
            rt.block_on(async {
                if content_clone.starts_with("http://") || content_clone.starts_with("https://") {
                    let fetched_title = fetch::fetch_title(&content_clone).await.unwrap_or_else(|_| content_clone.clone());
                    ("url".to_string(), fetched_title, Some(content_clone), None, input.tags.unwrap_or_default())
                } else {
                    let title = content_clone.chars().take(50).collect::<String>();
                    ("note".to_string(), title, None, Some(content_clone), input.tags.unwrap_or_default())
                }
            })
        })
        .await
        .map_err(|e| format!("处理失败: {e}"))?;

    let now = chrono::Utc::now().to_rfc3339();
    let id = uuid::Uuid::new_v4().to_string();

    let item = ArchiveItem {
        id: id.clone(),
        item_type,
        title,
        description: None,
        ai_summary: None,
        source_url,
        file_path: None,
        text_content,
        tags: make_tags(tags),
        created_at: now.clone(),
        updated_at: now,
    };

    let db_path = get_db(&app_clone)?;
    db::insert_item(&db_path, &item).map_err(|e| e.to_string())?;

    Ok(item)
}

#[tauri::command]
async fn search_items(query: String, app: tauri::AppHandle) -> Result<Vec<ArchiveItem>, String> {
    let db_path = get_db(&app)?;
    db::search_items(&db_path, &query).map_err(|e| e.to_string())
}

#[tauri::command]
async fn list_items(
    item_type: Option<String>,
    offset: u32,
    limit: u32,
    app: tauri::AppHandle,
) -> Result<Vec<ArchiveItem>, String> {
    let db_path = get_db(&app)?;
    db::list_items(&db_path, item_type.as_deref(), offset, limit).map_err(|e| e.to_string())
}

#[tauri::command]
async fn delete_item(id: String, permanent: bool, app: tauri::AppHandle) -> Result<(), String> {
    let db_path = get_db(&app)?;
    if permanent {
        db::permanent_delete(&db_path, &id).map_err(|e| e.to_string())
    } else {
        db::soft_delete(&db_path, &id).map_err(|e| e.to_string())
    }
}

#[tauri::command]
async fn restore_item(id: String, app: tauri::AppHandle) -> Result<(), String> {
    let db_path = get_db(&app)?;
    db::restore_item(&db_path, &id).map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }

            // 初始化数据库路径
            let app_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("无法获取应用数据目录: {e}"))?;
            std::fs::create_dir_all(&app_dir).ok();
            let db_path = app_dir.join("archive.db");
            app.manage(db_path.clone());

            // 初始化数据库表
            db::initialize(&db_path).map_err(|e| e.to_string())?;

            log::info!("数据库初始化完成: {:?}", db_path);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            archive_text,
            search_items,
            list_items,
            delete_item,
            restore_item,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
