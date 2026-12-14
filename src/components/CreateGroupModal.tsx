import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Sparkles, X } from 'lucide-react';
import { MAX_GROUPS } from '../data/seed';
import type { Student } from '../types';
import { ModalSheet } from './ModalSheet';

interface CreateGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  section: string;
  isRegistrationOpen: boolean;
  isBusy?: boolean;
  nextGroupName: string | null;
  student: Student;
  onCreateGroup: (uniId: string, phone: string) => void;
  onSwitchToJoin: () => void;
}

export function CreateGroupModal({
  isOpen,
  onClose,
  section,
  isRegistrationOpen,
  isBusy = false,
  nextGroupName,
  student,
  onCreateGroup,
  onSwitchToJoin,
}: CreateGroupModalProps) {
  const [uniId, setUniId] = useState(student.uniId || '');
  const [phone, setPhone] = useState(student.phone || '');

  useEffect(() => {
    if (isOpen) {
      setUniId(student.uniId || '');
      setPhone(student.phone || '');
    }
  }, [isOpen, student.uniId, student.phone]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onCreateGroup(uniId, phone);
  };

  return (
    <ModalSheet isOpen={isOpen} onClose={onClose} titleId="create-modal-title">
      {!nextGroupName ? (
        <div className="text-center py-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-300 flex items-center justify-center mx-auto mb-3 border border-rose-500/30">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 id="create-modal-title" className="text-base font-extrabold text-white mb-1">
            اكتمل الحد الأقصى للمجموعات
          </h2>
          <p className="text-xs text-slate-300 mb-5">
            تم إنشاء جميع المجموعات المسموحة ({MAX_GROUPS} مجموعات). يرجى الانضمام لإحدى المجموعات المتاحة.
          </p>
          <button
            type="button"
            onClick={() => {
              onClose();
              onSwitchToJoin();
            }}
            className="w-full min-h-[48px] rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-colors"
          >
            عرض المجموعات المتاحة
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between pb-3.5 border-b border-white/[0.08] mb-4">
            <div>
              <h2 id="create-modal-title" className="text-base font-extrabold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-400" />
                <span>إنشاء مجموعة جديدة</span>
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                سيتم تعيينك كقائد (Admin) للمجموعة تلقائياً
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق نافذة إنشاء المجموعة"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-400/30 flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-indigo-200 block">رمز المجموعة المخصص لك</span>
                <span className="text-xs text-slate-300">تسلسل تلقائي لـ {section}</span>
              </div>
              <span className="px-4 py-2 rounded-xl bg-indigo-500/25 border border-indigo-400/40 text-white font-extrabold text-lg tracking-wider tabular-nums">
                {nextGroupName}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="sheetUniId" className="block text-xs font-semibold text-slate-300 mb-1.5">
                  الرقم الجامعي (اختياري)
                </label>
                <input
                  id="sheetUniId"
                  type="text"
                  dir="ltr"
                  value={uniId}
                  onChange={(e) => setUniId(e.target.value)}
                  placeholder="CE-2026-014"
                  className="w-full min-h-[48px] bg-obsidian-900/95 border border-white/10 rounded-xl px-3 text-xs text-white focus:outline-none focus:border-indigo-400 text-left"
                />
              </div>
              <div>
                <label htmlFor="sheetPhone" className="block text-xs font-semibold text-slate-300 mb-1.5">
                  رقم الهاتف / تيليجرام
                </label>
                <input
                  id="sheetPhone"
                  type="tel"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="077XXXXXXXX"
                  className="w-full min-h-[48px] bg-obsidian-900/95 border border-white/10 rounded-xl px-3 text-xs text-white focus:outline-none focus:border-indigo-400 text-left"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!isRegistrationOpen || isBusy}
              className="w-full min-h-[52px] rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-extrabold text-sm py-3.5 transition-colors flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isRegistrationOpen ? `تأكيد وإنشاء المجموعة (${nextGroupName})` : 'التسجيل مغلق حالياً'}</span>
            </button>
          </form>
        </>
      )}
    </ModalSheet>
  );
}
