import { useState } from 'react';
import {
  BadgeCheck,
  BellRing,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Crown,
  FolderKanban,
  Lock,
  LogOut,
  PlusCircle,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { MAX_GROUPS, MAX_MEMBERS_PER_GROUP } from '../data/seed';
import type { ActiveTask, Group, Student } from '../types';
import {
  formatDeadlineDateTime,
  formatRemainingCountdown,
  getNextAvailableGroupName,
  getStudentById,
  getStudentGroup,
  getStudentInitial,
  getStudentInvites,
  getStudentPendingGroup,
  getUnassignedStudents,
  isTaskEffectivelyOpen,
  isTaskExpired,
  sortGroupsByNumber,
} from '../utils/groupLogic';

interface StudentDashboardProps {
  student: Student;
  students: Student[];
  groups: Group[];
  activeTask: ActiveTask;
  isBusy?: boolean;
  nowMs?: number;
  onOpenJoinModal: () => void;
  onOpenCreateModal: () => void;
  onOpenInviteModal: (groupId: string) => void;
  onCancelJoinRequest: (groupId: string) => void;
  onRespondToInvite: (groupId: string, accept: boolean) => void;
  onRespondToJoinRequest: (groupId: string, targetStudentId: string, accept: boolean) => void;
  onLeaveGroup: (groupId: string) => void;
  onCopyGroupCode?: (groupName: string) => void;
}

export function StudentDashboard({
  student,
  students,
  groups,
  activeTask,
  isBusy = false,
  nowMs = Date.now(),
  onOpenJoinModal,
  onOpenCreateModal,
  onOpenInviteModal,
  onCancelJoinRequest,
  onRespondToInvite,
  onRespondToJoinRequest,
  onLeaveGroup,
  onCopyGroupCode,
}: StudentDashboardProps) {
  const [showSectionSummaryOnMobile, setShowSectionSummaryOnMobile] = useState(false);

  const effectivelyOpen = isTaskEffectivelyOpen(activeTask, nowMs);
  const expired = isTaskExpired(activeTask, nowMs);
  const remainingLabel = formatRemainingCountdown(activeTask.deadlineAt, nowMs);
  const deadlineFormatted = formatDeadlineDateTime(activeTask.deadlineAt);

  const myGroup = getStudentGroup(groups, student.id);
  const pendingGroup = getStudentPendingGroup(groups, student.id);
  const myInvites = getStudentInvites(groups, student.id);
  const nextGroupName = getNextAvailableGroupName(groups, student.section);
  const activeStudents = students.filter((s) => s.canParticipate !== false);
  const unassignedCount = getUnassignedStudents(activeStudents, groups).length;
  const assignedCount = activeStudents.length - unassignedCount;
  const sortedGroups = sortGroupsByNumber(groups);

  return (
    <div className="max-w-lg lg:max-w-5xl mx-auto lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start space-y-4 lg:space-y-0 animate-fade-in">
      {/* الأساسيات فقط: بطاقة الطالب + مادة اليوم + الدعوات/الطلبات + مجموعتي أو الانضمام/الإنشاء */}
      <div className="lg:col-span-7 space-y-4">
        <section className="glass-card rounded-[28px] p-5 sm:p-6">
          <div className="flex items-center gap-3.5 pb-4 border-b border-white/[0.08]">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-lg font-extrabold text-white shrink-0">
              {getStudentInitial(student.name)}
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-base sm:text-lg font-extrabold text-white truncate leading-snug">
                {student.name}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-300">
                {student.authType === 'gmail' ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-sky-300 whitespace-nowrap">
                    <BadgeCheck className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>موثق بحساب Google</span>
                  </span>
                ) : student.authType === 'university' ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300 whitespace-nowrap">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>موثق بالإيميل الجامعي</span>
                  </span>
                ) : (
                  <span className="font-semibold text-slate-400 whitespace-nowrap">حساب غير مرتبط</span>
                )}
                <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
                  ·
                </span>
                <span className="whitespace-nowrap text-slate-300">
                  {activeTask.stage} · {activeTask.section}
                </span>
              </div>
              <p className="mt-1.5 text-xs font-bold text-emerald-300">
                اسمك مسجل ومربوط في قائمة: {activeTask.section}
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-2xl bg-obsidian-900/75 border border-indigo-400/25 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-indigo-300 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                <span>المادة المطلوبة لليوم</span>
              </span>
              {effectivelyOpen ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>التسجيل مفتوح</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-300">
                  <Lock className="w-3.5 h-3.5" />
                  <span>{expired ? 'انتهى موعد التقديم نهائياً' : 'التسجيل مغلق'}</span>
                </span>
              )}
            </div>

            <div className="flex items-end justify-between gap-3">
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
                  {activeTask.subject}
                </h2>
                <p className="text-xs font-bold text-sky-300 mt-0.5 flex items-center gap-1.5">
                  <FolderKanban className="w-3.5 h-3.5" />
                  <span>{activeTask.type}</span>
                </p>
              </div>
              <span className="text-xs font-bold text-slate-300 tabular-nums shrink-0">
                {groups.length}/{MAX_GROUPS} مجموعات
              </span>
            </div>

            {activeTask.deadlineAt ? (
              <div
                className={`rounded-xl px-3 py-2 border flex flex-wrap items-center justify-between gap-2 text-xs ${
                  expired
                    ? 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                    : effectivelyOpen
                      ? 'bg-amber-500/10 border-amber-400/30 text-amber-200'
                      : 'bg-white/5 border-white/10 text-slate-300'
                }`}
              >
                <span className="flex items-center gap-1.5 font-bold">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {expired
                      ? 'أُغلق رابط التقديم بشكل نهائي'
                      : `ينتهي التقديم: ${deadlineFormatted}`}
                  </span>
                </span>
                <span className="font-extrabold tabular-nums">
                  {expired ? deadlineFormatted : `متبقي: ${remainingLabel}`}
                </span>
              </div>
            ) : null}
          </div>
        </section>

        {/* إشعار الدعوات الواردة */}
        {!myGroup &&
          effectivelyOpen &&
          myInvites.map((invGrp) => {
            const leader = getStudentById(students, invGrp.leaderId);
            return (
              <section
                key={invGrp.id}
                aria-label={`دعوة انضمام لمجموعة ${invGrp.name}`}
                className="glass-card rounded-2xl p-4 border-indigo-400/35 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 font-extrabold text-xs flex items-center justify-center shrink-0 tabular-nums">
                    {invGrp.name}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-white truncate">
                      دعوة لمجموعة {invGrp.name}
                    </p>
                    <p className="text-xs text-slate-300 truncate mt-0.5">
                      من القائد: {leader ? leader.name : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onRespondToInvite(invGrp.id, true)}
                    aria-label={`قبول دعوة ${invGrp.name}`}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-bold whitespace-nowrap transition-colors"
                  >
                    قبول
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onRespondToInvite(invGrp.id, false)}
                    aria-label={`رفض دعوة ${invGrp.name}`}
                    className="min-h-[44px] px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-45 text-slate-200 text-xs font-bold whitespace-nowrap transition-colors"
                  >
                    رفض
                  </button>
                </div>
              </section>
            );
          })}

        {/* شريط حالة طلب الانضمام المعلق */}
        {!myGroup && pendingGroup && (
          <section className="glass-card rounded-2xl p-3.5 border-amber-400/35 bg-amber-500/10 flex items-center justify-between gap-3">
            <p className="text-xs font-bold text-amber-200 truncate">
              طلبك للانضمام إلى <span className="text-white font-extrabold">{pendingGroup.name}</span> بانتظار موافقة القائد
            </p>
            {effectivelyOpen && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onCancelJoinRequest(pendingGroup.id)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-obsidian-900/90 text-amber-200 hover:text-white disabled:opacity-45 text-xs font-bold shrink-0 border border-amber-400/25 transition-colors"
              >
                إلغاء الطلب
              </button>
            )}
          </section>
        )}

        {/* بطاقة المجموعة الحالية أو أزرار الانضمام والإنشاء */}
        {myGroup ? (
          <GroupMembershipCard
            group={myGroup}
            currentStudentId={student.id}
            students={students}
            isRegistrationOpen={effectivelyOpen}
            isBusy={isBusy}
            onOpenInviteModal={() => onOpenInviteModal(myGroup.id)}
            onRespondToJoinRequest={onRespondToJoinRequest}
            onLeaveGroup={() => onLeaveGroup(myGroup.id)}
            onCopyGroupCode={onCopyGroupCode}
          />
        ) : (
          <section className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenJoinModal}
              className="min-h-[68px] rounded-2xl glass-card hover:border-sky-400/40 hover:bg-obsidian-800/90 text-white font-extrabold text-sm px-3 py-3 flex flex-col items-center justify-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <span className="flex items-center gap-2 whitespace-nowrap">
                <Users className="w-5 h-5 text-sky-400" />
                <span>{effectivelyOpen ? 'انضمام لمجموعة' : 'استعراض المجموعات'}</span>
              </span>
              <span className="text-xs font-semibold text-slate-300 tabular-nums">
                {groups.length} مجموعات مسجلة
              </span>
            </button>

            <button
              type="button"
              disabled={!effectivelyOpen || isBusy}
              onClick={onOpenCreateModal}
              className="min-h-[68px] rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white font-extrabold text-sm px-3 py-3 flex flex-col items-center justify-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
            >
              <span className="flex items-center gap-2 whitespace-nowrap">
                <PlusCircle className="w-5 h-5 text-white" />
                <span>إنشاء مجموعة</span>
              </span>
              <span className="text-xs font-semibold text-indigo-100 tabular-nums">
                {effectivelyOpen
                  ? `تلقائي (${nextGroupName || 'مكتمل'})`
                  : expired
                    ? 'انتهى التقديم نهائياً'
                    : 'التسجيل مغلق'}
              </span>
            </button>
          </section>
        )}

        {/* زر إظهار/إخفاء ملخص الشعبة على شاشات الهاتف حتى تبقى شاشة الطالب نظيفة ومركزة على الأساسيات */}
        <div className="lg:hidden">
          <button
            type="button"
            onClick={() => setShowSectionSummaryOnMobile((v) => !v)}
            className="w-full min-h-[42px] px-4 py-2 rounded-2xl glass-subcard text-xs font-bold text-slate-300 hover:text-white flex items-center justify-between transition-colors"
          >
            <span>
              ملخص {activeTask.section} ({groups.length} مجموعات · {assignedCount}/{activeStudents.length} منضم)
            </span>
            {showSectionSummaryOnMobile ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>
        </div>
      </div>

      {/* العمود الجانبي: مرئي دائماً في سطح المكتب، ومطوي اختيارياً في الهاتف */}
      <aside className={`${showSectionSummaryOnMobile ? 'block' : 'hidden'} lg:block lg:col-span-5 space-y-4`}>
        <section className="glass-card rounded-[28px] p-5">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
            <h2 className="text-sm font-extrabold text-white">حالة {activeTask.section}</h2>
            <span className="text-xs font-bold text-slate-300 tabular-nums">
              {assignedCount}/{activeStudents.length} طالب منضم
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 py-3.5 text-center border-b border-white/[0.06]">
            <div>
              <p className="text-lg font-extrabold text-white tabular-nums">{groups.length}</p>
              <p className="text-xs text-slate-400">مجموعات</p>
            </div>
            <div>
              <p className="text-lg font-extrabold text-emerald-300 tabular-nums">{assignedCount}</p>
              <p className="text-xs text-slate-400">منضمون</p>
            </div>
            <div>
              <p className="text-lg font-extrabold text-amber-300 tabular-nums">{unassignedCount}</p>
              <p className="text-xs text-slate-400">بانتظار الانضمام</p>
            </div>
          </div>

          <div className="mt-3.5 space-y-2.5 max-h-96 overflow-y-auto">
            {sortedGroups.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                لم يتم إنشاء أي مجموعة حتى الآن.
              </p>
            ) : (
              sortedGroups.map((grp) => {
                const leader = getStudentById(students, grp.leaderId);
                const isMyGrp = myGroup?.id === grp.id;
                const isFull = grp.memberIds.length >= MAX_MEMBERS_PER_GROUP;
                return (
                  <div
                    key={grp.id}
                    className={`p-3 rounded-2xl glass-subcard flex items-center justify-between gap-2 ${
                      isMyGrp ? 'border-indigo-400/35' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-extrabold text-indigo-300 tabular-nums">{grp.name}</span>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-slate-200 truncate">{leader ? leader.name : ''}</span>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold tabular-nums shrink-0 ${
                        isFull ? 'text-emerald-300' : 'text-sky-300'
                      }`}
                    >
                      {grp.memberIds.length}/{MAX_MEMBERS_PER_GROUP}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </aside>
    </div>
  );
}

interface GroupMembershipCardProps {
  group: Group;
  currentStudentId: string;
  students: Student[];
  isRegistrationOpen: boolean;
  isBusy?: boolean;
  onOpenInviteModal: () => void;
  onRespondToJoinRequest: (groupId: string, targetStudentId: string, accept: boolean) => void;
  onLeaveGroup: () => void;
  onCopyGroupCode?: (groupName: string) => void;
}

function GroupMembershipCard({
  group,
  currentStudentId,
  students,
  isRegistrationOpen,
  isBusy = false,
  onOpenInviteModal,
  onRespondToJoinRequest,
  onLeaveGroup,
  onCopyGroupCode,
}: GroupMembershipCardProps) {
  const [confirmingLeave, setConfirmingLeave] = useState(false);

  const isLeader = group.leaderId === currentStudentId;
  const isFull = group.memberIds.length >= MAX_MEMBERS_PER_GROUP;
  const progressPercent = Math.round((group.memberIds.length / MAX_MEMBERS_PER_GROUP) * 100);

  return (
    <section
      aria-label={`مجموعتك الحالية ${group.name}`}
      className="glass-card rounded-[28px] p-5 sm:p-6 space-y-4 border-indigo-400/25"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5">
          <div className="w-14 h-14 rounded-2xl bg-indigo-600 text-white font-extrabold text-xl flex items-center justify-center tracking-wide shrink-0 tabular-nums">
            {group.name}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-extrabold text-white">مجموعتك الحالية</h3>
              {isLeader && <span className="text-xs font-extrabold text-amber-300">· أنت القائد</span>}
            </div>
            <p className="text-xs font-bold text-slate-300 mt-1 tabular-nums">
              {group.memberIds.length} / {MAX_MEMBERS_PER_GROUP} طلاب
              <span className="text-slate-500 mx-1.5" aria-hidden="true">
                ·
              </span>
              <span className={isFull ? 'text-emerald-300' : 'text-sky-300'}>
                {isFull ? 'مكتملة العدد' : 'متاح للإضافة'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onCopyGroupCode && (
            <button
              type="button"
              onClick={() => onCopyGroupCode(group.name)}
              title="نسخ رمز المجموعة لمشاركته مع الزملاء"
              aria-label={`نسخ رمز المجموعة ${group.name}`}
              className="min-h-[42px] min-w-[42px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 flex items-center justify-center transition-colors"
            >
              <Copy className="w-4 h-4" />
            </button>
          )}
          {isLeader && !isFull && isRegistrationOpen && (
            <button
              type="button"
              onClick={onOpenInviteModal}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center gap-1.5 transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              <span>دعوة زميل</span>
            </button>
          )}
        </div>
      </div>

      <div className="w-full h-2 bg-obsidian-900 rounded-full overflow-hidden border border-white/5">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            isFull ? 'bg-emerald-400' : 'bg-indigo-400'
          }`}
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <div className="divide-y divide-white/[0.06] rounded-2xl bg-obsidian-900/60 border border-white/[0.06]">
        {group.memberIds.map((mId, idx) => {
          const member = getStudentById(students, mId);
          const isMemberLeader = mId === group.leaderId;
          return (
            <div key={mId} className="flex items-center justify-between px-3.5 py-3 gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-white/5 text-slate-200 font-extrabold text-xs flex items-center justify-center shrink-0 tabular-nums">
                  {idx + 1}
                </span>
                <span className="text-xs sm:text-sm font-bold text-white truncate">
                  {member ? member.name : mId}
                </span>
              </div>
              {isMemberLeader ? (
                <span className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-300 shrink-0">
                  <Crown className="w-3.5 h-3.5 text-amber-400" />
                  <span>القائد</span>
                </span>
              ) : (
                <span className="text-xs font-semibold text-slate-400 shrink-0">عضو</span>
              )}
            </div>
          );
        })}
      </div>

      {isLeader && group.pendingRequests.length > 0 && isRegistrationOpen && (
        <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
          <p className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5 tabular-nums">
            <BellRing className="w-3.5 h-3.5" />
            <span>طلبات انضمام بانتظار موافقتك ({group.pendingRequests.length})</span>
          </p>
          {group.pendingRequests.map((reqId) => {
            const reqStudent = getStudentById(students, reqId);
            const reqName = reqStudent ? reqStudent.name : reqId;
            return (
              <div
                key={reqId}
                className="p-3 rounded-2xl bg-amber-500/10 border border-amber-400/30 flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-amber-500/20 text-amber-200 font-bold text-xs flex items-center justify-center shrink-0">
                    {getStudentInitial(reqName)}
                  </div>
                  <span className="text-xs font-extrabold text-white truncate">{reqName}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onRespondToJoinRequest(group.id, reqId, true)}
                    aria-label={`قبول ${reqName}`}
                    title="قبول"
                    className="min-h-[40px] min-w-[40px] rounded-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white flex items-center justify-center transition-colors"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onRespondToJoinRequest(group.id, reqId, false)}
                    aria-label={`رفض ${reqName}`}
                    title="رفض"
                    className="min-h-[40px] min-w-[40px] rounded-full bg-rose-500/20 hover:bg-rose-500/30 disabled:opacity-45 border border-rose-400/30 text-rose-200 flex items-center justify-center transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {isRegistrationOpen && (
        <div className="pt-1 flex justify-end">
          {!confirmingLeave ? (
            <button
              type="button"
              onClick={() => setConfirmingLeave(true)}
              className="min-h-[40px] px-3 rounded-xl text-xs font-bold text-rose-300 hover:text-rose-200 hover:bg-rose-500/10 flex items-center gap-1.5 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>مغادرة المجموعة</span>
            </button>
          ) : (
            <div className="w-full p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/30 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-rose-200">تأكيد مغادرة المجموعة {group.name}؟</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmingLeave(false)}
                  className="min-h-[34px] px-3 rounded-lg bg-white/10 text-xs font-bold text-slate-200"
                >
                  تراجع
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmingLeave(false);
                    onLeaveGroup();
                  }}
                  className="min-h-[34px] px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-extrabold text-white"
                >
                  نعم، مغادرة
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
