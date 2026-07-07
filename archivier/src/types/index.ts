// 归档条目的核心类型定义

export type ItemType =
  | 'url'
  | 'image'
  | 'pdf'
  | 'note'
  | 'video'
  | 'audio'
  | 'docx'
  | 'xlsx'
  | 'pptx'
  | 'zip'
  | '7z'
  | 'file';

export type NoteSubtype = 'sticky' | 'markdown' | 'code' | 'todo' | 'quote' | 'plain';

export interface ArchiveItem {
  id: string;
  item_type: ItemType;
  note_subtype?: NoteSubtype;
  title: string;
  description?: string;
  ai_summary?: string;
  source_url?: string;
  file_path?: string;
  thumbnail_path?: string;
  favicon_path?: string;
  file_size?: number;
  // 图片
  width?: number;
  height?: number;
  // PDF
  page_count?: number;
  // 笔记
  word_count?: number;
  text_content?: string;
  // 便签
  note_color?: string;
  board_x?: number;
  board_y?: number;
  note_size?: 'small' | 'medium' | 'large';
  // 代码
  code_lang?: string;
  // 待办
  todo_json?: string;
  // 引用
  quote_author?: string;
  quote_source?: string;
  // 视频/音频
  duration?: string;
  resolution?: string;
  video_codec?: string;
  audio_codec?: string;
  // Excel
  sheet_count?: number;
  row_count?: number;
  col_count?: number;
  // 通用
  tags: Tag[];
  created_at: string;
  updated_at: string;
  deleted_at?: string;
}

export interface Tag {
  id: string;
  name: string;
  color?: string;
}

export interface SearchResult {
  items: ArchiveItem[];
  total: number;
}

export type ToastLevel = 'success' | 'info' | 'warning' | 'error';

export interface Toast {
  id: string;
  level: ToastLevel;
  message: string;
  /** Label for the action button */
  actionLabel?: string;
  /** Token to identify the action (e.g. 'undo-{id}') — resolved in the component */
  actionToken?: string;
}
