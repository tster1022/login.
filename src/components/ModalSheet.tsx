import { useEffect, type ReactNode } from 'react';

interface ModalSheetProps {
  isOpen: boolean;
  onClose: () => void;
  titleId?: string;
  children: ReactNode;
}

export function ModalSheet({ isOpen, onClose, titleId, children }: ModalSheetProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 bg-black/75 backdrop-blur-md z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-obsidian-850/95 backdrop-blur-2xl border-t sm:border border-white/10 w-full max-w-md rounded-t-[28px] sm:rounded-[28px] p-5 pb-7 sm:pb-6 shadow-[0_-10px_40px_rgba(0,0,0,0.7)] animate-sheet-up max-h-[88vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 bg-white/15 rounded-full mx-auto mb-4 sm:hidden" />
        {children}
      </div>
    </div>
  );
}
