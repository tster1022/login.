import { MAX_GROUPS, MAX_MEMBERS_PER_GROUP } from '../data/seed';
import type { AuthType, Group, SectionCode, Student } from '../types';

export function normalizeSectionCode(
  raw?: string | null,
  fallback: SectionCode = 'D'
): SectionCode {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (
    trimmed.includes('مسائي') ||
    trimmed.toUpperCase() === 'M' ||
    trimmed.toUpperCase() === 'EVENING'
  ) {
    return 'M';
  }
  const upper = trimmed.toUpperCase();
  if (upper === 'A' || upper === 'B' || upper === 'C' || upper === 'D' || upper === 'M') {
    return upper;
  }
  const match = upper.match(/\b([ABCDM])\b/);
  if (
    match &&
    (match[1] === 'A' ||
      match[1] === 'B' ||
      match[1] === 'C' ||
      match[1] === 'D' ||
      match[1] === 'M')
  ) {
    return match[1];
  }
  if (upper.endsWith('A')) return 'A';
  if (upper.endsWith('B')) return 'B';
  if (upper.endsWith('C')) return 'C';
  if (upper.endsWith('D')) return 'D';
  return fallback;
}

export function getSectionLabel(code: SectionCode): string {
  return code === 'M' ? 'الشعبة المسائية' : `شعبة ${code}`;
}

export function normalizeArabicText(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');
}

export function getStudentById(students: Student[], id: string | null | undefined): Student | undefined {
  if (!id) return undefined;
  return students.find((s) => s.id === id);
}

export function getStudentByUid(students: Student[], uid: string | null | undefined): Student | undefined {
  if (!uid) return undefined;
  return students.find((s) => s.claimedByUid === uid);
}

export function getStudentInitial(name?: string): string {
  if (!name || !name.trim()) return '؟';
  return name.trim().charAt(0);
}

export function getStudentGroup(groups: Group[], studentId: string | null | undefined): Group | undefined {
  if (!studentId) return undefined;
  return groups.find((g) => g.memberIds.includes(studentId));
}

export function getStudentPendingGroup(groups: Group[], studentId: string | null | undefined): Group | undefined {
  if (!studentId) return undefined;
  return groups.find((g) => g.pendingRequests.includes(studentId));
}

export function getStudentInvites(groups: Group[], studentId: string | null | undefined): Group[] {
  if (!studentId) return [];
  return groups.filter((g) => g.sentInvites.includes(studentId));
}

export function getUnassignedStudents(students: Student[], groups: Group[]): Student[] {
  const assignedIds = new Set<string>();
  groups.forEach((g) => g.memberIds.forEach((id) => assignedIds.add(id)));
  return students.filter((s) => s.canParticipate !== false && !assignedIds.has(s.id));
}

export function sortGroupsByNumber(groups: Group[]): Group[] {
  return [...groups].sort((a, b) => {
    const secCmp = a.section.localeCompare(b.section);
    if (secCmp !== 0) return secCmp;
    const numA = parseInt(a.name.replace(/\D+/g, ''), 10) || 0;
    const numB = parseInt(b.name.replace(/\D+/g, ''), 10) || 0;
    return numA - numB || a.name.localeCompare(b.name);
  });
}

export function getNextAvailableGroupName(
  groups: Group[],
  section: SectionCode = 'D'
): string | null {
  const sectionGroups = groups.filter((g) => g.section === section);
  const existingNames = new Set(sectionGroups.map((g) => g.name));
  for (let i = 1; i <= MAX_GROUPS; i++) {
    const candidate = `${section}-${i}`;
    if (!existingNames.has(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function inferAuthTypeFromEmail(email?: string | null): AuthType {
  if (!email) return 'gmail';
  const lower = email.trim().toLowerCase();
  if (lower.endsWith('.edu') || lower.includes('.edu.')) {
    return 'university';
  }
  return 'gmail';
}

export interface AutoDistributionPlan {
  updatedExistingGroups: Array<{
    id: string;
    memberIds: string[];
    memberUids: string[];
  }>;
  newGroups: Array<{
    id: string;
    name: string;
    section: SectionCode;
    leaderId: string;
    leaderUid: string;
    memberIds: string[];
    memberUids: string[];
  }>;
  assignedCount: number;
}

export function planAutoDistribution(
  students: Student[],
  groups: Group[],
  section: SectionCode = 'D',
  rng: () => number = Math.random
): AutoDistributionPlan {
  const sectionStudents = students.filter((s) => s.section === section);
  const sectionGroups = groups.filter((g) => g.section === section);
  const unassigned = [...getUnassignedStudents(sectionStudents, sectionGroups)];

  for (let i = unassigned.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [unassigned[i], unassigned[j]] = [unassigned[j], unassigned[i]];
  }

  let assignedCount = 0;
  const workingGroups = sortGroupsByNumber(sectionGroups).map((g) => ({
    id: g.id,
    name: g.name,
    section: g.section,
    memberIds: [...g.memberIds],
    memberUids: [...g.memberUids],
  }));

  const updatedExistingGroups: AutoDistributionPlan['updatedExistingGroups'] = [];

  for (const grp of workingGroups) {
    let changed = false;
    while (grp.memberIds.length < MAX_MEMBERS_PER_GROUP && unassigned.length > 0) {
      const next = unassigned.shift();
      if (next) {
        grp.memberIds.push(next.id);
        if (next.claimedByUid && !grp.memberUids.includes(next.claimedByUid)) {
          grp.memberUids.push(next.claimedByUid);
        }
        assignedCount++;
        changed = true;
      }
    }
    if (changed) {
      updatedExistingGroups.push({
        id: grp.id,
        memberIds: grp.memberIds,
        memberUids: grp.memberUids,
      });
    }
  }

  const newGroups: AutoDistributionPlan['newGroups'] = [];
  const virtualGroups: Group[] = workingGroups.map((g) => ({
    id: g.id,
    name: g.name,
    section: g.section,
    leaderId: '',
    leaderUid: '',
    memberIds: g.memberIds,
    memberUids: g.memberUids,
    pendingRequests: [],
    sentInvites: [],
  }));

  while (unassigned.length > 0) {
    const nextName = getNextAvailableGroupName(virtualGroups, section);
    if (!nextName) break;

    const chunk = unassigned.splice(0, MAX_MEMBERS_PER_GROUP);
    const groupId = `grp_${nextName.toLowerCase().replace('-', '_')}_${Date.now()}_${newGroups.length}`;
    const memberIds = chunk.map((s) => s.id);
    const memberUids = chunk.map((s) => s.claimedByUid).filter(Boolean);
    const newGrp = {
      id: groupId,
      name: nextName,
      section,
      leaderId: chunk[0].id,
      leaderUid: chunk[0].claimedByUid || '',
      memberIds,
      memberUids,
    };
    newGroups.push(newGrp);
    virtualGroups.push({
      ...newGrp,
      pendingRequests: [],
      sentInvites: [],
    });
    assignedCount += chunk.length;
  }

  return { updatedExistingGroups, newGroups, assignedCount };
}

export interface PinGroupPlan {
  groupName: string;
  section: SectionCode;
  leaderId: string;
  leaderUid: string;
  memberIds: string[];
  memberUids: string[];
  groupUpdates: Array<{
    id: string;
    memberIds: string[];
    memberUids: string[];
    leaderId: string;
    leaderUid: string;
    pendingRequests: string[];
    sentInvites: string[];
  }>;
  deletedGroupIds: string[];
}

export function planPinGroup(
  selectedStudents: Student[],
  preferredLeaderId: string,
  section: SectionCode,
  existingGroups: Group[],
  allStudents: Student[]
): PinGroupPlan {
  const uniqueMembers: Student[] = [];
  const seenIds = new Set<string>();
  for (const s of selectedStudents) {
    if (s.section !== section) continue;
    if (!seenIds.has(s.id)) {
      seenIds.add(s.id);
      uniqueMembers.push(s);
    }
  }

  if (uniqueMembers.length === 0) {
    throw new Error('يرجى اختيار طالب واحد على الأقل من نفس الشعبة لتثبيت المجموعة.');
  }
  if (uniqueMembers.length > MAX_MEMBERS_PER_GROUP) {
    throw new Error(`الحد الأقصى لأعضاء المجموعة الواحدة هو ${MAX_MEMBERS_PER_GROUP} طلاب.`);
  }

  const groupName = getNextAvailableGroupName(existingGroups, section);
  if (!groupName) {
    throw new Error(`تم الوصول للحد الأقصى (${MAX_GROUPS} مجموعات) في ${getSectionLabel(section)}.`);
  }

  const leader =
    uniqueMembers.find((s) => s.id === preferredLeaderId) ?? uniqueMembers[0];
  const memberIds = uniqueMembers.map((s) => s.id);
  const memberUids = Array.from(
    new Set(uniqueMembers.map((s) => s.claimedByUid).filter(Boolean))
  );
  const selectedIdSet = new Set(memberIds);
  const selectedUidSet = new Set(memberUids);

  const groupUpdates: PinGroupPlan['groupUpdates'] = [];
  const deletedGroupIds: string[] = [];

  for (const grp of existingGroups) {
    if (grp.section !== section) continue;
    const hasMember = grp.memberIds.some((id) => selectedIdSet.has(id));
    const hasPending = grp.pendingRequests.some((id) => selectedIdSet.has(id));
    const hasInvite = grp.sentInvites.some((id) => selectedIdSet.has(id));
    if (!hasMember && !hasPending && !hasInvite) continue;

    if (hasMember) {
      const nextMemberIds = grp.memberIds.filter((id) => !selectedIdSet.has(id));
      if (nextMemberIds.length === 0) {
        deletedGroupIds.push(grp.id);
      } else {
        const nextLeaderId = selectedIdSet.has(grp.leaderId)
          ? nextMemberIds[0]
          : grp.leaderId;
        const nextLeader = allStudents.find((s) => s.id === nextLeaderId);
        groupUpdates.push({
          id: grp.id,
          memberIds: nextMemberIds,
          memberUids: grp.memberUids.filter((uid) => !selectedUidSet.has(uid)),
          leaderId: nextLeaderId,
          leaderUid: selectedIdSet.has(grp.leaderId)
            ? nextLeader?.claimedByUid ?? ''
            : grp.leaderUid,
          pendingRequests: grp.pendingRequests.filter((id) => !selectedIdSet.has(id)),
          sentInvites: grp.sentInvites.filter((id) => !selectedIdSet.has(id)),
        });
      }
    } else {
      groupUpdates.push({
        id: grp.id,
        memberIds: grp.memberIds,
        memberUids: grp.memberUids,
        leaderId: grp.leaderId,
        leaderUid: grp.leaderUid,
        pendingRequests: grp.pendingRequests.filter((id) => !selectedIdSet.has(id)),
        sentInvites: grp.sentInvites.filter((id) => !selectedIdSet.has(id)),
      });
    }
  }

  return {
    groupName,
    section,
    leaderId: leader.id,
    leaderUid: leader.claimedByUid ?? '',
    memberIds,
    memberUids,
    groupUpdates,
    deletedGroupIds,
  };
}

