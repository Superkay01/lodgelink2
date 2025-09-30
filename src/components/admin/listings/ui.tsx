
'use client';

import React, { useState } from 'react';

export function Badge({
  color,
  children,
}: {
  color: 'green' | 'blue' | 'gray' | 'red' | 'amber';
  children: React.ReactNode;
}) {
  const map = {
    green: 'bg-emerald-100 text-emerald-700',
    blue: 'bg-[var(--color-light-blue)] text-[var(--color-royal-blue)]',
    gray: 'bg-gray-100 text-gray-600',
    red: 'bg-red-100 text-red-700',
    amber: 'bg-amber-100 text-amber-700',
  };
  return <span className={`rounded-full px-2 py-0.5 text-xs ${map[color]}`}>{children}</span>;
}

export function PillButton({
  variant,
  children,
  onClick,
  disabled,
  type = 'button',
}: {
  variant: 'primary' | 'danger' | 'outline' | 'success';
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: 'button' | 'submit';
}) {
  const base =
    'inline-flex items-center justify-center rounded-full px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-60';
  const map = {
    primary:
      'bg-[var(--color-periwinkle)] text-white border border-[var(--color-periwinkle)] hover:opacity-90 focus:ring-[var(--color-periwinkle)]',
    danger: 'bg-red-600 text-white border border-red-600 hover:bg-red-700 focus:ring-red-400',
    outline:
      'bg-white text-[var(--color-royal-blue)] border border-[var(--color-hover-blue)] hover:bg-[var(--color-light-blue)] focus:ring-[var(--color-hover-blue)]',
    success:
      'bg-emerald-600 text-white border border-emerald-600 hover:bg-emerald-700 focus:ring-emerald-400',
  };
  return (
    <button type={type} className={`${base} ${map[variant]}`} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: string | React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative z-[101] w-[min(560px,92vw)] rounded-2xl border border-[var(--color-hover-blue)] bg-white p-5 shadow-xl">
        <h3 className="text-lg font-semibold text-[var(--color-dark-gray)]">{title}</h3>
        <div className="mt-2 text-sm text-[var(--color-dark-gray)]">{message}</div>
        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            className="rounded-full border border-[var(--color-hover-blue)] px-4 py-1.5 text-sm text-[var(--color-royal-blue)] hover:bg-[var(--color-light-blue)]"
            onClick={onClose}
            type="button"
          >
            {cancelText}
          </button>
          <button
            className="rounded-full bg-[var(--color-periwinkle)] px-4 py-1.5 text-sm text-white hover:opacity-95"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            type="button"
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}

export type Toast = { id: string; kind: 'success' | 'error' | 'info'; msg: string };

export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  function push(t: Omit<Toast, 'id'>) {
    const id = Math.random().toString(36).slice(2);
    setToasts((p) => [...p, { id, ...t }]);
    setTimeout(() => setToasts((p) => p.filter((x) => x.id !== id)), 3000);
  }
  function remove(id: string) {
    setToasts((p) => p.filter((x) => x.id !== id));
  }
  return { toasts, push, remove };
}

export function ToastViewport({ toasts, remove }: { toasts: Toast[]; remove: (id: string) => void }) {
  const color: Record<Toast['kind'], string> = {
    success: 'bg-emerald-600',
    error: 'bg-red-600',
    info: 'bg-[var(--color-periwinkle)]',
  };
  return (
    <div className="pointer-events-none fixed right-4 top-4 z-[110] flex w-[min(92vw,380px)] flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto rounded-xl px-4 py-2 text-sm text-white shadow-lg ${color[t.kind]}`}
        >
          <div className="flex items-start justify-between gap-3">
            <span>{t.msg}</span>
            <button className="opacity-80 hover:opacity-100" onClick={() => remove(t.id)}>
              ✕
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
