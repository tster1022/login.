import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Crown,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileUp,
  Layers,
  Lock,
  Plus,
  Printer,
  Rocket,
  RotateCcw,
  Search,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Trash2,
  Unlock,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  createDefaultTaskForSection,
  MAX_GROUPS,
  MAX_MEMBERS_PER_GROUP,
} from '../data/seed';
import { isBootstrappedAdminEmail } from '../firebase';
import {
  SECTION_CODES,
  type ActiveTask,
  type Group,
  type SectionCode,
  type StaffAccess,
  type StaffRole,
  type Student,
  type WorkType,
} from '../types';
import {
  buildSampleCsvContent,
  isValidEmailAddress,
  normalizeEmail,
  parseRosterCsv,
  type CsvStudentEntry,
} from '../utils/csvRoster';
import {
  DEADLINE_PRESET_OPTIONS,
  type DeadlinePresetKey,
  formatDeadlineDateTime,
  formatRemainingCountdown,
  fromDateTimeLocalInputValue,
  getNextAvailableGroupName,
  getSectionLabel,
  getStudentById,
  getStudentGroup,
  getUnassignedStudents,
  isTaskEffectivelyOpen,
  isTaskExpired,
  normalizeArabicText,
  sortGroupsByNumber,
  toDateTimeLocalInputValue,
} from '../utils/groupLogic';

type AccountFilter = 'all' | 'allowed' | 'viewer' | 'verified' | 'unassigned' | 'staff';

const SUBJECT_PRESETS = [
  'ميكانيك الموائع',
  'مقاومة المواد',
  'المساحة الهندسية',
  'تكنولوجيا الخرسانة',
  'التحليل الإنشائي',
];

interface AdminDashboardProps {
  selectedSection: SectionCode;
  onSelectSection: (section: SectionCode) => void;
  sectionTasks: Partial<Record<SectionCode, ActiveTask>>;
  allStudents: Student[];
  allGroups: Group[];
  staffAccessMap: Record<string, StaffAccess>;
  isBusy: boolean;
  nowMs?: number;
  onInitializePortal: (section: SectionCode, includeRoster: boolean) => void;
  onSaveActiveTask: (task: ActiveTask, applyToAllSections: boolean) => void;
  onToggleTaskOpen: (
    section: SectionCode,
    nextOpen: boolean,
    applyToAllSections: boolean
  ) => Promise<void>;
  onResetGroups: (scope: SectionCode | 'ALL', reopenRegistration: boolean) => Promise<void>;
  onAddStudent: (name: string, section: SectionCode, email: string, uniId: string) => void;
  onImportCsvRoster: (entries: CsvStudentEntry[]) => Promise<void>;
  onSyncBundledRoster: () => Promise<void>;
  onToggleParticipation: (student: Student, allow: boolean) => void;
  onBulkToggleParticipation: (targets: Student[], allow: boolean) => Promise<void>;
  onAutoDistribute: () => void;
  onMoveStudent: (student: Student, targetGroupId: string) => void;
  onMoveStudentsSection: (targets: Student[], targetSection: SectionCode) => Promise<void>;
  onDeleteStudent: (student: Student) => Promise<void>;
  onBulkDeleteStudents: (targets: Student[]) => Promise<void>;
  onPinGroup: (
    section: SectionCode,
    selectedStudents: Student[],
    leaderId: string
  ) => Promise<void>;
  onDeleteGroup: (group: Group) => Promise<void>;
  onSetGroupLeader: (group: Group, leader: Student) => Promise<void>;
  onOpenEditStudent: (student: Student) => void;
  onAssignStaffRole: (
    email: string,
    role: StaffRole | 'none',
    section: SectionCode | 'ALL',
    claimedByUid?: string
  ) => Promise<void>;
  onExportExcel: () => void;
  onOpenReportPreview: () => void;
  onCopySummary: (summaryText: string) => void;
}

export function AdminDashboard({
  selectedSection,
  onSelectSection,
  sectionTasks,
  allStudents,
  allGroups,
  staffAccessMap,
  isBusy,
  nowMs = Date.now(),
  onInitializePortal,
  onSaveActiveTask,
  onToggleTaskOpen,
  onResetGroups,
  onAddStudent,
  onImportCsvRoster,
  onSyncBundledRoster,
  onToggleParticipation,
  onBulkToggleParticipation,
  onAutoDistribute,
  onMoveStudent,
  onMoveStudentsSection,
  onDeleteStudent,
  onBulkDeleteStudents,
  onPinGroup,
  onDeleteGroup,
  onSetGroupLeader,
  onOpenEditStudent,
  onAssignStaffRole,
  onExportExcel,
  onOpenReportPreview,
  onCopySummary,
}: AdminDashboardProps) {
  const activeTask = sectionTasks[selectedSection] ?? null;
  const effectiveTask = activeTask ?? createDefaultTaskForSection(selectedSection);
  const effectivelyOpen = isTaskEffectivelyOpen(effectiveTask, nowMs);
  const expired = isTaskExpired(effectiveTask, nowMs);

  const [subject, setSubject] = useState(effectiveTask.subject);
  const [workType, setWorkType] = useState<WorkType>(effectiveTask.type);
  const [isOpen, setIsOpen] = useState(effectiveTask.isOpen);
  const [applyToAll, setApplyToAll] = useState(false);
  const [deadlinePreset, setDeadlinePreset] = useState<DeadlinePresetKey>(
    effectiveTask.deadlineAt ? 'custom' : 'none'
  );
  const [customDeadlineInput, setCustomDeadlineInput] = useState<string>(
    toDateTimeLocalInputValue(effectiveTask.deadlineAt)
  );

  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentEmail, setNewStudentEmail] = useState('');
  const [newStudentUniId, setNewStudentUniId] = useState('');

  const [staffEmail, setStaffEmail] = useState('');
  const [staffRoleInput, setStaffRoleInput] = useState<StaffRole>('rep');
  const [staffSectionInput, setStaffSectionInput] = useState<SectionCode>(selectedSection);
  const [showStaffList, setShowStaffList] = useState(false);

  const [showGroupsPanel, setShowGroupsPanel] = useState(false);
  const [showPinBuilder, setShowPinBuilder] = useState(false);
  const [showResetGroupsConfirm, setShowResetGroupsConfirm] = useState(false);
  const [resetScope, setResetScope] = useState<SectionCode | 'ALL'>(selectedSection);
  const [reopenAfterReset, setReopenAfterReset] = useState(true);
  const [pinSearch, setPinSearch] = useState('');
  const [pinSelectedIds, setPinSelectedIds] = useState<string[]>([]);
  const [pinLeaderId, setPinLeaderId] = useState<string>('');
  const [confirmDeleteGroupId, setConfirmDeleteGroupId] = useState<string | null>(null);

  const [showRosterPanel, setShowRosterPanel] = useState(false);
  const [showCsvPanel, setShowCsvPanel] = useState(false);
  const [showAddStudentPanel, setShowAddStudentPanel] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [accountFilter, setAccountFilter] = useState<AccountFilter>('all');

  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [bulkTargetSection, setBulkTargetSection] = useState<SectionCode>(selectedSection);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [confirmDeleteStudentId, setConfirmDeleteStudentId] = useState<string | null>(null);

  const [csvRawText, setCsvRawText] = useState('');
  const [csvFileName, setCsvFileName] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [includeNoEmailRows, setIncludeNoEmailRows] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSubject(effectiveTask.subject);
    setWorkType(effectiveTask.type);
    setIsOpen(effectiveTask.isOpen);
    setDeadlinePreset(effectiveTask.deadlineAt ? 'custom' : 'none');
    setCustomDeadlineInput(toDateTimeLocalInputValue(effectiveTask.deadlineAt));
    setStaffSectionInput(selectedSection);
    setBulkTargetSection(selectedSection);
    setResetScope(selectedSection);
    setShowResetGroupsConfirm(false);
    setSelectedStudentIds([]);
    setPinSelectedIds([]);
    setPinLeaderId('');
    setConfirmDeleteGroupId(null);
    setConfirmDeleteStudentId(null);
    setConfirmBulkDelete(false);
  }, [
    effectiveTask.subject,
    effectiveTask.type,
    effectiveTask.isOpen,
    effectiveTask.deadlineAt,
    selectedSection,
  ]);

  const students = useMemo(
    () => allStudents.filter((s) => s.section === selectedSection),
    [allStudents, selectedSection]
  );

  const groups = useMemo(
    () => allGroups.filter((g) => g.section === selectedSection),
    [allGroups, selectedSection]
  );

  const unassigned = useMemo(() => getUnassignedStudents(students, groups), [students, groups]);
  const sortedGroups = useMemo(() => sortGroupsByNumber(groups), [groups]);
  const nextGroupName = useMemo(
    () => getNextAvailableGroupName(groups, selectedSection),
    [groups, selectedSection]
  );

  const staffList = useMemo(
    () =>
      Object.values(staffAccessMap).sort(
        (a, b) => a.role.localeCompare(b.role) || a.emailLower.localeCompare(b.emailLower)
      ),
    [staffAccessMap]
  );

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    const normQ = normalizeArabicText(studentSearch);
    return students.filter((s) => {
      if (q) {
        const matchesQuery =
          normalizeArabicText(s.name).includes(normQ) ||
          s.email.toLowerCase().includes(q) ||
          s.uniId.toLowerCase().includes(q);
        if (!matchesQuery) return false;
      }

      if (accountFilter === 'allowed') return s.canParticipate;
      if (accountFilter === 'viewer') return !s.canParticipate;
      if (accountFilter === 'verified') return s.verified;
      if (accountFilter === 'unassigned') {
        return s.canParticipate && !getStudentGroup(groups, s.id);
      }
      if (accountFilter === 'staff') {
        const key = s.email ? normalizeEmail(s.email) : '';
        return Boolean(key && staffAccessMap[key]);
      }
      return true;
    });
  }, [students, groups, studentSearch, accountFilter, staffAccessMap]);

  const pinCandidateStudents = useMemo(() => {
    const normQ = normalizeArabicText(pinSearch);
    return students
      .filter((s) => {
        if (!normQ) return true;
        return (
          normalizeArabicText(s.name).includes(normQ) ||
          s.email.toLowerCase().includes(pinSearch.trim().toLowerCase())
        );
      })
      .sort((a, b) => {
        const aInGroup = Boolean(getStudentGroup(groups, a.id));
        const bInGroup = Boolean(getStudentGroup(groups, b.id));
        if (aInGroup !== bInGroup) return aInGroup ? 1 : -1;
        return a.name.localeCompare(b.name, 'ar');
      });
  }, [students, groups, pinSearch]);

  const pinSelectedStudents = useMemo(
    () =>
      pinSelectedIds
        .map((id) => students.find((s) => s.id === id))
        .filter((s): s is Student => Boolean(s)),
    [pinSelectedIds, students]
  );

  const selectedStudentSet = useMemo(() => new Set(selectedStudentIds), [selectedStudentIds]);
  const selectedStudentsList = useMemo(
    () => students.filter((s) => selectedStudentSet.has(s.id)),
    [students, selectedStudentSet]
  );

  const parsedCsv = useMemo(
    () => (csvRawText.trim() ? parseRosterCsv(csvRawText, selectedSection) : null),
    [csvRawText, selectedSection]
  );

  const isRosterExpanded =
    showRosterPanel || studentSearch.trim().length > 0 || accountFilter !== 'all';

  const handleTaskSubmit = (e: FormEvent) => {
    e.preventDefault();
    let nextDeadlineAt: number | null = null;
    if (deadlinePreset === 'custom') {
      nextDeadlineAt = fromDateTimeLocalInputValue(customDeadlineInput);
    } else if (deadlinePreset !== 'none') {
      const matchedPreset = DEADLINE_PRESET_OPTIONS.find((o) => o.key === deadlinePreset);
      if (matchedPreset?.durationMs) {
        nextDeadlineAt = Date.now() + matchedPreset.durationMs;
      }
    }

    onSaveActiveTask(
      {
        ...effectiveTask,
        section: getSectionLabel(selectedSection),
        sectionCode: selectedSection,
        subject,
        type: workType,
        isOpen,
        deadlineAt: nextDeadlineAt,
      },
      applyToAll
    );
  };

  const handleAddStudentSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!newStudentName.trim()) return;
    onAddStudent(newStudentName, selectedSection, newStudentEmail, newStudentUniId);
    setNewStudentName('');
    setNewStudentEmail('');
    setNewStudentUniId('');
  };

  const handleAssignStaffSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidEmailAddress(staffEmail)) return;
    await onAssignStaffRole(
      staffEmail,
      staffRoleInput,
      staffRoleInput === 'admin' ? 'ALL' : staffSectionInput
    );
    setStaffEmail('');
  };

  const handleCsvFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvFileName(file.name);
    setCsvRawText(text);
  };

  const handleDownloadTemplate = () => {
    const content = buildSampleCsvContent(selectedSection);
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `قائمة_طلبة_شعبة_${selectedSection}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmCsvImport = async () => {
    if (!parsedCsv) return;
    const combined = includeNoEmailRows
      ? [...parsedCsv.entries, ...parsedCsv.noEmailEntries]
      : parsedCsv.entries;
    if (combined.length === 0) return;

    await onImportCsvRoster(combined);
    setCsvRawText('');
    setCsvFileName('');
    setShowPasteBox(false);
    setIncludeNoEmailRows(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleTogglePinMember = (studentId: string) => {
    setPinSelectedIds((prev) => {
      if (prev.includes(studentId)) {
        const next = prev.filter((id) => id !== studentId);
        if (pinLeaderId === studentId) {
          setPinLeaderId(next[0] ?? '');
        }
        return next;
      }
      if (prev.length >= MAX_MEMBERS_PER_GROUP) return prev;
      const next = [...prev, studentId];
      if (!pinLeaderId) {
        setPinLeaderId(studentId);
      }
      return next;
    });
  };

  const handleConfirmPinGroup = async () => {
    if (pinSelectedStudents.length === 0) return;
    const leader = pinLeaderId || pinSelectedStudents[0].id;
    await onPinGroup(selectedSection, pinSelectedStudents, leader);
    setPinSelectedIds([]);
    setPinLeaderId('');
    setPinSearch('');
    setShowPinBuilder(false);
    setShowGroupsPanel(true);
  };

  const handleToggleSelectStudent = (id: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
    setConfirmBulkDelete(false);
  };

  const handleToggleSelectAllFiltered = () => {
    const filteredIds = filteredStudents.map((s) => s.id);
    const allSelected =
      filteredIds.length > 0 && filteredIds.every((id) => selectedStudentSet.has(id));
    if (allSelected) {
      setSelectedStudentIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedStudentIds(Array.from(new Set([...selectedStudentIds, ...filteredIds])));
    }
    setConfirmBulkDelete(false);
  };

  const handleCopySectionSummary = () => {
    const sectionLabel = getSectionLabel(selectedSection);
    const lines: string[] = [
      `ملخص مجموعات ${sectionLabel} — ${effectiveTask.subject} (${effectiveTask.type})`,
      `عدد المجموعات: ${sortedGroups.length} | المنضمون: ${students.filter((s) => s.canParticipate).length - unassigned.length} | المتبقون: ${unassigned.length}`,
      '',
    ];
    for (const grp of sortedGroups) {
      const memberNames = grp.memberIds
        .map((id) => {
          const st = getStudentById(students, id);
          return st ? (id === grp.leaderId ? `${st.name} (القائد)` : st.name) : id;
        })
        .join('، ');
      lines.push(`• ${grp.name} (${grp.memberIds.length}/${MAX_MEMBERS_PER_GROUP}): ${memberNames}`);
    }
    if (unassigned.length > 0) {
      lines.push('');
      lines.push(`الطلبة المتبقون بدون مجموعة (${unassigned.length}):`);
      lines.push(unassigned.map((s) => s.name).join('، '));
    }
    onCopySummary(lines.join('\n'));
    setCopiedSummary(true);
    window.setTimeout(() => setCopiedSummary(false), 2000);
  };

  const allowedCount = students.filter((s) => s.canParticipate).length;
  const verifiedCount = students.filter((s) => s.verified).length;
  const joinedCount = useMemo(() => {
    const ids = new Set<string>();
    groups.forEach((g) => g.memberIds.forEach((id) => ids.add(id)));
    return ids.size;
  }, [groups]);
  const totalUniversityStudents = allStudents.length;
  const totalUniversityAllowed = allStudents.filter((s) => s.canParticipate).length;
  const totalUniversityVerified = allStudents.filter((s) => s.verified).length;
  const importTotalCount = parsedCsv
    ? parsedCsv.entries.length + (includeNoEmailRows ? parsedCsv.noEmailEntries.length : 0)
    : 0;

  return (
    <div className="max-w-lg lg:max-w-7xl mx-auto space-y-4 animate-fade-in">
      {/* 1. شريط الإحصاءات العلوي على سطح المكتب */}
      <section className="hidden lg:grid lg:grid-cols-4 gap-3">
        <div className="glass-card rounded-2xl px-4 py-3 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400">إجمالي طلبة المرحلة</p>
            <p className="text-xl font-extrabold text-white tabular-nums mt-0.5">
              {totalUniversityStudents}
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-400">5 شعب</span>
        </div>

        <div className="glass-card rounded-2xl px-4 py-3 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400">مسموح لهم بالمشاركة</p>
            <p className="text-xl font-extrabold text-emerald-300 tabular-nums mt-0.5">
              {totalUniversityAllowed}
            </p>
          </div>
          <UserCheck className="w-5 h-5 text-emerald-400" />
        </div>

        <div className="glass-card rounded-2xl px-4 py-3 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400">المجموعات المشكلة بالكلية</p>
            <p className="text-xl font-extrabold text-sky-300 tabular-nums mt-0.5">
              {allGroups.length}
            </p>
          </div>
          <Layers className="w-5 h-5 text-sky-400" />
        </div>

        <div className="glass-card rounded-2xl px-4 py-3 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-bold text-slate-400">حسابات موثقة والطاقم</p>
            <p className="text-xl font-extrabold text-amber-300 tabular-nums mt-0.5">
              {totalUniversityVerified}{' '}
              <span className="text-xs font-semibold text-slate-400">
                · {staffList.length} مشرف
              </span>
            </p>
          </div>
          <ShieldCheck className="w-5 h-5 text-amber-400" />
        </div>
      </section>

      {/* 2. شريط التبديل بين الشعب (A - B - C - D - المسائي) */}
      <div
        role="tablist"
        aria-label="إدارة الشعب A و B و C و D والشعبة المسائية"
        className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-1.5 rounded-2xl glass-card"
      >
        {SECTION_CODES.map((code) => {
          const secStudentsCount = allStudents.filter((s) => s.section === code).length;
          const secGroupsCount = allGroups.filter((g) => g.section === code).length;
          const isSelected = selectedSection === code;
          return (
            <button
              key={code}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectSection(code)}
              className={`min-h-[50px] px-3 py-2 rounded-xl text-xs font-extrabold transition-colors flex flex-col items-center justify-center whitespace-nowrap shrink-0 ${
                isSelected
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-950/50'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <span>{getSectionLabel(code)}</span>
              <span
                className={`text-[11px] font-semibold tabular-nums mt-0.5 ${
                  isSelected ? 'text-indigo-100' : 'text-slate-400'
                }`}
              >
                {secStudentsCount} طالب · {secGroupsCount} مجموعة
              </span>
            </button>
          );
        })}
      </div>

      {!activeTask && (
        <section className="glass-card rounded-[24px] p-4 sm:p-5 border-indigo-400/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-base font-extrabold text-white flex items-center gap-2">
              <Rocket className="w-5 h-5 text-indigo-400" />
              <span>تهيئة بوابة {getSectionLabel(selectedSection)}</span>
            </h1>
            <p className="text-xs text-slate-300 mt-1">
              اضغط لإنشاء إعدادات المادة الافتراضية لجميع الشعب (A و B و C و D والمسائي).
            </p>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={() =>
              onInitializePortal(selectedSection, selectedSection === 'D' && students.length === 0)
            }
            className="min-h-[44px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors"
          >
            تهيئة الشعب والبدء
          </button>
        </section>
      )}

      {/* الهيكل المنظم لسطح المكتب: شريط الأوامر الجانبي + مساحة العمل المنسدلة الخالية من التكرار */}
      <div className="lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start space-y-4 lg:space-y-0">
        {/* أولاً: عمود الأوامر الجانبية (تعيين الممثلين + مادة اليوم + التوزيع والتصدير) */}
        <aside className="lg:col-span-4 space-y-4">
          {/* 1. تعيين الممثلين والمدراء */}
          <section className="glass-card rounded-[24px] p-5 border-purple-400/25 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-purple-300" />
                <span>أولاً: تعيين الممثلين والمدراء</span>
              </h2>
              {staffList.length > 0 && (
                <button
                  type="button"
                  aria-expanded={showStaffList}
                  onClick={() => setShowStaffList((v) => !v)}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold text-slate-200 flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <span>الطاقم ({staffList.length})</span>
                  {showStaffList ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>

            <p className="text-[11px] text-slate-300 leading-relaxed">
              للممثل صلاحية تصدير كشوفات شعبته وإضافة طالب غير مسجل؛ وللمدير الصلاحية الكاملة.
            </p>

            <form onSubmit={(e) => void handleAssignStaffSubmit(e)} className="space-y-2">
              <label htmlFor="staffAssignEmailInput" className="sr-only">
                البريد الإلكتروني للممثل أو المدير
              </label>
              <input
                id="staffAssignEmailInput"
                type="email"
                dir="ltr"
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                placeholder="email@st.tu.edu.iq"
                className="w-full min-h-[40px] bg-obsidian-900/95 border border-white/10 rounded-xl px-3 text-xs text-white focus:outline-none focus:border-purple-400 text-left"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="الدور الإداري"
                  value={staffRoleInput}
                  onChange={(e) => setStaffRoleInput(e.target.value as StaffRole)}
                  className="min-h-[40px] bg-obsidian-900 border border-white/10 rounded-xl px-2.5 text-xs font-bold text-white"
                >
                  <option value="rep">ممثل شعبة</option>
                  <option value="admin">مدير نظام</option>
                </select>

                {staffRoleInput === 'rep' ? (
                  <select
                    aria-label="الشعبة المخصصة للممثل"
                    value={staffSectionInput}
                    onChange={(e) => setStaffSectionInput(e.target.value as SectionCode)}
                    className="min-h-[40px] bg-obsidian-900 border border-white/10 rounded-xl px-2.5 text-xs font-bold text-white"
                  >
                    {SECTION_CODES.map((code) => (
                      <option key={code} value={code}>
                        {getSectionLabel(code)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="min-h-[40px] bg-white/[0.03] border border-white/10 rounded-xl px-2.5 text-xs font-bold text-purple-200 flex items-center justify-center">
                    جميع الشعب
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={isBusy || !isValidEmailAddress(staffEmail)}
                className="w-full min-h-[40px] rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-45 text-white text-xs font-extrabold transition-colors"
              >
                تعيين الصلاحية
              </button>
            </form>

            {showStaffList && staffList.length > 0 && (
              <div className="divide-y divide-white/[0.06] rounded-xl bg-obsidian-900/80 border border-white/[0.08] max-h-48 overflow-y-auto">
                {staffList.map((stf) => (
                  <div
                    key={stf.id}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <p className="text-white font-bold truncate" dir="ltr">
                        {stf.emailLower}
                      </p>
                      <p className="text-slate-400">
                        {stf.role === 'admin'
                          ? 'مدير النظام'
                          : `ممثل (${stf.section === 'ALL' ? 'الكل' : getSectionLabel(stf.section)})`}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void onAssignStaffRole(stf.emailLower, 'none', 'ALL')}
                      title="إلغاء الصلاحية"
                      aria-label={`إلغاء صلاحية ${stf.emailLower}`}
                      className="min-h-[34px] min-w-[34px] rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 2. إعدادات مادة اليوم وموعد انتهاء التقديم */}
          <section className="glass-card rounded-[24px] p-5 space-y-3 border-indigo-400/25">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-indigo-400" />
                <span>إعدادات مادة اليوم</span>
              </h2>
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void onToggleTaskOpen(selectedSection, !effectivelyOpen, applyToAll)
                }
                title="اضغط للتبديل الفوري لحالة التسجيل دون انتظار"
                className={`min-h-[34px] px-2.5 py-1 rounded-xl text-[11px] font-extrabold flex items-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 ${
                  effectivelyOpen
                    ? 'bg-emerald-500/20 hover:bg-rose-500/25 border border-emerald-400/35 text-emerald-200 hover:text-rose-200'
                    : 'bg-rose-500/20 hover:bg-emerald-500/25 border border-rose-400/35 text-rose-200 hover:text-emerald-200'
                }`}
              >
                {effectivelyOpen ? (
                  <Unlock className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {effectivelyOpen
                    ? 'مفتوح (اضغط للإغلاق)'
                    : expired
                      ? 'منتهي (اضغط للفتح)'
                      : 'مغلق (اضغط للفتح)'}
                </span>
              </button>
            </div>

            {/* مؤشر حالة التسجيل لجميع الشعب الخمس */}
            <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-obsidian-900/90 border border-white/[0.08]">
              {SECTION_CODES.map((code) => {
                const secTask = sectionTasks[code] ?? createDefaultTaskForSection(code);
                const secOpen = isTaskEffectivelyOpen(secTask, nowMs);
                const isSelected = code === selectedSection;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => onSelectSection(code)}
                    title={`${getSectionLabel(code)}: ${secOpen ? 'مفتوح' : 'مغلق'}`}
                    className={`min-h-[30px] px-1 py-1 rounded-lg text-[10px] font-extrabold flex items-center justify-center gap-1 transition-colors ${
                      isSelected
                        ? 'bg-white/10 text-white border border-white/20'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        secOpen ? 'bg-emerald-400' : 'bg-rose-400'
                      }`}
                    />
                    <span>{code === 'M' ? 'مسائي' : code}</span>
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleTaskSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-obsidian-900 border border-white/10">
                <button
                  type="button"
                  onClick={() => setApplyToAll(false)}
                  className={`min-h-[36px] px-2 py-1.5 rounded-lg text-[11px] font-extrabold transition-colors whitespace-nowrap ${
                    !applyToAll
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {getSectionLabel(selectedSection)} فقط
                </button>
                <button
                  type="button"
                  onClick={() => setApplyToAll(true)}
                  className={`min-h-[36px] px-2 py-1.5 rounded-lg text-[11px] font-extrabold transition-colors whitespace-nowrap ${
                    applyToAll
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  تعميم لكل الشعب
                </button>
              </div>

              <div>
                <label
                  htmlFor="adminSubjectInput"
                  className="block text-xs font-semibold text-slate-300 mb-1"
                >
                  اسم المادة المطلوبة
                </label>
                <input
                  id="adminSubjectInput"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full min-h-[40px] bg-obsidian-900/95 border border-white/10 rounded-xl px-3 text-xs font-bold text-white focus:outline-none focus:border-indigo-400"
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {SUBJECT_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setSubject(preset)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                        subject === preset
                          ? 'bg-indigo-500/30 text-indigo-200 border border-indigo-400/40'
                          : 'bg-white/5 text-slate-400 hover:text-white'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="adminTypeSelect"
                  className="block text-xs font-semibold text-slate-300 mb-1"
                >
                  نوع التكليف
                </label>
                <select
                  id="adminTypeSelect"
                  value={workType}
                  onChange={(e) => setWorkType(e.target.value as WorkType)}
                  className="w-full min-h-[40px] bg-obsidian-900/95 border border-white/10 rounded-xl px-3 text-xs font-bold text-white focus:outline-none focus:border-indigo-400"
                >
                  <option value="مشروع بروجكت">مشروع بروجكت</option>
                  <option value="تقرير">تقرير</option>
                  <option value="سمنار">سمنار</option>
                </select>
              </div>

              {/* قائمة موعد انتهاء التقديم (الإغلاق النهائي التلقائي للموقع) */}
              <div className="space-y-2 pt-0.5">
                <label
                  htmlFor="adminDeadlinePreset"
                  className="block text-xs font-semibold text-slate-300 flex items-center gap-1.5"
                >
                  <Clock className="w-3.5 h-3.5 text-amber-300" />
                  <span>موعد انتهاء رابط التقديم (إغلاق نهائي)</span>
                </label>
                <select
                  id="adminDeadlinePreset"
                  value={deadlinePreset}
                  onChange={(e) => {
                    const nextPreset = e.target.value as DeadlinePresetKey;
                    setDeadlinePreset(nextPreset);
                    if (nextPreset === 'custom' && !customDeadlineInput) {
                      setCustomDeadlineInput(
                        toDateTimeLocalInputValue(Date.now() + 24 * 60 * 60 * 1000)
                      );
                    }
                  }}
                  className="w-full min-h-[40px] bg-obsidian-900/95 border border-white/10 rounded-xl px-3 text-xs font-bold text-white focus:outline-none focus:border-amber-400"
                >
                  {DEADLINE_PRESET_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>

                {deadlinePreset === 'custom' && (
                  <div>
                    <label htmlFor="adminCustomDeadlineInput" className="sr-only">
                      تاريخ ووقت انتهاء التقديم المحدد
                    </label>
                    <input
                      id="adminCustomDeadlineInput"
                      type="datetime-local"
                      dir="ltr"
                      value={customDeadlineInput}
                      onChange={(e) => setCustomDeadlineInput(e.target.value)}
                      className="w-full min-h-[40px] bg-obsidian-900/95 border border-amber-400/35 rounded-xl px-3 text-xs font-bold text-white focus:outline-none focus:border-amber-400 text-left"
                    />
                  </div>
                )}

                {effectiveTask.deadlineAt ? (
                  <div
                    className={`rounded-xl px-3 py-2 border text-[11px] flex flex-wrap items-center justify-between gap-1 ${
                      expired
                        ? 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                        : 'bg-amber-500/10 border-amber-400/30 text-amber-200'
                    }`}
                  >
                    <span className="font-bold">
                      {expired
                        ? `انتهى في ${formatDeadlineDateTime(effectiveTask.deadlineAt)}`
                        : `الموعد الحالي: ${formatDeadlineDateTime(effectiveTask.deadlineAt)}`}
                    </span>
                    <span className="font-extrabold tabular-nums">
                      {formatRemainingCountdown(effectiveTask.deadlineAt, nowMs)}
                    </span>
                  </div>
                ) : null}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer min-h-[40px]">
                  <input
                    type="checkbox"
                    checked={isOpen}
                    onChange={(e) => setIsOpen(e.target.checked)}
                    className="w-4 h-4 rounded accent-indigo-500"
                  />
                  <span>فتح التسجيل</span>
                </label>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-extrabold transition-colors whitespace-nowrap shrink-0"
                >
                  {applyToAll ? 'حفظ وتعميم للكل' : 'حفظ الإعدادات'}
                </button>
              </div>
            </form>
          </section>

          {/* 3. التوزيع التلقائي وتصدير الكشوفات */}
          <section className="glass-card rounded-[24px] p-5 border-emerald-400/25 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-white">
                  توزيع وتصدير {getSectionLabel(selectedSection)}
                </h2>
                <p className="text-[11px] text-slate-300 tabular-nums mt-0.5">
                  المتبقون بدون مجموعة: {unassigned.length} طالب
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopySectionSummary}
                className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                {copiedSummary ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300">نُسخ</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ الملخص</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              disabled={isBusy || unassigned.length === 0}
              onClick={onAutoDistribute}
              className={`w-full min-h-[42px] px-3 py-2 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1.5 transition-colors ${
                unassigned.length === 0
                  ? 'bg-white/5 text-slate-400'
                  : 'bg-amber-500 hover:bg-amber-400 text-obsidian-950'
              }`}
            >
              <Shuffle className="w-4 h-4" />
              <span>توزيع عشوائي للمتبقين ({unassigned.length})</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onExportExcel}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span>تصدير Excel</span>
              </button>

              <button
                type="button"
                onClick={onOpenReportPreview}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>طباعة / PDF</span>
              </button>
            </div>
          </section>
        </aside>

        {/* مساحة العمل الرئيسية (ثانياً: المجموعات وتثبيتها · ثالثاً: إدارة قوائم وطلبة الشعبة) */}
        <div className="lg:col-span-8 space-y-4">
          {/* ثانياً: مجموعات الشعبة (منسدلة داخل زر + تثبيت + تصفير سريع وتصدير) */}
          <section className="glass-card rounded-[24px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-400" />
                  <span className="tabular-nums">
                    ثانياً: مجموعات {getSectionLabel(selectedSection)} ({sortedGroups.length}/
                    {MAX_GROUPS})
                  </span>
                </h2>
                <p className="text-xs text-slate-400 mt-1 tabular-nums">
                  {joinedCount} طالب منضم · {unassigned.length} متاح · {verifiedCount} موثق بالحساب
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onExportExcel}
                  title="تصدير سريع إلى Excel"
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-400/30 text-emerald-200 text-xs font-extrabold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenReportPreview}
                  title="معاينة وطباعة PDF سريعة"
                  className="min-h-[40px] px-3 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/30 text-indigo-200 text-xs font-extrabold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>

                {allGroups.length > 0 && (
                  <button
                    type="button"
                    disabled={isBusy}
                    aria-expanded={showResetGroupsConfirm}
                    onClick={() => {
                      setResetScope(sortedGroups.length > 0 ? selectedSection : 'ALL');
                      setShowResetGroupsConfirm((v) => !v);
                    }}
                    className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 ${
                      showResetGroupsConfirm
                        ? 'bg-rose-600 text-white'
                        : 'bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-200'
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>تصفير المجموعات</span>
                  </button>
                )}

                <button
                  type="button"
                  aria-expanded={showPinBuilder}
                  onClick={() => setShowPinBuilder((v) => !v)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    showPinBuilder
                      ? 'bg-emerald-600 text-white'
                      : 'bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-200'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>تثبيت مجموعة جديدة</span>
                  {showPinBuilder ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  aria-expanded={showGroupsPanel}
                  onClick={() => setShowGroupsPanel((v) => !v)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    showGroupsPanel
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>
                    {showGroupsPanel
                      ? `إخفاء المجموعات (${sortedGroups.length})`
                      : `عرض المجموعات (${sortedGroups.length})`}
                  </span>
                  {showGroupsPanel ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* لوحة تأكيد تصفير وحل جميع المجموعات بطريقة سريعة وآمنة */}
            {showResetGroupsConfirm && allGroups.length > 0 && (
              <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-400/35 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-extrabold text-rose-200 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>تصفير وحل المجموعات وإرجاع الطلبة لقائمة غير المنضمين</span>
                    </h3>
                    <p className="text-[11px] text-slate-300 mt-1">
                      تبقى أسماء الطلبة وإيميلاتهم محفوظة بالكامل، وتُحذف المجموعات المشكلة فقط لتبدأ جولة تشكيل جديدة فوراً.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={sortedGroups.length === 0}
                    onClick={() => setResetScope(selectedSection)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors disabled:opacity-40 ${
                      resetScope !== 'ALL'
                        ? 'bg-rose-600 border-rose-400 text-white'
                        : 'bg-obsidian-950/75 border-white/10 text-slate-200 hover:bg-white/5'
                    }`}
                  >
                    تصفير {getSectionLabel(selectedSection)} فقط ({sortedGroups.length} مجموعة)
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetScope('ALL')}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors ${
                      resetScope === 'ALL'
                        ? 'bg-rose-600 border-rose-400 text-white'
                        : 'bg-obsidian-950/75 border-white/10 text-slate-200 hover:bg-white/5'
                    }`}
                  >
                    تصفير جميع الشعب بالكامل ({allGroups.length} مجموعة)
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reopenAfterReset}
                      onChange={(e) => setReopenAfterReset(e.target.checked)}
                      className="w-4 h-4 accent-emerald-500 rounded"
                    />
                    <span>إعادة فتح التسجيل تلقائياً بعد التصفير</span>
                  </label>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowResetGroupsConfirm(false)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200"
                    >
                      تراجع
                    </button>
                    <button
                      type="button"
                      disabled={
                        isBusy ||
                        (resetScope === 'ALL' ? allGroups.length === 0 : sortedGroups.length === 0)
                      }
                      onClick={async () => {
                        await onResetGroups(resetScope, reopenAfterReset);
                        setShowResetGroupsConfirm(false);
                      }}
                      className="min-h-[38px] px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-45 text-white text-xs font-extrabold flex items-center gap-1.5 transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>
                        تأكيد التصفير (
                        {resetScope === 'ALL' ? allGroups.length : sortedGroups.length})
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* منشئ وتثبيت المجموعة الرئيسية من قائمة الطلبة */}
            {showPinBuilder && (
              <div className="p-4 rounded-2xl bg-emerald-500/[0.07] border border-emerald-400/25 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-extrabold text-white flex items-center gap-1.5">
                      <Lock className="w-4 h-4 text-emerald-300" />
                      <span>
                        تثبيت قائمة طلاب في مجموعة رسمية ({nextGroupName ?? 'مكتمل'})
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      اختر من 1 إلى 4 طلبة من {getSectionLabel(selectedSection)} وحدد القائد، ليقوم النظام بتثبيتهم تلقائياً في المجموعة.
                    </p>
                  </div>
                  <span className="text-xs font-extrabold text-emerald-300 tabular-nums">
                    {pinSelectedStudents.length}/{MAX_MEMBERS_PER_GROUP} محدد
                  </span>
                </div>

                <div className="relative">
                  <label htmlFor="pinGroupStudentSearch" className="sr-only">
                    ابحث عن طالب لإضافته إلى المجموعة المثبتة
                  </label>
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="pinGroupStudentSearch"
                    type="text"
                    value={pinSearch}
                    onChange={(e) => setPinSearch(e.target.value)}
                    placeholder="ابحث باسم الطالب لإضافته وتثبيته في المجموعة..."
                    className="w-full min-h-[40px] bg-obsidian-950/90 border border-white/10 rounded-xl pr-9 pl-3 text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>

                {pinSelectedStudents.length > 0 && (
                  <div className="p-3 rounded-xl bg-obsidian-950/80 border border-white/10 space-y-2">
                    <p className="text-[11px] font-bold text-slate-300">
                      الأعضاء المختارون للتثبيت (اضغط لاختيار القائد):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {pinSelectedStudents.map((st) => {
                        const isLeader = (pinLeaderId || pinSelectedStudents[0].id) === st.id;
                        return (
                          <div
                            key={st.id}
                            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold ${
                              isLeader
                                ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                                : 'bg-white/5 border-white/10 text-white'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setPinLeaderId(st.id)}
                              title="تعيين كقائد للمجموعة"
                              className="flex items-center gap-1 hover:text-amber-300"
                            >
                              <Crown className="w-3 h-3" />
                              <span>{st.name}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTogglePinMember(st.id)}
                              aria-label={`إزالة ${st.name}`}
                              className="text-slate-400 hover:text-rose-300"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="max-h-52 overflow-y-auto divide-y divide-white/[0.06] rounded-xl bg-obsidian-950/75 border border-white/[0.08]">
                  {pinCandidateStudents.map((st) => {
                    const checked = pinSelectedIds.includes(st.id);
                    const existingGrp = getStudentGroup(groups, st.id);
                    const disabled =
                      !checked && pinSelectedIds.length >= MAX_MEMBERS_PER_GROUP;
                    return (
                      <label
                        key={st.id}
                        className={`px-3 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer hover:bg-white/[0.03] ${
                          disabled ? 'opacity-45 cursor-not-allowed' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={disabled}
                            onChange={() => handleTogglePinMember(st.id)}
                            className="w-4 h-4 accent-emerald-500 shrink-0"
                          />
                          <span className="font-bold text-white truncate">{st.name}</span>
                        </div>
                        <span
                          className={`text-[11px] shrink-0 ${
                            existingGrp ? 'text-amber-300' : 'text-emerald-300'
                          }`}
                        >
                          {existingGrp ? `حالياً: ${existingGrp.name}` : 'متاح'}
                        </span>
                      </label>
                    );
                  })}
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPinSelectedIds([]);
                      setPinLeaderId('');
                      setShowPinBuilder(false);
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || pinSelectedStudents.length === 0 || !nextGroupName}
                    onClick={() => void handleConfirmPinGroup()}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-extrabold flex items-center gap-1.5 transition-colors"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      تثبيت القائمة في {nextGroupName ?? 'المجموعة'} ({pinSelectedStudents.length})
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* قائمة المجموعات القابلة للفتح والإغلاق مع أوامر الإدارة المباشرة */}
            {showGroupsPanel && (
              sortedGroups.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  لا توجد مجموعات مسجلة في {getSectionLabel(selectedSection)} حالياً.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  {sortedGroups.map((grp) => {
                    const isConfirmingDelete = confirmDeleteGroupId === grp.id;
                    return (
                      <div
                        key={grp.id}
                        className="p-4 rounded-2xl bg-obsidian-900/75 border border-white/[0.08] space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.06]">
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-indigo-300 text-sm tabular-nums">
                              {grp.name}
                            </span>
                            <span className="text-xs font-bold text-slate-400 tabular-nums">
                              ({grp.memberIds.length}/{MAX_MEMBERS_PER_GROUP})
                            </span>
                          </div>

                          {!isConfirmingDelete ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmDeleteGroupId(grp.id)}
                              title="حل المجموعة وإخراج الأعضاء"
                              className="min-h-[32px] px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-[11px] font-bold flex items-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>حل المجموعة</span>
                            </button>
                          ) : (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setConfirmDeleteGroupId(null);
                                  void onDeleteGroup(grp);
                                }}
                                className="min-h-[30px] px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-extrabold"
                              >
                                تأكيد الحل
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteGroupId(null)}
                                className="min-h-[30px] px-2 py-1 rounded-lg bg-white/10 text-slate-200 text-[11px] font-bold"
                              >
                                تراجع
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          {grp.memberIds.map((id) => {
                            const member = getStudentById(students, id);
                            const isLeader = id === grp.leaderId;
                            if (!member) {
                              return (
                                <p key={id} className="text-xs text-slate-400">
                                  {id}
                                </p>
                              );
                            }
                            return (
                              <div
                                key={id}
                                className="flex items-center justify-between gap-2 text-xs py-1 px-2 rounded-lg bg-white/[0.02]"
                              >
                                <button
                                  type="button"
                                  onClick={() => onOpenEditStudent(member)}
                                  className="text-right font-bold text-slate-100 hover:text-indigo-300 truncate flex items-center gap-1.5 min-w-0"
                                >
                                  {isLeader && (
                                    <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                  )}
                                  <span className="truncate">{member.name}</span>
                                </button>
                                <div className="flex items-center gap-1 shrink-0">
                                  {!isLeader && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => void onSetGroupLeader(grp, member)}
                                      title="تعيين كقائد"
                                      className="min-h-[28px] px-2 rounded-md bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-[10px] font-bold"
                                    >
                                      قائد
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => onMoveStudent(member, 'none')}
                                    title="إخراج من المجموعة"
                                    aria-label={`إخراج ${member.name} من ${grp.name}`}
                                    className="min-h-[28px] px-1.5 rounded-md bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-200"
                                  >
                                    <UserMinus className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {grp.memberIds.length < MAX_MEMBERS_PER_GROUP && unassigned.length > 0 && (
                          <div className="pt-1">
                            <label htmlFor={`quick-add-grp-${grp.id}`} className="sr-only">
                              إضافة طالب إلى {grp.name}
                            </label>
                            <select
                              id={`quick-add-grp-${grp.id}`}
                              disabled={isBusy}
                              value=""
                              onChange={(e) => {
                                const target = students.find((s) => s.id === e.target.value);
                                if (target) onMoveStudent(target, grp.id);
                              }}
                              className="w-full min-h-[36px] bg-obsidian-950 border border-white/10 rounded-xl px-2.5 text-[11px] font-bold text-indigo-200"
                            >
                              <option value="">+ إضافة طالب متبقٍ إلى {grp.name}...</option>
                              {unassigned.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </section>

          {/* ثالثاً: إدارة قوائم وطلبة الشعبة (أدوات منسدلة + أوامر نقل وتعديل شاملة) */}
          <section className="glass-card rounded-[24px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
                  <ArrowLeftRight className="w-4 h-4 text-sky-400" />
                  <span className="tabular-nums">
                    ثالثاً: إدارة قوائم وطلبة {getSectionLabel(selectedSection)} ({students.length})
                  </span>
                </h2>
                <p className="text-xs text-slate-400 mt-1 tabular-nums">
                  {allowedCount} مسموح لهم · {students.length - allowedCount} مشاهدة فقط
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-expanded={showAddStudentPanel}
                  onClick={() => setShowAddStudentPanel((v) => !v)}
                  className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    showAddStudentPanel
                      ? 'bg-sky-600 text-white'
                      : 'bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>إضافة طالب</span>
                </button>

                <button
                  type="button"
                  aria-expanded={showCsvPanel}
                  onClick={() => setShowCsvPanel((v) => !v)}
                  className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    showCsvPanel
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200'
                  }`}
                >
                  <FileUp className="w-3.5 h-3.5" />
                  <span>استيراد CSV / ربط القائمة</span>
                </button>

                <button
                  type="button"
                  aria-expanded={isRosterExpanded}
                  onClick={() => {
                    if (isRosterExpanded && (studentSearch || accountFilter !== 'all')) {
                      setStudentSearch('');
                      setAccountFilter('all');
                      setShowRosterPanel(false);
                    } else {
                      setShowRosterPanel((v) => !v);
                    }
                  }}
                  className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    isRosterExpanded
                      ? 'bg-indigo-600 text-white'
                      : 'bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/30 text-indigo-100'
                  }`}
                >
                  <span>
                    {isRosterExpanded
                      ? `إخفاء قائمة الطلاب (${filteredStudents.length})`
                      : `عرض قائمة الطلاب (${students.length})`}
                  </span>
                  {isRosterExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* درج إضافة طالب جديد */}
            {showAddStudentPanel && (
              <form
                onSubmit={handleAddStudentSubmit}
                className="p-4 rounded-2xl bg-sky-500/[0.07] border border-sky-400/25 grid grid-cols-1 sm:grid-cols-12 gap-2"
              >
                <div className="sm:col-span-4">
                  <label htmlFor="adminNewStudentInput" className="sr-only">
                    اسم الطالب الكامل
                  </label>
                  <input
                    id="adminNewStudentInput"
                    type="text"
                    value={newStudentName}
                    onChange={(e) => setNewStudentName(e.target.value)}
                    placeholder="الاسم الكامل للطالب..."
                    className="w-full min-h-[42px] bg-obsidian-950/90 border border-white/10 rounded-xl px-3 text-xs text-white focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label htmlFor="adminNewStudentEmail" className="sr-only">
                    البريد الجامعي أو Google
                  </label>
                  <input
                    id="adminNewStudentEmail"
                    type="email"
                    dir="ltr"
                    value={newStudentEmail}
                    onChange={(e) => setNewStudentEmail(e.target.value)}
                    placeholder="student@st.tu.edu.iq"
                    className="w-full min-h-[42px] bg-obsidian-950/90 border border-white/10 rounded-xl px-3 text-xs text-white focus:outline-none focus:border-sky-400 text-left"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="adminNewStudentUniId" className="sr-only">
                    الرقم الجامعي
                  </label>
                  <input
                    id="adminNewStudentUniId"
                    type="text"
                    dir="ltr"
                    value={newStudentUniId}
                    onChange={(e) => setNewStudentUniId(e.target.value)}
                    placeholder="CE-101"
                    className="w-full min-h-[42px] bg-obsidian-950/90 border border-white/10 rounded-xl px-3 text-xs text-white focus:outline-none focus:border-sky-400 text-left"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isBusy || !newStudentName.trim()}
                  className="sm:col-span-2 min-h-[42px] px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-1 transition-colors"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>إضافة</span>
                </button>
              </form>
            )}

            {/* درج استيراد CSV ومزامنة القائمة الرسمية */}
            {showCsvPanel && (
              <div className="p-4 rounded-2xl bg-indigo-500/[0.08] border border-indigo-400/25 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-xs font-extrabold text-white flex items-center gap-1.5">
                      <FileUp className="w-4 h-4 text-indigo-300 shrink-0" />
                      <span>استيراد قوائم CSV (الأسماء والإيميلات الجامعية والشعب)</span>
                    </h3>
                    <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                      يدعم الملف الموحد لكل الشعب (A, B, C, D, مسائي). أصحاب الإيميل الجامعي يُفعل لهم الانضمام تلقائياً.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadTemplate}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-bold flex items-center gap-1.5 shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>نموذج CSV</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileInputRef}
                    id="csvRosterFileInput"
                    type="file"
                    accept=".csv,.txt,text/csv"
                    onChange={handleCsvFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5"
                  >
                    <FileUp className="w-4 h-4" />
                    <span>{csvFileName ? `تم اختيار: ${csvFileName}` : 'رفع ملف CSV'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowPasteBox((v) => !v)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-obsidian-950/90 hover:bg-obsidian-800 border border-white/10 text-slate-200 text-xs font-bold"
                  >
                    {showPasteBox ? 'إخفاء مربع اللصق' : 'لصق نص CSV'}
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onSyncBundledRoster()}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 disabled:opacity-50 border border-emerald-400/35 text-emerald-200 text-xs font-extrabold flex items-center gap-1.5"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>ربط القائمة الرسمية المرفقة (372 طالب)</span>
                  </button>
                </div>

                {showPasteBox && (
                  <div>
                    <label
                      htmlFor="csvPasteTextarea"
                      className="block text-xs font-semibold text-slate-300 mb-1"
                    >
                      ألصق محتوى CSV هنا
                    </label>
                    <textarea
                      id="csvPasteTextarea"
                      rows={4}
                      dir="auto"
                      value={csvRawText}
                      onChange={(e) => setCsvRawText(e.target.value)}
                      placeholder={'الاسم_الكامل,البريد_الجامعي,الشعبة\nعلي حسين علوان,ali@st.tu.edu.iq,D'}
                      className="w-full rounded-xl bg-obsidian-950/90 border border-white/10 p-3 text-xs text-white focus:outline-none focus:border-indigo-400"
                    />
                  </div>
                )}

                {parsedCsv && (
                  <div className="rounded-xl bg-obsidian-950/85 border border-white/10 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-extrabold text-emerald-300 tabular-nums">
                        لديهم إيميل (مسموح لهم): {parsedCsv.entries.length} طالب
                      </span>
                      {parsedCsv.noEmailEntries.length > 0 && (
                        <span className="font-bold text-sky-300 tabular-nums">
                          بدون إيميل (مشاهدة فقط): {parsedCsv.noEmailEntries.length}
                        </span>
                      )}
                      {parsedCsv.skipped.length > 0 && (
                        <span className="font-bold text-amber-300 tabular-nums">
                          صفوف متجاوزة: {parsedCsv.skipped.length}
                        </span>
                      )}
                    </div>

                    {parsedCsv.noEmailEntries.length > 0 && (
                      <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={includeNoEmailRows}
                          onChange={(e) => setIncludeNoEmailRows(e.target.checked)}
                          className="w-4 h-4 accent-indigo-500"
                        />
                        <span>
                          تضمين الطلبة الذين بدون بريد إلكتروني ({parsedCsv.noEmailEntries.length}) للمشاهدة فقط
                        </span>
                      </label>
                    )}

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setCsvRawText('');
                          setCsvFileName('');
                          setIncludeNoEmailRows(false);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold"
                      >
                        مسح
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || importTotalCount === 0}
                        onClick={() => void handleConfirmCsvImport()}
                        className="min-h-[38px] px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-1.5"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>اعتماد واستيراد ({importTotalCount})</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* شريط البحث والفلاتر الفوري (يظهر دائماً للبحث السريع ويفتح القائمة تلقائياً عند الكتابة) */}
            {students.length > 0 && (
              <div className="space-y-2.5">
                <div className="relative">
                  <label htmlFor="adminStudentSearch" className="sr-only">
                    ابحث باسم الطالب أو الإيميل لنقله أو تعديله
                  </label>
                  <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="adminStudentSearch"
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="ابحث باسم الطالب أو الإيميل للتحكم السريع أو النقل..."
                    className="w-full min-h-[42px] bg-obsidian-900/95 border border-white/10 rounded-xl pr-10 pl-9 text-xs text-white focus:outline-none focus:border-indigo-400"
                  />
                  {studentSearch && (
                    <button
                      type="button"
                      onClick={() => setStudentSearch('')}
                      aria-label="مسح البحث"
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all', 'الكل'],
                      ['allowed', 'مسموح'],
                      ['viewer', 'مشاهدة فقط'],
                      ['unassigned', 'بدون مجموعة'],
                      ['verified', 'موثق بالحساب'],
                      ['staff', 'الممثلون والمدراء'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setAccountFilter(key)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                        accountFilter === key
                          ? 'bg-indigo-600 text-white'
                          : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* قائمة الطلبة القابلة للفتح والإغلاق داخل الزر */}
            {!isRosterExpanded ? (
              <div className="p-4 rounded-2xl bg-obsidian-900/50 border border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-300">
                  القائمة مطوية للحفاظ على وضوح لوحة الإدارة. اضغط{' '}
                  <strong className="text-white">«عرض قائمة الطلاب»</strong> أو ابحث بالاسم بالأعلى لإظهارها.
                </p>
                <button
                  type="button"
                  onClick={() => setShowRosterPanel(true)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <span>إظهار القائمة ({students.length})</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : filteredStudents.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                {students.length === 0
                  ? `لا يوجد طلاب مسجلون في ${getSectionLabel(selectedSection)} بعد.`
                  : 'لا توجد نتائج مطابقة للبحث أو الفلتر.'}
              </p>
            ) : (
              <>
                {/* شريط الأوامر الجماعية عند تحديد طالب أو أكثر */}
                {selectedStudentsList.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-indigo-600/15 border border-indigo-400/35 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-white tabular-nums">
                        تم تحديد {selectedStudentsList.length} طالب
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStudentIds([]);
                          setConfirmBulkDelete(false);
                        }}
                        className="text-[11px] font-bold text-slate-300 hover:text-white underline"
                      >
                        إلغاء التحديد
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* نقل الشعبة الجماعي */}
                      <div className="flex items-center gap-1.5">
                        <select
                          aria-label="الشعبة المستهدفة للنقل الجماعي"
                          value={bulkTargetSection}
                          onChange={(e) => setBulkTargetSection(e.target.value as SectionCode)}
                          className="min-h-[36px] bg-obsidian-950 border border-white/15 rounded-xl px-2.5 text-xs font-bold text-white"
                        >
                          {SECTION_CODES.map((code) => (
                            <option key={code} value={code}>
                              {getSectionLabel(code)}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={isBusy || bulkTargetSection === selectedSection}
                          onClick={async () => {
                            await onMoveStudentsSection(selectedStudentsList, bulkTargetSection);
                            setSelectedStudentIds([]);
                          }}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-45 text-white text-xs font-extrabold whitespace-nowrap"
                        >
                          نقل للشعبة
                        </button>
                      </div>

                      {/* تثبيت المحددين كمجموعة (1-4 طلاب) */}
                      {selectedStudentsList.length <= MAX_MEMBERS_PER_GROUP && nextGroupName && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            await onPinGroup(
                              selectedSection,
                              selectedStudentsList,
                              selectedStudentsList[0].id
                            );
                            setSelectedStudentIds([]);
                          }}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-extrabold flex items-center gap-1 whitespace-nowrap"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>تثبيت كمجموعة {nextGroupName}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          await onBulkToggleParticipation(selectedStudentsList, true);
                          setSelectedStudentIds([]);
                        }}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 text-xs font-bold whitespace-nowrap"
                      >
                        تفعيل
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          await onBulkToggleParticipation(selectedStudentsList, false);
                          setSelectedStudentIds([]);
                        }}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-xs font-bold whitespace-nowrap"
                      >
                        مشاهدة فقط
                      </button>

                      {!confirmBulkDelete ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmBulkDelete(true)}
                          className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 text-xs font-bold whitespace-nowrap"
                        >
                          حذف المحددين
                        </button>
                      ) : (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={async () => {
                              await onBulkDeleteStudents(selectedStudentsList);
                              setSelectedStudentIds([]);
                              setConfirmBulkDelete(false);
                            }}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-extrabold flex items-center gap-1"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>تأكيد الحذف</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmBulkDelete(false)}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white/10 text-slate-200 text-xs font-bold"
                          >
                            تراجع
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* جدول الأوامر الإدارية على سطح المكتب (Desktop >= md) */}
                <div className="hidden md:block overflow-x-auto rounded-2xl border border-white/[0.08] bg-obsidian-900/65">
                  <table className="w-full text-right text-xs border-collapse">
                    <thead>
                      <tr className="bg-white/[0.04] text-slate-300 border-b border-white/[0.08]">
                        <th className="px-3 py-2.5 w-10">
                          <input
                            type="checkbox"
                            aria-label="تحديد جميع الطلبة الظاهرين"
                            checked={
                              filteredStudents.length > 0 &&
                              filteredStudents.every((s) => selectedStudentSet.has(s.id))
                            }
                            onChange={handleToggleSelectAllFiltered}
                            className="w-4 h-4 accent-indigo-500"
                          />
                        </th>
                        <th className="px-3 py-2.5 font-extrabold">الطالب والرقم</th>
                        <th className="px-3 py-2.5 font-extrabold">البريد الإلكتروني</th>
                        <th className="px-3 py-2.5 font-extrabold">نقل الشعبة</th>
                        <th className="px-3 py-2.5 font-extrabold">المجموعة</th>
                        <th className="px-3 py-2.5 font-extrabold">المشاركة والدور</th>
                        <th className="px-3 py-2.5 font-extrabold text-left">الأوامر</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {filteredStudents.map((st) => {
                        const stGroup = getStudentGroup(groups, st.id);
                        const emailLower = st.email ? normalizeEmail(st.email) : '';
                        const hasEmail = Boolean(emailLower && isValidEmailAddress(emailLower));
                        const staffEntry = emailLower ? staffAccessMap[emailLower] : undefined;
                        const isSuperAdmin = isBootstrappedAdminEmail(emailLower);
                        const currentRoleValue: StaffRole | 'none' = isSuperAdmin
                          ? 'admin'
                          : staffEntry?.role ?? 'none';
                        const isConfirmingRowDelete = confirmDeleteStudentId === st.id;

                        return (
                          <tr
                            key={st.id}
                            className={`transition-colors ${
                              selectedStudentSet.has(st.id)
                                ? 'bg-indigo-500/10'
                                : 'hover:bg-white/[0.025]'
                            }`}
                          >
                            <td className="px-3 py-2.5">
                              <input
                                type="checkbox"
                                aria-label={`تحديد ${st.name}`}
                                checked={selectedStudentSet.has(st.id)}
                                onChange={() => handleToggleSelectStudent(st.id)}
                                className="w-4 h-4 accent-indigo-500"
                              />
                            </td>

                            <td className="px-3 py-2.5">
                              <p className="font-bold text-white">{st.name}</p>
                              <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                                {st.verified ? 'موثق بالحساب' : 'غير موثق'}
                                {st.uniId ? ` · ${st.uniId}` : ''}
                              </p>
                            </td>

                            <td className="px-3 py-2.5 max-w-[190px]">
                              <p className="text-slate-300 truncate" dir="ltr">
                                {st.email || 'بدون بريد إلكتروني'}
                              </p>
                            </td>

                            {/* نقل الشعبة مباشرة */}
                            <td className="px-3 py-2.5">
                              <label htmlFor={`sec-desk-${st.id}`} className="sr-only">
                                نقل {st.name} إلى شعبة أخرى
                              </label>
                              <select
                                id={`sec-desk-${st.id}`}
                                disabled={isBusy}
                                value={st.section}
                                onChange={(e) =>
                                  void onMoveStudentsSection([st], e.target.value as SectionCode)
                                }
                                className="min-h-[34px] bg-obsidian-950 border border-white/10 rounded-lg px-2 py-1 text-xs font-bold text-sky-200"
                              >
                                {SECTION_CODES.map((code) => (
                                  <option key={code} value={code}>
                                    {code === 'M' ? 'مسائي' : `شعبة ${code}`}
                                  </option>
                                ))}
                              </select>
                            </td>

                            {/* نقل المجموعة مباشرة */}
                            <td className="px-3 py-2.5">
                              <label htmlFor={`move-desk-${st.id}`} className="sr-only">
                                تغيير مجموعة {st.name}
                              </label>
                              <select
                                id={`move-desk-${st.id}`}
                                disabled={isBusy}
                                value={stGroup ? stGroup.id : 'none'}
                                onChange={(e) => onMoveStudent(st, e.target.value)}
                                className="min-h-[34px] bg-obsidian-950 border border-white/10 rounded-lg px-2 py-1 text-xs text-white"
                              >
                                <option value="none">بدون</option>
                                {sortedGroups.map((g) => (
                                  <option key={g.id} value={g.id}>
                                    {g.name} ({g.memberIds.length}/4)
                                  </option>
                                ))}
                              </select>
                            </td>

                            {/* المشاركة والدور مباشرة */}
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy || !st.email}
                                  onClick={() => onToggleParticipation(st, !st.canParticipate)}
                                  title={
                                    st.canParticipate
                                      ? 'تحويل إلى مشاهدة فقط'
                                      : 'السماح بالمشاركة'
                                  }
                                  className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-35 flex items-center gap-1 whitespace-nowrap ${
                                    st.canParticipate
                                      ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200'
                                      : 'bg-white/5 hover:bg-white/10 text-slate-300'
                                  }`}
                                >
                                  {st.canParticipate ? (
                                    <>
                                      <UserCheck className="w-3 h-3" />
                                      <span>مسموح</span>
                                    </>
                                  ) : (
                                    <>
                                      <Eye className="w-3 h-3" />
                                      <span>مشاهدة</span>
                                    </>
                                  )}
                                </button>

                                <select
                                  aria-label={`دور ${st.name}`}
                                  disabled={isBusy || !hasEmail || isSuperAdmin}
                                  value={currentRoleValue}
                                  onChange={(e) => {
                                    const nextRole = e.target.value as StaffRole | 'none';
                                    void onAssignStaffRole(
                                      st.email,
                                      nextRole,
                                      nextRole === 'admin' ? 'ALL' : st.section,
                                      st.claimedByUid
                                    );
                                  }}
                                  className="min-h-[32px] bg-obsidian-950 border border-white/10 rounded-lg px-2 text-[11px] font-bold text-purple-200 disabled:opacity-40"
                                >
                                  <option value="none">طالب</option>
                                  <option value="rep">ممثل</option>
                                  <option value="admin">مدير</option>
                                </select>
                              </div>
                            </td>

                            {/* أوامر التعديل الكامل والحذف */}
                            <td className="px-3 py-2.5">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => onOpenEditStudent(st)}
                                  className="min-h-[32px] px-2.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/25 text-indigo-200 text-[11px] font-bold flex items-center gap-1 whitespace-nowrap"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>تعديل</span>
                                </button>

                                {!isConfirmingRowDelete ? (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => setConfirmDeleteStudentId(st.id)}
                                    title="إزالة الطالب من القائمة"
                                    aria-label={`حذف ${st.name}`}
                                    className="min-h-[32px] px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-[11px] font-bold flex items-center gap-1"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                ) : (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={async () => {
                                        await onDeleteStudent(st);
                                        setConfirmDeleteStudentId(null);
                                      }}
                                      className="min-h-[32px] px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-extrabold"
                                    >
                                      حذف؟
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteStudentId(null)}
                                      className="min-h-[32px] px-1.5 py-1 rounded-lg bg-white/10 text-slate-200 text-[11px]"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* بطاقات الهاتف (Mobile < md) */}
                <div className="md:hidden divide-y divide-white/[0.06] rounded-2xl bg-obsidian-900/60 border border-white/[0.06]">
                  {filteredStudents.map((st) => {
                    const stGroup = getStudentGroup(groups, st.id);
                    const emailLower = st.email ? normalizeEmail(st.email) : '';
                    const staffEntry = emailLower ? staffAccessMap[emailLower] : undefined;
                    return (
                      <div key={st.id} className="p-3 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <label className="flex items-start gap-2 min-w-0 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={selectedStudentSet.has(st.id)}
                              onChange={() => handleToggleSelectStudent(st.id)}
                              className="w-4 h-4 mt-0.5 accent-indigo-500 shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-xs font-bold text-white truncate">{st.name}</p>
                                {staffEntry && (
                                  <span className="text-[11px] font-bold text-purple-300">
                                    · {staffEntry.role === 'admin' ? 'مدير' : 'ممثل'}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-400 truncate mt-0.5" dir="ltr">
                                {st.email || 'بدون بريد إلكتروني'}
                              </p>
                            </div>
                          </label>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onOpenEditStudent(st)}
                            className="min-h-[36px] px-2.5 py-1 rounded-xl bg-indigo-500/20 border border-indigo-400/25 text-indigo-200 text-xs font-bold flex items-center gap-1 shrink-0"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>إدارة</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5">
                          <select
                            aria-label={`شعبة ${st.name}`}
                            disabled={isBusy}
                            value={st.section}
                            onChange={(e) =>
                              void onMoveStudentsSection([st], e.target.value as SectionCode)
                            }
                            className="min-h-[36px] bg-obsidian-950 border border-white/10 rounded-xl px-2 text-[11px] font-bold text-sky-200"
                          >
                            {SECTION_CODES.map((code) => (
                              <option key={code} value={code}>
                                {code === 'M' ? 'مسائي' : `شعبة ${code}`}
                              </option>
                            ))}
                          </select>

                          <select
                            aria-label={`مجموعة ${st.name}`}
                            disabled={isBusy}
                            value={stGroup ? stGroup.id : 'none'}
                            onChange={(e) => onMoveStudent(st, e.target.value)}
                            className="min-h-[36px] bg-obsidian-950 border border-white/10 rounded-xl px-2 text-[11px] text-white"
                          >
                            <option value="none">بدون</option>
                            {sortedGroups.map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.name}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            disabled={isBusy || !st.email}
                            onClick={() => onToggleParticipation(st, !st.canParticipate)}
                            className={`min-h-[36px] px-2 py-1 rounded-xl text-[11px] font-bold disabled:opacity-35 flex items-center justify-center gap-1 ${
                              st.canParticipate
                                ? 'bg-amber-500/15 text-amber-200'
                                : 'bg-emerald-500/15 text-emerald-200'
                            }`}
                          >
                            {st.canParticipate ? (
                              <>
                                <UserX className="w-3 h-3" />
                                <span>إيقاف</span>
                              </>
                            ) : (
                              <>
                                <Plus className="w-3 h-3" />
                                <span>تفعيل</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
