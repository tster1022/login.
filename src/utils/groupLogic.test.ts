import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_GROUPS, MAX_MEMBERS_PER_GROUP } from '../data/seed';
import type { Group, Student } from '../types';
import {
  formatRemainingCountdown,
  fromDateTimeLocalInputValue,
  getNextAvailableGroupName,
  getRemainingTimeParts,
  getSectionLabel,
  getStudentByUid,
  getStudentGroup,
  getUnassignedStudents,
  inferAuthTypeFromEmail,
  isTaskEffectivelyOpen,
  isTaskExpired,
  normalizeArabicText,
  normalizeSectionCode,
  planAutoDistribution,
  planPinGroup,
  sortGroupsByNumber,
  toDateTimeLocalInputValue,
} from './groupLogic';
import { BUNDLED_OFFICIAL_ROSTER } from '../data/bundledRoster';
import { BUNDLED_PUBLIC_ROSTER } from '../data/bundledPublicRoster';

const sampleStudents: Student[] = [
  { id: 'st_01', name: 'أمير أحمد حمادة أحنيت', section: 'D', authType: 'university', verified: true, claimedByUid: 'u1', canParticipate: true, whitelistKey: 'k1', uniId: 'CE-01', phone: '0771', email: 'ameer@st.tu.edu.iq' },
  { id: 'st_02', name: 'سيف الإسلام خضير عباس', section: 'D', authType: 'none', verified: false, claimedByUid: '', canParticipate: true, whitelistKey: 'k2', uniId: '', phone: '', email: 'saif@st.tu.edu.iq' },
  { id: 'st_03', name: 'إبراهيم محمد إبراهيم', section: 'D', authType: 'university', verified: true, claimedByUid: 'u3', canParticipate: true, whitelistKey: 'k3', uniId: 'CE-03', phone: '0773', email: 'ibrahim@st.tu.edu.iq' },
  { id: 'st_04', name: 'براء محمود شريف', section: 'D', authType: 'gmail', verified: true, claimedByUid: 'u4', canParticipate: true, whitelistKey: 'k4', uniId: 'CE-04', phone: '0774', email: 'baraa@gmail.com' },
  { id: 'st_05', name: 'عبدالرحمان راكان جاسم', section: 'D', authType: 'gmail', verified: true, claimedByUid: 'u5', canParticipate: true, whitelistKey: 'k5', uniId: '', phone: '', email: 'abd@gmail.com' },
  { id: 'st_06', name: 'محمد روكان خلف', section: 'D', authType: 'none', verified: false, claimedByUid: '', canParticipate: true, whitelistKey: 'k6', uniId: '', phone: '', email: 'moh@st.tu.edu.iq' },
  { id: 'st_07', name: 'طالب موقوف', section: 'D', authType: 'none', verified: false, claimedByUid: '', canParticipate: false, whitelistKey: '', uniId: '', phone: '', email: '' },
];

const sampleGroups: Group[] = [
  { id: 'grp_2', name: 'D-2', section: 'D', leaderId: 'st_04', leaderUid: 'u4', memberIds: ['st_04'], memberUids: ['u4'], pendingRequests: [], sentInvites: [] },
  { id: 'grp_1', name: 'D-1', section: 'D', leaderId: 'st_03', leaderUid: 'u3', memberIds: ['st_03'], memberUids: ['u3'], pendingRequests: [], sentInvites: [] },
];

test('sortGroupsByNumber orders D-1 before D-2 before D-10', () => {
  const sorted = sortGroupsByNumber([
    { ...sampleGroups[0], name: 'D-10' },
    { ...sampleGroups[1], name: 'D-2' },
    { ...sampleGroups[1], name: 'D-1' },
  ]);
  assert.deepEqual(sorted.map((g) => g.name), ['D-1', 'D-2', 'D-10']);
});

test('getNextAvailableGroupName assigns sequential names per section A..D and M', () => {
  assert.equal(getNextAvailableGroupName(sampleGroups, 'D'), 'D-3');
  assert.equal(getNextAvailableGroupName(sampleGroups, 'A'), 'A-1');
  assert.equal(getNextAvailableGroupName(sampleGroups, 'M'), 'M-1');
});

test('normalizeSectionCode resolves A, B, C, D, and مسائي', () => {
  assert.equal(normalizeSectionCode('شعبة A'), 'A');
  assert.equal(normalizeSectionCode('b'), 'B');
  assert.equal(normalizeSectionCode('Section C'), 'C');
  assert.equal(normalizeSectionCode('مسائي'), 'M');
  assert.equal(getSectionLabel('M'), 'الشعبة المسائية');
  assert.equal(normalizeSectionCode('unknown', 'D'), 'D');
});

test('getStudentByUid and getStudentGroup resolve active student and membership', () => {
  const st = getStudentByUid(sampleStudents, 'u3');
  assert.equal(st?.id, 'st_03');
  assert.equal(getStudentGroup(sampleGroups, st?.id)?.name, 'D-1');
});

test('inferAuthTypeFromEmail distinguishes university vs gmail addresses', () => {
  assert.equal(inferAuthTypeFromEmail('student@st.tu.edu.iq'), 'university');
  assert.equal(inferAuthTypeFromEmail('user@gmail.com'), 'gmail');
});

test('planAutoDistribution fills existing groups first and ignores non-participating students', () => {
  const plan = planAutoDistribution(sampleStudents, sampleGroups, 'D', () => 0.3);
  assert.equal(plan.assignedCount, 4);
  assert.equal(plan.updatedExistingGroups.length, 2);
  for (const grp of plan.updatedExistingGroups) {
    assert.ok(grp.memberIds.length <= MAX_MEMBERS_PER_GROUP);
  }
  assert.ok(plan.updatedExistingGroups.length + plan.newGroups.length <= MAX_GROUPS);
  assert.equal(getUnassignedStudents(sampleStudents, sampleGroups).length, 4);
});

test('normalizeArabicText normalizes alef, teh marbuta, alef maksura, diacritics, and whitespace', () => {
  assert.equal(normalizeArabicText('  إِبْرَاهِيم  أحمد  حمادة  '), 'ابراهيم احمد حماده');
  assert.equal(normalizeArabicText('مصطفى على'), 'مصطفي علي');
});

test('bundled official and public rosters contain 372 students with no passwords and no public emails', () => {
  assert.equal(BUNDLED_OFFICIAL_ROSTER.length, 372);
  assert.equal(BUNDLED_PUBLIC_ROSTER.length, 372);
  for (const row of BUNDLED_OFFICIAL_ROSTER) {
    assert.equal('password' in row, false);
    assert.equal('كلمة_المرور' in row, false);
  }
  for (const row of BUNDLED_PUBLIC_ROSTER) {
    assert.equal('email' in row, false);
    assert.equal('emailLower' in row, false);
    assert.equal('password' in row, false);
  }
});

test('planPinGroup pins 1-4 students, cleans up old groups, and enforces max 4 members', () => {
  const plan = planPinGroup(
    [sampleStudents[0], sampleStudents[1], sampleStudents[2]],
    sampleStudents[1].id,
    'D',
    sampleGroups,
    sampleStudents
  );
  assert.equal(plan.groupName, 'D-3');
  assert.equal(plan.leaderId, 'st_02');
  assert.deepEqual(plan.memberIds, ['st_01', 'st_02', 'st_03']);
  assert.deepEqual(plan.deletedGroupIds, ['grp_1']);

  assert.throws(() =>
    planPinGroup(sampleStudents.slice(0, 5), 'st_01', 'D', sampleGroups, sampleStudents)
  );
});

test('deadline expiration helpers lock registration automatically after deadlineAt', () => {
  const now = 1_700_000_000_000;
  assert.equal(isTaskEffectivelyOpen({ isOpen: true, deadlineAt: null }, now), true);
  assert.equal(isTaskEffectivelyOpen({ isOpen: false, deadlineAt: now + 60_000 }, now), false);
  assert.equal(isTaskEffectivelyOpen({ isOpen: true, deadlineAt: now + 65_000 }, now), true);
  assert.equal(isTaskExpired({ deadlineAt: now + 65_000 }, now), false);

  // At exact deadline or after -> permanently expired
  assert.equal(isTaskExpired({ deadlineAt: now }, now), true);
  assert.equal(isTaskEffectivelyOpen({ isOpen: true, deadlineAt: now }, now), false);
  assert.equal(isTaskEffectivelyOpen({ isOpen: true, deadlineAt: now - 1000 }, now), false);

  const parts = getRemainingTimeParts(now + 90_061_000, now);
  assert.deepEqual(parts, { expired: false, days: 1, hours: 1, minutes: 1, seconds: 1 });
  assert.equal(formatRemainingCountdown(now - 500, now), 'انتهى الموعد نهائياً');

  const inputVal = toDateTimeLocalInputValue(now);
  assert.equal(typeof inputVal, 'string');
  assert.ok(inputVal.includes('T'));
  assert.equal(fromDateTimeLocalInputValue(''), null);
});

