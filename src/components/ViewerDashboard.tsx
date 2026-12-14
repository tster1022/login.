import { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Crown,
  Eye,
  FolderKanban,
  Lock,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { BUNDLED_PUBLIC_ROSTER } from '../data/bundledPublicRoster';
import { createDefaultTaskForSection, MAX_MEMBERS_PER_GROUP } from '../data/seed';
import { SECTION_CODES, type ActiveTask, type Group, type SectionCode, type Student } from '../types';
import {
  formatDeadlineDateTime,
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

interface ViewerDashboardProps {
  userEmail: string;
  userDisplayName?: string;
  selectedSection: SectionCode;
  onSelectSection: (section: SectionCode) => void;
  sectionTasks: Partial<Record<SectionCode, ActiveTask>>;
  students: Student[];
  groups: Group[];
  isPausedAccount?: boolean;
  nowMs?: number;
}

export function ViewerDashboard({
  userEmail,
  userDisplayName = '',
  selectedSection,
  onSelectSection,
  sectionTasks,
  students,
  groups,
  isPausedAccount = false,
  nowMs = Date.now(),
}: ViewerDashboardProps) {
  const [nameQuery, setNameQuery] = useState('');

  // Use live Firestore roster when populated; otherwise show public names+sections from official bundled roster (no emails exposed)
  const displayRoster: Student[] = useMemo(() => {
    if (students.length > 0) return students;
    return BUNDLED_PUBLIC_ROSTER.map((entry, idx) => ({
      id: `bundled_${entry.section.toLowerCase()}_${idx}`,
      name: entry.name,
      section: entry.section,
      authType: 'none',
      verified: false,
      claimedByUid: '',
      canParticipate: entry.canParticipate,
      whitelistKey: '',
      uniId: '',
      phone: '',
      email: '',
    }));
  }, [students]);

  const normalizedDisplayName = normalizeArabicText(userDisplayName);
  const autoMatchedStudents = useMemo(() => {
    if (normalizedDisplayName.length < 3) return [];
    return displayRoster.filter((s) => {
      const nName = normalizeArabicText(s.name);
      return (
        nName === normalizedDisplayName ||
        nName.includes(normalizedDisplayName) ||
        normalizedDisplayName.includes(nName)
      );
    });
  }, [displayRoster, normalizedDisplayName]);

  const normalizedQuery = normalizeArabicText(nameQuery);
  const globalSearchMatches = useMemo(() => {
    if (normalizedQuery.length < 2) return [];
    return displayRoster.filter((s) => normalizeArabicText(s.name).includes(normalizedQuery));
  }, [displayRoster, normalizedQuery]);

  const activeTask =
    sectionTasks[selectedSection] ?? createDefaultTaskForSection(selectedSection);
  const effectivelyOpen = isTaskEffectivelyOpen(activeTask, nowMs);
  const expired = isTaskExpired(activeTask, nowMs);
  const remainingLabel = formatRemainingCountdown(activeTask.deadlineAt, nowMs);
  const deadlineFormatted = formatDeadlineDateTime(activeTask.deadlineAt);

  const sectionAllStudents = useMemo(
    () => displayRoster.filter((s) => s.section === selectedSection),
    [displayRoster, selectedSection]
  );
  const sectionParticipatingStudents = useMemo(
    () => sectionAllStudents.filter((s) => s.canParticipate !== false),
    [sectionAllStudents]
  );
  const sectionGroups = useMemo(
    () => sortGroupsByNumber(groups.filter((g) => g.section === selectedSection)),
    [groups, selectedSection]
  );
  const unassignedCount = getUnassignedStudents(sectionParticipatingStudents, sectionGroups).length;
  const assignedCount = sectionParticipatingStudents.length - unassignedCount;

  const filteredSectionStudents = useMemo(() => {
    if (!normalizedQuery) return sectionAllStudents;
    return sectionAllStudents.filter((s) =>
      normalizeArabicText(s.name).includes(normalizedQuery)
    );
  }, [sectionAllStudents, normalizedQuery]);

  return (
    <div className="max-w-lg lg:max-w-5xl mx-auto space-y-4 animate-fade-in">
      {/* إشعار وضع المشاهدة فقط */}
      <section className="glass-card rounded-[28px] p-4 sm:p-5 border-sky-400/25 flex items-start gap-3">
        <div className="w-10 h-10 rounded-2xl bg-sky-500/15 border border-sky-400/25 text-sky-300 flex items-center justify-center shrink-0">
          <Eye className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-sm font-extrabold text-white">
            {isPausedAccount
              ? 'صلاحية المشاركة متوقفة حالياً — وضع المشاهدة فقط'
              : 'وضع المشاهدة والتحقق من القوائم'}
          </h1>
          <p className="text-xs text-slate-300 mt-1 leading-relaxed">
            {isPausedAccount
              ? 'تم إيقاف صلاحية الانضمام والتعديل لهذا الحساب من قبل الإدارة. يمكنك استعراض المجموعات فقط.'
              : 'سجّل الدخول ببريدك الجامعي المربوط للتفعيل التلقائي والمشاركة في مجموعات شعبتك، أو ابحث باسمك أدناه للتأكد من شعبتك.'}
          </p>
          {userEmail && (
            <p className="text-xs text-slate-400 mt-1 truncate" dir="ltr">
              {userEmail}
            </p>
          )}
        </div>
      </section>

      {/* إشعار تطابق تلقائي إن وجد اسم مطابق لحساب Google */}
      {autoMatchedStudents.length > 0 && (
        <section className="glass-card rounded-[24px] p-4 border-emerald-400/35 bg-emerald-500/10 space-y-2">
          <p className="text-xs font-extrabold text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>تم العثور على اسم مطابق في قوائم الشعب:</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {autoMatchedStudents.slice(0, 4).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => onSelectSection(st.section)}
                className="px-3 py-1.5 rounded-xl bg-emerald-600/25 border border-emerald-400/35 text-xs font-bold text-white hover:bg-emerald-600/35 transition-colors"
              >
                {st.name} — <span className="text-emerald-200">{getSectionLabel(st.section)}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* البحث الفوري عن الاسم عبر جميع الشعب */}
      <section className="glass-card rounded-[24px] p-4 space-y-3">
        <div className="relative">
          <label htmlFor="viewerSearchName" className="block text-xs font-extrabold text-white mb-1.5">
            تحقق من وجود اسمك في قوائم الشعب (A · B · C · D · المسائي)
          </label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="viewerSearchName"
              type="text"
              value={nameQuery}
              onChange={(e) => setNameQuery(e.target.value)}
              placeholder="اكتب اسمك الثلاثي أو الأول للبحث في جميع الشعب..."
              className="w-full min-h-[44px] bg-obsidian-900/95 border border-white/10 rounded-xl pr-10 pl-3 text-xs font-semibold text-white focus:outline-none focus:border-indigo-400"
            />
          </div>
        </div>

        {normalizedQuery.length >= 2 && (
          <div className="rounded-xl bg-obsidian-900/80 border border-white/[0.08] p-2.5 space-y-1.5 max-h-48 overflow-y-auto">
            {globalSearchMatches.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-2">
                لا يوجد اسم مطابق في القوائم المسجلة.
              </p>
            ) : (
              globalSearchMatches.slice(0, 15).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onSelectSection(st.section)}
                  className="w-full px-3 py-2 rounded-lg hover:bg-white/5 flex items-center justify-between gap-2 text-right transition-colors"
                >
                  <span className="text-xs font-bold text-white truncate">{st.name}</span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-lg bg-indigo-500/20 text-indigo-200 text-[11px] font-extrabold">
                      {getSectionLabel(st.section)}
                    </span>
                    <span
                      className={`text-[11px] font-bold ${
                        st.canParticipate ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {st.canParticipate ? 'مربوط ببريد جامعي' : 'بدون إيميل'}
                    </span>
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </section>

      {/* اختيار الشعبة A / B / C / D / المسائي */}
      <div
        role="tablist"
        aria-label="اختيار الشعبة للمشاهدة"
        className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-1.5 rounded-2xl glass-card"
      >
        {SECTION_CODES.map((code) => {
          const stCount = displayRoster.filter((s) => s.section === code).length;
          const grpCount = groups.filter((g) => g.section === code).length;
          const isSelected = selectedSection === code;
          return (
            <button
              key={code}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectSection(code)}
              className={`min-h-[46px] px-2 py-2 rounded-xl text-xs font-extrabold transition-colors flex flex-col items-center justify-center ${
                isSelected
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <span>{getSectionLabel(code)}</span>
              <span
                className={`text-[11px] font-semibold tabular-nums ${
                  isSelected ? 'text-indigo-100' : 'text-slate-400'
                }`}
              >
                {stCount} طالب · {grpCount} م
              </span>
            </button>
          );
        })}
      </div>

      {/* ملخص المادة وحالة الشعبة والمجموعات */}
      <section className="glass-card rounded-[28px] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
          <div>
            <span className="text-xs font-bold text-indigo-300 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              <span>
                {activeTask.stage} · {activeTask.section}
              </span>
            </span>
            <h2 className="text-lg font-extrabold text-white mt-1">{activeTask.subject}</h2>
            <p className="text-xs font-bold text-sky-300 mt-0.5 flex items-center gap-1.5">
              <FolderKanban className="w-3.5 h-3.5" />
              <span>{activeTask.type}</span>
            </p>
          </div>

          <div className="flex flex-col items-end gap-1.5">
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
            <span className="text-xs font-bold text-slate-300 tabular-nums">
              {assignedCount}/{sectionParticipatingStudents.length} طالب منضم · {sectionGroups.length} مجموعات
            </span>
          </div>
        </div>

        {activeTask.deadlineAt ? (
          <div
            className={`rounded-xl px-3.5 py-2 border flex flex-wrap items-center justify-between gap-2 text-xs ${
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
                  ? 'انتهى موعد التقديم بشكل نهائي'
                  : `ينتهي التقديم: ${deadlineFormatted}`}
              </span>
            </span>
            <span className="font-extrabold tabular-nums">
              {expired ? deadlineFormatted : `متبقي: ${remainingLabel}`}
            </span>
          </div>
        ) : null}

        {sectionGroups.length === 0 ? (
          <div className="text-center py-6 px-4 glass-subcard rounded-2xl">
            <Users className="w-7 h-7 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-bold text-white">
              لا توجد مجموعات مسجلة في {activeTask.section} حالياً
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {sectionGroups.map((grp) => {
              const isFull = grp.memberIds.length >= MAX_MEMBERS_PER_GROUP;
              return (
                <article
                  key={grp.id}
                  className="p-4 rounded-2xl glass-subcard space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-indigo-300 text-sm tabular-nums">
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
                  <ul className="space-y-1.5 text-xs">
                    {grp.memberIds.map((mId, idx) => {
                      const member = getStudentById(displayRoster, mId);
                      const isLeader = mId === grp.leaderId;
                      return (
                        <li
                          key={mId}
                          className="flex items-center justify-between gap-2 text-slate-200"
                        >
                          <span className="truncate">
                            <span className="text-slate-500 ml-1.5 tabular-nums">{idx + 1}.</span>
                            {member ? member.name : mId}
                          </span>
                          {isLeader && (
                            <Crown
                              className="w-3.5 h-3.5 text-amber-400 shrink-0"
                              aria-label="قائد المجموعة"
                            />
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

        {/* قائمة أسماء الطلبة المرتبطين بهذه الشعبة */}
        <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-white">
              أسماء طلبة {getSectionLabel(selectedSection)} ({filteredSectionStudents.length})
            </h3>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {sectionParticipatingStudents.length} مربوط ببريد جامعي
            </span>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-white/[0.06] rounded-2xl bg-obsidian-900/60 border border-white/[0.06]">
            {filteredSectionStudents.map((st, idx) => {
              const stGrp = getStudentGroup(sectionGroups, st.id);
              return (
                <div
                  key={st.id}
                  className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-semibold text-white truncate">
                    <span className="text-slate-500 ml-1.5 tabular-nums">{idx + 1}.</span>
                    {st.name}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {stGrp ? (
                      <span className="px-2 py-0.5 rounded-lg bg-indigo-500/20 text-indigo-200 font-bold tabular-nums">
                        {stGrp.name}
                      </span>
                    ) : st.canParticipate ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                        <UserCheck className="w-3 h-3" />
                        <span>موجود بالقائمة</span>
                      </span>
                    ) : (
                      <span className="text-[11px] text-amber-300">بدون إيميل</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
