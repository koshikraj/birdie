import { useLayoutEffect, useRef, type ReactNode } from 'react';

/**
 * Something open over the page: a sheet on the right, or a box near the top.
 * The browser's own dialog keeps focus inside and gives it back on close.
 * Escape and a click outside close it.
 */
export function Dialog({ label, kind, onClose, children }: { label: string; kind: 'sheet' | 'box'; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  // Before the content's own effects, so what they focus keeps it.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!el.open) el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={'dialog dialog-' + kind}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        // The backdrop belongs to the dialog element itself; everything else is inside it.
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="dialog-body">{children}</div>
    </dialog>
  );
}

/** A sheet's title, and the button that closes it. */
export function SheetHead({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="sheet-head">
      <h2 className="title">{title}</h2>
      <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
        <svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20">
          <path d="M5 5l10 10M15 5L5 15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
