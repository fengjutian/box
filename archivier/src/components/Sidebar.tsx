import { useAppStore } from '../lib/store';

const FILTERS = [
  { type: null, label: '全部', icon: '📋' },
  { type: 'url', label: '网址', icon: '🔗' },
  { type: 'image', label: '图片', icon: '🖼️' },
  { type: 'pdf', label: 'PDF', icon: '📄' },
  { type: 'docx', label: 'Word', icon: '📃' },
  { type: 'xlsx', label: 'Excel', icon: '📊' },
  { type: 'pptx', label: 'PPT', icon: '📽️' },
  { type: 'video', label: '视频', icon: '🎬' },
  { type: 'audio', label: '音频', icon: '🎵' },
  { type: 'note', label: '笔记', icon: '📝' },
  { type: 'zip', label: 'ZIP', icon: '📦' },
  { type: '7z', label: '7z', icon: '📦' },
  { type: 'file', label: '其他', icon: '📎' },
] as const;

export function Sidebar() {
  const filterType = useAppStore((s) => s.filterType);
  const setFilterType = useAppStore((s) => s.setFilterType);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);

  return (
    <div className="h-full flex flex-col p-3">
      <div className="flex items-center justify-between mb-4 px-1">
        <span className="font-semibold text-sm">Archivier</span>
        <button
          onClick={toggleSidebar}
          className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 text-xs p-1"
          aria-label="折叠侧栏"
        >
          ◀
        </button>
      </div>

      <div className="text-xs text-gray-400 mb-2 px-1">分类</div>
      <nav className="space-y-0.5 flex-1 overflow-auto">
        {FILTERS.map((f) => (
          <button
            key={f.type ?? 'all'}
            onClick={() => setFilterType(f.type)}
            className={`w-full text-left px-2 py-1.5 rounded-md text-sm flex items-center gap-2 transition-colors ${
              filterType === f.type
                ? 'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                : 'hover:bg-gray-100 dark:hover:bg-gray-800'
            }`}
          >
            <span className="text-base">{f.icon}</span>
            <span>{f.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
