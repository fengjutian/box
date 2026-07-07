import type { ArchiveItem } from '../types';

interface TimelineProps {
  items: ArchiveItem[];
}

const TYPE_ICONS: Record<string, string> = {
  url: '🔗',
  image: '🖼️',
  pdf: '📄',
  note: '📝',
  video: '🎬',
  audio: '🎵',
  docx: '📃',
  xlsx: '📊',
  pptx: '📽️',
  zip: '📦',
  '7z': '📦',
  file: '📎',
};

export function Timeline({ items }: TimelineProps) {
  return (
    <div className="max-w-2xl mx-auto p-4 space-y-2">
      {items.map((item) => (
        <Card key={item.id} item={item} />
      ))}
    </div>
  );
}

function Card({ item }: { item: ArchiveItem }) {
  const icon = TYPE_ICONS[item.item_type] ?? '📎';
  const time = new Date(item.created_at).toLocaleString('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="flex items-start gap-3 p-3 rounded-lg border border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-900 transition-colors cursor-pointer">
      <div className="text-xl mt-0.5">{icon}</div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-medium text-sm truncate">
            {item.title || '(无标题)'}
          </span>
        </div>
        {item.ai_summary && (
          <p className="text-xs text-gray-400 mt-0.5 line-clamp-2">
            {item.ai_summary}
          </p>
        )}
        {item.tags.length > 0 && (
          <div className="flex gap-1 mt-1.5">
            {item.tags.map((tag) => (
              <span
                key={tag.id}
                className="text-xs px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-500"
              >
                {tag.name}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="text-xs text-gray-300 dark:text-gray-600 whitespace-nowrap">
        {time}
      </div>
    </div>
  );
}
