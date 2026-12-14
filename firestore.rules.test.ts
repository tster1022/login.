import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesText = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');

test('security rules enforce global deny-all fallback and rules_version 2', () => {
  assert.match(rulesText, /rules_version = '2';/);
  assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
});

test('security rules enforce three-tier RBAC (admin vs rep vs student/viewer) and isolate PII', () => {
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /function isRep\(\)/);
  assert.match(rulesText, /function isAdminOrRep\(\)/);
  assert.match(rulesText, /match \/staffAccess\/\{emailHash\}/);
  assert.match(rulesText, /match \/studentPrivate\/\{studentId\}/);
  assert.match(rulesText, /match \/rosterAccess\/\{emailHash\}/);
  assert.match(rulesText, /allow list: if isAdminOrRep\(\)/);
});

test('security rules enforce whitelist participation across sections A, B, C, D, M', () => {
  assert.match(rulesText, /isWhitelistedParticipant\(\)/);
  assert.match(rulesText, /participantSection\(\)/);
  assert.match(rulesText, /sec in \['A', 'B', 'C', 'D', 'M'\]/);
  assert.match(rulesText, /\^\[ABCDM\]-/);
  assert.match(rulesText, /isValidStaffAccess\(incoming\(\)\)/);
  assert.match(rulesText, /isValidRosterAccess\(incoming\(\)\)/);
  assert.match(rulesText, /isValidParticipantMarker\(incoming\(\)\)/);
  assert.match(rulesText, /isValidActiveTask\(incoming\(\)\)/);
  assert.match(rulesText, /isValidStudentProfile\(incoming\(\)\)/);
  assert.match(rulesText, /isValidStudentPrivate\(incoming\(\)\)/);
  assert.match(rulesText, /isValidGroup\(incoming\(\)\)/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly/);
  assert.match(rulesText, /in existing\(\)\.sentInvites/);
  assert.match(rulesText, /isTaskDocOpen\(/);
  assert.match(rulesText, /request\.time\.toMillis\(\) < taskData\.deadlineAt/);
});
