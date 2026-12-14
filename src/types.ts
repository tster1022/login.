export type SectionCode = 'A' | 'B' | 'C' | 'D' | 'M';

export const SECTION_CODES: SectionCode[] = ['A', 'B', 'C', 'D', 'M'];

export type StaffRole = 'admin' | 'rep';

export type AuthType = 'university' | 'gmail' | 'none';

export type WorkType = 'مشروع بروجكت' | 'تقرير' | 'سمنار';

export interface Student {
  id: string;
  name: string;
  section: SectionCode;
  authType: AuthType;
  verified: boolean;
  claimedByUid: string;
  canParticipate: boolean;
  whitelistKey: string;
  uniId: string;
  phone: string;
  email: string;
}

export interface Group {
  id: string;
  name: string;
  section: SectionCode;
  leaderId: string;
  leaderUid: string;
  memberIds: string[];
  memberUids: string[];
  pendingRequests: string[];
  sentInvites: string[];
}

export interface ActiveTask {
  stage: string;
  section: string;
  sectionCode: SectionCode;
  subject: string;
  type: WorkType;
  isOpen: boolean;
  deadlineAt?: number | null;
}

export interface RosterAccess {
  id: string;
  studentId: string;
  section: SectionCode;
  name: string;
  uniId: string;
  emailLower: string;
  allowed: boolean;
  claimedByUid: string;
}

export interface StaffAccess {
  id: string;
  emailLower: string;
  role: StaffRole;
  section: SectionCode | 'ALL';
}

export interface StaffRoleRecord {
  uid: string;
  email: string;
  role: StaffRole;
  section: SectionCode | 'ALL';
  staffKey: string;
}

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: string;
  message: string;
  type: ToastType;
}
