import { Crown, FolderPlus, Users, X } from 'lucide-react';
import { MAX_MEMBERS_PER_GROUP } from '../data/seed';
import type { Group, Student } from '../types';
import { getStudentById, normalizeSectionCode, sortGroupsByNumber } from '../utils/groupLogic';
import { ModalSheet } from './ModalSheet';

interface JoinGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  section: string;
  isRegistrationOpen: boolean;
  isBusy?: boolean;
  groups: Group[];
  students: Student[];
  pendingGroupId?: string;
  onRequestJoin: (groupId: string) => void;
  onCancelRequest: (groupId: string) => void;
  onSwitchToCreate: () => void;
}

export function JoinGroupModal({
  isOpen,
  onClose,
  section,
  isRegistrationOpen,
  isBusy = false,
  groups,
  students,
  pendingGroupId,
  onRequestJoin,
  onCancelRequest,
  onSwitchToCreate,
}: JoinGroupModalProps) {
  const sortedGroups = sortGroupsByNumber(groups);
  const sectionCode = normalizeSectionCode(section, 'D');

  return (
    <ModalSheet isOpen={isOpen} onClose={onClose} titleId="join-modal-title">
      <div className="flex items-center justify-between pb-3.5 border-b border-white/[0.08] mb-3.5">
        <div>
          <h2 id="join-modal-title" className="text-base font-extrabold text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-sky-400" />
            <span>المجموعات المتاحة في {section}</span>
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            اختر مجموعة غير مكتملة لإرسال طلب انضمام لقائدها
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق نافذة الانضمام"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {sortedGroups.length === 0 ? (
        <div className="text-center py-8 px-4 glass-subcard rounded-2xl">
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 text-indigo-300 flex items-center justify-center mx-auto mb-3">
            <FolderPlus className="w-6 h-6" />
          </div>
          <p className="text-sm font-bold text-white mb-1">لا توجد مجموعات منشأة بعد</p>
          <p className="text-xs text-slate-300 mb-4">كن المبادر وأنشئ المجموعة الأولى ({sectionCode}-1) الآن.</p>
          <button
            type="button"
            disabled={!isRegistrationOpen || isBusy}
            onClick={() => {
              onClose();
              onSwitchToCreate();
            }}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white text-xs font-bold transition-colors"
          >
            إنشاء مجموعة {sectionCode}-1
          </button>
        </div>
      ) : (
        <div className="space-y-2.5 overflow-y-auto max-h-[55vh] pl-0.5">
          {sortedGroups.map((grp) => {
            const leader = getStudentById(students, grp.leaderId);
            const isFull = grp.memberIds.length >= MAX_MEMBERS_PER_GROUP;
            const isPending = pendingGroupId === grp.id;
            const fillPercent = Math.round((grp.memberIds.length / MAX_MEMBERS_PER_GROUP) * 100);

            return (
              <div
                key={grp.id}
                className={`glass-subcard rounded-2xl p-3.5 transition-colors ${
                  isPending ? 'border-amber-400/40 bg-amber-500/5' : 'hover:border-white/15'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-400/25 text-indigo-200 font-extrabold text-sm flex items-center justify-center shrink-0 tabular-nums">
                      {grp.name}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <h3 className="text-sm font-extrabold text-white">مجموعة {grp.name}</h3>
                        <span className="text-slate-500" aria-hidden="true">·</span>
                        <span
                          className={`font-bold tabular-nums ${
                            isFull ? 'text-rose-300' : 'text-emerald-300'
                          }`}
                        >
                          {grp.memberIds.length}/{MAX_MEMBERS_PER_GROUP}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 truncate mt-0.5 flex items-center gap-1">
                        <Crown className="w-3 h-3 text-amber-400 shrink-0" />
                        <span className="truncate">{leader ? leader.name : ''}</span>
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {isPending ? (
                      <button
                        type="button"
                        disabled={!isRegistrationOpen || isBusy}
                        onClick={() => onCancelRequest(grp.id)}
                        className="min-h-[44px] px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-200 text-xs font-bold hover:bg-amber-500/25 disabled:opacity-45 transition-colors"
                      >
                        قيد الانتظار (إلغاء)
                      </button>
                    ) : isFull ? (
                      <span className="px-3 py-2 rounded-xl bg-white/5 text-slate-400 text-xs font-bold inline-block">
                        مكتملة
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!isRegistrationOpen || isBusy}
                        onClick={() => onRequestJoin(grp.id)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-bold transition-colors"
                      >
                        {isRegistrationOpen ? 'طلب انضمام' : 'مغلق'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden mt-3">
                  <div
                    className={`h-full rounded-full ${isFull ? 'bg-rose-500' : 'bg-indigo-400'}`}
                    style={{ width: `${fillPercent}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </ModalSheet>
  );
}
