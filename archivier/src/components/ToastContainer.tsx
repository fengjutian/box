import { useAppStore } from '../lib/store';

const LEVEL_STYLES: Record<string, string> = {
  success: 'bg-green-500',
  info: 'bg-blue-500',
  warning: 'bg-yellow-500',
  error: 'bg-red-500',
};

export function ToastContainer() {
  const toasts = useAppStore((s) => s.toasts);
  const removeToast = useAppStore((s) => s.removeToast);
  // Action handlers are resolved here based on actionToken
  const handleAction = (_token: string) => {
    // TODO: implement undo/restore logic using the token
    // e.g. if token === 'undo-{id}', call restoreItem
  };

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`${LEVEL_STYLES[toast.level] ?? 'bg-gray-500'} text-white px-4 py-2.5 rounded-lg shadow-lg text-sm flex items-center gap-2`}
        >
          <span className="flex-1">{toast.message}</span>
          {toast.actionLabel && toast.actionToken && (
            <button
              onClick={() => handleAction(toast.actionToken!)}
              className="underline font-medium whitespace-nowrap"
            >
              {toast.actionLabel}
            </button>
          )}
          <button
            onClick={() => removeToast(toast.id)}
            className="opacity-70 hover:opacity-100 ml-1"
            aria-label="关闭"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
