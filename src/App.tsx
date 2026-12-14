import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { Loader2, ShieldAlert } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { CreateGroupModal } from './components/CreateGroupModal';
import { DepartmentPrintSheet } from './components/DepartmentPrintSheet';
import { EditStudentModal } from './components/EditStudentModal';
import { InviteMemberModal } from './components/InviteMemberModal';
import { JoinGroupModal } from './components/JoinGroupModal';
import { LoginView } from './components/LoginView';
import { OfficialReportModal } from './components/OfficialReportModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { RepDashboard } from './components/RepDashboard';
import { StudentDashboard } from './components/StudentDashboard';
import { ToastContainer } from './components/ToastContainer';
import { TopBar, type AppActiveView } from './components/TopBar';
import { ViewerDashboard } from './components/ViewerDashboard';
import { createDefaultTaskForSection, DEFAULT_ACTIVE_TASK } from './data/seed';
import { auth, googleProvider } from './firebase';
import {
  addRosterStudent,
  adminAssignStaffRoleInFirestore,
  adminBulkDeleteStudentsInFirestore,
  adminBulkToggleParticipationInFirestore,
  adminDeleteGroupInFirestore,
  adminDeleteStudentInFirestore,
  adminMoveStudentInFirestore,
  adminMoveStudentsSectionInFirestore,
  adminPinGroupInFirestore,
  adminResetGroupsInFirestore,
  adminSetGroupLeaderInFirestore,
  adminUnlinkStudentInFirestore,
  adminUpdateStudentInFirestore,
  autoDistributeInFirestore,
  cancelGroupInviteInFirestore,
  cancelJoinRequestInFirestore,
  claimWhitelistedStudentProfile,
  createGroupInFirestore,
  ensureParticipantMarker,
  importCsvRosterToFirestore,
  initializeSectionPortal,
  leaveGroupInFirestore,
  repAddStudentInFirestore,
  requestJoinGroupInFirestore,
  resolveUserStaffRole,
  respondToInviteInFirestore,
  respondToJoinRequestInFirestore,
  saveActiveTask,
  sendGroupInviteInFirestore,
  subscribeAllPrivate,
  subscribeAllSectionTasks,
  subscribeAllStaffAccess,
  subscribeGroups,
  subscribeOwnPrivate,
  subscribeOwnRosterAccess,
  subscribePublicStudents,
  toggleStudentParticipationInFirestore,
  type PrivateStudentDoc,
  type PublicStudentDoc,
} from './services/firestoreService';
import type {
  ActiveTask,
  Group,
  RosterAccess,
  SectionCode,
  StaffAccess,
  StaffRole,
  StaffRoleRecord,
  Student,
  ToastMessage,
  ToastType,
} from './types';
import type { CsvStudentEntry } from './utils/csvRoster';
import { normalizeEmail } from './utils/csvRoster';
import { buildPrintReportData, exportGroupsToExcel } from './utils/exportReport';
import {
  getNextAvailableGroupName,
  getSectionLabel,
  getStudentById,
  getStudentByUid,
  getStudentGroup,
  getStudentPendingGroup,
  isTaskEffectivelyOpen,
} from './utils/groupLogic';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [staffRole, setStaffRole] = useState<StaffRoleRecord | null>(null);
  const [activeView, setActiveView] = useState<AppActiveView>('student');
  const [selectedAdminSection, setSelectedAdminSection] = useState<SectionCode>('D');
  const [viewerSection, setViewerSection] = useState<SectionCode>('D');

  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const [sectionTasks, setSectionTasks] = useState<Partial<Record<SectionCode, ActiveTask>>>({});
  const [tasksLoaded, setTasksLoaded] = useState(false);
  const [publicStudents, setPublicStudents] = useState<PublicStudentDoc[]>([]);
  const [studentsLoaded, setStudentsLoaded] = useState(false);
  const [ownPrivate, setOwnPrivate] = useState<PrivateStudentDoc | null>(null);
  const [allPrivate, setAllPrivate] = useState<Record<string, PrivateStudentDoc>>({});
  const [staffAccessMap, setStaffAccessMap] = useState<Record<string, StaffAccess>>({});
  const [ownRosterAccess, setOwnRosterAccess] = useState<RosterAccess | null>(null);
  const [rosterChecked, setRosterChecked] = useState(false);
  const [groups, setGroups] = useState<Group[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [activeModal, setActiveModal] = useState<
    | { type: 'none' }
    | { type: 'join' }
    | { type: 'create' }
    | { type: 'invite'; groupId: string }
    | { type: 'report' }
  >({ type: 'none' });

  const autoClaimedUidRef = useRef<string | null>(null);
  const participantSyncedKeyRef = useRef<string | null>(null);
  const autoRosterSyncedRef = useRef(false);

  // Live 1-second timer only while at least one section has an upcoming deadline
  const hasUpcomingDeadline = useMemo(
    () =>
      Object.values(sectionTasks).some(
        (task) =>
          Boolean(task?.isOpen) &&
          typeof task?.deadlineAt === 'number' &&
          task.deadlineAt > nowMs - 2000
      ),
    [sectionTasks, nowMs]
  );

  useEffect(() => {
    setNowMs(Date.now());
    if (!hasUpcomingDeadline) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hasUpcomingDeadline]);

  const showToast = (message: string, type: ToastType = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  };

  // 1. Auth & Staff Role gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      autoClaimedUidRef.current = null;
      participantSyncedKeyRef.current = null;
      setUser(nextUser);

      if (nextUser && nextUser.emailVerified) {
        try {
          const resolvedRole = await resolveUserStaffRole(nextUser);
          setStaffRole(resolvedRole);
          if (resolvedRole?.role === 'admin') {
            setActiveView('admin');
          } else if (resolvedRole?.role === 'rep') {
            setActiveView('rep');
          } else {
            setActiveView('student');
          }
        } catch {
          setStaffRole(null);
          setActiveView('student');
        }
      } else {
        setStaffRole(null);
        setActiveView('student');
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid ?? null;
  const userEmail = user?.email ?? '';
  const emailVerified = Boolean(user?.emailVerified);
  const isAdmin = staffRole?.role === 'admin';
  const isRep = staffRole?.role === 'rep';
  const repSection: SectionCode =
    staffRole?.role === 'rep' && staffRole.section !== 'ALL' ? staffRole.section : 'D';

  // 2. Shared Firestore subscriptions
  useEffect(() => {
    if (!authReady || !uid || !emailVerified) {
      setSectionTasks({});
      setTasksLoaded(false);
      setPublicStudents([]);
      setStudentsLoaded(false);
      setGroups([]);
      return;
    }

    const unsubTasks = subscribeAllSectionTasks((tasks, loaded) => {
      setSectionTasks(tasks);
      setTasksLoaded(loaded);
    });
    const unsubStudents = subscribePublicStudents((list) => {
      setPublicStudents(list);
      setStudentsLoaded(true);
    });
    const unsubGroups = subscribeGroups(setGroups);

    return () => {
      unsubTasks();
      unsubStudents();
      unsubGroups();
    };
  }, [authReady, uid, emailVerified]);

  // 3. Roster Whitelist check for signed-in user (no permission errors even if missing)
  useEffect(() => {
    if (!authReady || !uid || !emailVerified || !userEmail) {
      setOwnRosterAccess(null);
      setRosterChecked(false);
      return;
    }

    setRosterChecked(false);
    return subscribeOwnRosterAccess(userEmail, (access) => {
      setOwnRosterAccess(access);
      setRosterChecked(true);
    });
  }, [authReady, uid, emailVerified, userEmail]);

  // 4. Merge public + private records
  const students: Student[] = useMemo(() => {
    return publicStudents.map((pub) => {
      const priv =
        (ownPrivate && ownPrivate.id === pub.id ? ownPrivate : undefined) ??
        allPrivate[pub.id];
      return {
        id: pub.id,
        name: pub.name,
        section: pub.section,
        authType: pub.authType,
        verified: pub.verified,
        claimedByUid: pub.claimedByUid,
        canParticipate: pub.canParticipate,
        whitelistKey: pub.whitelistKey,
        email: priv?.email ?? '',
        phone: priv?.phone ?? '',
        uniId: priv?.uniId ?? '',
      };
    });
  }, [publicStudents, ownPrivate, allPrivate]);

  const myStudent = useMemo(() => {
    const byUid = getStudentByUid(students, uid);
    if (byUid) return byUid;
    if (ownRosterAccess?.studentId) {
      const matched = students.find((s) => s.id === ownRosterAccess.studentId);
      if (matched && (!matched.claimedByUid || matched.claimedByUid === uid)) {
        return matched;
      }
    }
    return undefined;
  }, [students, uid, ownRosterAccess]);

  const myStudentId = myStudent?.id ?? null;

  // 5. Private PII & Staff Access subscriptions
  useEffect(() => {
    if (!authReady || !uid || !emailVerified || !myStudentId) {
      setOwnPrivate(null);
      return;
    }
    return subscribeOwnPrivate(myStudentId, setOwnPrivate);
  }, [authReady, uid, emailVerified, myStudentId]);

  useEffect(() => {
    if (!authReady || !uid || !emailVerified || (!isAdmin && !isRep)) {
      setAllPrivate({});
      return;
    }
    return subscribeAllPrivate(setAllPrivate);
  }, [authReady, uid, emailVerified, isAdmin, isRep]);

  useEffect(() => {
    if (!authReady || !uid || !emailVerified || !isAdmin) {
      setStaffAccessMap({});
      return;
    }
    return subscribeAllStaffAccess(setStaffAccessMap);
  }, [authReady, uid, emailVerified, isAdmin]);

  // 6. Auto-claim whitelisted student profile on sign-in
  useEffect(() => {
    if (!authReady || !user || !emailVerified || !rosterChecked) return;
    if (!ownRosterAccess || !ownRosterAccess.allowed) return;
    if (ownRosterAccess.claimedByUid && ownRosterAccess.claimedByUid !== user.uid) return;

    const target = students.find((s) => s.id === ownRosterAccess.studentId);
    if (!target) return;

    if (!target.claimedByUid && autoClaimedUidRef.current !== `${user.uid}_${target.id}`) {
      autoClaimedUidRef.current = `${user.uid}_${target.id}`;
      void claimWhitelistedStudentProfile(user, ownRosterAccess, groups)
        .then(() => {
          showToast(
            `مرحباً ${target.name}، تم التحقق من بريدك الجامعي في ${getSectionLabel(target.section)}`,
            'success'
          );
        })
        .catch(() => {
          autoClaimedUidRef.current = null;
        });
    }
  }, [authReady, user, emailVerified, rosterChecked, ownRosterAccess, students, groups]);

  // 7. Ensure /participants/{uid} stays synced with active participation permission
  useEffect(() => {
    if (!user || !emailVerified || !myStudent) return;
    if (!myStudent.canParticipate || myStudent.claimedByUid !== user.uid) return;

    const syncKey = `${user.uid}_${myStudent.id}_${myStudent.section}`;
    if (participantSyncedKeyRef.current === syncKey) return;
    participantSyncedKeyRef.current = syncKey;

    void ensureParticipantMarker(user, myStudent).catch(() => {
      participantSyncedKeyRef.current = null;
    });
  }, [user, emailVerified, myStudent]);

  // 8. Auto-sync official 372-student roster & section settings on Admin first login
  useEffect(() => {
    if (!authReady || !user || !emailVerified || !isAdmin || !tasksLoaded || !studentsLoaded) return;
    if (autoRosterSyncedRef.current) return;

    const alreadySyncedFlag = window.localStorage.getItem('ce_official_roster_v2_synced') === '1';
    const needsTasks = !sectionTasks.A || !sectionTasks.B || !sectionTasks.C || !sectionTasks.D || !sectionTasks.M;
    const needsStudents = publicStudents.length < 150 && !alreadySyncedFlag;

    if (!needsTasks && !needsStudents) return;
    autoRosterSyncedRef.current = true;

    void (async () => {
      try {
        if (needsTasks) {
          await initializeSectionPortal('D', false);
        }
        if (needsStudents) {
          const { BUNDLED_OFFICIAL_ROSTER } = await import('./data/bundledRoster');
          const res = await importCsvRosterToFirestore(BUNDLED_OFFICIAL_ROSTER, students);
          window.localStorage.setItem('ce_official_roster_v2_synced', '1');
          showToast(
            `تم ربط قائمة الـ 372 طالب بجميع الشعب تلقائياً (${res.importedCount} جديد، ${res.updatedCount} محدّث)`,
            'success'
          );
        }
      } catch {
        autoRosterSyncedRef.current = false;
      }
    })();
  }, [
    authReady,
    user,
    emailVerified,
    isAdmin,
    tasksLoaded,
    studentsLoaded,
    sectionTasks,
    publicStudents.length,
    students,
  ]);

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('تم تسجيل الدخول بنجاح', 'success');
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (!message.includes('popup-closed-by-user')) {
        showToast('تعذر إتمام تسجيل الدخول عبر Google. يرجى المحاولة مرة أخرى.', 'error');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    setActiveModal({ type: 'none' });
    setEditingStudent(null);
    await signOut(auth);
    showToast('تم تسجيل الخروج', 'info');
  };

  const runMutation = async (fn: () => Promise<void>, successMessage?: string) => {
    setIsBusy(true);
    try {
      await fn();
      if (successMessage) {
        showToast(successMessage, 'success');
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'حدث خطأ أثناء الحفظ';
      showToast(msg, 'error');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopyText = (text: string, message: string) => {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(text).then(() => showToast(message, 'success'));
    }
  };

  // Determine section context for student view
  const studentSectionCode: SectionCode = myStudent?.section ?? viewerSection;
  const studentSectionStudents = useMemo(
    () => students.filter((s) => s.section === studentSectionCode),
    [students, studentSectionCode]
  );
  const studentSectionGroups = useMemo(
    () => groups.filter((g) => g.section === studentSectionCode),
    [groups, studentSectionCode]
  );
  const studentActiveTask =
    sectionTasks[studentSectionCode] ?? createDefaultTaskForSection(studentSectionCode);

  // Determine section context for Admin or Rep exports/reports
  const reportSectionCode: SectionCode =
    isAdmin && activeView === 'admin'
      ? selectedAdminSection
      : isRep
        ? repSection
        : studentSectionCode;
  const reportTask =
    sectionTasks[reportSectionCode] ?? createDefaultTaskForSection(reportSectionCode);
  const reportStudents = useMemo(
    () => students.filter((s) => s.section === reportSectionCode),
    [students, reportSectionCode]
  );
  const reportGroups = useMemo(
    () => groups.filter((g) => g.section === reportSectionCode),
    [groups, reportSectionCode]
  );
  const printReportData = useMemo(
    () => buildPrintReportData(reportTask, reportStudents, reportGroups),
    [reportTask, reportStudents, reportGroups]
  );

  const handleExportExcel = () => {
    try {
      const fileName = exportGroupsToExcel(reportTask, reportStudents, reportGroups);
      showToast(`تم تنزيل ملف Excel (${fileName})`, 'success');
    } catch {
      showToast('تعذر إنشاء ملف Excel. يرجى المحاولة مرة أخرى.', 'error');
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  // Rep section-locked data
  const repSectionStudents = useMemo(
    () => students.filter((s) => s.section === repSection),
    [students, repSection]
  );
  const repSectionGroups = useMemo(
    () => groups.filter((g) => g.section === repSection),
    [groups, repSection]
  );

  const canParticipateAsStudent = Boolean(
    myStudent &&
      myStudent.canParticipate &&
      (!ownRosterAccess || ownRosterAccess.allowed !== false)
  );
  const isPausedAccount = Boolean(myStudent && !canParticipateAsStudent);

  const pendingGroup = getStudentPendingGroup(studentSectionGroups, myStudent?.id);
  const nextGroupName = getNextAvailableGroupName(studentSectionGroups, studentSectionCode);
  const inviteTargetGroup =
    activeModal.type === 'invite'
      ? studentSectionGroups.find((g) => g.id === activeModal.groupId) ?? null
      : null;

  const topBarSectionLabel =
    isAdmin && activeView === 'admin'
      ? `لوحة المدير · ${getSectionLabel(selectedAdminSection)}`
      : isRep && activeView === 'rep'
        ? `ممثل ${getSectionLabel(repSection)}`
        : myStudent
          ? getSectionLabel(myStudent.section)
          : DEFAULT_ACTIVE_TASK.stage;

  const handleChangeView = (nextView: AppActiveView) => {
    if (nextView === 'student' && isAdmin) {
      setViewerSection(selectedAdminSection);
    }
    setActiveView(nextView);
  };

  return (
    <>
      <div className="min-h-screen flex flex-col pb-12 relative print:hidden">
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
          <div className="absolute -top-32 -right-24 w-96 h-96 rounded-full ambient-glow-indigo blur-2xl" />
          <div className="absolute top-1/3 -left-32 w-80 h-80 rounded-full ambient-glow-sky blur-2xl" />
        </div>

        <TopBar
          section={topBarSectionLabel}
          userDisplayName={myStudent?.name ?? user?.displayName ?? user?.email ?? null}
          isSignedIn={Boolean(user)}
          staffRole={staffRole?.role ?? null}
          activeView={activeView}
          onChangeView={handleChangeView}
          onSignOut={handleSignOut}
        />

        <ToastContainer toasts={toasts} />
        <OfflineIndicator />

        <main className="relative z-10 flex-1 w-full px-4 pt-5">
          {!authReady ? (
            <div className="max-w-md mx-auto mt-16 text-center space-y-3">
              <Loader2 className="w-8 h-8 text-indigo-400 animate-spin mx-auto" />
              <p className="text-xs font-bold text-slate-300">جاري التحقق من الجلسة...</p>
            </div>
          ) : !user ? (
            <LoginView isSigningIn={isSigningIn} onGoogleSignIn={handleGoogleSignIn} />
          ) : !user.emailVerified ? (
            <div className="max-w-md mx-auto mt-10 glass-card rounded-[28px] p-6 text-center space-y-3">
              <ShieldAlert className="w-10 h-10 text-amber-400 mx-auto" />
              <h1 className="text-base font-extrabold text-white">يرجى توثيق البريد الإلكتروني</h1>
              <p className="text-xs text-slate-300 leading-relaxed">
                حسابك غير موثق بعد. يرجى تأكيد بريدك الإلكتروني عبر Google ثم تسجيل الدخول مرة أخرى.
              </p>
            </div>
          ) : !tasksLoaded || !rosterChecked ? (
            <div className="max-w-md mx-auto mt-16 text-center space-y-3">
              <Loader2 className="w-8 h-8 text-indigo-400 animate-spin mx-auto" />
              <p className="text-xs font-bold text-slate-300">جاري تحميل بوابة الشعب...</p>
            </div>
          ) : isAdmin && activeView === 'admin' ? (
            <AdminDashboard
              selectedSection={selectedAdminSection}
              onSelectSection={setSelectedAdminSection}
              sectionTasks={sectionTasks}
              allStudents={students}
              allGroups={groups}
              staffAccessMap={staffAccessMap}
              isBusy={isBusy}
              nowMs={nowMs}
              onInitializePortal={(section, includeRoster) =>
                runMutation(
                  () => initializeSectionPortal(section, includeRoster),
                  `تمت تهيئة إعدادات الشعب بنجاح (${getSectionLabel(section)})`
                )
              }
              onSaveActiveTask={(task, applyToAllSections) =>
                runMutation(
                  () => saveActiveTask(task, applyToAllSections),
                  applyToAllSections
                    ? 'تم تعميم المادة وإعدادات التسجيل وموعد الانتهاء على جميع الشعب'
                    : `تم حفظ إعدادات ${getSectionLabel(task.sectionCode)} بنجاح`
                )
              }
              onToggleTaskOpen={async (section, nextOpen, applyToAllSections) => {
                const current = sectionTasks[section] ?? createDefaultTaskForSection(section);
                const clearExpiredDeadline =
                  nextOpen &&
                  typeof current.deadlineAt === 'number' &&
                  current.deadlineAt <= Date.now()
                    ? null
                    : current.deadlineAt ?? null;
                await runMutation(
                  () =>
                    saveActiveTask(
                      {
                        ...current,
                        sectionCode: section,
                        section: getSectionLabel(section),
                        isOpen: nextOpen,
                        deadlineAt: clearExpiredDeadline,
                      },
                      applyToAllSections
                    ),
                  nextOpen
                    ? applyToAllSections
                      ? 'تم فتح التسجيل لجميع الشعب فوراً'
                      : `تم فتح التسجيل في ${getSectionLabel(section)} فوراً`
                    : applyToAllSections
                      ? 'تم إغلاق التسجيل في جميع الشعب فوراً'
                      : `تم إغلاق التسجيل في ${getSectionLabel(section)}`
                );
              }}
              onResetGroups={async (scope, reopenRegistration) => {
                await runMutation(async () => {
                  const deletedCount = await adminResetGroupsInFirestore(
                    scope,
                    groups,
                    reopenRegistration,
                    sectionTasks
                  );
                  showToast(
                    scope === 'ALL'
                      ? `تم تصفير وحل جميع المجموعات (${deletedCount} مجموعة) في كل الشعب`
                      : `تم تصفير وحل مجموعات ${getSectionLabel(scope)} (${deletedCount} مجموعة)`,
                    'success'
                  );
                });
              }}
              onAddStudent={(name, section, email, uniId) =>
                runMutation(
                  () => addRosterStudent(name, section, email, uniId, '', students),
                  `تمت إضافة الطالب إلى ${getSectionLabel(section)}`
                )
              }
              onImportCsvRoster={async (entries) => {
                await runMutation(async () => {
                  const res = await importCsvRosterToFirestore(entries, students);
                  showToast(
                    `تم استيراد ${res.importedCount} طالب جديد وتحديث ${res.updatedCount} حساب بنجاح`,
                    'success'
                  );
                });
              }}
              onSyncBundledRoster={async () => {
                await runMutation(async () => {
                  const { BUNDLED_OFFICIAL_ROSTER } = await import('./data/bundledRoster');
                  const res = await importCsvRosterToFirestore(BUNDLED_OFFICIAL_ROSTER, students);
                  window.localStorage.setItem('ce_official_roster_v2_synced', '1');
                  showToast(
                    `تمت مزامنة وربط جميع الطلبة في الشعب (${res.importedCount} جديد، ${res.updatedCount} محدّث)`,
                    'success'
                  );
                });
              }}
              onToggleParticipation={(student, allow) =>
                runMutation(
                  () => toggleStudentParticipationInFirestore(student, allow),
                  allow
                    ? `تم السماح لـ (${student.name}) بالمشاركة`
                    : `تم تحويل (${student.name}) لوضع المشاهدة فقط`
                )
              }
              onBulkToggleParticipation={async (targets, allow) => {
                await runMutation(async () => {
                  const count = await adminBulkToggleParticipationInFirestore(targets, allow);
                  showToast(
                    allow
                      ? `تم تفعيل المشاركة لـ ${count} طالب`
                      : `تم تحويل ${count} طالب لوضع المشاهدة فقط`,
                    'success'
                  );
                });
              }}
              onAutoDistribute={() =>
                runMutation(async () => {
                  const task =
                    sectionTasks[selectedAdminSection] ??
                    createDefaultTaskForSection(selectedAdminSection);
                  const res = await autoDistributeInFirestore(task, students, groups);
                  showToast(
                    `تم توزيع ${res.assignedCount} طالب وإنشاء ${res.newGroupsCount} مجموعات في ${getSectionLabel(selectedAdminSection)}`,
                    'success'
                  );
                })
              }
              onMoveStudent={(student, targetGroupId) =>
                runMutation(
                  () => adminMoveStudentInFirestore(student, targetGroupId, groups, students),
                  'تم تحديث مجموعة الطالب'
                )
              }
              onMoveStudentsSection={async (targets, targetSection) => {
                await runMutation(async () => {
                  const movedCount = await adminMoveStudentsSectionInFirestore(
                    targets,
                    targetSection,
                    groups,
                    students
                  );
                  if (movedCount > 0) {
                    showToast(
                      `تم نقل ${movedCount} طالب إلى ${getSectionLabel(targetSection)} بنجاح`,
                      'success'
                    );
                  }
                });
              }}
              onDeleteStudent={async (student) => {
                await runMutation(
                  () => adminDeleteStudentInFirestore(student, groups, students),
                  `تمت إزالة (${student.name}) من القوائم نهائياً`
                );
              }}
              onBulkDeleteStudents={async (targets) => {
                await runMutation(async () => {
                  const count = await adminBulkDeleteStudentsInFirestore(
                    targets,
                    groups,
                    students
                  );
                  showToast(`تمت إزالة ${count} طالب من القوائم بنجاح`, 'info');
                });
              }}
              onPinGroup={async (section, selectedStudents, leaderId) => {
                await runMutation(async () => {
                  const groupName = await adminPinGroupInFirestore(
                    section,
                    selectedStudents,
                    leaderId,
                    groups,
                    students
                  );
                  showToast(
                    `تم تثبيت المجموعة (${groupName}) مع ${selectedStudents.length} أعضاء بنجاح`,
                    'success'
                  );
                });
              }}
              onDeleteGroup={async (group) => {
                await runMutation(
                  () => adminDeleteGroupInFirestore(group),
                  `تم حل المجموعة (${group.name})`
                );
              }}
              onSetGroupLeader={async (group, leader) => {
                await runMutation(
                  () => adminSetGroupLeaderInFirestore(group, leader),
                  `تم تعيين (${leader.name}) قائداً للمجموعة ${group.name}`
                );
              }}
              onOpenEditStudent={(student) => setEditingStudent(student)}
              onAssignStaffRole={async (email, role, section, claimedByUid) => {
                await runMutation(async () => {
                  const matchedStudent = students.find(
                    (s) => s.email && normalizeEmail(s.email) === normalizeEmail(email)
                  );
                  await adminAssignStaffRoleInFirestore(
                    email,
                    role,
                    section,
                    claimedByUid ?? matchedStudent?.claimedByUid ?? ''
                  );
                }, role === 'none' ? 'تم إلغاء الصلاحية بنجاح' : 'تم حفظ الصلاحية بنجاح');
              }}
              onExportExcel={handleExportExcel}
              onOpenReportPreview={() => setActiveModal({ type: 'report' })}
              onCopySummary={(summaryText) =>
                handleCopyText(summaryText, 'تم نسخ ملخص المجموعات للحافظة')
              }
            />
          ) : isRep && activeView === 'rep' ? (
            <RepDashboard
              repSection={repSection}
              activeTask={sectionTasks[repSection] ?? null}
              students={repSectionStudents}
              groups={repSectionGroups}
              isBusy={isBusy}
              nowMs={nowMs}
              onAddStudentToSection={async (name, email, uniId) => {
                await runMutation(
                  () => repAddStudentInFirestore(name, email, repSection, students, uniId),
                  `تمت إضافة الطالب (${name}) إلى ${getSectionLabel(repSection)}`
                );
              }}
              onExportExcel={handleExportExcel}
              onOpenReportPreview={() => setActiveModal({ type: 'report' })}
            />
          ) : canParticipateAsStudent && myStudent ? (
            <StudentDashboard
              student={myStudent}
              students={studentSectionStudents}
              groups={studentSectionGroups}
              activeTask={studentActiveTask}
              isBusy={isBusy}
              nowMs={nowMs}
              onOpenJoinModal={() => setActiveModal({ type: 'join' })}
              onOpenCreateModal={() => setActiveModal({ type: 'create' })}
              onOpenInviteModal={(groupId) => setActiveModal({ type: 'invite', groupId })}
              onCancelJoinRequest={(groupId) => {
                const grp = studentSectionGroups.find((g) => g.id === groupId);
                if (!grp) return;
                void runMutation(
                  () => cancelJoinRequestInFirestore(myStudent.id, grp),
                  'تم إلغاء طلب الانضمام'
                );
              }}
              onRespondToInvite={(groupId, accept) => {
                const grp = studentSectionGroups.find((g) => g.id === groupId);
                if (!grp) return;
                void runMutation(
                  () => respondToInviteInFirestore(myStudent, grp, accept, studentSectionGroups),
                  accept ? `تم انضمامك إلى ${grp.name}` : 'تم رفض الدعوة'
                );
              }}
              onRespondToJoinRequest={(groupId, targetStudentId, accept) => {
                const grp = studentSectionGroups.find((g) => g.id === groupId);
                const target = getStudentById(studentSectionStudents, targetStudentId);
                if (!grp || !target) return;
                void runMutation(
                  () => respondToJoinRequestInFirestore(grp, target, accept),
                  accept ? `تم قبول ${target.name} في ${grp.name}` : 'تم رفض الطلب'
                );
              }}
              onLeaveGroup={(groupId) => {
                const grp = studentSectionGroups.find((g) => g.id === groupId);
                if (!grp) return;
                void runMutation(async () => {
                  const deleted = await leaveGroupInFirestore(
                    myStudent,
                    grp,
                    studentSectionStudents
                  );
                  showToast(deleted ? `تم حذف المجموعة ${grp.name}` : `تمت مغادرة ${grp.name}`, 'info');
                });
              }}
              onCopyGroupCode={(groupName) =>
                handleCopyText(groupName, `تم نسخ رمز المجموعة (${groupName})`)
              }
            />
          ) : (
            <ViewerDashboard
              userEmail={userEmail}
              userDisplayName={user.displayName ?? ''}
              selectedSection={viewerSection}
              onSelectSection={setViewerSection}
              sectionTasks={sectionTasks}
              students={students}
              groups={groups}
              isPausedAccount={isPausedAccount}
              nowMs={nowMs}
            />
          )}
        </main>

        {myStudent && canParticipateAsStudent && (
          <>
            <JoinGroupModal
              isOpen={activeModal.type === 'join'}
              onClose={() => setActiveModal({ type: 'none' })}
              section={studentActiveTask.section}
              isRegistrationOpen={isTaskEffectivelyOpen(studentActiveTask, nowMs)}
              isBusy={isBusy}
              groups={studentSectionGroups}
              students={studentSectionStudents}
              pendingGroupId={pendingGroup?.id}
              onRequestJoin={(groupId) => {
                const grp = studentSectionGroups.find((g) => g.id === groupId);
                if (!grp) return;
                void runMutation(
                  () => requestJoinGroupInFirestore(myStudent.id, studentSectionGroups, groupId),
                  `تم إرسال طلب الانضمام إلى قائد ${grp.name}`
                );
              }}
              onCancelRequest={(groupId) => {
                const grp = studentSectionGroups.find((g) => g.id === groupId);
                if (!grp) return;
                void runMutation(
                  () => cancelJoinRequestInFirestore(myStudent.id, grp),
                  'تم إلغاء طلب الانضمام'
                );
              }}
              onSwitchToCreate={() => setActiveModal({ type: 'create' })}
            />

            <CreateGroupModal
              isOpen={activeModal.type === 'create'}
              onClose={() => setActiveModal({ type: 'none' })}
              section={studentActiveTask.section}
              isRegistrationOpen={isTaskEffectivelyOpen(studentActiveTask, nowMs)}
              isBusy={isBusy}
              nextGroupName={nextGroupName}
              student={myStudent}
              onCreateGroup={(uniId, phone) => {
                void runMutation(async () => {
                  const name = await createGroupInFirestore(
                    myStudent,
                    studentSectionGroups,
                    uniId,
                    phone
                  );
                  setActiveModal({ type: 'none' });
                  showToast(`تم إنشاء المجموعة (${name}) وأصبحت قائدها تلقائياً`, 'success');
                });
              }}
              onSwitchToJoin={() => setActiveModal({ type: 'join' })}
            />

            <InviteMemberModal
              isOpen={activeModal.type === 'invite'}
              onClose={() => setActiveModal({ type: 'none' })}
              group={inviteTargetGroup}
              students={studentSectionStudents}
              groups={studentSectionGroups}
              isBusy={isBusy}
              onSendInvite={(groupId, targetId) => {
                const grp = studentSectionGroups.find((g) => g.id === groupId);
                if (!grp) return;
                void runMutation(
                  () => sendGroupInviteInFirestore(grp, targetId),
                  'تم إرسال الدعوة بنجاح'
                );
              }}
              onCancelInvite={(groupId, targetId) => {
                const grp = studentSectionGroups.find((g) => g.id === groupId);
                if (!grp) return;
                void runMutation(() => cancelGroupInviteInFirestore(grp, targetId));
              }}
            />
          </>
        )}

        {isAdmin && (
          <EditStudentModal
            student={editingStudent}
            allGroups={groups}
            staffAccessMap={staffAccessMap}
            isBusy={isBusy}
            onClose={() => setEditingStudent(null)}
            onSaveStudent={async (student, updates) => {
              await runMutation(async () => {
                await adminUpdateStudentInFirestore(
                  student,
                  {
                    name: updates.name,
                    email: updates.email,
                    uniId: updates.uniId,
                    phone: updates.phone,
                    section: updates.section,
                    canParticipate: updates.canParticipate,
                  },
                  groups,
                  students
                );

                const currentGroup = getStudentGroup(
                  groups.filter((g) => g.section === updates.section),
                  student.id
                );
                const currentGroupId = currentGroup ? currentGroup.id : 'none';
                if (updates.targetGroupId !== currentGroupId) {
                  await adminMoveStudentInFirestore(
                    { ...student, section: updates.section },
                    updates.targetGroupId,
                    groups,
                    students
                  );
                }

                const targetEmail = (updates.email || student.email).trim();
                const oldEmailKey = student.email ? normalizeEmail(student.email) : '';
                const existingStaff = oldEmailKey ? staffAccessMap[oldEmailKey] : undefined;
                const oldRole = existingStaff?.role ?? 'none';
                const oldStaffSection = existingStaff?.section ?? 'ALL';

                if (
                  targetEmail &&
                  (updates.staffRole !== oldRole ||
                    (updates.staffRole === 'rep' && updates.staffSection !== oldStaffSection))
                ) {
                  await adminAssignStaffRoleInFirestore(
                    targetEmail,
                    updates.staffRole,
                    updates.staffSection,
                    student.claimedByUid
                  );
                }

                setEditingStudent(null);
              }, 'تم حفظ جميع التعديلات بنجاح');
            }}
            onDeleteStudent={async (student) => {
              await runMutation(async () => {
                await adminDeleteStudentInFirestore(student, groups, students);
                setEditingStudent(null);
              }, `تمت إزالة (${student.name}) من القوائم نهائياً`);
            }}
            onUnlinkStudent={async (student) => {
              await runMutation(async () => {
                await adminUnlinkStudentInFirestore(student, groups);
                setEditingStudent(null);
              }, `تم فك ارتباط حساب (${student.name})`);
            }}
          />
        )}

        {(isAdmin || isRep) && (
          <OfficialReportModal
            isOpen={activeModal.type === 'report'}
            onClose={() => setActiveModal({ type: 'none' })}
            report={printReportData}
            onPrintPdf={handlePrintPdf}
            onExportExcel={handleExportExcel}
          />
        )}
      </div>

      {(isAdmin || isRep) && (
        <div className="hidden print:block">
          <DepartmentPrintSheet report={printReportData} />
        </div>
      )}
    </>
  );
}
