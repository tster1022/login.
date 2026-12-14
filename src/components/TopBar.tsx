import { Award, LogOut, Shield, Users } from 'lucide-react';
import type { StaffRole } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

export type AppActiveView = 'student' | 'admin' | 'rep';

interface TopBarProps {
  section: string;
  userDisplayName: string | null;
  isSignedIn: boolean;
  staffRole: StaffRole | null;
  activeView: AppActiveView;
  onChangeView: (view: AppActiveView) => void;
  onSignOut: () => void;
}

export function TopBar({
  section,
  userDisplayName,
  isSignedIn,
  staffRole,
  activeView,
  onChangeView,
  onSignOut,
}: TopBarProps) {
  const isAdmin = staffRole === 'admin';
  const isRep = staffRole === 'rep';
  const isWideWorkspace = isAdmin && activeView === 'admin';

  return (
    <header className="sticky top-0 z-40 bg-obsidian-950/85 backdrop-blur-xl border-b border-white/[0.08] print:hidden">
      <div
        className={`${
          isWideWorkspace ? 'max-w-7xl' : 'max-w-5xl'
        } mx-auto px-4 h-14 flex items-center justify-between gap-3 transition-[max-width] duration-200`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-indigo-500/15 border border-indigo-400/25 text-indigo-300 flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </span>
          <span className="text-xs sm:text-sm font-extrabold text-white truncate">
            <span className="hidden sm:inline">بوابة تشكيل المجموعات · </span>
            {section}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />

          {isSignedIn && (
            <>
              {(isAdmin || isRep) && (
                <div
                  role="tablist"
                  aria-label={isAdmin ? 'تبديل عرض المدير والطالب' : 'تبديل عرض الممثل والطالب'}
                  className="flex items-center gap-1 p-1 rounded-xl bg-obsidian-900 border border-white/10"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeView === 'student'}
                    onClick={() => onChangeView('student')}
                    className={`min-h-[34px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                      activeView === 'student'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    الطالب
                  </button>
                  {isAdmin ? (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeView === 'admin'}
                      onClick={() => onChangeView('admin')}
                      className={`min-h-[34px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap flex items-center gap-1 transition-colors ${
                        activeView === 'admin'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <Shield className="w-3.5 h-3.5" />
                      <span>المدير</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeView === 'rep'}
                      onClick={() => onChangeView('rep')}
                      className={`min-h-[34px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap flex items-center gap-1 transition-colors ${
                        activeView === 'rep'
                          ? 'bg-indigo-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>الممثل</span>
                    </button>
                  )}
                </div>
              )}

              {userDisplayName && (
                <span className="hidden md:inline text-xs font-semibold text-slate-300 max-w-[160px] truncate">
                  {userDisplayName}
                </span>
              )}

              <button
                type="button"
                onClick={onSignOut}
                aria-label="تسجيل الخروج"
                title="تسجيل الخروج"
                className="min-h-[40px] px-2.5 sm:px-3 py-1.5 bg-obsidian-800/95 hover:bg-rose-500/20 text-slate-200 hover:text-rose-200 border border-white/10 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">خروج</span>
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
