# 一键归档桌面应用 — 需求说明文档

## 1. 项目概述

### 1.1 项目名称
**Archivier**（暂定名）— 一键输入、自动归档的个人知识/素材管理桌面应用。

### 1.2 一句话描述
用户通过一个统一的输入对话框，粘贴或拖入网址、PDF、图片、文字等内容，系统自动识别类型、提取元数据、分类存储，并提供浏览与检索能力。

### 1.3 技术栈

#### 前端
| 层 | 技术 | 选定理由 |
|---|---|---|
| 框架 | React 18+ + TypeScript | — |
| UI 组件 | Tailwind CSS + shadcn/ui (Radix) | 无样式冲突、类名即设计、组件源码可控、Treeshaking 小 |
| 图标 | **lucide-react** | 与 shadcn/ui 同源、2900+ 图标、tree-shakable、MIT 许可证 |
| 全局状态 | **Zustand** | 比 Redux 轻 10 倍、无 Provider 包裹、支持持久化中间件、TypeScript 友好 |
| 服务端缓存 | **TanStack Query (React Query)** | 管理 Tauri IPC 调用的缓存/重试/轮询、与 Zustand 互补 |
| 路由 | react-router-dom v7（如需多页） | — |
| PDF 预览 | **react-pdf** (pdf.js 封装) | React 原生组件、逐页渲染、支持缩放 |
| Word 预览 | **mammoth.js** | 前端将 .docx 转为 HTML 预览 |
| 代码/文本 | **shiki** (语法高亮) | 预览 .md/.csv/.json/.txt 等文本文件 |
| 虚拟列表 | **@tanstack/react-virtual** | 万条数据不卡、与 TanStack 生态一致 |
| 拖拽 | **dnd-kit**（或原生 HTML5 DnD） | 轻量、可定制、支持同时拖入多文件 |
| 表单校验 | **react-hook-form** + **zod** | 性能最优、zod 可共用类型到 Rust 端 |
| 测试 | **Vitest** + **React Testing Library** | Vite 原生速度、组件行为测试、RTL 已是 React 测试标准 |
| E2E 测试 | **Playwright** (可选 Phase 3+) | 跨浏览器、截图对比、Tauri 窗口级测试 |

#### 后端（Tauri = Rust）
| 职责 | Rust Crate | 说明 |
|---|---|---|
| **桌面框架** | `tauri` 2.x | 窗口管理、系统托盘、全局快捷键、IPC |
| **HTTP 请求** | `reqwest` | 抓取网页标题/描述/favicon |
| **HTML 解析** | `scraper` | 提取 `<title>`、`<meta>` 标签 |
| **数据库** | `rusqlite` + `tauri-plugin-sql` | SQLite 元数据存储 + FTS5 全文搜索 |
| **文件操作** | `std::fs` + `tauri-plugin-fs` | 文件复制/移动/读取 |
| **图片处理** | `image` | 缩略图生成、尺寸获取、主色调提取 |
| **PDF 解析** | `lopdf` | 页数统计、文本提取 |
| **ZIP 浏览** | `zip` | 读取 ZIP 目录树、按需解压单文件 |
| **7z 浏览** | `sevenz-rust` | 读取 7z 目录树（只读） |
| **JSON 序列化** | `serde` + `serde_json` | Tauri 命令参数/返回值 |
| **AI 调用** | `reqwest`（调 Ollama/OpenAI HTTP API） | 内容分类、摘要、标签、OCR |
| **剪贴板** | `tauri-plugin-clipboard-manager` | 读取剪贴板文字/图片/文件 |
| **全局快捷键** | `tauri-plugin-global-shortcut` | `Alt+Space` 等 |
| **文件拖拽** | `tauri-plugin-drag-and-drop`（或前端处理） | 拖入文件 |
| **UUID 生成** | `uuid` | 文件命名 |

#### AI 层
| 模式 | 方案 | 说明 |
|---|---|---|
| 本地（默认） | Ollama + `llama3.2` / `phi3.5` / `llava` | 隐私优先，断网可用 |
| 云端 | OpenAI API / Claude API | 能力更强，需 API Key |
| 降级 | 无 AI | 纯规则分类 + 基础元数据 |

### 1.4 设计原则
- **本地优先**：所有数据存储在用户本地，无需网络，隐私安全。
- **一键操作**：最小化用户操作步骤，输入即归档。
- **智能识别**：自动判断内容类型并提取关键信息。
- **快速检索**：全文搜索 + 标签 + 时间线浏览。

---

## 2. 功能需求

### 2.1 统一输入入口（核心交互）

#### 2.1.1 输入框
- 提供一个桌面悬浮小窗或主窗口中的输入区域。
- 支持以下输入方式：
  1. **粘贴文本**：Ctrl/Cmd+V 粘贴剪贴板内容（文字、URL）。
  2. **粘贴文件**：粘贴剪贴板中的文件（图片、PDF 等）。
  3. **拖拽文件**：从文件管理器拖入图片、PDF、文档等。
  4. **拖拽图片**：从浏览器等拖入图片（处理 dataTransfer）。
  5. **输入 URL**：直接键入或粘贴网址。
  6. **截图粘贴**：系统截图后直接粘贴（clipboard image）。
  7. **手动输入文字**：直接键入笔记/文字内容。

#### 2.1.2 快捷操作
- 系统托盘常驻，点击托盘图标弹出迷你输入窗。
- 支持全局快捷键（可自定义）呼出输入窗口，例如 `Alt+Space`。
- 选中浏览器地址栏 URL → 按快捷键 → 自动抓取并归档。

### 2.2 AI 智能调度层（核心架构）

AI 是整个归档流程的「路由器 + 分析器」。用户输入进入系统后，先经过 AI 层统一处理，AI 判断内容类型、调用对应的工具链完成元数据提取和归档。

#### 2.2.1 AI 处理流程

```
用户输入（URL / 图片 / PDF / 文字）
        │
        ▼
┌─────────────────────────────────┐
│  🔍 第一步：规则引擎预分类        │
│  MIME 类型 / 扩展名 / URL 正则    │
│  → 确定大类：image/pdf/url/note  │
└──────────────┬──────────────────┘
               │
               ▼
┌─────────────────────────────────┐
│  🧠 第二步：AI 分析 & 调度        │
│  · 判断精确内容类型               │
│  · 选择对应的处理工具             │
│  · 提取语义级元数据               │
│  · 生成摘要 & 关键词              │
└──────────────┬──────────────────┘
               │
               ▼
┌─────────────────────────────────┐
│  🛠 第三步：工具链执行            │
│  URL → 网页抓取 + favicon        │
│  图片 → OCR + 主色调 + 缩略图     │
│  PDF  → 文本提取 + 页数统计       │
│  文字 → 摘要生成 + 关键词提取     │
└──────────────┬──────────────────┘
               │
               ▼
┌─────────────────────────────────┐
│  💾 第四步：持久化归档            │
│  SQLite 存元数据 + 文件系统存本体  │
└─────────────────────────────────┘
```

#### 2.2.2 AI 承担的具体任务

| 任务 | 输入 | AI 产出 |
|---|---|---|
| **类型细分类** | 模糊内容（如粘贴的混合文本） | 判定是 URL / 笔记 / 代码片段 / 待办事项 |
| **标题生成** | 无标题的笔记或图片 | 根据内容自动生成 5~20 字的标题 |
| **摘要生成** | 长文本 / PDF 提取文本 | 50~200 字的内容摘要 |
| **关键词/标签建议** | 全部类型 | 3~8 个关键词，自动映射到已有标签 |
| **图片内容描述** | 图片（通过视觉模型） | 一句话描述图片内容，用于文本搜索 |
| **工具调度决策** | 预处理后的内容 | 决定调用哪些工具：是否需要截图？是否 OCR？ |
| **去重判断** | URL 或文件哈希 | 与已有条目比对，提示「可能重复」 |

#### 2.2.3 AI 配置

- **本地模式**（默认，隐私优先）：通过 Ollama 调用本地模型（如 `llama3.2` / `phi3.5` / `llava` 视觉模型）。
- **云端模式**（可选，能力更强）：配置 API Key 使用 OpenAI GPT-4o / Claude 3.5 Sonnet 等。
- **离线降级**：AI 不可用时，回退到纯规则判断 + 基础元数据提取（不影响核心归档流程）。

#### 2.2.4 插件体系：内容处理器（Processor）

AI 决定了「这个内容是什么、该怎么处理」之后，具体的执行由一个**可插拔的内容处理器链**完成。每种内容类型对应一个 Processor，统一接口、独立实现、可动态注册。

##### Processor Trait（统一接口）

```rust
/// 每个内容处理器必须实现此 trait
trait ContentProcessor {
    /// 处理器唯一标识，如 "url", "image", "pdf", "note"
    fn id(&self) -> &str;

    /// 处理器显示名称，如 "网页链接"
    fn name(&self) -> &str;

    /// 判断能否处理此输入（比 AI 更快的第一道过滤）
    fn can_handle(&self, input: &ContentInput) -> bool;

    /// 核心处理逻辑：输入 → 元数据 + 文件
    fn process(&self, input: ContentInput) -> Result<ProcessedItem, ProcessorError>;

    /// 可选：AI 增强处理（在 AI 分析之后调用）
    fn process_with_ai(
        &self,
        input: ContentInput,
        ai_insight: AiInsight,
    ) -> Result<ProcessedItem, ProcessorError> {
        // 默认不做 AI 增强，子类可覆盖
        self.process(input)
    }
}
```

##### 内置处理器清单

| Processor ID | 处理类型 | `can_handle` 规则 | `process` 逻辑 |
|---|---|---|---|
| `url` | 网页链接 | 文本匹配 `http(s)://` | `reqwest` 抓取 HTML → `scraper` 提取 title/meta → 下载 favicon |
| `image` | 图片文件 | MIME `image/*` 或扩展名 `.png/.jpg/.gif/.webp/.bmp` | `image` crate 生成缩略图、取尺寸/主色调 → 可选 OCR → 原文件存 `files/images/` |
| `pdf` | PDF 文档 | MIME `application/pdf` 或 `.pdf` | `lopdf` 提取页数+文本 → 原文件存 `files/documents/` |
| `zip` | ZIP 压缩包 | MIME `application/zip` 或 `.zip` | `zip` crate 读取目录树 → 存文件列表 JSON 到 DB |
| `7z` | 7z 压缩包 | MIME `application/x-7z-compressed` 或 `.7z` | `sevenz-rust` 读取目录树 → 存文件列表 JSON 到 DB |
| `docx` | Word 文档 | `.docx` | 存原文件 → 前端 `mammoth.js` 渲染 HTML 预览 |
| `xlsx` | Excel 表格 | `.xlsx` / `.xls` | 存原文件 → 后端用 `calamine` 读取行列数据 → 前端表格预览 |
| `pptx` | PowerPoint 幻灯片 | `.pptx` | 存原文件 → 后端提取文本内容（用于搜索） → 无内嵌预览，提供「用 PowerPoint 打开」 |
| `video` | 视频文件 | MIME `video/*` 或 `.mp4/.mov/.webm/.avi/.mkv` | `ffprobe` 提取时长/分辨率/码率/编码 → 生成缩略图（首帧） → 存 `files/videos/` |
| `audio` | 音频文件 | MIME `audio/*` 或 `.mp3/.wav/.flac/.ogg/.m4a` | `ffprobe` 提取时长/比特率/采样率 → 存 `files/audio/` |
| `note` | 文字笔记 | 纯文本，非 URL，非文件 | 直接作为 body 存储 → AI 细分为 `note.sticky` / `note.todo` / `note.code` / `note.quote` / `note.markdown` / `note.plain` |
| `file` | 通用文件 | 任意文件（兜底） | 仅存原文件 + 记录文件名/大小，不做内容解析 |

##### AI 增强后的处理差异

| Processor | 无 AI 时 | 有 AI 时（`process_with_ai`） |
|---|---|---|
| `url` | 取 `<title>` 原文 | AI 精炼标题（去掉 ` - 知乎` 等后缀）+ 生成摘要 |
| `image` | 仅尺寸/格式 | 视觉模型生成图片内容描述 + OCR 文字 |
| `pdf` | 仅页数 | AI 生成摘要 + 关键词标签 |
| `docx` | 文件名/大小 | 前端渲染 HTML + AI 摘要/标签 |
| `xlsx` | 文件名/大小 | 前端表格预览 + AI 摘要/标签 |
| `video` | 仅文件名/大小 | AI 生成标题摘要 + 标签（如 `#教程` `#演讲`） |
| `audio` | 仅文件名/大小 | AI 生成标题摘要 + 标签 |
| `note` | 取首行作标题，存为 `note.plain` | AI 细分类型 + 标题 + 摘要 + 标签 + 颜色建议 |

##### 注册与调度流程

```
用户输入
    │
    ▼
┌──────────────────────────────┐
│  ProcessorRegistry           │
│  遍历所有注册的 Processor      │
│  依次调用 can_handle()        │
│  第一个返回 true → 选中       │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────┐
│  AI 分析（如有）              │
│  对选中类型补充语义理解        │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────┐
│  processor.process_with_ai() │
│  → ProcessedItem {            │
│      item_type, title,       │
│      summary, tags,          │
│      file_path, metadata...  │
│  }                            │
└──────────────┬───────────────┘
               │
               ▼
┌──────────────────────────────┐
│  StorageLayer::save(item)    │
│  SQLite INSERT + FTS5 索引   │
└──────────────────────────────┘
```

##### 扩展方式

- **内置扩展**：在 Rust 端新增一个 `impl ContentProcessor for XxxProcessor`，编译时注册到 `ProcessorRegistry`。
- **未来外部插件**：通过动态库（`.dll`/`.so`/`.dylib`）加载第三方 Processor，Tauri 端提供 `register_processor` 命令。
- **用户自定义**（远期）：提供一个简单配置界面，让用户基于「文件扩展名 → 归类到某个文件夹」创建自己的规则。

### 2.3 内容类型识别

系统分两层识别：**规则引擎**先做快速粗分类，**AI** 再做精确细分类。

#### 2.3.1 规则引擎（快速通道）

| 输入 | 识别方式 | 粗分类 |
|---|---|---|
| 剪贴板图片 / 拖入图片文件 | MIME 类型或扩展名 | `image` |
| 剪贴板文件 (PDF) / 拖入 PDF | MIME 类型或扩展名 | `document` |
| 以 `http://` 或 `https://` 开头的文本 | 正则匹配 | `url` |
| 拖入视频文件 | MIME `video/*` 或 `.mp4/.mov/.webm` | `video` |
| 拖入音频文件 | MIME `audio/*` 或 `.mp3/.wav/.flac` | `audio` |
| 拖入 Office 文件 | `.docx` / `.xlsx` / `.pptx` | `docx` / `xlsx` / `pptx` |
| 拖入非以上类型文件 | 扩展名 | `file` |
| 其他纯文本 | 默认 | `note` |

#### 2.3.2 AI 细分类（处理歧义）

规则引擎无法确定或内容模糊时交给 AI：
- `http://example.com/image.png` → 规则判定 `url`，AI 发现是图片直链 → 修正为 `image` + 下载。
- 粘贴的文本 → AI 判断是「读书笔记」还是「代码片段」还是「购物清单」。
- 多文件拖入 → AI 判断它们是否相关（如同一主题的 PDF + 图片），建议归为一组。

#### 2.3.3 混合输入处理
- 同时粘贴文字 + 图片：AI 判断关系 — 文字是图片的描述？还是无关的两条？自动决定合并或拆分。
- 同时拖入多个文件：逐一归档，AI 判断是否建议关联分组。

### 2.4 元数据自动提取

归档时，规则引擎 + AI + 工具链协作提取以下元数据：

#### 2.4.1 URL 类型
- **标题**：抓取网页 `<title>` 标签（Rust 后端 HTTP 请求 + HTML 解析），AI 可进一步精炼（去掉网站后缀等噪音）。
- **站点名称**：从 URL 提取域名，AI 映射为人类可读名称。
- **AI 摘要**：AI 根据标题 + description 生成一句话摘要。
- **描述**：抓取 `<meta name="description">`。
- **favicon**：下载并存储站点图标。
- **截图**（可选）：headless 渲染页面缩略图。
- **抓取时间**：自动记录。

#### 2.4.2 图片类型
- **文件名** / **尺寸** / **文件大小** / **格式**：工具自动提取。
- **AI 内容描述**：通过视觉模型（llava / GPT-4o）生成图片内容描述，用于文本搜索。
- **OCR 文字**：提取图片中的文字用于搜索（Tesseract 或 AI 视觉模型）。
- **主色调**：工具提取。

#### 2.4.3 PDF 类型
- **文件名** / **页数** / **文件大小**：工具自动提取。
- **文本内容**：提取 PDF 内嵌文本，存储前 N 页用于全文搜索。
- **AI 摘要**：AI 根据提取的文本生成摘要。
- **标题**：优先 PDF 元数据，其次 AI 根据内容生成。

#### 2.4.4 文字笔记（含便签）

笔记不再是单一的「纯文本」，而是根据内容和用户意图划分为多种**笔记子类型**。每种子类型有自己的视觉风格和处理逻辑。

##### 笔记子类型

| 子类型 ID | 名称 | 图标 | 说明 |
|---|---|---|---|
| `note.sticky` | 便签 | 📝 | 短文字，卡片展示，类似真实便利贴 |
| `note.markdown` | Markdown | 📄 | 支持标题/列表/代码块/链接，渲染为富文本 |
| `note.code` | 代码片段 | 💻 | 带语法高亮，自动检测语言 |
| `note.todo` | 待办清单 | ✅ | `- [ ]` 格式，可勾选完成 |
| `note.quote` | 摘抄/引用 | 💬 | 来自网页/PDF/书的引用，自动记录来源 |
| `note.plain` | 纯文本 | 📋 | 默认类型，通用笔记 |

##### AI 自动分类

AI 分析文本内容后自动选择子类型：

| 输入示例 | AI 判断 |
|---|---|
| `TODO: 整理文件; 买牛奶` | → `note.todo` |
| `const fn = () => { return ... }` | → `note.code`，语言: TypeScript |
| `# 学习笔记\n\n## 第一章\n...` | → `note.markdown` |
| `「真正的自由不是做你想做的事...」—— 鲁迅` | → `note.quote`，来源: 鲁迅 |
| `蓝色主题的设计灵感，参考 Apple 官网` | → `note.sticky` |

用户也可手动切换子类型。

##### 不同子类型的元数据

| 子类型 | 额外元数据 |
|---|---|
| `note.sticky` | 颜色（黄/粉/蓝/绿/白 5 色可选） |
| `note.code` | 编程语言、行数 |
| `note.todo` | 总任务数、已完成数 |
| `note.quote` | 来源作者、来源 URL、出处书名 |
| `note.markdown` | 字数、阅读时间 |

##### 数据模型扩展

```sql
-- items 表新增字段
note_subtype TEXT,       -- 'sticky' | 'markdown' | 'code' | 'todo' | 'quote' | 'plain'
note_color   TEXT,       -- 便签颜色 '#FFD700'
code_lang    TEXT,       -- 编程语言
todo_json    TEXT,       -- 待办项 JSON: [{"text":"...","done":false},...]
quote_author TEXT,       -- 引用来源
quote_source TEXT,       -- 出处 URL/书名
```

#### 2.4.5 视频类型
- **文件名** / **文件大小** / **格式**：工具自动提取。
- **时长**（Duration）：`ffprobe` 提取，格式 `HH:MM:SS`。
- **分辨率**：宽 × 高（如 1920×1080）。
- **编码**：视频编码（H.264 / H.265 / VP9）+ 音频编码（AAC / Opus）。
- **帧率**：fps。
- **码率**：视频 + 音频码率。
- **缩略图**：`ffmpeg` 截取第 3 秒关键帧生成缩略图。
- **AI 标题/摘要**：根据文件名 + AI 分析生成语义化标题和标签。
- **AI 语音转文字**（可选）：提取音频轨 → Whisper 模型转录 → 存为可搜索文本。

#### 2.4.6 音频类型
- **文件名** / **文件大小** / **格式**：工具自动提取。
- **时长**：`ffprobe` 提取。
- **比特率** / **采样率**：如 320kbps / 44100Hz。
- **编码**：MP3 / AAC / FLAC / Opus。
- **AI 标题/标签**：根据文件名 + 音频特征生成。
- **AI 语音转文字**（可选）：同视频。
#### 2.4.7 Word 文档类型
- **文件名** / **文件大小** ：工具自动提取。
- **页数**（估算）：根据 XML 内容长度估算。
- **文本内容**：Rust 端用 `docx-rs` 或直接解析 ZIP 内 `word/document.xml` 提取纯文本，存入 `pdf_text` 同字段用于搜索。
- **AI 摘要**：AI 根据提取的文本生成摘要。
- **标题**：优先 docx 元数据（`dc:title`），其次 AI 根据内容生成。

#### 2.4.8 Excel 表格类型
- **文件名** / **文件大小** ：工具自动提取。
- **行列数**：Rust 端用 `calamine` crate 读取 Sheet 维度。
- **Sheet 数量**：工作簿中 Sheet 个数。
- **文本内容**：提取所有单元格文本（用于全文搜索），不计样式。
- **前端预览**：`calamine` 返回行列 JSON → 前端渲染为可滚动表格。
- **AI 摘要**：AI 根据表头 + 前 10 行数据生成描述（如「2024 年销售数据，含日期/金额/地区列」）。

#### 2.4.9 PowerPoint 类型
- **文件名** / **文件大小** ：工具自动提取。
- **幻灯片数**：Rust 端解析 `.pptx`（本质是 ZIP）读取 `ppt/slides/slide*.xml` 数量。
- **文本内容**：提取所有幻灯片文本用于搜索。
- **预览**：不内嵌渲染幻灯片（复杂度过高），仅显示文本提取结果 + 「用 PowerPoint 打开」按钮。

#### 2.4.10 Office 文件新增 Crate

| 格式 | Rust Crate | 说明 |
|---|---|---|
| .docx 文本提取 | `docx-rs` 或直接 `zip` + `quick-xml` | 解析 `word/document.xml` |
| .xlsx 读取 | `calamine` | 纯 Rust，支持 .xlsx / .xls / .ods |
| .pptx 解析 | `zip` + `quick-xml` | 统计 slide 数量 + 提取文本 |

#### 2.4.11 视频/音频元数据依赖

| 类型 | 依赖 | 端 |
|---|---|---|
| 视频/音频元数据 | `ffprobe`（FFmpeg 工具链） | Rust 调用 CLI |
| 视频缩略图 | `ffmpeg` 截帧 | Rust 调用 CLI |
| 语音转文字 | Whisper 模型（Ollama 或本地部署） | AI 层 |

> **降级策略**：`ffprobe`/`ffmpeg` 不是必需依赖。如果用户系统未安装 FFmpeg，视频/音频仍然可以归档（仅存文件 + 文件名），只是没有时长/分辨率等元数据。首次启动时检测 FFmpeg 可用性，不可用则显示提示。



---

### 2.5 标签与分类

#### 2.5.1 AI 自动标签
- URL：AI 根据域名 + 标题生成标签（如 `github.com/rust-lang/rust` → `Rust`、`编程语言`、`开源`）。
- 图片：AI 视觉模型根据图片内容建议标签。
- PDF/笔记：AI 根据文本内容提取关键词作为标签。
- 标签自动去重、与已有标签合并，避免碎片化。

#### 2.5.2 手动标签
- 归档时可立即输入标签（逗号或回车分隔）。
- 事后可编辑。

#### 2.5.3 分类/文件夹
- 默认按类型分类：全部 / 网址 / 图片 / 文档 / 笔记。
- 用户可创建自定义文件夹（如「设计灵感」「学习资料」）。

### 2.6 浏览与检索（如何找到归档内容）

归档只是第一步，找得到才是关键。系统提供 **4 种查找路径**，覆盖不同使用场景：

#### 2.6.1 时间线浏览（「我记得大概什么时候存的」）
- 主界面默认展示**时间线视图**：按归档时间倒序的卡片流。
- 每张卡片展示：类型图标、标题、AI 摘要（截短）、缩略图、标签、时间。
- 支持按月/周快速跳转。
- 无限滚动 + 虚拟列表，万条数据不卡。

#### 2.6.2 全文搜索（「我记得里面有个关键词」）

搜索范围覆盖所有文本字段：

| 字段 | URL | 图片 | PDF | 笔记 | ZIP/7z |
|---|---|---|---|---|---|
| 标题 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 用户描述/备注 | ✓ | ✓ | ✓ | ✓ | ✓ |
| AI 摘要 | ✓ | ✓ | ✓ | ✓ | ✓ |
| 网页 description | ✓ | — | — | — | — |
| OCR 文字 | — | ✓ | — | — | — |
| PDF 提取文本 | — | — | ✓ | — | — |
| AI 图片内容描述 | — | ✓ | — | — | — |
| 标签名 | ✓ | ✓ | ✓ | ✓ | ✓ |
| ZIP/7z 目录树 JSON | — | — | — | — | ✓ |

##### FTS5 表结构

```sql
-- 主数据表（部分字段）
CREATE TABLE items (
    id          TEXT PRIMARY KEY,      -- UUID
    item_type   TEXT NOT NULL,         -- 'url' | 'image' | 'pdf' | 'note' | 'zip' | '7z' | 'docx' | 'file'
    title       TEXT,
    description TEXT,                  -- 用户备注
    ai_summary  TEXT,                  -- AI 生成的摘要
    ocr_text    TEXT,                  -- 图片 OCR 文本
    pdf_text    TEXT,                  -- PDF 提取文本
    image_desc  TEXT,                  -- AI 图片内容描述
    archive_tree TEXT,                 -- ZIP/7z 目录树 JSON
    file_path   TEXT,
    source_url  TEXT,
    created_at  TEXT NOT NULL,         -- ISO 8601
    ...
);

-- FTS5 虚拟表（将所有可搜索文本合并到一个索引）
CREATE VIRTUAL TABLE items_fts USING fts5(
    title,
    description,
    ai_summary,
    ocr_text,
    pdf_text,
    image_desc,
    archive_tree,
    tag_names,                         -- 逗号分隔的标签名
    content='items',                   -- 无 content 模式，手动同步
    tokenize='unicode61'               -- 内置分词器，支持中文
);
```

##### Tauri Command（Rust 端）

```rust
#[tauri::command]
async fn search_items(
    query: String,
    item_type: Option<String>,         // 可选类型筛选
    tag_ids: Option<Vec<String>>,      // 可选标签筛选
    date_from: Option<String>,         // ISO 8601
    date_to: Option<String>,
    sort_by: Option<String>,           // 'created_at' | 'title'
    offset: u32,
    limit: u32,
    app: tauri::AppHandle,
) -> Result<SearchResult, String> {
    let db = get_db(&app)?;

    // 1. FTS5 全文搜索
    let rows = db.query(
        "SELECT i.*, snippet(items_fts, 1, '<mark>', '</mark>', '...', 32) AS highlight
         FROM items_fts
         JOIN items i ON items_fts.rowid = i.rowid
         WHERE items_fts MATCH ?1
           AND (?2 IS NULL OR i.item_type = ?2)
           AND (?3 IS NULL OR i.created_at >= ?3)
           AND (?4 IS NULL OR i.created_at <= ?4)
         ORDER BY
           CASE ?5 WHEN 'title' THEN i.title END ASC,
           CASE WHEN ?5 IS NULL OR ?5 = 'created_at' THEN i.created_at END DESC
         LIMIT ?6 OFFSET ?7",
        params![query, item_type, date_from, date_to, sort_by, limit, offset],
    )?;

    // 2. 标签筛选（后过滤 AND/OR）
    // ...

    // 3. 总数（用于分页）
    let total: u32 = db.query_row("SELECT COUNT(*) FROM items_fts WHERE items_fts MATCH ?1", ...)?;

    Ok(SearchResult { items: rows, total, highlight: ... })
}
```

##### 前端调用（React Hook）

```typescript
// hooks/useSearch.ts
import { invoke } from '@tauri-apps/api/core';
import { useQuery } from '@tanstack/react-query';

interface SearchParams {
  query: string;
  itemType?: string;
  tagIds?: string[];
  dateFrom?: string;
  dateTo?: string;
  sortBy?: 'created_at' | 'title';
  page: number;
  pageSize: number;
}

function useSearch(params: SearchParams) {
  return useQuery({
    queryKey: ['search', params],
    queryFn: () => invoke<SearchResult>('search_items', {
      query: params.query,
      itemType: params.itemType ?? null,
      tagIds: params.tagIds ?? null,
      dateFrom: params.dateFrom ?? null,
      dateTo: params.dateTo ?? null,
      sortBy: params.sortBy ?? null,
      offset: (params.page - 1) * params.pageSize,
      limit: params.pageSize,
    }),
    enabled: params.query.length > 0,     // 有输入才搜
    staleTime: 30_000,                     // 30 秒内不重复请求
  });
}
```

##### 搜索数据流

```
用户输入 "设计"
    │
    ▼
前端 debounce 300ms
    │
    ▼
invoke('search_items', { query: "设计", ... })
    │
    ▼ IPC
    │
Rust: SELECT ... FROM items_fts WHERE items_fts MATCH '设计'
    │
    ▼
SQLite FTS5: 在 title, ai_summary, ocr_text, pdf_text,
             image_desc, tag_names, ... 中全文检索
    │
    ▼
返回 SearchResult { items: [...], total: 42 }
    │
    ▼ IPC
    │
React: 渲染卡片列表，<mark>设计</mark> 高亮
```

##### 中文分词

FTS5 内置 `unicode61` 分词器对中文按**单字 + 二元组**切分。如需更好的中文分词（词级别），可选：

| 方案 | 效果 | 复杂度 |
|---|---|---|
| `unicode61`（默认） | 单字+二元组，召回率高，精确度一般 | 零 |
| `jieba-rs` 编译为 SQLite 扩展 | 词级切分，「人工智能」不会被切成「人/人工/工智/智能」 | 中 |
| 前端分词 + LIKE 模糊匹配（降级） | 无 FTS5 时兜底 | 低 |

**推荐**：MVP 用 `unicode61`，Phase 3 按需接入 `jieba` 分词。

##### 搜索结果高亮

- SQLite `snippet()` 函数返回带 `<mark>` 标签的上下文片段。
- 前端用 `dangerouslySetInnerHTML` 渲染，`<mark>` 标签已预设黄色高亮样式。
- 搜索结果卡片显示：`...界面<mark>设计</mark>灵感收集...`。



#### 2.6.3 筛选 + 排序（「我要找某个类型的」）
- **类型筛选**：全部 / 网址 / 图片 / 文档 / 笔记 / 文件。
- **标签筛选**：点击标签即筛选，支持多标签 AND/OR 组合。
- **时间范围**：今天 / 本周 / 本月 / 自定义区间。
- **排序**：按时间 / 按标题 / 按类型。
- 筛选条件可组合（如「本月 + 图片 + 标签=设计」）。

#### 2.6.4 文件夹浏览（「我在某个项目里存的」）
- 用户可创建自定义文件夹（如「项目A资料」「旅行灵感」）。
- 支持文件夹嵌套（最多 2 层）。
- 侧栏展示文件夹树，点击即过滤。

#### 2.6.5 从文件系统直接找
- 所有原始文件以 UUID 命名存储在 `{app_data_dir}/files/` 下，**不是给用户直接浏览的**。
- 用户通过应用内「打开文件所在位置」可以跳到文件管理器查看原始文件。
- 未来可选：按用户配置的目录结构组织文件（如 `files/图片/2024-12-01-photo.png`），方便脱离应用也能浏览。

#### 2.6.6 详情视图
- 点击任意条目进入详情：
  - **URL**：标题、AI 摘要、原始链接（点击打开浏览器）、描述、favicon、截图预览、抓取时间。
  - **图片**：大图预览、尺寸、格式、文件大小、AI 内容描述、OCR 文字、主色调。
  - **PDF**：内嵌 PDF 预览（pdf.js）、页数、AI 摘要、提取的文本。
  - **笔记**：完整文本、字数、AI 摘要。
- 详情页操作：打开原链接 / 打开原文件 / 复制内容 / 编辑标签 / 修改标题 / 删除。

### 2.7 数据管理

#### 2.7.1 存储结构

##### 物理路径

Tauri 通过 `app_data_dir()` 解析数据目录，绝不放在应用安装目录或用户文档目录。路径取决于操作系统：

| 平台 | 数据目录 `{app_data_dir}` |
|---|---|
| Windows | `C:\Users\<用户名>\AppData\Roaming\com.archivier.app\` |
| macOS | `/Users/<用户名>/Library/Application Support/com.archivier.app/` |
| Linux | `/home/<用户名>/.local/share/com.archivier.app/` |

##### 目录树 + 文件命名规则

```
{app_data_dir}/
│
├── archive.db                        # SQLite 数据库（一切元数据的唯一真相源）
│
├── files/                            # 原始文件（只写不删，改名不删旧文件）
│   ├── images/
│   │   ├── {uuid}.png                # 图片：保留原始格式扩展名
│   │   ├── {uuid}.jpg
│   │   ├── {uuid}.gif
│   │   └── {uuid}.webp
│   │
│   ├── documents/
│   │   ├── {uuid}.pdf                # PDF：始终以 .pdf 结尾
│   │   └── {uuid}.docx               # Word：始终以 .docx 结尾
│   │
│   ├── archives/
│   │   ├── {uuid}.zip                # ZIP 原档
│   │   └── {uuid}.7z                 # 7z 原档
│   │
│   ├── other/
│   │   └── {uuid}.{ext}              # 通用文件：保留原始扩展名
│   │
│   └── html/                         # （可选 Phase 3）离线网页存档
│       └── {uuid}/
│           ├── index.html
│           └── assets/
│
├── thumbnails/                       # 缩略图缓存（可清空重建）
│   ├── {uuid}_thumb.jpg              # 图片缩略图 320×240
│   └── {uuid}_page1.png              # PDF 首页预览
│
├── favicons/                         # 网站图标缓存
│   └── {domain}.ico                  # 如 github.com.ico
│
├── temp/                             # 临时文件（应用关闭时清空）
│   └── {random}/
│       └── ...                       # ZIP 预览解压的临时文件等
│
└── exports/                          # 用户导出的备份
    └── archivier-backup-2025-01-01.zip
```

##### 哪个类型存在哪个目录

| 输入类型 | 文件落盘路径 | 数据库 `file_path` 字段值 |
|---|---|---|
| 拖入/粘贴图片 | `files/images/{uuid}.png` | 绝对路径 |
| 拖入 PDF | `files/documents/{uuid}.pdf` | 绝对路径 |
| 拖入 Word | `files/documents/{uuid}.docx` | 绝对路径 |
| 拖入 ZIP | `files/archives/{uuid}.zip` | 绝对路径 |
| 拖入 7z | `files/archives/{uuid}.7z` | 绝对路径 |
| 拖入任意文件 | `files/other/{uuid}.{ext}` | 绝对路径 |
| URL（仅标题，无文件） | — | `NULL` |
| URL + 网页截图 | `thumbnails/{uuid}_screenshot.png` | `thumbnail_path` |
| 文字笔记/便签 | — | `NULL` |
| 图片直链（URL 但实为图片） | `files/images/{uuid}.png` | 绝对路径 |

##### 关键设计原则

- **UUID 命名**：原始文件名保留在 `items.title` 里，物理文件名用 UUID。避免重名、避免特殊字符问题。
- **不修改原文件**：文件拷入 `files/` 后绝不修改、不重命名、不移动。后续操作只读。
- **删除策略**：用户删除归档条目 → 数据库软删除（`deleted_at` 字段）→ 原文件保留 30 天后再物理删除（可在设置中调整）。
- **缩略图可重建**：`thumbnails/` 目录删除不影响数据完整性，下次浏览时自动重新生成。
- **临时文件自动清理**：`temp/` 目录每次应用启动时清空。
- **文本内容在 DB 中**：笔记正文、OCR 文本、PDF 提取文本等**存在 SQLite 里**而非文本文件，方便 FTS5 全文搜索。

##### 文件大小限制

| 类型 | 限制 | 超出行为 |
|---|---|---|
| 图片 | 100 MB | 拒绝，提示用户 |
| PDF | 200 MB | 不提取文本，仅存文件 + 基本信息 |
| ZIP/7z | 500 MB | 不预览目录树，仅存文件 |
| 通用文件 | 1 GB | 拒绝 |
| URL 网页存档（截图/HTML） | 50 MB | 只存标题+描述，不做完整存档 |



#### 2.7.2 数据库核心表设计
```
items:
  id, item_type, note_subtype, title, description, ai_summary,
  source_url, file_path, thumbnail_path, favicon_path,
  file_size, width, height, page_count, word_count,
  text_content, ocr_text, pdf_text, image_desc, archive_tree,
  note_color, board_x, board_y, note_size,
  code_lang, todo_json, quote_author, quote_source,
  created_at, updated_at

tags: id, name, color
item_tags: item_id, tag_id
folders: id, name, parent_id
```

#### 2.7.3 备份与导出
- SQLite 数据库 JSON / CSV 导出。
- 可选：打包导出（数据库 + 文件 → ZIP）。

### 2.8 系统集成

#### 2.8.1 系统托盘
- 显示托盘图标，左键点击打开主窗口。
- 右键菜单：快速输入 / 打开主窗口 / 最近归档 / 退出。

#### 2.8.2 全局快捷键
- `Alt+Space`（默认，可自定义）：弹出迷你输入窗口。
- 迷你窗口：简洁输入框 + 粘贴/拖拽区域，输入后即归档并关闭。

#### 2.8.3 开机启动
- 可选：开机自动启动（最小化到托盘）。

### 2.9 文件预览系统

归档内容需要在详情视图中**内嵌预览**，而不是调用外部程序打开。不同格式的预览方案如下：

#### 2.9.1 预览方案总览

| 格式 | 预览方式 | 实现端 | 依赖 |
|---|---|---|---|
| **图片** (PNG/JPG/GIF/WebP/SVG/BMP) | `<img>` 原生渲染 + 缩放/旋转 | 前端 | 无（浏览器内置） |
| **PDF** | 逐页渲染，支持翻页/缩放/搜索 | 前端 | `react-pdf`（pdf.js） |
| **ZIP** | 浏览目录树 + 点击文件预览内容 | 后端 Rust + 前端 | `zip` crate + 前端 Tree 组件 |
| **7z** | 浏览目录树（只读） | 后端 Rust | `sevenz-rust` crate |
| **Word .docx** | 渲染为 HTML 预览（保留格式） | 前端 | `mammoth.js`（.docx → HTML） |
| **纯文本** (.txt/.md/.csv/.json) | 语法高亮代码块 | 前端 | `shiki` 或 `monaco-editor`（可选） |
| **音视频** (.mp3/.mp4/.mov) | `<audio>` / `<video>` 原生播放 | 前端 | 无（浏览器内置） |
| **不支持预览** (.exe/.dmg/.psd 等) | 显示文件元信息 + 「用系统程序打开」按钮 | — | — |

#### 2.9.2 各格式实现细节

##### 图片预览
```
┌────────────────────────────┐
│  [<]  图片预览  [>]  [旋转] │
│                            │
│     ┌──────────────────┐   │
│     │   <img> 大图      │   │
│     │   滚轮缩放         │   │
│     │   拖拽平移         │   │
│     └──────────────────┘   │
│                            │
│  尺寸: 1920×1080  格式: PNG │
│  AI 描述: 一张蓝色主题的...  │
└────────────────────────────┘
```
- **技术**：原生 `<img>` + CSS `object-fit` + `transform: scale()`。
- **缩放**：滚轮事件控制 `scale`，范围 10%~500%。
- **旋转**：90° 步进旋转按钮。
- **细节**：利用 Tauri WebView 的 Chromium 内核，支持 WebP/AVIF 等现代格式。

##### PDF 预览
```
┌────────────────────────────┐
│  [◀ 上一页]  第 3/42 页  [下一页 ▶]  [放大 120%] │
│                            │
│  ┌──────────────────────┐  │
│  │  react-pdf 渲染页     │  │
│  │  Document → Page     │  │
│  │  支持文字选中/搜索     │  │
│  └──────────────────────┘  │
│                            │
│  页数: 42  大小: 2.3 MB    │
└────────────────────────────┘
```
- **技术**：`react-pdf`（pdf.js 的 React 封装）。
- **加载**：Tauri 后端通过 `tauri://localhost` 或自定义协议 `asset://` 提供 PDF 文件流，`react-pdf` 通过 URL 加载。
- **搜索**：pdf.js 内置文本层支持 Ctrl+F。

##### ZIP 预览（作为文件夹浏览）
```
┌────────────────────────────┐
│  📦 archive.zip (3 文件)    │
│                            │
│  ├── 📁 images/            │
│  │   ├── 🖼 photo1.png     │  ← 可点击预览
│  │   └── 🖼 photo2.jpg     │
│  ├── 📄 readme.md          │
│  └── 📄 data.csv           │
│                            │
│  [解压全部] [解压选中]       │
└────────────────────────────┘
```
- **后端 Rust**：用 `zip` crate 读取 ZIP 中央目录，返回文件树 JSON。
  ```rust
  // Tauri command
  fn list_zip_contents(path: &str) -> Result<Vec<ZipEntry>, Error> {
      let file = File::open(path)?;
      let mut archive = ZipArchive::new(file)?;
      // 遍历 entries，返回 name/size/compressed_size/is_dir
  }
  ```
- **前端**：树形组件展示目录结构，点击单个文件时调用另一个 Tauri command 解压该文件到临时目录，然后在预览区渲染（图片用 `<img>`，文本用 `<pre>`）。
- **不解压全部**：默认只浏览不解压，用户手动触发「解压全部」。

##### 7z 预览
- **后端 Rust**：使用 `sevenz-rust` crate 读取文件列表（只读不支持写入）。
  ```rust
  fn list_7z_contents(path: &str) -> Result<Vec<SevenZEntry>, Error>
  ```
- **限制**：7z 的解压比 ZIP 慢很多，且 `sevenz-rust` 成熟度不如 `zip` crate。因此 MVP 阶段：
  - **支持**：浏览 7z 内的文件列表
  - **不支持**：内嵌预览 7z 内的单个文件
  - **提供**：「用系统程序打开」按钮，让用户自行解压

##### Word .docx 预览
- **前端**：使用 `mammoth.js` 将 .docx 转为 HTML。
  ```typescript
  import mammoth from 'mammoth';
  // Tauri 后端读取 .docx 为 ArrayBuffer → 前端
  const result = await mammoth.convertToHtml({ arrayBuffer });
  setHtml(result.value); // 渲染到 <div dangerouslySetInnerHTML>
  ```
- **流程**：Tauri Rust 读取 `.docx` 文件字节 → IPC 传给前端 → `mammoth.js` 转换 → 渲染 HTML。
- **限制**：`mammoth.js` 只支持 .docx（Office 2007+），不支持旧 .doc 格式；复杂排版（表格嵌套、SmartArt）可能丢失样式。
- **旧 .doc**：仅显示「不支持预览，请用 Word 打开」。

#### 2.9.3 新增 Crate / 依赖

| 格式 | 依赖 | 端 |
|---|---|---|
| ZIP | `zip` crate | Rust 后端 |
| 7z | `sevenz-rust` crate | Rust 后端 |
| Word | `mammoth.js` (npm) | 前端 |

#### 2.9.4 统一预览组件架构

```typescript
// 前端根据 item_type 分发到不同预览组件
function PreviewPanel({ item }: { item: ArchiveItem }) {
  switch (item.type) {
    case 'image': return <ImagePreview path={item.file_path} />;
    case 'pdf':   return <PdfPreview path={item.file_path} />;
    case 'archive_zip': return <ZipPreview path={item.file_path} />;
    case 'archive_7z':  return <SevenZPreview path={item.file_path} />;
    case 'docx':  return <DocxPreview path={item.file_path} />;
    case 'text':  return <TextPreview content={item.text_content} />;
    default:      return <UnsupportedPreview item={item} />;
  }
}
```

#### 2.9.5 预览加载策略

- **懒加载**：仅在用户打开详情视图时才加载预览组件和对应依赖。
- **文件缓存**：Tauri 后端将文件读取到内存 ArrayBuffer 后传给前端，前端用 `URL.createObjectURL()` 创建临时 blob URL。
- **大文件限制**：超过 50MB 的文件不自动预览，显示「文件过大，点击下载」。
- **安全隔离**：ZIP 内文件解压到临时目录，关闭详情后清理。

### 2.10 便签墙视图（Corkboard）

除了传统的列表/卡片流浏览，系统提供一个**便签墙**视图——灵感来自实体软木板 + 便利贴，适合快速记录和视觉化浏览短笔记。

#### 2.10.1 便签墙交互

```
┌──────────────────────────────────────────────────┐
│  [便签墙] [时间线] [列表]          [+] 新建便签    │
│                                                   │
│  ┌──────────┐  ┌──────────┐  ┌──────────────┐    │
│  │ 📝 设计灵感│  │ 💻 Rust   │  │ ✅ 待办清单   │    │
│  │ 蓝色主题   │  │ match 语  │  │ ☑ 更新文档   │    │
│  │ #设计     │  │ 法速查    │  │ ☐ 修复 bug   │    │
│  │           │  │ #Rust    │  │ ☐ 检查邮件    │    │
│  │    🟡     │  │    ⬜    │  │    🟢         │    │
│  └──────────┘  └──────────┘  └──────────────┘    │
│                                                   │
│  ┌──────────┐  ┌──────────────────────────┐       │
│  │ 💬 摘抄   │  │ 📄 Markdown 笔记          │       │
│  │ 「Stay    │  │ # 学习路线                │       │
│  │ hungry,   │  │ - Rust 基础              │       │
│  │ stay      │  │ - React 源码             │       │
│  │ foolish」 │  │    📘                    │       │
│  │ — Steve   │  └──────────────────────────┘       │
│  │    🟣     │                                     │
│  └──────────┘                                     │
│                                                   │
│  [按时间▼] [按颜色▼] [筛选标签...]                  │
└──────────────────────────────────────────────────┘
```

#### 2.10.2 便签墙特性

| 特性 | 说明 |
|---|---|
| **自由排列** | 便签可拖拽定位，位置自动保存（x, y 坐标） |
| **5 种颜色** | 黄🟡 / 粉🟣 / 蓝🔵 / 绿🟢 / 白⬜，一键切换 |
| **尺寸自适应** | 内容长度决定便签高度，宽度固定（小/中/大 3 档） |
| **双击编辑** | 双击便签进入编辑模式，失焦自动保存 |
| **快速新建** | 点击 `+` 或快捷键 `Ctrl+N` 弹出迷你便签 → 输入 → 回车归档 |
| **筛选排序** | 按时间 / 颜色 / 子类型筛选；按创建时间 / 最后修改排序 |
| **便签视图切换** | 支持「软木板自由排列」和「网格对齐排列」两种模式 |

#### 2.10.3 与其他视图的关系

- 便签墙**不是独立的存储**，而是 `note.sticky` + `note.todo` + `note.quote` 子类型的**可视化浏览方式**。
- 同一条便签可以在「便签墙」和「时间线列表」中同时出现。
- 在便签墙中删除便签 = 从数据库中删除这条笔记。
- 便签墙中的卡片可以拖到侧栏文件夹进行归类。

#### 2.10.4 数据模型扩展

```sql
-- items 表新增便签墙专属字段
note_color   TEXT DEFAULT '#FFD700',   -- 便签背景色
board_x      REAL,                     -- 便签墙 X 坐标 (0.0~1.0 归一化)
board_y      REAL,                     -- 便签墙 Y 坐标
note_size    TEXT DEFAULT 'medium',    -- 'small' | 'medium' | 'large'
```

#### 2.10.5 新增 Processor

| Processor ID | 处理类型 | `can_handle` | `process` |
|---|---|---|---|
| `note.sticky` | 便签 | 短文本（≤200 字符），用户明确选便签模式 | AI 生成标题 + 分配颜色 |
| `note.todo` | 待办清单 | 包含 `- [ ]` 或 `TODO:` 模式，或 AI 判断 | 解析为 checklist JSON |
| `note.code` | 代码片段 | AI 检测到连续代码语法 | shiki 检测语言 + 高亮 |
| `note.quote` | 摘抄 | 包含 `「」` 或 `"` 引用标记，或用户标记 | 提取引用正文 + 作者 |
| `note.markdown` | Markdown | 包含 `#` / `-` / `*` / `` ` `` 等 md 语法 | 前端渲染 + 存储原文 |
| `note.plain` | 纯文本 | 默认兜底 | 同现有 note 逻辑 |

---

## 3. 非功能需求

### 3.1 性能
- 应用启动时间 < 2 秒。
- 10000 条记录时列表滚动流畅（虚拟列表）。
- 图片缩略图生成不阻塞 UI。

### 3.2 安全
- 所有数据存储在本地，不上传任何内容到互联网（URL 抓取标题/图标除外）。
- URL 抓取仅获取 HTML 元数据，不执行 JavaScript。
- 敏感文件（如 PDF）内容不离开本地。

### 3.3 跨平台
- 支持 Windows 10+、macOS 12+、Linux（主要发行版）。
- 快捷键适配各平台（macOS 的 Cmd 对应 Windows/Linux 的 Ctrl）。

### 3.4 可扩展性
- 插件化内容处理器：新增类型只需注册处理器。
- 后端 Rust 模块化，前端 React 组件化。

---

## 4. 用户界面草图

### 4.1 主窗口布局
```
┌──────────────────────────────────────────┐
│  [搜索框........................]  [设置] │
├───────────┬──────────────────────────────┤
│  分类侧栏  │  内容区域（卡片流）            │
│           │                              │
│  · 全部   │  ┌────┐ ┌────┐ ┌────┐       │
│  · 网址   │  │URL │ │图片│ │笔记│        │
│  · 图片   │  └────┘ └────┘ └────┘       │
│  · 文档   │  ┌────┐ ┌────┐              │
│  · 笔记   │  │PDF │ │URL │               │
│  · 标签   │  └────┘ └────┘              │
│           │                              │
├───────────┴──────────────────────────────┤
│  [+ 快速输入]  已归档 128 条             │
└──────────────────────────────────────────┘
```

### 4.2 迷你输入窗
```
┌─────────────────────┐
│  📥 粘贴/拖拽到此处   │
│  或输入网址/文字...   │
│                     │
│  [标签: 可选]        │
│  [📎 选择文件]       │
│         [归档 →]    │
└─────────────────────┘
```

---

## 5. 开发阶段规划

### Phase 1：核心 MVP
- [x] Tauri + React 项目脚手架。
- [ ] 统一输入框：粘贴文字/URL、拖拽文件。
- [ ] 规则引擎粗分类（MIME / 正则 / 扩展名）。
- [ ] URL 标题抓取（Rust 后端）。
- [ ] SQLite 存储 + 文件系统存储。
- [ ] 列表展示（时间线）。
- [ ] 基础搜索。

### Phase 2：AI 集成
- [ ] AI 层架构：Ollama 本地模型接入 + API 配置。
- [ ] AI 类型细分类（替代纯规则判断歧义场景）。
- [ ] AI 标题/摘要生成。
- [ ] AI 标签自动建议。
- [ ] 离线降级策略。

### Phase 3：工具链完善
- [ ] 图片缩略图 + 主色调。
- [ ] 图片 OCR（Tesseract 或视觉模型）。
- [ ] PDF 文本提取 + 页数统计。
- [ ] 网页截图缩略图（headless）。
- [ ] PDF 预览。

### Phase 4：体验增强
- [ ] 标签管理（编辑/合并/删除）。
- [ ] 系统托盘 + 全局快捷键。
- [ ] 迷你输入窗口。
- [ ] AI 去重提示。

### Phase 5：高级功能
- [ ] 自定义文件夹。
- [ ] 数据导出/备份。
- [ ] 浏览器扩展（一键发送到 Archivier）。
- [ ] 插件系统。

---

## 6. 验收标准

| 场景 | 预期结果 |
|---|---|
| 粘贴一个 URL 并回车 | AI 辅助抓取标题+摘要+标签，存入「网址」分类，列表中出现新卡片 |
| 从桌面拖入一张 PNG 图片 | 生成缩略图，AI 视觉模型生成内容描述，存入「图片」分类 |
| 从文件管理器拖入一个 PDF | 提取页数+文本，AI 生成摘要+标签，存入「文档」分类 |
| 输入一段文字并回车 | AI 生成标题+摘要+标签，存入「笔记」分类 |
| 粘贴一个图片直链 URL | AI 识别为图片而非网址，自动下载并归入「图片」 |
| 按 `Alt+Space` | 弹出迷你输入窗，输入后消失，内容已归档 |
| 搜索「设计」 | 标题/描述/标签/AI摘要/OCR 中包含「设计」的条目全部列出 |
| AI 不可用（离线） | 自动降级为规则判断+基础元数据，归档流程不受影响 |

---

> 本文档为初始版本，将在开发过程中持续迭代更新。
