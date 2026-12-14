import { useEffect, useState } from 'react';
import { Search, UserPlus, X } from 'lucide-react';
import type { Group, Student } from '../types';
import { getStudentInitial, getUnassignedStudents } from '../utils/groupLogic';
import { ModalSheet } from './ModalSheet';

interface InviteMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  group: Group | null;
  students: Student[];
  groups: Group[];
  isBusy?: boolean;
  onSendInvite: (groupId: string, studentId: string) => void;
  onCancelInvite: (groupId: string, studentId: string) => void;
}

export function InviteMemberModal({
  isOpen,
  onClose,
  group,
  students,
  groups,
  isBusy = false,
  onSendInvite,
  onCancelInvite,
}: InviteMemberModalProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (isOpen) {
      setQuery('');
    }
  }, [isOpen]);

  if (!group) return null;

  const unassigned = getUnassignedStudents(students, groups);
  const filtered = unassigned.filter((s) => s.name.includes(query.trim()));

  return (
    <ModalSheet isOpen={isOpen} onClose={onClose} titleId="invite-modal-title">
      <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
        <div>
          <h2 id="invite-modal-title" className="text-sm font-extrabold text-white flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-indigo-400" />
            <span>دعوة زميل إلى {group.name}</span>
          </h2>
          <p className="text-xs text-slate-300 mt-0.5 tabular-nums">
            طلاب الشعبة غير المنضمين ({unassigned.length} متاح)
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق نافذة الدعوة"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="my-3 relative">
        <label htmlFor="inviteSearchInput" className="sr-only">
          ابحث باسم الطالب
        </label>
        <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id="inviteSearchInput"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث باسم الطالب..."
          className="w-full min-h-[44px] bg-obsidian-900 border border-white/10 rounded-xl pr-10 pl-3.5 py-2 text-xs text-white focus:outline-none focus:border-indigo-400"
        />
      </div>

      <div className="overflow-y-auto space-y-2 flex-1 min-h-[200px] max-h-[50vh]">
        {filtered.length === 0 ? (
          <div className="text-center py-8 text-slate-400 text-xs">
            لا يوجد طلاب متاحون بهذا الاسم.
          </div>
        ) : (
          filtered.map((st) => {
            const isInvited = group.sentInvites.includes(st.id);
            return (
              <div
                key={st.id}
                className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl glass-subcard"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-300 font-bold text-xs flex items-center justify-center shrink-0">
                    {getStudentInitial(st.name)}
                  </div>
                  <p className="text-xs font-bold text-white truncate">{st.name}</p>
                </div>

                {isInvited ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onCancelInvite(group.id, st.id)}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-200 text-xs font-bold shrink-0 disabled:opacity-45 transition-colors"
                  >
                    إلغاء الدعوة
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onSendInvite(group.id, st.id)}
                    className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white text-xs font-bold shrink-0 transition-colors"
                  >
                    إرسال دعوة
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </ModalSheet>
  );
}
