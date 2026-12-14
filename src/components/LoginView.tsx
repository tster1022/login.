import { GraduationCap, Loader2, ShieldCheck } from 'lucide-react';
import { DEFAULT_ACTIVE_TASK } from '../data/seed';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginViewProps {
  isSigningIn: boolean;
  onGoogleSignIn: () => void;
}

export function LoginView({ isSigningIn, onGoogleSignIn }: LoginViewProps) {
  return (
    <div className="max-w-md mx-auto mt-6 sm:mt-10 animate-fade-in">
      <section className="glass-card rounded-[28px] p-6 sm:p-8 text-center">
        <div className="w-16 h-16 rounded-2xl bg-indigo-500/15 border border-indigo-400/25 text-indigo-300 flex items-center justify-center mx-auto mb-4">
          <GraduationCap className="w-8 h-8" />
        </div>

        <p className="text-xs font-bold text-indigo-300 mb-1.5">
          {DEFAULT_ACTIVE_TASK.stage} · الشعب (A · B · C · D · المسائي)
        </p>
        <h1 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
          بوابة تشكيل المجموعات الطلابية
        </h1>
        <p className="text-xs sm:text-sm text-slate-300 mt-2 leading-relaxed">
          سجّل الدخول بحساب Google الجامعي أو الشخصي للانضمام إلى مجموعة أو إنشاء مجموعتك ومتابعة الطلبات مباشرة.
        </p>

        <button
          type="button"
          disabled={isSigningIn}
          onClick={onGoogleSignIn}
          className="mt-6 w-full min-h-[54px] rounded-2xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-extrabold text-sm px-5 flex items-center justify-center gap-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300"
        >
          {isSigningIn ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>جاري التحقق من الحساب...</span>
            </>
          ) : (
            <>
              <ShieldCheck className="w-5 h-5" />
              <span>تسجيل الدخول بحساب Google</span>
            </>
          )}
        </button>

        <p className="mt-4 text-xs text-slate-400 leading-relaxed">
          يدعم الإيميل الجامعي الرسمي وحسابات Gmail الشخصية الموثقة.
        </p>

        <div className="mt-4 flex justify-center empty:hidden">
          <PWAInstallButton />
        </div>
      </section>
    </div>
  );
}
