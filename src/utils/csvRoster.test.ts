import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSampleCsvContent,
  hashEmailKey,
  parseRosterCsv,
} from './csvRoster';

test('parseRosterCsv parses university CSV format with A/B/C/D/مسائي, apostrophes, and blank emails', () => {
  const csv = [
    'التسلسل_العام,تسلسل_الشعبة,الجامعة,الكلية,القسم,المرحلة,الدراسة,الشعبة,الاسم_الكامل,الملاحظات,البريد_الجامعي,كلمة_المرور,دراسة_ملف_الايميل,تسلسل_ملف_الايميل,حالة_الاستضافة_PDF,حالة_الربط',
    "8,8,جامعة تكريت,كلية الهندسة,قسم الهندسة المدنية,المرحلة الثانية,صباحي,A,اسامه وعد مساهر حمد,,Osama.Wa'ad.Musahir@st.tu.edu.iq,81259235,صباحي,39,,تم الربط",
    '7,7,جامعة تكريت,كلية الهندسة,قسم الهندسة المدنية,المرحلة الثانية,صباحي,A,أزهر عمار خلف,,,,,,,غير موجود في ملف PDF',
    '319,1,جامعة تكريت,كلية الهندسة,قسم الهندسة المدنية,المرحلة الثانية,مسائي,مسائي,احمد بدو حمد حسين,,Ahmad.Baddou.Hamad@st.tu.edu.iq,80610069,صباحي,4,,تم الربط',
  ].join('\n');

  const res = parseRosterCsv(csv, 'D');
  assert.equal(res.hasHeader, true);
  assert.equal(res.entries.length, 2);
  assert.equal(res.noEmailEntries.length, 1);
  assert.equal(res.entries[0].emailLower, "osama.wa'ad.musahir@st.tu.edu.iq");
  assert.equal(res.entries[0].section, 'A');
  assert.equal(res.entries[0].canParticipate, true);
  assert.equal(res.entries[1].section, 'M');
  assert.equal(res.noEmailEntries[0].name, 'أزهر عمار خلف');
  assert.equal(res.noEmailEntries[0].canParticipate, false);
});

test('parseRosterCsv supports semicolon-delimited UTF-8 BOM CSV without headers', () => {
  const csv = `\uFEFFسيف الإسلام خضير;saif@tu.edu.iq\nخطأ بدون ايميل;not-an-email`;
  const res = parseRosterCsv(csv, 'C');
  assert.equal(res.hasHeader, false);
  assert.equal(res.entries.length, 1);
  assert.equal(res.entries[0].section, 'C');
  assert.equal(res.entries[0].name, 'سيف الإسلام خضير');
  assert.equal(res.noEmailEntries.length, 1);
});

test('hashEmailKey produces deterministic 64-char hex IDs regardless of case or whitespace', async () => {
  const h1 = await hashEmailKey('  Amer@UOKufa.EDU.IQ ');
  const h2 = await hashEmailKey('amer@uokufa.edu.iq');
  assert.equal(h1, h2);
  assert.match(h1, /^[a-f0-9]{64}$/);
});

test('buildSampleCsvContent generates parseable CSV for the selected section', () => {
  const csv = buildSampleCsvContent('M');
  const parsed = parseRosterCsv(csv, 'D');
  assert.equal(parsed.entries.length, 2);
  assert.equal(parsed.entries[0].section, 'M');
});
