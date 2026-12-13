import { useState, type FormEvent } from 'react';
import { Link2, Loader2 } from 'lucide-react';
import type { Student } from '../types';

interface ProfileClaimViewProps {
  email: string;
  displayName: string;
  section: string;
  students: Student[];
  isSubmitting: boolean;
  onClaimProfile: (
    selectedStudentId: string,
    customName: string,
    uniId: string,
    phone: string
  ) => void;
}

export function ProfileClaimView({
  email,
  displayName,
  section,
  students,
  isSubmitting,
  onClaimProfile,
}: ProfileClaimViewProps) {
  const hasRoster = students.length > 0;
  const [selectedId, setSelectedId] = useState(hasRoster ? '' : '__custom__');
  const [customName, setCustomName] = useState(displayName);
  const [uniId, setUniId] = useState('');
  const [phone, setPhone] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onClaimProfile(selectedId, customName, uniId, phone);
  };

  return (
    <div className="max-w-md mx-auto mt-4 animate-fade-in">
      <section className="glass-card rounded-[28px] p-5 sm:p-6">
        <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-sky-500/10 border border-sky-400/25 mb-5">
          <div className="w-10 h-10 rounded-xl bg-sky-500/20 text-sky-300 flex items-center justify-center shrink-0">
            <Link2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm text-sky-200 font-extrabold">توثيق حسابك في {section}</h1>
            <p className="text-xs text-slate-300 truncate mt-0.5" dir="ltr">
              {email}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {hasRoster && (
            <div>
              <label htmlFor="claimStudentSelect" className="block text-xs font-bold text-slate-200 mb-1.5">
                اختر اسمك الكامل من قائمة {section} <span className="text-rose-400">*</span>
              </label>
              <select
                id="claimStudentSelect"
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="w-full min-h-[48px] bg-obsidian-900/95 border border-white/10 rounded-2xl px-3.5 text-sm text-white focus:outline-none focus:border-indigo-400"
              >
                <option value="">-- اختر اسمك الكامل --</option>
                {students.map((s) => {
                  const isLocked = s.verified && Boolean(s.claimedByUid);
                  return (
                    <option key={s.id} value={s.id} disabled={isLocked}>
                      {s.name} {isLocked ? '(تم التوثيق مسبقاً)' : ''}
                    </option>
                  );
                })}
                <option value="__custom__">اسمي غير موجود في القائمة (تسجيل جديد)</option>
              </select>
            </div>
          )}

          {(selectedId === '__custom__' || !hasRoster) && (
            <div>
              <label htmlFor="claimCustomName" className="block text-xs font-bold text-slate-200 mb-1.5">
                الاسم الكامل <span className="text-rose-400">*</span>
              </label>
              <input
                id="claimCustomName"
                type="text"
                required
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="مثال: سيف الإسلام خضير عباس"
                className="w-full min-h-[48px] bg-obsidian-900/95 border border-white/10 rounded-2xl px-3.5 text-sm text-white focus:outline-none focus:border-indigo-400"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="claimUniId" className="block text-xs font-semibold text-slate-300 mb-1.5">
                الرقم الجامعي (اختياري)
              </label>
              <input
                id="claimUniId"
                type="text"
                dir="ltr"
                value={uniId}
                onChange={(e) => setUniId(e.target.value)}
                placeholder="CE-2026-022"
                className="w-full min-h-[48px] bg-obsidian-900/95 border border-white/10 rounded-xl px-3 text-xs text-white focus:outline-none focus:border-indigo-400 text-left"
              />
            </div>
            <div>
              <label htmlFor="claimPhone" className="block text-xs font-semibold text-slate-300 mb-1.5">
                رقم الهاتف (اختياري)
              </label>
              <input
                id="claimPhone"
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
            disabled={isSubmitting || (hasRoster && !selectedId)}
            className="w-full min-h-[54px] rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-extrabold text-sm flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جاري التوثيق...</span>
              </>
            ) : (
              <span>تأكيد وتوثيق الحساب</span>
            )}
          </button>
        </form>
      </section>
    </div>
  );
}
