import { useEffect } from 'react';
import { X } from 'lucide-react';
import { KeyCap } from '../ui/KeyCap';

const SHORTCUTS = [
  { keys: ['⌘ / Ctrl', 'K'], label: 'Open Command Palette (jump or search cases)' },
  { keys: ['/'], label: 'Focus search input inside The Archive' },
  { keys: ['?'], label: 'Toggle this Field Manual shortcut sheet' },
  { keys: ['Esc'], label: 'Close open palette, modal, or popover' },
];

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/40 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
    >
      <div
        className="w-full max-w-md rounded-sm border border-rule-strong bg-paper-elevated shadow-folio overflow-hidden animate-dossier-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-rule px-5 py-3.5">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-signal font-semibold">
              Field Manual
            </p>
            <h2 className="font-serif text-lg font-semibold text-ink">Desk Key Bindings</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-ink-faint hover:text-ink p-1 rounded-xs cursor-pointer"
            aria-label="Close shortcuts"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="divide-y divide-rule px-5 py-2">
          {SHORTCUTS.map((item) => (
            <div key={item.label} className="flex items-center justify-between gap-4 py-3">
              <span className="text-xs text-ink-muted">{item.label}</span>
              <div className="flex items-center gap-1 shrink-0">
                {item.keys.map((k) => (
                  <KeyCap key={k}>{k}</KeyCap>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-rule bg-paper-sunken/50 px-5 py-2.5 font-mono text-[10px] text-ink-faint">
          Tip: No email ever leaves the desk without an explicit APPROVED stamp.
        </div>
      </div>
    </div>
  );
}
