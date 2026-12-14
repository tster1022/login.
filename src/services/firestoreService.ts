import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore';
import {
  createDefaultTaskForSection,
  MAX_GROUPS,
  MAX_MEMBERS_PER_GROUP,
  SECTION_D_ROSTER,
} from '../data/seed';
import { db, handleFirestoreError, isBootstrappedAdminEmail, OperationType } from '../firebase';
import {
  SECTION_CODES,
  type ActiveTask,
  type AuthType,
  type Group,
  type RosterAccess,
  type SectionCode,
  type StaffAccess,
  type StaffRole,
  type StaffRoleRecord,
  type Student,
  type WorkType,
} from '../types';
import {
  hashEmailKey,
  isValidEmailAddress,
  normalizeEmail,
  type CsvStudentEntry,
} from '../utils/csvRoster';
import {
  getNextAvailableGroupName,
  getSectionLabel,
  inferAuthTypeFromEmail,
  normalizeSectionCode,
  planAutoDistribution,
  planPinGroup,
} from '../utils/groupLogic';

export interface PublicStudentDoc {
  id: string;
  name: string;
  section: SectionCode;
  authType: AuthType;
  verified: boolean;
  claimedByUid: string;
  canParticipate: boolean;
  whitelistKey: string;
}

export interface PrivateStudentDoc {
  id: string;
  ownerUid: string;
  email: string;
  phone: string;
  uniId: string;
}

function getActiveTaskDocId(sectionCode: SectionCode): string {
  return `activeTask_${sectionCode}`;
}

export async function resolveUserStaffRole(user: User): Promise<StaffRoleRecord | null> {
  if (!user.emailVerified || !user.email) return null;

  if (isBootstrappedAdminEmail(user.email)) {
    return {
      uid: user.uid,
      email: user.email,
      role: 'admin',
      section: 'ALL',
      staffKey: '',
    };
  }

  const emailLower = normalizeEmail(user.email);
  const staffKey = await hashEmailKey(emailLower);

  try {
    const staffSnap = await getDoc(doc(db, 'staffAccess', staffKey));
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));

    if (staffSnap.exists()) {
      const sData = staffSnap.data();
      const role = (sData.role === 'admin' ? 'admin' : 'rep') as StaffRole;
      const section =
        sData.section === 'ALL'
          ? 'ALL'
          : normalizeSectionCode(String(sData.section ?? 'D'), 'D');

      if (
        !adminSnap.exists() ||
        adminSnap.data()?.role !== role ||
        adminSnap.data()?.section !== section
      ) {
        await setDoc(doc(db, 'admins', user.uid), {
          email: emailLower.slice(0, 160),
          role,
          section,
          staffKey,
          addedAt: serverTimestamp(),
        });
      }

      return {
        uid: user.uid,
        email: emailLower,
        role,
        section,
        staffKey,
      };
    }

    if (adminSnap.exists()) {
      const data = adminSnap.data();
      const role = (data.role === 'rep' ? 'rep' : 'admin') as StaffRole;
      const section =
        data.section === 'ALL'
          ? 'ALL'
          : normalizeSectionCode(String(data.section ?? 'D'), 'D');
      return {
        uid: user.uid,
        email: String(data.email ?? emailLower),
        role,
        section,
        staffKey: String(data.staffKey ?? ''),
      };
    }

    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `admins/${user.uid}`);
  }
}

export function subscribeAllStaffAccess(
  onData: (records: Record<string, StaffAccess>) => void
): () => void {
  const path = 'staffAccess';
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, StaffAccess> = {};
      snapshot.docs.forEach((d) => {
        const data = d.data();
        const emailLower = String(data.emailLower ?? '');
        map[emailLower] = {
          id: d.id,
          emailLower,
          role: data.role === 'admin' ? 'admin' : 'rep',
          section:
            data.section === 'ALL'
              ? 'ALL'
              : normalizeSectionCode(String(data.section ?? 'D'), 'D'),
        };
      });
      onData(map);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeAllSectionTasks(
  onData: (tasks: Partial<Record<SectionCode, ActiveTask>>, loaded: boolean) => void
): () => void {
  const tasksMap: Partial<Record<SectionCode, ActiveTask>> = {};
  let legacyTaskD: ActiveTask | null = null;
  const resolvedSources = new Set<string>();
  const totalSources = SECTION_CODES.length + 1;

  const emit = () => {
    const merged: Partial<Record<SectionCode, ActiveTask>> = { ...tasksMap };
    if (!merged.D && legacyTaskD) {
      merged.D = legacyTaskD;
    }
    onData(merged, resolvedSources.size >= totalSources);
  };

  const unsubs: Array<() => void> = [];

  for (const code of SECTION_CODES) {
    const docId = getActiveTaskDocId(code);
    const path = `settings/${docId}`;
    unsubs.push(
      onSnapshot(
        doc(db, 'settings', docId),
        (snap) => {
          resolvedSources.add(docId);
          if (snap.exists()) {
            const data = snap.data();
            const fallback = createDefaultTaskForSection(code);
            tasksMap[code] = {
              stage: String(data.stage ?? fallback.stage),
              section: String(data.section ?? fallback.section),
              sectionCode: normalizeSectionCode(String(data.sectionCode ?? code), code),
              subject: String(data.subject ?? fallback.subject),
              type: (data.type as WorkType) ?? fallback.type,
              isOpen: Boolean(data.isOpen),
              deadlineAt:
                typeof data.deadlineAt === 'number' && Number.isFinite(data.deadlineAt) && data.deadlineAt > 0
                  ? data.deadlineAt
                  : null,
            };
          } else {
            delete tasksMap[code];
          }
          emit();
        },
        (error) => handleFirestoreError(error, OperationType.GET, path)
      )
    );
  }

  unsubs.push(
    onSnapshot(
      doc(db, 'settings', 'activeTask'),
      (snap) => {
        resolvedSources.add('activeTask');
        if (snap.exists()) {
          const data = snap.data();
          const fallback = createDefaultTaskForSection('D');
          legacyTaskD = {
            stage: String(data.stage ?? fallback.stage),
            section: String(data.section ?? fallback.section),
            sectionCode: normalizeSectionCode(String(data.sectionCode ?? 'D'), 'D'),
            subject: String(data.subject ?? fallback.subject),
            type: (data.type as WorkType) ?? fallback.type,
            isOpen: Boolean(data.isOpen),
            deadlineAt:
              typeof data.deadlineAt === 'number' && Number.isFinite(data.deadlineAt) && data.deadlineAt > 0
                ? data.deadlineAt
                : null,
          };
        } else {
          legacyTaskD = null;
        }
        emit();
      },
      (error) => handleFirestoreError(error, OperationType.GET, 'settings/activeTask')
    )
  );

  return () => {
    unsubs.forEach((fn) => fn());
  };
}

export function subscribePublicStudents(
  onData: (students: PublicStudentDoc[]) => void
): () => void {
  const path = 'students';
  const q = query(collection(db, path), limit(600));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: PublicStudentDoc[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name ?? ''),
          section: normalizeSectionCode(String(data.section ?? 'D'), 'D'),
          authType: (data.authType as AuthType) ?? 'none',
          verified: Boolean(data.verified),
          claimedByUid: String(data.claimedByUid ?? ''),
          canParticipate: data.canParticipate !== undefined ? Boolean(data.canParticipate) : false,
          whitelistKey: String(data.whitelistKey ?? ''),
        };
      });
      list.sort((a, b) => a.section.localeCompare(b.section) || a.name.localeCompare(b.name, 'ar'));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeOwnRosterAccess(
  email: string,
  onData: (access: RosterAccess | null) => void
): () => void {
  let active = true;
  let unsub: (() => void) | null = null;

  void hashEmailKey(email).then((emailHash) => {
    if (!active) return;
    const path = `rosterAccess/${emailHash}`;
    unsub = onSnapshot(
      doc(db, 'rosterAccess', emailHash),
      (snap) => {
        if (!snap.exists()) {
          onData(null);
          return;
        }
        const data = snap.data();
        onData({
          id: snap.id,
          studentId: String(data.studentId ?? ''),
          section: normalizeSectionCode(String(data.section ?? 'D'), 'D'),
          name: String(data.name ?? ''),
          uniId: String(data.uniId ?? ''),
          emailLower: String(data.emailLower ?? ''),
          allowed: Boolean(data.allowed),
          claimedByUid: String(data.claimedByUid ?? ''),
        });
      },
      (error) => handleFirestoreError(error, OperationType.GET, path)
    );
  });

  return () => {
    active = false;
    if (unsub) unsub();
  };
}

export function subscribeOwnPrivate(
  studentId: string,
  onData: (priv: PrivateStudentDoc | null) => void
): () => void {
  const path = `studentPrivate/${studentId}`;
  return onSnapshot(
    doc(db, 'studentPrivate', studentId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      onData({
        id: snap.id,
        ownerUid: String(data.ownerUid ?? ''),
        email: String(data.email ?? ''),
        phone: String(data.phone ?? ''),
        uniId: String(data.uniId ?? ''),
      });
    },
    (error) => handleFirestoreError(error, OperationType.GET, path)
  );
}

export function subscribeAllPrivate(
  onData: (records: Record<string, PrivateStudentDoc>) => void
): () => void {
  const path = 'studentPrivate';
  const q = query(collection(db, path), limit(600));
  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, PrivateStudentDoc> = {};
      snapshot.docs.forEach((d) => {
        const data = d.data();
        map[d.id] = {
          id: d.id,
          ownerUid: String(data.ownerUid ?? ''),
          email: String(data.email ?? ''),
          phone: String(data.phone ?? ''),
          uniId: String(data.uniId ?? ''),
        };
      });
      onData(map);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeGroups(onData: (groups: Group[]) => void): () => void {
  const path = 'groups';
  const q = query(collection(db, path), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Group[] = snapshot.docs.map((d) => {
        const data = d.data();
        const name = String(data.name ?? '');
        const inferredSection = normalizeSectionCode(
          String(data.section ?? name.charAt(0)),
          'D'
        );
        return {
          id: d.id,
          name,
          section: inferredSection,
          leaderId: String(data.leaderId ?? ''),
          leaderUid: String(data.leaderUid ?? ''),
          memberIds: Array.isArray(data.memberIds) ? data.memberIds.map(String) : [],
          memberUids: Array.isArray(data.memberUids) ? data.memberUids.map(String) : [],
          pendingRequests: Array.isArray(data.pendingRequests) ? data.pendingRequests.map(String) : [],
          sentInvites: Array.isArray(data.sentInvites) ? data.sentInvites.map(String) : [],
        };
      });
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function initializeSectionPortal(
  sectionCode: SectionCode,
  includeDefaultDRoster = false
): Promise<void> {
  const batch = writeBatch(db);
  for (const code of SECTION_CODES) {
    const task = createDefaultTaskForSection(code);
    const payload = {
      stage: task.stage,
      section: task.section,
      sectionCode: code,
      subject: task.subject,
      type: task.type,
      isOpen: task.isOpen,
      deadlineAt: null,
      updatedAt: serverTimestamp(),
    };
    batch.set(doc(db, 'settings', getActiveTaskDocId(code)), payload);
    if (code === 'D') {
      batch.set(doc(db, 'settings', 'activeTask'), payload);
    }
  }

  if (includeDefaultDRoster && sectionCode === 'D') {
    for (const entry of SECTION_D_ROSTER) {
      batch.set(doc(db, 'students', entry.id), {
        name: entry.name.slice(0, 80),
        section: 'D',
        authType: 'none',
        verified: false,
        claimedByUid: '',
        canParticipate: false,
        whitelistKey: '',
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `settings/activeTask_${sectionCode}`);
  }
}

export async function saveActiveTask(
  task: ActiveTask,
  applyToAllSections = false
): Promise<void> {
  const targetCodes = applyToAllSections ? SECTION_CODES : [task.sectionCode];
  const path = applyToAllSections ? 'settings/all' : `settings/${getActiveTaskDocId(task.sectionCode)}`;
  const normalizedDeadline =
    typeof task.deadlineAt === 'number' && Number.isFinite(task.deadlineAt) && task.deadlineAt > 0
      ? Math.round(task.deadlineAt)
      : null;

  try {
    const batch = writeBatch(db);
    for (const code of targetCodes) {
      const payload = {
        stage: task.stage.trim().slice(0, 60),
        section: getSectionLabel(code),
        sectionCode: code,
        subject: task.subject.trim().slice(0, 80),
        type: task.type,
        isOpen: task.isOpen,
        deadlineAt: normalizedDeadline,
        updatedAt: serverTimestamp(),
      };
      batch.set(doc(db, 'settings', getActiveTaskDocId(code)), payload);
      if (code === 'D') {
        batch.set(doc(db, 'settings', 'activeTask'), payload);
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function addRosterStudent(
  name: string,
  section: SectionCode,
  email = '',
  uniId = '',
  phone = '',
  existingStudents: Student[] = []
): Promise<void> {
  const cleanName = name.trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new Error('يرجى إدخال الاسم الكامل للطالب (حرفين على الأقل).');
  }

  const cleanEmail = email.trim().slice(0, 160);
  const hasValidEmail = cleanEmail.length > 0 && isValidEmailAddress(cleanEmail);
  if (cleanEmail.length > 0 && !hasValidEmail) {
    throw new Error('صيغة البريد الإلكتروني غير صحيحة.');
  }

  const emailLower = hasValidEmail ? normalizeEmail(cleanEmail) : '';
  if (
    emailLower &&
    existingStudents.some((s) => s.email && normalizeEmail(s.email) === emailLower)
  ) {
    throw new Error('هذا البريد الإلكتروني مسجل مسبقاً في القائمة.');
  }

  const emailHash = hasValidEmail ? await hashEmailKey(emailLower) : '';
  const studentId = hasValidEmail
    ? `st_${section.toLowerCase()}_${emailHash.slice(0, 12)}`
    : `st_${section.toLowerCase()}_${Date.now()}`;

  const batch = writeBatch(db);
  batch.set(doc(db, 'students', studentId), {
    name: cleanName,
    section,
    authType: 'none',
    verified: false,
    claimedByUid: '',
    canParticipate: hasValidEmail,
    whitelistKey: emailHash,
    updatedAt: serverTimestamp(),
  });

  if (hasValidEmail) {
    batch.set(doc(db, 'studentPrivate', studentId), {
      ownerUid: '',
      email: cleanEmail,
      phone: phone.trim().slice(0, 30),
      uniId: uniId.trim().slice(0, 40),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'rosterAccess', emailHash), {
      studentId,
      section,
      name: cleanName,
      uniId: uniId.trim().slice(0, 40),
      emailLower,
      allowed: true,
      claimedByUid: '',
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `students/${studentId}`);
  }
}

export async function repAddStudentInFirestore(
  name: string,
  email: string,
  repSection: SectionCode,
  existingStudents: Student[],
  uniId = ''
): Promise<void> {
  const cleanName = name.trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new Error('يرجى إدخال الاسم الكامل للطالب (حرفين على الأقل).');
  }
  const cleanEmail = email.trim().slice(0, 160);
  if (!isValidEmailAddress(cleanEmail)) {
    throw new Error('يرجى إدخال الإيميل الجامعي الصحيح للطالب.');
  }
  const emailLower = normalizeEmail(cleanEmail);
  if (existingStudents.some((s) => s.email && normalizeEmail(s.email) === emailLower)) {
    throw new Error('هذا الطالب أو البريد مسجل مسبقاً في القائمة.');
  }

  const emailHash = await hashEmailKey(emailLower);
  const studentId = `st_${repSection.toLowerCase()}_${emailHash.slice(0, 12)}_${Date.now().toString(36)}`;

  const batch = writeBatch(db);
  batch.set(doc(db, 'students', studentId), {
    name: cleanName,
    section: repSection,
    authType: 'none',
    verified: false,
    claimedByUid: '',
    canParticipate: true,
    whitelistKey: emailHash,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'studentPrivate', studentId), {
    ownerUid: '',
    email: cleanEmail,
    phone: '',
    uniId: uniId.trim().slice(0, 40),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'rosterAccess', emailHash), {
    studentId,
    section: repSection,
    name: cleanName,
    uniId: uniId.trim().slice(0, 40),
    emailLower,
    allowed: true,
    claimedByUid: '',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `students/${studentId}`);
  }
}

export async function importCsvRosterToFirestore(
  entries: CsvStudentEntry[],
  existingStudents: Student[]
): Promise<{ importedCount: number; updatedCount: number }> {
  if (entries.length === 0) {
    return { importedCount: 0, updatedCount: 0 };
  }

  const byEmail = new Map<string, Student>();
  const byWhitelistKey = new Map<string, Student>();
  const byNameAndSection = new Map<string, Student>();
  for (const s of existingStudents) {
    if (s.email) {
      byEmail.set(normalizeEmail(s.email), s);
    }
    if (s.whitelistKey) {
      byWhitelistKey.set(s.whitelistKey, s);
    }
    byNameAndSection.set(`${s.section}::${s.name.trim()}`, s);
  }

  let updatedCount = 0;
  let importedCount = 0;

  let batch: WriteBatch = writeBatch(db);
  let opCount = 0;

  const commitIfNeeded = async (force = false) => {
    if (opCount === 0) return;
    if (force || opCount >= 320) {
      await batch.commit();
      batch = writeBatch(db);
      opCount = 0;
    }
  };

  try {
    for (let idx = 0; idx < entries.length; idx++) {
      const entry = entries[idx];
      const hasEmail = Boolean(entry.emailLower && isValidEmailAddress(entry.emailLower));
      const emailHash = hasEmail ? await hashEmailKey(entry.emailLower) : '';

      const existing = hasEmail
        ? byWhitelistKey.get(emailHash) ?? byEmail.get(entry.emailLower)
        : byNameAndSection.get(`${entry.section}::${entry.name.trim()}`);

      const studentId =
        existing?.id ??
        (hasEmail
          ? `st_${entry.section.toLowerCase()}_${emailHash.slice(0, 12)}`
          : `st_${entry.section.toLowerCase()}_noemail_${idx}_${Date.now().toString(36)}`);

      const claimedByUid = existing?.claimedByUid ?? '';
      const verified = existing?.verified ?? false;
      const authType = existing?.authType ?? 'none';

      if (existing) {
        updatedCount++;
      } else {
        importedCount++;
      }

      batch.set(doc(db, 'students', studentId), {
        name: entry.name.slice(0, 80),
        section: entry.section,
        authType,
        verified,
        claimedByUid,
        canParticipate: hasEmail ? entry.canParticipate : false,
        whitelistKey: emailHash,
        updatedAt: serverTimestamp(),
      });
      opCount++;

      batch.set(doc(db, 'studentPrivate', studentId), {
        ownerUid: claimedByUid,
        email: (entry.email || '').slice(0, 160),
        phone: (entry.phone || existing?.phone || '').slice(0, 30),
        uniId: (entry.uniId || existing?.uniId || '').slice(0, 40),
        updatedAt: serverTimestamp(),
      });
      opCount++;

      if (hasEmail && emailHash) {
        batch.set(doc(db, 'rosterAccess', emailHash), {
          studentId,
          section: entry.section,
          name: entry.name.slice(0, 80),
          uniId: (entry.uniId || existing?.uniId || '').slice(0, 40),
          emailLower: entry.emailLower.slice(0, 160),
          allowed: entry.canParticipate,
          claimedByUid,
          updatedAt: serverTimestamp(),
        });
        opCount++;

        if (claimedByUid) {
          if (entry.canParticipate) {
            batch.set(doc(db, 'participants', claimedByUid), {
              studentId,
              section: entry.section,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.delete(doc(db, 'participants', claimedByUid));
          }
          opCount++;
        }
      }

      await commitIfNeeded(false);
    }

    await commitIfNeeded(true);
    return { importedCount, updatedCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'rosterAccess');
  }
}

export async function adminUpdateStudentInFirestore(
  student: Student,
  updates: {
    name: string;
    email: string;
    uniId: string;
    phone: string;
    section: SectionCode;
    canParticipate: boolean;
  },
  groups: Group[],
  allStudents: Student[]
): Promise<void> {
  const cleanName = updates.name.trim().slice(0, 80);
  if (cleanName.length < 2) {
    throw new Error('يرجى إدخال اسم صحيح للطالب.');
  }

  const cleanEmail = updates.email.trim().slice(0, 160);
  const hasEmail = cleanEmail.length > 0;
  if (hasEmail && !isValidEmailAddress(cleanEmail)) {
    throw new Error('صيغة البريد الإلكتروني غير صالحة.');
  }

  const newEmailLower = hasEmail ? normalizeEmail(cleanEmail) : '';
  const newWhitelistKey = hasEmail ? await hashEmailKey(newEmailLower) : '';
  const oldWhitelistKey = student.whitelistKey;
  const sectionChanged = updates.section !== student.section;
  const allowParticipation = hasEmail && updates.canParticipate;

  const batch = writeBatch(db);

  batch.set(doc(db, 'students', student.id), {
    name: cleanName,
    section: updates.section,
    authType: student.authType,
    verified: student.verified,
    claimedByUid: student.claimedByUid,
    canParticipate: allowParticipation,
    whitelistKey: newWhitelistKey,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'studentPrivate', student.id), {
    ownerUid: student.claimedByUid,
    email: cleanEmail,
    phone: updates.phone.trim().slice(0, 30),
    uniId: updates.uniId.trim().slice(0, 40),
    updatedAt: serverTimestamp(),
  });

  if (oldWhitelistKey && oldWhitelistKey !== newWhitelistKey) {
    batch.delete(doc(db, 'rosterAccess', oldWhitelistKey));
  }

  if (newWhitelistKey && newEmailLower) {
    batch.set(doc(db, 'rosterAccess', newWhitelistKey), {
      studentId: student.id,
      section: updates.section,
      name: cleanName,
      uniId: updates.uniId.trim().slice(0, 40),
      emailLower: newEmailLower,
      allowed: allowParticipation,
      claimedByUid: student.claimedByUid,
      updatedAt: serverTimestamp(),
    });
  }

  if (student.claimedByUid) {
    if (allowParticipation) {
      batch.set(doc(db, 'participants', student.claimedByUid), {
        studentId: student.id,
        section: updates.section,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.delete(doc(db, 'participants', student.claimedByUid));
    }
  }

  if (sectionChanged) {
    for (const grp of groups) {
      const inMembers = grp.memberIds.includes(student.id);
      const inPending = grp.pendingRequests.includes(student.id);
      const inInvites = grp.sentInvites.includes(student.id);
      if (!inMembers && !inPending && !inInvites) continue;

      if (inMembers) {
        const nextMemberIds = grp.memberIds.filter((id) => id !== student.id);
        if (nextMemberIds.length === 0) {
          batch.delete(doc(db, 'groups', grp.id));
        } else {
          const nextLeaderId = grp.leaderId === student.id ? nextMemberIds[0] : grp.leaderId;
          const nextLeader = allStudents.find((s) => s.id === nextLeaderId);
          batch.update(doc(db, 'groups', grp.id), {
            memberIds: nextMemberIds,
            memberUids: grp.memberUids.filter((uid) => uid !== student.claimedByUid),
            leaderId: nextLeaderId,
            leaderUid: grp.leaderId === student.id ? nextLeader?.claimedByUid ?? '' : grp.leaderUid,
            pendingRequests: grp.pendingRequests.filter((id) => id !== student.id),
            sentInvites: grp.sentInvites.filter((id) => id !== student.id),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        batch.update(doc(db, 'groups', grp.id), {
          pendingRequests: grp.pendingRequests.filter((id) => id !== student.id),
          sentInvites: grp.sentInvites.filter((id) => id !== student.id),
          updatedAt: serverTimestamp(),
        });
      }
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `students/${student.id}`);
  }
}

export async function adminDeleteStudentInFirestore(
  student: Student,
  groups: Group[],
  allStudents: Student[]
): Promise<void> {
  const batch = writeBatch(db);
  const emailLower = student.email ? normalizeEmail(student.email) : '';
  const emailHash = student.whitelistKey || (emailLower ? await hashEmailKey(emailLower) : '');

  batch.delete(doc(db, 'students', student.id));
  batch.delete(doc(db, 'studentPrivate', student.id));

  if (emailHash) {
    batch.delete(doc(db, 'rosterAccess', emailHash));
  }
  if (student.claimedByUid) {
    batch.delete(doc(db, 'participants', student.claimedByUid));
  }

  for (const grp of groups) {
    const inMembers = grp.memberIds.includes(student.id);
    const inPending = grp.pendingRequests.includes(student.id);
    const inInvites = grp.sentInvites.includes(student.id);
    if (!inMembers && !inPending && !inInvites) continue;

    if (inMembers) {
      const nextMemberIds = grp.memberIds.filter((id) => id !== student.id);
      if (nextMemberIds.length === 0) {
        batch.delete(doc(db, 'groups', grp.id));
      } else {
        const nextLeaderId = grp.leaderId === student.id ? nextMemberIds[0] : grp.leaderId;
        const nextLeader = allStudents.find((s) => s.id === nextLeaderId);
        batch.update(doc(db, 'groups', grp.id), {
          memberIds: nextMemberIds,
          memberUids: grp.memberUids.filter((uid) => uid !== student.claimedByUid),
          leaderId: nextLeaderId,
          leaderUid: grp.leaderId === student.id ? nextLeader?.claimedByUid ?? '' : grp.leaderUid,
          pendingRequests: grp.pendingRequests.filter((id) => id !== student.id),
          sentInvites: grp.sentInvites.filter((id) => id !== student.id),
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      batch.update(doc(db, 'groups', grp.id), {
        pendingRequests: grp.pendingRequests.filter((id) => id !== student.id),
        sentInvites: grp.sentInvites.filter((id) => id !== student.id),
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `students/${student.id}`);
  }
}

export async function adminAssignStaffRoleInFirestore(
  email: string,
  role: StaffRole | 'none',
  section: SectionCode | 'ALL',
  claimedByUid = ''
): Promise<void> {
  if (!isValidEmailAddress(email)) {
    throw new Error('يرجى توفر بريد إلكتروني صالح لتعيين الصلاحية.');
  }
  const emailLower = normalizeEmail(email);
  if (isBootstrappedAdminEmail(emailLower)) {
    throw new Error('لا يمكن تعديل صلاحية المدير الرئيسي للنظام.');
  }

  const emailHash = await hashEmailKey(emailLower);
  const batch = writeBatch(db);

  if (role === 'none') {
    batch.delete(doc(db, 'staffAccess', emailHash));
    if (claimedByUid) {
      batch.delete(doc(db, 'admins', claimedByUid));
    }
  } else {
    const resolvedSection = role === 'admin' ? 'ALL' : section;
    batch.set(doc(db, 'staffAccess', emailHash), {
      emailLower,
      role,
      section: resolvedSection,
      updatedAt: serverTimestamp(),
    });
    if (claimedByUid) {
      batch.set(doc(db, 'admins', claimedByUid), {
        email: emailLower,
        role,
        section: resolvedSection,
        staffKey: emailHash,
        addedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `staffAccess/${emailHash}`);
  }
}

export async function toggleStudentParticipationInFirestore(
  student: Student,
  allow: boolean
): Promise<void> {
  const batch = writeBatch(db);
  const emailLower = student.email ? normalizeEmail(student.email) : '';
  const emailHash = student.whitelistKey || (emailLower ? await hashEmailKey(emailLower) : '');
  const effectiveAllow = allow && Boolean(emailLower);

  batch.set(doc(db, 'students', student.id), {
    name: student.name.slice(0, 80),
    section: student.section,
    authType: student.authType,
    verified: student.verified,
    claimedByUid: student.claimedByUid,
    canParticipate: effectiveAllow,
    whitelistKey: emailHash,
    updatedAt: serverTimestamp(),
  });

  if (emailHash && emailLower) {
    batch.set(doc(db, 'rosterAccess', emailHash), {
      studentId: student.id,
      section: student.section,
      name: student.name.slice(0, 80),
      uniId: student.uniId.slice(0, 40),
      emailLower: emailLower.slice(0, 160),
      allowed: effectiveAllow,
      claimedByUid: student.claimedByUid,
      updatedAt: serverTimestamp(),
    });
  }

  if (student.claimedByUid) {
    if (effectiveAllow) {
      batch.set(doc(db, 'participants', student.claimedByUid), {
        studentId: student.id,
        section: student.section,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.delete(doc(db, 'participants', student.claimedByUid));
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `students/${student.id}`);
  }
}

export async function claimWhitelistedStudentProfile(
  user: User,
  rosterAccess: RosterAccess,
  groups: Group[]
): Promise<string> {
  const email = user.email ?? rosterAccess.emailLower;
  const authType = inferAuthTypeFromEmail(email);
  const studentId = rosterAccess.studentId;
  const batch = writeBatch(db);

  batch.update(doc(db, 'students', studentId), {
    authType,
    verified: true,
    claimedByUid: user.uid,
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'rosterAccess', rosterAccess.id), {
    claimedByUid: user.uid,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'studentPrivate', studentId), {
    ownerUid: user.uid,
    email: email.slice(0, 160),
    phone: '',
    uniId: rosterAccess.uniId.slice(0, 40),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'participants', user.uid), {
    studentId,
    section: rosterAccess.section,
    updatedAt: serverTimestamp(),
  });

  for (const grp of groups) {
    if (
      grp.section === rosterAccess.section &&
      grp.memberIds.includes(studentId) &&
      !grp.memberUids.includes(user.uid)
    ) {
      const nextMemberUids = [...grp.memberUids, user.uid];
      const nextLeaderUid =
        grp.leaderId === studentId && !grp.leaderUid ? user.uid : grp.leaderUid;
      batch.update(doc(db, 'groups', grp.id), {
        memberUids: nextMemberUids,
        leaderUid: nextLeaderUid,
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
    return studentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `students/${studentId}`);
  }
}

export async function ensureParticipantMarker(
  user: User,
  student: Student
): Promise<void> {
  if (!student.canParticipate || student.claimedByUid !== user.uid) return;
  const ref = doc(db, 'participants', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists() || snap.data()?.section !== student.section) {
      await setDoc(ref, {
        studentId: student.id,
        section: student.section,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `participants/${user.uid}`);
  }
}

export async function createGroupInFirestore(
  student: Student,
  groups: Group[],
  uniId: string,
  phone: string
): Promise<string> {
  const nextName = getNextAvailableGroupName(groups, student.section);
  if (!nextName) {
    throw new Error(`تم الوصول للحد الأقصى (${MAX_GROUPS} مجموعات).`);
  }

  const groupId = `grp_${nextName.toLowerCase().replace('-', '_')}_${Date.now()}`;
  const batch = writeBatch(db);

  batch.set(doc(db, 'groups', groupId), {
    name: nextName,
    section: student.section,
    leaderId: student.id,
    leaderUid: student.claimedByUid,
    memberIds: [student.id],
    memberUids: [student.claimedByUid],
    pendingRequests: [],
    sentInvites: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (uniId.trim() !== student.uniId || phone.trim() !== student.phone) {
    batch.set(doc(db, 'studentPrivate', student.id), {
      ownerUid: student.claimedByUid,
      email: student.email.slice(0, 160),
      uniId: uniId.trim().slice(0, 40),
      phone: phone.trim().slice(0, 30),
      updatedAt: serverTimestamp(),
    });
  }

  for (const grp of groups) {
    if (grp.section === student.section && grp.pendingRequests.includes(student.id)) {
      batch.update(doc(db, 'groups', grp.id), {
        pendingRequests: grp.pendingRequests.filter((id) => id !== student.id),
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
    return nextName;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${groupId}`);
  }
}

export async function requestJoinGroupInFirestore(
  studentId: string,
  groups: Group[],
  targetGroupId: string
): Promise<void> {
  const target = groups.find((g) => g.id === targetGroupId);
  if (!target) return;
  const batch = writeBatch(db);
  for (const grp of groups) {
    if (grp.section !== target.section) continue;
    const filtered = grp.pendingRequests.filter((id) => id !== studentId);
    if (grp.id === targetGroupId) {
      batch.update(doc(db, 'groups', grp.id), {
        pendingRequests: [...filtered, studentId],
        updatedAt: serverTimestamp(),
      });
    } else if (filtered.length !== grp.pendingRequests.length) {
      batch.update(doc(db, 'groups', grp.id), {
        pendingRequests: filtered,
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${targetGroupId}`);
  }
}

export async function cancelJoinRequestInFirestore(
  studentId: string,
  group: Group
): Promise<void> {
  const path = `groups/${group.id}`;
  try {
    await updateDoc(doc(db, 'groups', group.id), {
      pendingRequests: group.pendingRequests.filter((id) => id !== studentId),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function respondToJoinRequestInFirestore(
  group: Group,
  targetStudent: Student,
  accept: boolean
): Promise<void> {
  const path = `groups/${group.id}`;
  const filteredPending = group.pendingRequests.filter((id) => id !== targetStudent.id);

  if (!accept) {
    try {
      await updateDoc(doc(db, 'groups', group.id), {
        pendingRequests: filteredPending,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return;
  }

  if (group.memberIds.length >= MAX_MEMBERS_PER_GROUP) {
    throw new Error('المجموعة مكتملة العدد (4 طلاب).');
  }

  const nextMemberIds = group.memberIds.includes(targetStudent.id)
    ? group.memberIds
    : [...group.memberIds, targetStudent.id];
  const nextMemberUids =
    targetStudent.claimedByUid && !group.memberUids.includes(targetStudent.claimedByUid)
      ? [...group.memberUids, targetStudent.claimedByUid]
      : group.memberUids;

  try {
    await updateDoc(doc(db, 'groups', group.id), {
      memberIds: nextMemberIds,
      memberUids: nextMemberUids,
      pendingRequests: filteredPending,
      sentInvites: group.sentInvites.filter((id) => id !== targetStudent.id),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function sendGroupInviteInFirestore(
  group: Group,
  targetStudentId: string
): Promise<void> {
  if (group.sentInvites.includes(targetStudentId)) return;
  const path = `groups/${group.id}`;
  try {
    await updateDoc(doc(db, 'groups', group.id), {
      sentInvites: [...group.sentInvites, targetStudentId],
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelGroupInviteInFirestore(
  group: Group,
  targetStudentId: string
): Promise<void> {
  const path = `groups/${group.id}`;
  try {
    await updateDoc(doc(db, 'groups', group.id), {
      sentInvites: group.sentInvites.filter((id) => id !== targetStudentId),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function respondToInviteInFirestore(
  student: Student,
  group: Group,
  accept: boolean,
  allGroups: Group[]
): Promise<void> {
  const batch = writeBatch(db);
  const filteredInvites = group.sentInvites.filter((id) => id !== student.id);

  if (!accept) {
    batch.update(doc(db, 'groups', group.id), {
      sentInvites: filteredInvites,
      updatedAt: serverTimestamp(),
    });
  } else {
    if (group.memberIds.length >= MAX_MEMBERS_PER_GROUP) {
      throw new Error('اكتمل عدد أعضاء المجموعة.');
    }
    const nextMemberIds = group.memberIds.includes(student.id)
      ? group.memberIds
      : [...group.memberIds, student.id];
    const nextMemberUids =
      student.claimedByUid && !group.memberUids.includes(student.claimedByUid)
        ? [...group.memberUids, student.claimedByUid]
        : group.memberUids;

    batch.update(doc(db, 'groups', group.id), {
      memberIds: nextMemberIds,
      memberUids: nextMemberUids,
      pendingRequests: group.pendingRequests.filter((id) => id !== student.id),
      sentInvites: filteredInvites,
      updatedAt: serverTimestamp(),
    });

    for (const other of allGroups) {
      if (other.id !== group.id && other.pendingRequests.includes(student.id)) {
        batch.update(doc(db, 'groups', other.id), {
          pendingRequests: other.pendingRequests.filter((id) => id !== student.id),
          updatedAt: serverTimestamp(),
        });
      }
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${group.id}`);
  }
}

export async function leaveGroupInFirestore(
  student: Student,
  group: Group,
  allStudents: Student[]
): Promise<boolean> {
  const remainingMemberIds = group.memberIds.filter((id) => id !== student.id);
  const path = `groups/${group.id}`;

  if (remainingMemberIds.length === 0) {
    try {
      await deleteDoc(doc(db, 'groups', group.id));
      return true;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }

  const nextLeaderId = group.leaderId === student.id ? remainingMemberIds[0] : group.leaderId;
  const nextLeader = allStudents.find((s) => s.id === nextLeaderId);
  const nextLeaderUid =
    group.leaderId === student.id ? nextLeader?.claimedByUid ?? '' : group.leaderUid;
  const remainingMemberUids = group.memberUids.filter((uid) => uid !== student.claimedByUid);

  try {
    await updateDoc(doc(db, 'groups', group.id), {
      memberIds: remainingMemberIds,
      memberUids: remainingMemberUids,
      leaderId: nextLeaderId,
      leaderUid: nextLeaderUid,
      updatedAt: serverTimestamp(),
    });
    return false;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function autoDistributeInFirestore(
  activeTask: ActiveTask,
  students: Student[],
  groups: Group[]
): Promise<{ assignedCount: number; newGroupsCount: number }> {
  const sectionCode = activeTask.sectionCode;
  const plan = planAutoDistribution(students, groups, sectionCode);
  const batch = writeBatch(db);

  for (const upd of plan.updatedExistingGroups) {
    batch.update(doc(db, 'groups', upd.id), {
      memberIds: upd.memberIds,
      memberUids: upd.memberUids,
      pendingRequests: [],
      sentInvites: [],
      updatedAt: serverTimestamp(),
    });
  }

  for (const grp of groups) {
    if (grp.section !== sectionCode) continue;
    const wasUpdated = plan.updatedExistingGroups.some((u) => u.id === grp.id);
    if (!wasUpdated && (grp.pendingRequests.length > 0 || grp.sentInvites.length > 0)) {
      batch.update(doc(db, 'groups', grp.id), {
        pendingRequests: [],
        sentInvites: [],
        updatedAt: serverTimestamp(),
      });
    }
  }

  for (const newGrp of plan.newGroups) {
    batch.set(doc(db, 'groups', newGrp.id), {
      name: newGrp.name,
      section: sectionCode,
      leaderId: newGrp.leaderId,
      leaderUid: newGrp.leaderUid,
      memberIds: newGrp.memberIds,
      memberUids: newGrp.memberUids,
      pendingRequests: [],
      sentInvites: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const taskPayload = {
    stage: activeTask.stage,
    section: getSectionLabel(sectionCode),
    sectionCode,
    subject: activeTask.subject,
    type: activeTask.type,
    isOpen: activeTask.isOpen,
    deadlineAt:
      typeof activeTask.deadlineAt === 'number' &&
      Number.isFinite(activeTask.deadlineAt) &&
      activeTask.deadlineAt > 0
        ? Math.round(activeTask.deadlineAt)
        : null,
    updatedAt: serverTimestamp(),
  };

  batch.set(doc(db, 'settings', getActiveTaskDocId(sectionCode)), taskPayload);
  if (sectionCode === 'D') {
    batch.set(doc(db, 'settings', 'activeTask'), taskPayload);
  }

  try {
    await batch.commit();
    return {
      assignedCount: plan.assignedCount,
      newGroupsCount: plan.newGroups.length,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'groups');
  }
}

export async function adminMoveStudentInFirestore(
  student: Student,
  targetGroupId: string,
  groups: Group[],
  allStudents: Student[]
): Promise<void> {
  const batch = writeBatch(db);

  for (const grp of groups) {
    if (grp.section !== student.section) continue;
    const isInThis = grp.memberIds.includes(student.id);
    const hasPendingOrInvite =
      grp.pendingRequests.includes(student.id) || grp.sentInvites.includes(student.id);

    if (grp.id === targetGroupId) {
      if (!isInThis) {
        if (grp.memberIds.length >= MAX_MEMBERS_PER_GROUP) {
          throw new Error(`المجموعة ${grp.name} مكتملة العدد (${MAX_MEMBERS_PER_GROUP} طلاب).`);
        }
        const nextMemberIds = [...grp.memberIds, student.id];
        const nextMemberUids =
          student.claimedByUid && !grp.memberUids.includes(student.claimedByUid)
            ? [...grp.memberUids, student.claimedByUid]
            : grp.memberUids;
        batch.update(doc(db, 'groups', grp.id), {
          memberIds: nextMemberIds,
          memberUids: nextMemberUids,
          pendingRequests: grp.pendingRequests.filter((id) => id !== student.id),
          sentInvites: grp.sentInvites.filter((id) => id !== student.id),
          updatedAt: serverTimestamp(),
        });
      }
    } else if (isInThis) {
      const nextMemberIds = grp.memberIds.filter((id) => id !== student.id);
      if (nextMemberIds.length === 0) {
        batch.delete(doc(db, 'groups', grp.id));
      } else {
        const nextLeaderId = grp.leaderId === student.id ? nextMemberIds[0] : grp.leaderId;
        const nextLeader = allStudents.find((s) => s.id === nextLeaderId);
        const nextLeaderUid =
          grp.leaderId === student.id ? nextLeader?.claimedByUid ?? '' : grp.leaderUid;
        batch.update(doc(db, 'groups', grp.id), {
          memberIds: nextMemberIds,
          memberUids: grp.memberUids.filter((uid) => uid !== student.claimedByUid),
          leaderId: nextLeaderId,
          leaderUid: nextLeaderUid,
          pendingRequests: grp.pendingRequests.filter((id) => id !== student.id),
          sentInvites: grp.sentInvites.filter((id) => id !== student.id),
          updatedAt: serverTimestamp(),
        });
      }
    } else if (hasPendingOrInvite) {
      batch.update(doc(db, 'groups', grp.id), {
        pendingRequests: grp.pendingRequests.filter((id) => id !== student.id),
        sentInvites: grp.sentInvites.filter((id) => id !== student.id),
        updatedAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'groups');
  }
}

export async function adminUnlinkStudentInFirestore(
  student: Student,
  groups: Group[]
): Promise<void> {
  const batch = writeBatch(db);
  const emailLower = student.email ? normalizeEmail(student.email) : '';
  const emailHash = student.whitelistKey || (emailLower ? await hashEmailKey(emailLower) : '');

  batch.set(doc(db, 'students', student.id), {
    name: student.name.slice(0, 80),
    section: student.section,
    authType: 'none',
    verified: false,
    claimedByUid: '',
    canParticipate: student.canParticipate,
    whitelistKey: emailHash,
    updatedAt: serverTimestamp(),
  });

  if (emailHash && emailLower) {
    batch.set(doc(db, 'rosterAccess', emailHash), {
      studentId: student.id,
      section: student.section,
      name: student.name.slice(0, 80),
      uniId: student.uniId.slice(0, 40),
      emailLower: emailLower.slice(0, 160),
      allowed: student.canParticipate,
      claimedByUid: '',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'studentPrivate', student.id), {
      ownerUid: '',
      email: student.email.slice(0, 160),
      phone: student.phone.slice(0, 30),
      uniId: student.uniId.slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.delete(doc(db, 'studentPrivate', student.id));
  }

  if (student.claimedByUid) {
    batch.delete(doc(db, 'participants', student.claimedByUid));
    for (const grp of groups) {
      if (
        grp.memberUids.includes(student.claimedByUid) ||
        grp.leaderUid === student.claimedByUid
      ) {
        batch.update(doc(db, 'groups', grp.id), {
          memberUids: grp.memberUids.filter((uid) => uid !== student.claimedByUid),
          leaderUid: grp.leaderUid === student.claimedByUid ? '' : grp.leaderUid,
          updatedAt: serverTimestamp(),
        });
      }
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `students/${student.id}`);
  }
}

export async function adminMoveStudentsSectionInFirestore(
  targets: Student[],
  targetSection: SectionCode,
  groups: Group[],
  allStudents: Student[]
): Promise<number> {
  const toMove = targets.filter((s) => s.section !== targetSection);
  if (toMove.length === 0) return 0;

  const targetIds = new Set(toMove.map((s) => s.id));
  const targetUids = new Set(toMove.map((s) => s.claimedByUid).filter(Boolean));

  let batch: WriteBatch = writeBatch(db);
  let opCount = 0;
  const flushIfNeeded = async (force = false) => {
    if (opCount === 0) return;
    if (force || opCount >= 320) {
      await batch.commit();
      batch = writeBatch(db);
      opCount = 0;
    }
  };

  try {
    for (const student of toMove) {
      const emailLower = student.email ? normalizeEmail(student.email) : '';
      const emailHash =
        student.whitelistKey || (emailLower ? await hashEmailKey(emailLower) : '');
      const allowParticipation = student.canParticipate && Boolean(emailLower);

      batch.set(doc(db, 'students', student.id), {
        name: student.name.slice(0, 80),
        section: targetSection,
        authType: student.authType,
        verified: student.verified,
        claimedByUid: student.claimedByUid,
        canParticipate: allowParticipation,
        whitelistKey: emailHash,
        updatedAt: serverTimestamp(),
      });
      opCount++;

      if (emailHash && emailLower) {
        batch.set(doc(db, 'rosterAccess', emailHash), {
          studentId: student.id,
          section: targetSection,
          name: student.name.slice(0, 80),
          uniId: student.uniId.slice(0, 40),
          emailLower: emailLower.slice(0, 160),
          allowed: allowParticipation,
          claimedByUid: student.claimedByUid,
          updatedAt: serverTimestamp(),
        });
        opCount++;
      }

      if (student.claimedByUid) {
        if (allowParticipation) {
          batch.set(doc(db, 'participants', student.claimedByUid), {
            studentId: student.id,
            section: targetSection,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.delete(doc(db, 'participants', student.claimedByUid));
        }
        opCount++;
      }
      await flushIfNeeded(false);
    }

    for (const grp of groups) {
      const hasMember = grp.memberIds.some((id) => targetIds.has(id));
      const hasPending = grp.pendingRequests.some((id) => targetIds.has(id));
      const hasInvite = grp.sentInvites.some((id) => targetIds.has(id));
      if (!hasMember && !hasPending && !hasInvite) continue;

      if (hasMember) {
        const nextMemberIds = grp.memberIds.filter((id) => !targetIds.has(id));
        if (nextMemberIds.length === 0) {
          batch.delete(doc(db, 'groups', grp.id));
        } else {
          const nextLeaderId = targetIds.has(grp.leaderId) ? nextMemberIds[0] : grp.leaderId;
          const nextLeader = allStudents.find((s) => s.id === nextLeaderId);
          batch.update(doc(db, 'groups', grp.id), {
            memberIds: nextMemberIds,
            memberUids: grp.memberUids.filter((uid) => !targetUids.has(uid)),
            leaderId: nextLeaderId,
            leaderUid: targetIds.has(grp.leaderId)
              ? nextLeader?.claimedByUid ?? ''
              : grp.leaderUid,
            pendingRequests: grp.pendingRequests.filter((id) => !targetIds.has(id)),
            sentInvites: grp.sentInvites.filter((id) => !targetIds.has(id)),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        batch.update(doc(db, 'groups', grp.id), {
          pendingRequests: grp.pendingRequests.filter((id) => !targetIds.has(id)),
          sentInvites: grp.sentInvites.filter((id) => !targetIds.has(id)),
          updatedAt: serverTimestamp(),
        });
      }
      opCount++;
      await flushIfNeeded(false);
    }

    await flushIfNeeded(true);
    return toMove.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'students');
  }
}

export async function adminBulkToggleParticipationInFirestore(
  targets: Student[],
  allow: boolean
): Promise<number> {
  if (targets.length === 0) return 0;

  let updated = 0;
  let batch: WriteBatch = writeBatch(db);
  let opCount = 0;
  const flushIfNeeded = async (force = false) => {
    if (opCount === 0) return;
    if (force || opCount >= 320) {
      await batch.commit();
      batch = writeBatch(db);
      opCount = 0;
    }
  };

  try {
    for (const student of targets) {
      const emailLower = student.email ? normalizeEmail(student.email) : '';
      const emailHash =
        student.whitelistKey || (emailLower ? await hashEmailKey(emailLower) : '');
      const effectiveAllow = allow && Boolean(emailLower);

      batch.set(doc(db, 'students', student.id), {
        name: student.name.slice(0, 80),
        section: student.section,
        authType: student.authType,
        verified: student.verified,
        claimedByUid: student.claimedByUid,
        canParticipate: effectiveAllow,
        whitelistKey: emailHash,
        updatedAt: serverTimestamp(),
      });
      opCount++;

      if (emailHash && emailLower) {
        batch.set(doc(db, 'rosterAccess', emailHash), {
          studentId: student.id,
          section: student.section,
          name: student.name.slice(0, 80),
          uniId: student.uniId.slice(0, 40),
          emailLower: emailLower.slice(0, 160),
          allowed: effectiveAllow,
          claimedByUid: student.claimedByUid,
          updatedAt: serverTimestamp(),
        });
        opCount++;
      }

      if (student.claimedByUid) {
        if (effectiveAllow) {
          batch.set(doc(db, 'participants', student.claimedByUid), {
            studentId: student.id,
            section: student.section,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.delete(doc(db, 'participants', student.claimedByUid));
        }
        opCount++;
      }
      updated++;
      await flushIfNeeded(false);
    }

    await flushIfNeeded(true);
    return updated;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'students');
  }
}

export async function adminBulkDeleteStudentsInFirestore(
  targets: Student[],
  groups: Group[],
  allStudents: Student[]
): Promise<number> {
  if (targets.length === 0) return 0;

  const targetIds = new Set(targets.map((s) => s.id));
  const targetUids = new Set(targets.map((s) => s.claimedByUid).filter(Boolean));

  let batch: WriteBatch = writeBatch(db);
  let opCount = 0;
  const flushIfNeeded = async (force = false) => {
    if (opCount === 0) return;
    if (force || opCount >= 320) {
      await batch.commit();
      batch = writeBatch(db);
      opCount = 0;
    }
  };

  try {
    for (const student of targets) {
      const emailLower = student.email ? normalizeEmail(student.email) : '';
      const emailHash =
        student.whitelistKey || (emailLower ? await hashEmailKey(emailLower) : '');

      batch.delete(doc(db, 'students', student.id));
      batch.delete(doc(db, 'studentPrivate', student.id));
      opCount += 2;

      if (emailHash) {
        batch.delete(doc(db, 'rosterAccess', emailHash));
        opCount++;
      }
      if (student.claimedByUid) {
        batch.delete(doc(db, 'participants', student.claimedByUid));
        opCount++;
      }
      await flushIfNeeded(false);
    }

    for (const grp of groups) {
      const hasMember = grp.memberIds.some((id) => targetIds.has(id));
      const hasPending = grp.pendingRequests.some((id) => targetIds.has(id));
      const hasInvite = grp.sentInvites.some((id) => targetIds.has(id));
      if (!hasMember && !hasPending && !hasInvite) continue;

      if (hasMember) {
        const nextMemberIds = grp.memberIds.filter((id) => !targetIds.has(id));
        if (nextMemberIds.length === 0) {
          batch.delete(doc(db, 'groups', grp.id));
        } else {
          const nextLeaderId = targetIds.has(grp.leaderId) ? nextMemberIds[0] : grp.leaderId;
          const nextLeader = allStudents.find((s) => s.id === nextLeaderId);
          batch.update(doc(db, 'groups', grp.id), {
            memberIds: nextMemberIds,
            memberUids: grp.memberUids.filter((uid) => !targetUids.has(uid)),
            leaderId: nextLeaderId,
            leaderUid: targetIds.has(grp.leaderId)
              ? nextLeader?.claimedByUid ?? ''
              : grp.leaderUid,
            pendingRequests: grp.pendingRequests.filter((id) => !targetIds.has(id)),
            sentInvites: grp.sentInvites.filter((id) => !targetIds.has(id)),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        batch.update(doc(db, 'groups', grp.id), {
          pendingRequests: grp.pendingRequests.filter((id) => !targetIds.has(id)),
          sentInvites: grp.sentInvites.filter((id) => !targetIds.has(id)),
          updatedAt: serverTimestamp(),
        });
      }
      opCount++;
      await flushIfNeeded(false);
    }

    await flushIfNeeded(true);
    return targets.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'students');
  }
}

export async function adminDeleteGroupInFirestore(group: Group): Promise<void> {
  try {
    await deleteDoc(doc(db, 'groups', group.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `groups/${group.id}`);
  }
}

export async function adminSetGroupLeaderInFirestore(
  group: Group,
  nextLeader: Student
): Promise<void> {
  if (!group.memberIds.includes(nextLeader.id)) {
    throw new Error('القائد الجديد يجب أن يكون عضواً في نفس المجموعة.');
  }
  try {
    await updateDoc(doc(db, 'groups', group.id), {
      leaderId: nextLeader.id,
      leaderUid: nextLeader.claimedByUid ?? '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${group.id}`);
  }
}

export async function adminPinGroupInFirestore(
  section: SectionCode,
  selectedStudents: Student[],
  preferredLeaderId: string,
  groups: Group[],
  allStudents: Student[]
): Promise<string> {
  const plan = planPinGroup(selectedStudents, preferredLeaderId, section, groups, allStudents);
  const batch = writeBatch(db);

  for (const delId of plan.deletedGroupIds) {
    batch.delete(doc(db, 'groups', delId));
  }

  for (const upd of plan.groupUpdates) {
    batch.update(doc(db, 'groups', upd.id), {
      memberIds: upd.memberIds,
      memberUids: upd.memberUids,
      leaderId: upd.leaderId,
      leaderUid: upd.leaderUid,
      pendingRequests: upd.pendingRequests,
      sentInvites: upd.sentInvites,
      updatedAt: serverTimestamp(),
    });
  }

  const groupId = `grp_${plan.groupName.toLowerCase().replace('-', '_')}_${Date.now()}`;
  batch.set(doc(db, 'groups', groupId), {
    name: plan.groupName,
    section: plan.section,
    leaderId: plan.leaderId,
    leaderUid: plan.leaderUid,
    memberIds: plan.memberIds,
    memberUids: plan.memberUids,
    pendingRequests: [],
    sentInvites: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return plan.groupName;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `groups/${groupId}`);
  }
}

export async function adminResetGroupsInFirestore(
  targetSection: SectionCode | 'ALL',
  groups: Group[],
  reopenRegistration = true,
  sectionTasks: Partial<Record<SectionCode, ActiveTask>> = {}
): Promise<number> {
  const targetGroups =
    targetSection === 'ALL'
      ? groups
      : groups.filter((g) => g.section === targetSection);

  const targetCodes = targetSection === 'ALL' ? SECTION_CODES : [targetSection];

  let batch: WriteBatch = writeBatch(db);
  let opCount = 0;
  const flushIfNeeded = async (force = false) => {
    if (opCount === 0) return;
    if (force || opCount >= 320) {
      await batch.commit();
      batch = writeBatch(db);
      opCount = 0;
    }
  };

  try {
    for (const grp of targetGroups) {
      batch.delete(doc(db, 'groups', grp.id));
      opCount++;
      await flushIfNeeded(false);
    }

    if (reopenRegistration) {
      const now = Date.now();
      for (const code of targetCodes) {
        const current = sectionTasks[code] ?? createDefaultTaskForSection(code);
        const keepFutureDeadline =
          typeof current.deadlineAt === 'number' &&
          Number.isFinite(current.deadlineAt) &&
          current.deadlineAt > now
            ? Math.round(current.deadlineAt)
            : null;
        const payload = {
          stage: current.stage.trim().slice(0, 60),
          section: getSectionLabel(code),
          sectionCode: code,
          subject: current.subject.trim().slice(0, 80),
          type: current.type,
          isOpen: true,
          deadlineAt: keepFutureDeadline,
          updatedAt: serverTimestamp(),
        };
        batch.set(doc(db, 'settings', getActiveTaskDocId(code)), payload);
        opCount++;
        if (code === 'D') {
          batch.set(doc(db, 'settings', 'activeTask'), payload);
          opCount++;
        }
        await flushIfNeeded(false);
      }
    }

    await flushIfNeeded(true);
    return targetGroups.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'groups');
  }
}

