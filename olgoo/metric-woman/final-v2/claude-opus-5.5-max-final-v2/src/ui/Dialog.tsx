import { type ReactNode, useEffect, useId, useRef } from "react";
import { Icon } from "./Icon";

export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === ref.current && onClose()}
      className={`scroll-thin max-h-[calc(100dvh-24px)] w-[calc(100vw-24px)] overflow-y-auto rounded-lg bg-paper p-0 text-ink ${wide ? "max-w-2xl" : "max-w-md"}`}
    >
      <div className="p-5 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id={id} className="pt-1.5 text-xl font-bold">{title}</h2>
          <button type="button" className="icon-btn -me-2" onClick={onClose} aria-label="بستن">
            <Icon name="x" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Confirm({ title, body, action, onConfirm, onClose }: { title: string; body: ReactNode; action: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="text-ink-2">{body}</div>
      <div className="mt-6 flex flex-wrap gap-2">
        <button type="button" className="btn btn-bad" onClick={onConfirm}>{action}</button>
        <button type="button" className="btn btn-line" onClick={onClose} autoFocus>انصراف</button>
      </div>
    </Dialog>
  );
}
