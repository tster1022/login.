import type { SectionCode } from '../types';
import { normalizeSectionCode } from './groupLogic';

export interface CsvStudentEntry {
  name: string;
  email: string;
  emailLower: string;
  section: SectionCode;
  uniId: string;
  phone: string;
  canParticipate: boolean;
}

export interface CsvSkippedRow {
  rowNumber: number;
  raw: string;
  reason: string;
}

export interface CsvRosterParseResult {
  entries: CsvStudentEntry[];
  noEmailEntries: CsvStudentEntry[];
  skipped: CsvSkippedRow[];
  hasHeader: boolean;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmailAddress(email: string): boolean {
  const clean = normalizeEmail(email);
  return clean.length >= 3 && clean.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

export async function hashEmailKey(email: string): Promise<string> {
  const normalized = normalizeEmail(email);
  const bytes = new TextEncoder().encode(normalized);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function detectDelimiter(firstLine: string): ',' | ';' | '\t' {
  const counts: Record<',' | ';' | '\t', number> = {
    ',': (firstLine.match(/,/g) ?? []).length,
    ';': (firstLine.match(/;/g) ?? []).length,
    '\t': (firstLine.match(/\t/g) ?? []).length,
  };
  if (counts['\t'] > counts[','] && counts['\t'] >= counts[';']) return '\t';
  if (counts[';'] > counts[',']) return ';';
  return ',';
}

export function parseCsvMatrix(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '').trim();
  if (!text) return [];

  const firstNewLineIdx = text.search(/\r?\n/);
  const firstLine = firstNewLineIdx === -1 ? text : text.slice(0, firstNewLineIdx);
  const delimiter = detectDelimiter(firstLine);

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }

  return rows;
}

function normalizeHeader(cell: string): string {
  return cell
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  const normalizedCandidates = candidates.map(normalizeHeader);
  const exactIdx = headers.findIndex((h) => {
    const nh = normalizeHeader(h);
    return normalizedCandidates.includes(nh);
  });
  if (exactIdx >= 0) return exactIdx;

  return headers.findIndex((h) => {
    const nh = normalizeHeader(h);
    // Avoid matching 'تسلسل ملف الايميل' or 'دراسة ملف الايميل' when looking for email
    if (nh.includes('تسلسل') || nh.includes('دراسة') || nh.includes('ملف')) return false;
    return normalizedCandidates.some((cand) => nh.includes(cand));
  });
}

function looksLikeHeaderRow(row: string[]): boolean {
  const hasAnyEmailValue = row.some((cell) => isValidEmailAddress(cell));
  if (hasAnyEmailValue) return false;
  return row.some((cell) => {
    const nh = normalizeHeader(cell);
    return (
      nh.includes('email') ||
      nh.includes('mail') ||
      nh.includes('name') ||
      nh.includes('ايميل') ||
      nh.includes('إيميل') ||
      nh.includes('بريد') ||
      nh.includes('الاسم') ||
      nh.includes('شعبة') ||
      nh.includes('section')
    );
  });
}

export function parseRosterCsv(
  rawText: string,
  defaultSection: SectionCode
): CsvRosterParseResult {
  const matrix = parseCsvMatrix(rawText);
  if (matrix.length === 0) {
    return { entries: [], noEmailEntries: [], skipped: [], hasHeader: false };
  }

  const hasHeader = looksLikeHeaderRow(matrix[0]);
  const dataRows = hasHeader ? matrix.slice(1) : matrix;

  let emailIdx = -1;
  let nameIdx = -1;
  let sectionIdx = -1;
  let studyIdx = -1;
  let uniIdIdx = -1;
  let phoneIdx = -1;

  if (hasHeader) {
    const headers = matrix[0];
    emailIdx = findColumnIndex(headers, [
      'email',
      'e-mail',
      'universityemail',
      'uniemail',
      'البريد الإلكتروني',
      'البريد الالكتروني',
      'البريد الجامعي',
      'البريد',
      'الإيميل الجامعي',
      'الايميل الجامعي',
      'الإيميل',
      'الايميل',
      'ايميل',
    ]);
    nameIdx = findColumnIndex(headers, [
      'fullname',
      'studentname',
      'name',
      'الاسم الكامل',
      'اسم الطالب الكامل',
      'اسم الطالب',
      'الاسم الثلاثي',
      'الاسم الرباعي',
      'الاسم',
    ]);
    sectionIdx = findColumnIndex(headers, ['section', 'sec', 'الشعبة', 'شعبة']);
    studyIdx = findColumnIndex(headers, ['الدراسة', 'study']);
    uniIdIdx = findColumnIndex(headers, [
      'uniid',
      'universityid',
      'studentid',
      'code',
      'الرقم الجامعي',
      'رقم الطالب',
    ]);
    phoneIdx = findColumnIndex(headers, [
      'phone',
      'mobile',
      'tel',
      'رقم الهاتف',
      'الهاتف',
      'الموبايل',
      'رقم الموبايل',
    ]);
  }

  const dedupedByEmail = new Map<string, CsvStudentEntry>();
  const noEmailEntries: CsvStudentEntry[] = [];
  const skipped: CsvSkippedRow[] = [];

  dataRows.forEach((row, idx) => {
    const rowNumber = hasHeader ? idx + 2 : idx + 1;
    const rawLine = row.join(', ');

    let email = emailIdx >= 0 ? row[emailIdx] ?? '' : '';
    if (!email && !hasHeader) {
      email = row.find((cell) => isValidEmailAddress(cell)) ?? '';
    }

    let name = nameIdx >= 0 ? row[nameIdx] ?? '' : '';
    if (!name && !hasHeader) {
      name =
        row.find(
          (cell) =>
            cell.trim().length >= 2 &&
            !isValidEmailAddress(cell) &&
            !/^[ABCDM]$/i.test(cell.trim()) &&
            !/^شعبة\s*[ABCD]$/i.test(cell.trim()) &&
            !/^\d+$/.test(cell.trim())
        ) ?? '';
    }

    const cleanName = name.trim().slice(0, 80);
    if (cleanName.length < 2) {
      skipped.push({
        rowNumber,
        raw: rawLine,
        reason: 'اسم الطالب مفقود أو قصير جداً',
      });
      return;
    }

    const rawSection = sectionIdx >= 0 ? row[sectionIdx] : undefined;
    const rawStudy = studyIdx >= 0 ? row[studyIdx] : undefined;
    const section = normalizeSectionCode(
      rawSection || (rawStudy?.includes('مسائي') ? 'M' : undefined),
      defaultSection
    );
    const uniId = (uniIdIdx >= 0 ? row[uniIdIdx] ?? '' : '').trim().slice(0, 40);
    const phone = (phoneIdx >= 0 ? row[phoneIdx] ?? '' : '').trim().slice(0, 30);

    if (!isValidEmailAddress(email)) {
      noEmailEntries.push({
        name: cleanName,
        email: '',
        emailLower: '',
        section,
        uniId,
        phone,
        canParticipate: false,
      });
      return;
    }

    const emailLower = normalizeEmail(email);

    dedupedByEmail.set(emailLower, {
      name: cleanName,
      email: email.trim().slice(0, 160),
      emailLower,
      section,
      uniId,
      phone,
      canParticipate: true,
    });
  });

  return {
    entries: Array.from(dedupedByEmail.values()),
    noEmailEntries,
    skipped,
    hasHeader,
  };
}

export function buildSampleCsvContent(section: SectionCode): string {
  const secVal = section === 'M' ? 'مسائي' : section;
  const rows = [
    ['الاسم_الكامل', 'البريد_الجامعي', 'الشعبة', 'الرقم_الجامعي', 'رقم_الهاتف'],
    ['علي حسين علوان', 'ali.hussein@st.tu.edu.iq', secVal, 'CE-2026-101', '07700000001'],
    ['زهراء عادل كريم', 'zahraa.adil@st.tu.edu.iq', secVal, 'CE-2026-102', '07700000002'],
  ];
  return `\uFEFF${rows.map((r) => r.join(',')).join('\n')}`;
}
