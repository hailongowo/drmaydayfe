import { createContext, type ReactNode, useCallback, useContext, useState } from 'react';

type ToastItem = { id: number; text: string; tone: 'default' | 'ok' | 'err'; exiting?: boolean };

type ToastContextValue = {
  pushToast: (text: string, tone?: 'default' | 'ok' | 'err') => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const pushToast = useCallback((text: string, tone: 'default' | 'ok' | 'err' = 'default') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setItems(prev => [...prev, { id, text, tone }]);
    window.setTimeout(() => {
      setItems(prev => prev.map(item => (item.id === id ? { ...item, exiting: true } : item)));
    }, 3200);
    window.setTimeout(() => {
      setItems(prev => prev.filter(item => item.id !== id));
    }, 3420);
  }, []);

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map(t => (
          <div key={t.id} className={`toast ${t.tone === 'default' ? '' : t.tone} ${t.exiting ? 'exiting' : ''}`}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
