use std::sync::LazyLock;

static CLIENT: LazyLock<reqwest::Client> = LazyLock::new(|| {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(8))
        .user_agent("Mozilla/5.0 (compatible; Archivier/0.1)")
        .build()
        .expect("Failed to create HTTP client")
});

/// 抓取网页标题，最多下载前 512KB
pub async fn fetch_title(url: &str) -> Result<String, String> {
    let response = CLIENT
        .get(url)
        .send()
        .await
        .map_err(|e| format!("请求失败: {e}"))?;

    // 限制响应大小防止 OOM
    let max_bytes = 512 * 1024; // 512KB
    let bytes = response
        .bytes()
        .await
        .map_err(|e| format!("读取响应失败: {e}"))?;

    if bytes.len() > max_bytes {
        return Err("响应过大".into());
    }

    let html = String::from_utf8_lossy(&bytes[..bytes.len().min(max_bytes)]);
    let document = scraper::Html::parse_document(&html);

    let title_selector =
        scraper::Selector::parse("title").expect("title 是合法 CSS 选择器");

    if let Some(title) = document.select(&title_selector).next() {
        let text = title.text().collect::<Vec<_>>().join("");
        let text = text.trim().to_string();
        if !text.is_empty() {
            return Ok(text);
        }
    }

    Ok(url.to_string())
}
