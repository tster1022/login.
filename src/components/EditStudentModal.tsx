import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Save,
  Shield,
  Trash2,
  Unlink,
  UserCog,
  X,
} from 'lucide-react';
import { isBootstrappedAdminEmail } from '../firebase';
import {
  SECTION_CODES,
  type Group,
  type SectionCode,
  type StaffAccess,
  type StaffRole,
  type Student,
} from '../types';
import { isValidEmailAddress, normalizeEmail } from '../utils/csvRoster';
import { getSectionLabel, getStudentGroup, sortGroupsByNumber } from '../utils/groupLogic';
import { ModalSheet } from './ModalSheet';

interface EditStudentModalProps {
  student: Student | null;
  allGroups: Group[];
  staffAccessMap: Record<string, StaffAccess>;
  isBusy: boolean;
  onClose: () => void;
  onSaveStudent: (
    student: Student,
    updates: {
      name: string;
      email: string;
      uniId: string;
      phone: string;
      section: SectionCode;
      canParticipate: boolean;
      targetGroupId: string;
      staffRole: StaffRole | 'none';
      staffSection: SectionCode | 'ALL';
    }
  ) => Promise<void>;
  onDeleteStudent: (student: Student) => Promise<void>;
  onUnlinkStudent: (student: Student) => Promise<void>;
}

export function EditStudentModal({
  student,
  allGroups,
  staffAccessMap,
  isBusy,
  onClose,
  onSaveStudent,
  onDeleteStudent,
  onUnlinkStudent,
}: EditStudentModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [uniId, setUniId] = useState('');
  const [phone, setPhone] = useState('');
  const [section, setSection] = useState<SectionCode>('D');
  const [canParticipate, setCanParticipate] = useState(true);
  const [targetGroupId, setTargetGroupId] = useState('none');
  const [staffRole, setStaffRole] = useState<StaffRole | 'none'>('none');
  const [staffSection, setStaffSection] = useState<SectionCode>('D');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!student) return;
    setName(student.name);
    setEmail(student.email);
    setUniId(student.uniId);
    setPhone(student.phone);
    setSection(student.section);
    setCanParticipate(student.canParticipate);
    const currentGroup = getStudentGroup(
      allGroups.filter((g) => g.section === student.section),
      student.id
    );
    setTargetGroupId(currentGroup ? currentGroup.id : 'none');

    const emailKey = student.email ? normalizeEmail(student.email) : '';
    const existingStaff = emailKey ? staffAccessMap[emailKey] : undefined;
    setStaffRole(existingStaff?.role ?? 'none');
    setStaffSection(
      existingStaff && existingStaff.section !== 'ALL' ? existingStaff.section : student.section
    );
    setConfirmDelete(false);
  }, [student, allGroups, staffAccessMap]);

  if (!student) return null;

  const sectionGroups = sortGroupsByNumber(allGroups.filter((g) => g.section === section));
  const sectionChanged = section !== student.section;
  const emailTrimmed = email.trim();
  const hasValidEmail = emailTrimmed.length > 0 && isValidEmailAddress(emailTrimmed);
  const isSuperAdmin = isBootstrappedAdminEmail(emailTrimmed || student.email);

  const handleSectionChange = (nextSection: SectionCode) => {
    setSection(nextSection);
    if (nextSection !== student.section) {
      setTargetGroupId('none');
    } else {
      const currentGroup = getStudentGroup(
        allGroups.filter((g) => g.section === student.section),
        student.id
      );
      setTargetGroupId(currentGroup ? currentGroup.id : 'none');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return;
    await onSaveStudent(student, {
      name,
      email,
      uniId,
      phone,
      section,
      canParticipate: hasValidEmail ? canParticipate : false,
      targetGroupId,
      staffRole: isSuperAdmin ? 'admin' : staffRole,
      staffSection: staffRole === 'admin' ? 'ALL' : staffSection,
    });
  };

  return (
    <ModalSheet isOpen={Boolean(student)} onClose={onClose} titleId="edit-student-modal-title">
      <div className="flex items-center justify-between pb-3 border-b border-white/[0.08] mb-3 shrink-0">
        <div className="min-w-0">
          <h2 id="edit-student-modal-title" className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
            <UserCog className="w-4 h-4 text-indigo-400 shrink-0" />
            <span className="truncate">إدارة وتعديل بيانات الطالب</span>
          </h2>
          <p className="text-[11px] text-slate-400 truncate mt-0.5">
            تعديل المعلومات، النقل بين الشعب، تعيين الصلاحيات، أو الإزالة من القوائم
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق نافذة التعديل"
          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3 overflow-y-auto pl-1 flex-1">
        <div>
          <label htmlFor="editStudentName" className="block text-xs font-semibold text-slate-300 mb-1">
            الاسم الكامل
          </label>
          <input
            id="editStudentName"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full min-h-[42px] bg-obsidian-900/95 border border-white/10 rounded-xl px-3 text-xs font-bold text-white focus:outline-none focus:border-indigo-400"
          />
        </div>

        <div>
          <label htmlFor="editStudentEmail" className="block text-xs font-semibold text-slate-300 mb-1">
            الإيميل الجامعي / Google
          </label>
          <input
            id="editStudentEmail"
            type="email"
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@st.tu.edu.iq"
            className="w-full min-h-[42px] bg-obsidian-900/95 border border-white/10 rounded-xl px-3 text-xs text-white focus:outline-none focus:border-indigo-400 text-left"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="editStudentUniId" className="block text-xs font-semibold text-slate-300 mb-1">
              الرقم الجامعي
            </label>
            <input
              id="editStudentUniId"
              type="text"
              dir="ltr"
              value={uniId}
              onChange={(e) => setUniId(e.target.value)}
              className="w-full min-h-[40px] bg-obsidian-900/95 border border-white/10 rounded-xl px-3 text-xs text-white focus:outline-none focus:border-indigo-400 text-left"
            />
          </div>
          <div>
            <label htmlFor="editStudentPhone" className="block text-xs font-semibold text-slate-300 mb-1">
              رقم الهاتف / تيليجرام
            </label>
            <input
              id="editStudentPhone"
              type="tel"
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full min-h-[40px] bg-obsidian-900/95 border border-white/10 rounded-xl px-3 text-xs text-white focus:outline-none focus:border-indigo-400 text-left"
            />
          </div>
        </div>

        {/* نقل إلى شعبة أخرى + تعيين المجموعة */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <div>
            <label
              htmlFor="editStudentSection"
              className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-sky-400" />
              <span>الشعبة</span>
            </label>
            <select
              id="editStudentSection"
              value={section}
              onChange={(e) => handleSectionChange(e.target.value as SectionCode)}
              className="w-full min-h-[42px] bg-obsidian-900 border border-white/10 rounded-xl px-3 text-xs font-bold text-white focus:outline-none focus:border-indigo-400"
            >
              {SECTION_CODES.map((code) => (
                <option key={code} value={code}>
                  {getSectionLabel(code)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="editStudentGroup" className="block text-xs font-semibold text-slate-300 mb-1">
              المجموعة في {getSectionLabel(section)}
            </label>
            <select
              id="editStudentGroup"
              value={targetGroupId}
              onChange={(e) => setTargetGroupId(e.target.value)}
              className="w-full min-h-[42px] bg-obsidian-900 border border-white/10 rounded-xl px-3 text-xs font-bold text-white focus:outline-none focus:border-indigo-400"
            >
              <option value="none">بدون مجموعة</option>
              {sectionGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.memberIds.length}/4)
                </option>
              ))}
            </select>
          </div>
        </div>

        {sectionChanged && (
          <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-400/25 rounded-xl px-3 py-2 leading-relaxed">
            سيتم نقل الطالب إلى {getSectionLabel(section)} وإزالته تلقائياً من مجموعته وطلباته السابقة في الشعبة القديمة.
          </p>
        )}

        {/* صلاحية المشاركة في المجموعات */}
        <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-white/[0.03] border border-white/[0.08] cursor-pointer">
          <div>
            <span className="text-xs font-bold text-white block">السماح بالانضمام والمغادرة والتصويت</span>
            <span className="text-[11px] text-slate-400">
              {hasValidEmail
                ? 'عند التعطيل يقتصر دخول الطالب على المشاهدة فقط'
                : 'يتطلب وجود بريد إلكتروني صحيح لتفعيل المشاركة'}
            </span>
          </div>
          <input
            type="checkbox"
            disabled={!hasValidEmail}
            checked={hasValidEmail && canParticipate}
            onChange={(e) => setCanParticipate(e.target.checked)}
            className="w-4 h-4 accent-indigo-500 shrink-0"
          />
        </label>

        {/* صلاحيات النظام (مدير / ممثل شعبة / طالب) */}
        <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-400/25 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="editStudentRole" className="text-xs font-extrabold text-white flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-indigo-300" />
              <span>الصلاحية الإدارية للحساب</span>
            </label>
            {!hasValidEmail && (
              <span className="text-[11px] text-amber-300">أدخل البريد أولاً لتعيين دور</span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              id="editStudentRole"
              disabled={!hasValidEmail || isSuperAdmin}
              value={isSuperAdmin ? 'admin' : staffRole}
              onChange={(e) => setStaffRole(e.target.value as StaffRole | 'none')}
              className="w-full min-h-[40px] bg-obsidian-900 border border-white/10 rounded-xl px-3 text-xs font-bold text-white disabled:opacity-50"
            >
              <option value="none">طالب عادي</option>
              <option value="rep">ممثل شعبة</option>
              <option value="admin">مدير النظام (صلاحية كاملة)</option>
            </select>

            {staffRole === 'rep' && !isSuperAdmin && (
              <select
                aria-label="شعبة الممثل"
                value={staffSection}
                onChange={(e) => setStaffSection(e.target.value as SectionCode)}
                className="w-full min-h-[40px] bg-obsidian-900 border border-white/10 rounded-xl px-3 text-xs font-bold text-white"
              >
                {SECTION_CODES.map((code) => (
                  <option key={code} value={code}>
                    ممثل {getSectionLabel(code)}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* زر الحفظ الرئيسي */}
        <button
          type="submit"
          disabled={isBusy || name.trim().length < 2}
          className="w-full min-h-[46px] rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition-colors"
        >
          <Save className="w-4 h-4" />
          <span>حفظ جميع التعديلات</span>
        </button>

        {/* إجراءات حساسة: فك ربط Google أو إزالة الطالب نهائياً من القوائم */}
        <div className="pt-2 border-t border-white/[0.08] space-y-2">
          {student.verified && student.claimedByUid && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void onUnlinkStudent(student)}
              className="w-full min-h-[40px] px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/25 text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Unlink className="w-3.5 h-3.5" />
              <span>فك ربط حساب Google الحالي</span>
            </button>
          )}

          {!confirmDelete ? (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setConfirmDelete(true)}
              className="w-full min-h-[40px] px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/25 text-rose-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>إزالة الطالب من القوائم نهائياً</span>
            </button>
          ) : (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/35 space-y-2">
              <p className="text-xs font-bold text-rose-200 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>تأكيد حذف ({student.name}) وإزالته من المجموعات نهائياً؟</span>
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[38px] rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200"
                >
                  تراجع
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void onDeleteStudent(student)}
                  className="min-h-[38px] rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-extrabold text-white"
                >
                  نعم، إزالة نهائية
                </button>
              </div>
            </div>
          )}
        </div>
      </form>
    </ModalSheet>
  );
}
