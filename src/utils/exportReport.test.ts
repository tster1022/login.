import test from 'node:test';
import assert from 'node:assert/strict';
import type { ActiveTask, Group, Student } from '../types';
import {
  buildGroupExportRows,
  buildPrintReportData,
  buildStudentRosterRows,
} from './exportReport';

const task: ActiveTask = {
  stage: 'المرحلة الثانية',
  section: 'شعبة D',
  sectionCode: 'D',
  subject: 'مقاومة المواد',
  type: 'مشروع بروجكت',
  isOpen: true,
};

const students: Student[] = [
  {
    id: 'st_01',
    name: 'أمير أحمد حمادة أحنيت',
    section: 'D',
    authType: 'university',
    verified: true,
    claimedByUid: 'u1',
    canParticipate: true,
    whitelistKey: 'k1',
    uniId: 'CE-2026-014',
    phone: '07712345678',
    email: 'ameer@st.tu.edu.iq',
  },
  {
    id: 'st_02',
    name: 'سيف الإسلام خضير عباس',
    section: 'D',
    authType: 'none',
    verified: false,
    claimedByUid: '',
    canParticipate: true,
    whitelistKey: 'k2',
    uniId: '',
    phone: '',
    email: 'saif@st.tu.edu.iq',
  },
  {
    id: 'st_03',
    name: 'إبراهيم محمد إبراهيم',
    section: 'D',
    authType: 'gmail',
    verified: true,
    claimedByUid: 'u3',
    canParticipate: true,
    whitelistKey: 'k3',
    uniId: 'CE-2026-003',
    phone: '07723456789',
    email: 'ibrahim@gmail.com',
  },
];

const groups: Group[] = [
  {
    id: 'grp_2',
    name: 'D-2',
    section: 'D',
    leaderId: 'st_03',
    leaderUid: 'u3',
    memberIds: ['st_03'],
    memberUids: ['u3'],
    pendingRequests: [],
    sentInvites: [],
  },
  {
    id: 'grp_1',
    name: 'D-1',
    section: 'D',
    leaderId: 'st_01',
    leaderUid: 'u1',
    memberIds: ['st_01'],
    memberUids: ['u1'],
    pendingRequests: [],
    sentInvites: [],
  },
];

test('buildGroupExportRows orders groups numerically and labels leaders properly', () => {
  const rows = buildGroupExportRows(students, groups);
  assert.equal(rows.length, 2);
  assert.equal(rows[0]['رمز المجموعة'], 'D-1');
  assert.equal(rows[0]['الصفة'], 'قائد المجموعة');
  assert.equal(rows[0]['الرقم الجامعي'], 'CE-2026-014');
  assert.equal(rows[1]['رمز المجموعة'], 'D-2');
});

test('buildStudentRosterRows marks assigned and unassigned students accurately', () => {
  const rows = buildStudentRosterRows(students, groups);
  assert.equal(rows.length, 3);
  assert.equal(rows[0]['المجموعة'], 'D-1');
  assert.equal(rows[0]['الدور'], 'قائد');
  assert.equal(rows[1]['المجموعة'], 'غير منضم');
  assert.equal(rows[1]['حالة التوثيق'], 'غير مرتبط');
  assert.equal(rows[2]['المجموعة'], 'D-2');
});

test('buildPrintReportData summarizes totals, sorted groups, and unassigned roster', () => {
  const report = buildPrintReportData(task, students, groups);
  assert.equal(report.totalStudents, 3);
  assert.equal(report.totalGroups, 2);
  assert.equal(report.assignedCount, 2);
  assert.equal(report.unassignedCount, 1);
  assert.equal(report.groups[0].name, 'D-1');
  assert.equal(report.unassignedStudents[0].id, 'st_02');
});
