import { useState, useEffect, useCallback } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useAppStore } from './lib/store';
import { Sidebar } from './components/Sidebar';
import { Timeline } from './components/Timeline';
import { InputBar } from './components/InputBar';
import { ToastContainer } from './components/ToastContainer';
import type { ArchiveItem } from './types';

export default function App() {
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const filterType = useAppStore((s) => s.filterType);
  const [items, setItems] = useState<ArchiveItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadItems = useCallback(async () => {
    try {
      const result = await invoke<ArchiveItem[]>('list_items', {
        itemType: filterType ?? null,
        offset: 0,
        limit: 200,
      });
      setItems(result);
    } catch (err) {
      console.error('加载列表失败:', err);
    } finally {
      setLoading(false);
    }
  }, [filterType]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const handleArchived = (item: ArchiveItem) => {
    setItems((prev) => [item, ...prev]);
  };

  return (
    <div className="flex h-screen bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100">
      {/* 侧栏 */}
      <div
        className={`transition-all duration-200 ${
          sidebarCollapsed ? 'w-0 overflow-hidden' : 'w-56'
        } border-r border-gray-200 dark:border-gray-800 flex-shrink-0`}
      >
        <Sidebar />
      </div>

      {/* 主区域 */}
      <div className="flex-1 flex flex-col min-w-0">
        <InputBar onArchived={handleArchived} />

        <div className="flex-1 overflow-auto">
          {loading ? (
            <div className="flex items-center justify-center h-full text-gray-400">
              加载中...
            </div>
          ) : items.length === 0 ? (
            <EmptyState />
          ) : (
            <Timeline items={items} />
          )}
        </div>

        <div className="h-8 border-t border-gray-200 dark:border-gray-800 flex items-center px-3 text-xs text-gray-400">
          已归档 {items.length} 条
        </div>
      </div>

      <ToastContainer />
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center h-full text-gray-400 space-y-4">
      <div className="text-6xl">📥</div>
      <p className="text-lg">还没有任何归档</p>
      <div className="flex gap-3 text-sm">
        <span className="bg-gray-100 dark:bg-gray-800 px-3 py-1 rounded-md">
          Ctrl+V 粘贴链接
        </span>
        <span className="bg-gray-100 dark:bg-gray-800 px-3 py-1 rounded-md">
          拖拽文件到这里
        </span>
        <span className="bg-gray-100 dark:bg-gray-800 px-3 py-1 rounded-md">
          ✏️ 直接输入文字
        </span>
      </div>
    </div>
  );
}
