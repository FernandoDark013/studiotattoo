import { ReactNode, useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Info,
  X,
  XCircle,
} from 'lucide-react';
import { ToastMessage } from '../types/studio';

export const inputCls =
  'w-full rounded-lg border border-line bg-[#09090C] px-3.5 py-2.5 text-sm text-zinc-100 placeholder-zinc-500 transition-colors hover:border-line-strong focus:border-brass focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 read-only:bg-surface-raised read-only:text-zinc-400';

export const labelCls = 'mb-1.5 block text-xs font-medium text-zinc-400';

export const btnPrimaryCls =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-brass px-4 py-2 text-sm font-semibold text-[#0B0A08] transition-colors hover:bg-brass-hover disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0';

export const btnSecondaryCls =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-line-strong bg-surface-raised px-4 py-2 text-sm font-medium text-zinc-200 transition-colors hover:border-brass/50 hover:text-white disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0';

export const btnDangerCls =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-red-900/70 bg-red-950/40 px-4 py-2 text-sm font-medium text-red-300 transition-colors hover:border-red-700 hover:bg-red-950/70 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0';

export const iconBtnCls =
  'inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-surface-raised hover:text-brass';

export function StudioMark({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M12 2.5L21.5 12L12 21.5L2.5 12L12 2.5Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path d="M12 6.5V17.5" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="12" cy="12" r="2.1" fill="currentColor" />
    </svg>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidth = 'max-w-xl',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`flex max-h-[90vh] w-full ${maxWidth} flex-col rounded-xl border border-line-strong bg-surface`}
      >
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="font-display text-lg font-bold tracking-tight text-white">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title = 'Confirmar ação',
  message,
  confirmLabel = 'Confirmar',
  destructive = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title?: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} title={title} onClose={onCancel} maxWidth="max-w-md">
      <p className="text-sm leading-relaxed text-zinc-300">{message}</p>
      <div className="mt-6 flex items-center justify-end gap-3">
        <button type="button" onClick={onCancel} className={btnSecondaryCls}>
          Cancelar
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={destructive ? btnDangerCls : btnPrimaryCls}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function ToastContainer({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: number) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed right-4 top-4 z-[60] flex w-full max-w-sm flex-col gap-2"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const meta = {
          success: {
            border: 'border-emerald-800/80 bg-[#0D1611] text-emerald-200',
            Icon: CheckCircle2,
          },
          error: {
            border: 'border-red-900/80 bg-[#180E0E] text-red-200',
            Icon: XCircle,
          },
          warning: {
            border: 'border-amber-800/80 bg-[#17130B] text-amber-200',
            Icon: AlertTriangle,
          },
          info: {
            border: 'border-line-strong bg-surface-raised text-zinc-200',
            Icon: Info,
          },
        }[toast.type];
        const Icon = meta.Icon;
        return (
          <div
            key={toast.id}
            className={`flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm ${meta.border}`}
          >
            <Icon className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="flex-1 break-words leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dispensar aviso"
              className="text-current opacity-60 transition-opacity hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  onChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (nextPage: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (totalPages <= 1) return null;

  const start = Math.max(1, page - 2);
  const end = Math.min(totalPages, start + 4);
  const pages: number[] = [];
  for (let i = start; i <= end; i += 1) pages.push(i);

  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
      <p className="font-mono text-xs text-zinc-500 tabular-nums">
        Página {page} de {totalPages} · {total} registros
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className="inline-flex h-8 items-center gap-1 rounded-md border border-line bg-surface px-2.5 text-xs text-zinc-300 transition-colors hover:border-line-strong hover:text-white disabled:opacity-35"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Anterior
        </button>
        {pages.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onChange(p)}
            className={`inline-flex h-8 min-w-8 items-center justify-center rounded-md border px-2.5 font-mono text-xs tabular-nums transition-colors ${
              p === page
                ? 'border-brass bg-brass font-semibold text-[#0B0A08]'
                : 'border-line bg-surface text-zinc-400 hover:border-line-strong hover:text-white'
            }`}
          >
            {p}
          </button>
        ))}
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
          className="inline-flex h-8 items-center gap-1 rounded-md border border-line bg-surface px-2.5 text-xs text-zinc-300 transition-colors hover:border-line-strong hover:text-white disabled:opacity-35"
        >
          Próximo
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function TableSkeleton({ cols, rows = 5 }: { cols: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <tr key={rowIdx} className="border-b border-line/70">
          {Array.from({ length: cols }).map((__, colIdx) => (
            <td key={colIdx} className="px-4 py-3">
              <div className="h-3.5 w-full max-w-[120px] animate-pulse rounded bg-zinc-800/80" />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <p className="text-sm font-medium text-zinc-200">{title}</p>
      <p className="mt-1 max-w-sm text-xs text-zinc-500">{description}</p>
      {actionLabel && onAction && (
        <button type="button" onClick={onAction} className={`${btnPrimaryCls} mt-4`}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className={labelCls}>
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs text-zinc-500">{hint}</p>}
    </div>
  );
}

export function ViewLoadingFallback() {
  return (
    <div className="space-y-6" aria-label="Carregando módulo">
      <div className="h-24 w-full animate-pulse rounded-xl border border-line bg-surface" />
      <div className="h-72 w-full animate-pulse rounded-xl border border-line bg-surface" />
    </div>
  );
}

