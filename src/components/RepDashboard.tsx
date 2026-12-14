import { useMemo, useState, type FormEvent } from 'react';
import {
  Award,
  CheckCircle2,
  Crown,
  FileSpreadsheet,
  Lock,
  Printer,
  Search,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { createDefaultTaskForSection, MAX_MEMBERS_PER_GROUP } from '../data/seed';
import type { ActiveTask, Group, SectionCode, Student } from '../types';
import { isValidEmailAddress } from '../utils/csvRoster';
import {
  formatRemainingCountdown,
  getSectionLabel,
  getStudentById,
  getStudentGroup,
  getUnassignedStudents,
  isTaskEffectivelyOpen,
  isTaskExpired,
  normalizeArabicText,
  sortGroupsByNumber,
} from '../utils/groupLogic';

interface RepDashboardProps {
  repSection: SectionCode;
  activeTask: ActiveTask | null;
  students: Student[];
  groups: Group[];
  isBusy: boolean;
  nowMs?: number;
  onAddStudentToSection: (name: string, email: string, uniId: string) => Promise<void>;
  onExportExcel: () => void;
  onOpenReportPreview: () => void;
}

export function RepDashboard({
  repSection,
  activeTask,
  students,
  groups,
  isBusy,
  nowMs = Date.now(),
  onAddStudentToSection,
  onExportExcel,
  onOpenReportPreview,
}: RepDashboardProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [uniId, setUniId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const effectiveTask = activeTask ?? createDefaultTaskForSection(repSection);
  const effectivelyOpen = isTaskEffectivelyOpen(effectiveTask, nowMs);
  const expired = isTaskExpired(effectiveTask, nowMs);
  const remainingLabel = formatRemainingCountdown(effectiveTask.deadlineAt, nowMs);
  const sectionLabel = getSectionLabel(repSection);
  const sortedGroups = useMemo(() => sortGroupsByNumber(groups), [groups]);
  const allowedStudents = useMemo(
    () => students.filter((s) => s.canParticipate !== false),
    [students]
  );
  const unassigned = useMemo(
    () => getUnassignedStudents(allowedStudents, groups),
    [allowedStudents, groups]
  );
  const assignedCount = allowedStudents.length - unassigned.length;
  const verifiedCount = allowedStudents.filter((s) => s.verified).length;

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const normQ = normalizeArabicText(searchQuery);
    if (!q) return students;
    return students.filter(
      (s) =>
        normalizeArabicText(s.name).includes(normQ) ||
        s.email.toLowerCase().includes(q) ||
        s.uniId.toLowerCase().includes(q)
    );
  }, [students, searchQuery]);

  const emailIsValid = isValidEmailAddress(email);

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || !emailIsValid) return;
    await onAddStudentToSection(name, email, uniId);
    setName('');
    setEmail('');
    setUniId('');
  };

  return (
    <div className="max-w-lg lg:max-w-5xl mx-auto space-y-4 animate-fade-in">
      {/* بطاقة تعريف ممثل الشعبة والإحصائيات */}
      <section className="glass-card rounded-[28px] p-5 border-indigo-400/25 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-white">
                لوحة ممثل {sectionLabel}
              </h1>
              <p className="text-xs text-slate-300 mt-0.5">
                المادة: {effectiveTask.subject} ({effectiveTask.type}) ·{' '}
                {effectivelyOpen
                  ? effectiveTask.deadlineAt
                    ? `التسجيل مفتوح (متبقي: ${remainingLabel})`
                    : 'التسجيل مفتوح'
                  : expired
                    ? 'انتهى موعد التقديم نهائياً'
                    : 'التسجيل مغلق'}
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-slate-300">
            <Lock className="w-3.5 h-3.5 text-amber-300" />
            <span>صلاحية {sectionLabel} فقط</span>
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-white/[0.08]">
          <div className="p-3 rounded-2xl glass-subcard text-center">
            <p className="text-lg font-extrabold text-white tabular-nums">{students.length}</p>
            <p className="text-[11px] text-slate-400">إجمالي الطلبة</p>
          </div>
          <div className="p-3 rounded-2xl glass-subcard text-center">
            <p className="text-lg font-extrabold text-indigo-300 tabular-nums">{sortedGroups.length}</p>
            <p className="text-[11px] text-slate-400">المجموعات المشكلة</p>
          </div>
          <div className="p-3 rounded-2xl glass-subcard text-center">
            <p className="text-lg font-extrabold text-emerald-300 tabular-nums">{assignedCount}</p>
            <p className="text-[11px] text-slate-400">منضمون لمجموعات</p>
          </div>
          <div className="p-3 rounded-2xl glass-subcard text-center">
            <p className="text-lg font-extrabold text-sky-300 tabular-nums">{verifiedCount}</p>
            <p className="text-[11px] text-slate-400">موثقون بالحساب</p>
          </div>
        </div>
      </section>

      <div className="lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start space-y-4 lg:space-y-0">
        {/* العمود الأيمن: التصدير + إضافة طالب غير موجود في القائمة */}
        <div className="lg:col-span-5 space-y-4">
          {/* تصدير قوائم الشعبة */}
          <section className="glass-card rounded-[28px] p-5 border-emerald-400/25 space-y-3">
            <div>
              <h2 className="text-sm font-extrabold text-white">
                تصدير قوائم {sectionLabel}
              </h2>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                تنزيل جدول المجموعات وسجل الطلبة بصيغة Excel أو طباعته وحفظه بصيغة PDF لتسليمه للقسم.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={onExportExcel}
                className="min-h-[46px] px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span>تصدير Excel</span>
              </button>

              <button
                type="button"
                onClick={onOpenReportPreview}
                className="min-h-[46px] px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>معاينة وطباعة PDF</span>
              </button>
            </div>
          </section>

          {/* إضافة طالب غير موجود في القائمة إلى شعبة الممثل فقط */}
          <section className="glass-card rounded-[28px] p-5 border-sky-400/25 space-y-3">
            <div>
              <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-sky-400" />
                <span>إضافة طالب غير موجود في القائمة</span>
              </h2>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                إذا كان الطالب غير مدرج وغير مربوط، يمكنك إضافته إلى{' '}
                <span className="text-white font-bold">{sectionLabel} فقط</span> مع إيميله الجامعي ليتمكن من الدخول والمشاركة.
              </p>
            </div>

            <form onSubmit={(e) => void handleAddSubmit(e)} className="space-y-3 pt-1">
              <div>
                <label htmlFor="repAddStudentName" className="block text-xs font-semibold text-slate-200 mb-1.5">
                  اسم الطالب الكامل <span className="text-rose-400">*</span>
                </label>
                <input
                  id="repAddStudentName"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="الاسم الرباعي للطالب..."
                  className="w-full min-h-[46px] bg-obsidian-900/95 border border-white/10 rounded-xl px-3.5 text-xs font-semibold text-white focus:outline-none focus:border-sky-400"
                />
              </div>

              <div>
                <label htmlFor="repAddStudentEmail" className="block text-xs font-semibold text-slate-200 mb-1.5">
                  الإيميل الجامعي الخاص بالطالب <span className="text-rose-400">*</span>
                </label>
                <input
                  id="repAddStudentEmail"
                  type="email"
                  required
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student.name@st.tu.edu.iq"
                  className="w-full min-h-[46px] bg-obsidian-900/95 border border-white/10 rounded-xl px-3.5 text-xs font-semibold text-white focus:outline-none focus:border-sky-400 text-left"
                />
                {email.trim().length > 0 && !emailIsValid && (
                  <p className="text-[11px] text-rose-300 mt-1">
                    يرجى إدخال صيغة بريد إلكتروني صحيحة.
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="repAddStudentUniId" className="block text-xs font-semibold text-slate-300 mb-1.5">
                  الرقم الجامعي (اختياري)
                </label>
                <input
                  id="repAddStudentUniId"
                  type="text"
                  dir="ltr"
                  value={uniId}
                  onChange={(e) => setUniId(e.target.value)}
                  placeholder="CE-2026-XXX"
                  className="w-full min-h-[44px] bg-obsidian-900/95 border border-white/10 rounded-xl px-3.5 text-xs text-white focus:outline-none focus:border-sky-400 text-left"
                />
              </div>

              <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/[0.06] text-[11px] text-slate-300 flex items-center justify-between">
                <span>الشعبة المحددة تلقائياً:</span>
                <span className="font-extrabold text-sky-300">{sectionLabel}</span>
              </div>

              <button
                type="submit"
                disabled={isBusy || name.trim().length < 2 || !emailIsValid}
                className="w-full min-h-[48px] rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-45 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                <span>إضافة الطالب إلى {sectionLabel}</span>
              </button>
            </form>
          </section>
        </div>

        {/* العمود الأيسر: عرض المجموعات وطلبة الشعبة (قراءة فقط للممثل) */}
        <div className="lg:col-span-7 space-y-4">
          <section className="glass-card rounded-[28px] p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-white flex items-center justify-between">
              <span className="flex items-center gap-2">
                <Users className="w-4 h-4 text-indigo-400" />
                <span>المجموعات الحالية في {sectionLabel}</span>
              </span>
              <span className="text-xs text-slate-300 tabular-nums">{sortedGroups.length} مجموعة</span>
            </h2>

            {sortedGroups.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center glass-subcard rounded-2xl">
                لا توجد مجموعات مشكلة في {sectionLabel} حتى الآن.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {sortedGroups.map((grp) => {
                  const isFull = grp.memberIds.length >= MAX_MEMBERS_PER_GROUP;
                  return (
                    <article key={grp.id} className="p-3.5 rounded-2xl glass-subcard space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-indigo-300 text-xs tabular-nums">
                          {grp.name}
                        </span>
                        <span
                          className={`text-xs font-bold tabular-nums ${
                            isFull ? 'text-emerald-300' : 'text-sky-300'
                          }`}
                        >
                          {grp.memberIds.length}/{MAX_MEMBERS_PER_GROUP}
                        </span>
                      </div>
                      <ul className="space-y-1 text-xs">
                        {grp.memberIds.map((mId, idx) => {
                          const member = getStudentById(students, mId);
                          const isLeader = mId === grp.leaderId;
                          return (
                            <li key={mId} className="flex items-center justify-between gap-1.5 text-slate-200">
                              <span className="truncate">
                                <span className="text-slate-500 ml-1 tabular-nums">{idx + 1}.</span>
                                {member ? member.name : mId}
                              </span>
                              {isLeader && (
                                <Crown className="w-3 h-3 text-amber-400 shrink-0" aria-label="القائد" />
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <section className="glass-card rounded-[28px] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-white tabular-nums">
                سجل طلبة {sectionLabel} ({students.length})
              </h2>
              <span className="text-xs text-slate-400 tabular-nums">
                غير منضمين: {unassigned.length}
              </span>
            </div>

            <div className="relative">
              <label htmlFor="repStudentSearch" className="sr-only">
                ابحث في قائمة طلبة الشعبة
              </label>
              <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="repStudentSearch"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="تحقق من وجود اسم طالب أو بريده في الشعبة..."
                className="w-full min-h-[42px] bg-obsidian-900/95 border border-white/10 rounded-xl pr-10 pl-3 text-xs text-white focus:outline-none focus:border-indigo-400"
              />
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-white/[0.06] rounded-2xl bg-obsidian-900/60 border border-white/[0.06]">
              {filteredStudents.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">لا توجد نتائج مطابقة.</p>
              ) : (
                filteredStudents.map((st) => {
                  const stGrp = getStudentGroup(groups, st.id);
                  return (
                    <div
                      key={st.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-white truncate">{st.name}</p>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5" dir="ltr">
                          {st.email || 'بدون إيميل (مشاهدة فقط)'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {stGrp ? (
                          <span className="px-2 py-0.5 rounded-lg bg-indigo-500/20 text-indigo-200 font-bold tabular-nums">
                            {stGrp.name}
                          </span>
                        ) : st.canParticipate ? (
                          <span className="text-amber-300 font-semibold">بانتظار مجموعة</span>
                        ) : (
                          <span className="text-slate-500">مشاهدة فقط</span>
                        )}
                        {st.verified ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" aria-label="حساب موثق" />
                        ) : st.canParticipate ? (
                          <UserCheck className="w-3.5 h-3.5 text-sky-400" aria-label="مسموح له" />
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
