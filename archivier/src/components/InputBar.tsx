import { useState, useRef, type DragEvent } from 'react';
import { invoke } from '@tauri-apps/api/core';
import type { ArchiveItem } from '../types';
import { useAppStore } from '../lib/store';

interface InputBarProps {
  onArchived: (item: ArchiveItem) => void;
}

export function InputBar({ onArchived }: InputBarProps) {
  const [value, setValue] = useState('');
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const addToast = useAppStore((s) => s.addToast);

  const handleSubmit = async () => {
    const text = value.trim();
    if (!text) return;

    setLoading(true);
    try {
      const item = await invoke<ArchiveItem>('archive_text', {
        input: { content: text, tags: null },
      });
      onArchived(item);
      setValue('');
      addToast({ level: 'success', message: `已归档：${item.title}` });
    } catch (err) {
      addToast({ level: 'error', message: `归档失败：${err}` });
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    addToast({ level: 'info', message: '文件拖拽功能即将支持' });
  };

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
  };

  return (
    <div
      className="border-b border-gray-200 dark:border-gray-800 p-3"
      onDrop={handleDrop}
      onDragOver={handleDragOver}
    >
      <div className="flex items-center gap-2 bg-gray-50 dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-2 focus-within:border-blue-400 transition-colors">
        <span className="text-gray-400 text-sm">📥</span>
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="粘贴链接、拖拽文件、或直接输入文字... (Enter 归档)"
          className="flex-1 bg-transparent outline-none text-sm placeholder:text-gray-400"
          disabled={loading}
          autoFocus
        />
        {loading && (
          <span className="text-blue-500 text-sm animate-pulse">处理中...</span>
        )}
        <button
          onClick={handleSubmit}
          disabled={!value.trim() || loading}
          className="bg-blue-500 hover:bg-blue-600 disabled:bg-gray-300 dark:disabled:bg-gray-700 text-white text-sm px-3 py-1 rounded-md transition-colors"
        >
          归档
        </button>
      </div>
    </div>
  );
}
