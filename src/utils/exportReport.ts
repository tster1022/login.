import * as XLSX from 'xlsx';
import { MAX_MEMBERS_PER_GROUP } from '../data/seed';
import type { ActiveTask, Group, Student } from '../types';
import {
  getStudentById,
  getStudentGroup,
  getUnassignedStudents,
  sortGroupsByNumber,
} from './groupLogic';

export interface GroupExportRow {
  'رمز المجموعة': string;
  'التسلسل': number;
  'اسم الطالب الكامل': string;
  'الصفة': string;
  'الرقم الجامعي': string;
  'رقم الهاتف': string;
  'البريد الإلكتروني': string;
  'عدد الأعضاء': string;
}

export interface StudentRosterExportRow {
  'ت': number;
  'اسم الطالب الكامل': string;
  'المجموعة': string;
  'الدور': string;
  'الرقم الجامعي': string;
  'رقم الهاتف': string;
  'البريد الإلكتروني': string;
  'حالة التوثيق': string;
}

export interface PrintGroupMember {
  id: string;
  index: number;
  name: string;
  isLeader: boolean;
  uniId: string;
  phone: string;
  email: string;
}

export interface PrintGroupSection {
  id: string;
  name: string;
  capacityLabel: string;
  members: PrintGroupMember[];
}

export interface PrintReportData {
  stage: string;
  section: string;
  subject: string;
  workType: string;
  isOpen: boolean;
  generatedDate: string;
  totalStudents: number;
  totalGroups: number;
  assignedCount: number;
  unassignedCount: number;
  groups: PrintGroupSection[];
  unassignedStudents: Student[];
}

export function formatAuthLabel(student: Student): string {
  if (!student.verified) return 'غير مرتبط';
  return student.authType === 'university' ? 'موثق (إيميل جامعي)' : 'موثق (Gmail)';
}

export function buildGroupExportRows(students: Student[], groups: Group[]): GroupExportRow[] {
  const sortedGroups = sortGroupsByNumber(groups);
  const rows: GroupExportRow[] = [];

  for (const grp of sortedGroups) {
    grp.memberIds.forEach((memberId, index) => {
      const student = getStudentById(students, memberId);
      const isLeader = memberId === grp.leaderId;
      rows.push({
        'رمز المجموعة': grp.name,
        'التسلسل': index + 1,
        'اسم الطالب الكامل': student?.name ?? memberId,
        'الصفة': isLeader ? 'قائد المجموعة' : 'عضو',
        'الرقم الجامعي': student?.uniId || '—',
        'رقم الهاتف': student?.phone || '—',
        'البريد الإلكتروني': student?.email || '—',
        'عدد الأعضاء': `${grp.memberIds.length} / ${MAX_MEMBERS_PER_GROUP}`,
      });
    });
  }

  return rows;
}

export function buildStudentRosterRows(
  students: Student[],
  groups: Group[]
): StudentRosterExportRow[] {
  return students.map((st, idx) => {
    const grp = getStudentGroup(groups, st.id);
    const isLeader = grp ? grp.leaderId === st.id : false;
    return {
      'ت': idx + 1,
      'اسم الطالب الكامل': st.name,
      'المجموعة': grp ? grp.name : 'غير منضم',
      'الدور': grp ? (isLeader ? 'قائد' : 'عضو') : '—',
      'الرقم الجامعي': st.uniId || '—',
      'رقم الهاتف': st.phone || '—',
      'البريد الإلكتروني': st.email || '—',
      'حالة التوثيق': formatAuthLabel(st),
    };
  });
}

export function buildPrintReportData(
  activeTask: ActiveTask,
  students: Student[],
  groups: Group[]
): PrintReportData {
  const sortedGroups = sortGroupsByNumber(groups);
  const unassignedStudents = getUnassignedStudents(students, groups);

  const printGroups: PrintGroupSection[] = sortedGroups.map((grp) => ({
    id: grp.id,
    name: grp.name,
    capacityLabel: `${grp.memberIds.length} / ${MAX_MEMBERS_PER_GROUP}`,
    members: grp.memberIds.map((memberId, idx) => {
      const st = getStudentById(students, memberId);
      return {
        id: memberId,
        index: idx + 1,
        name: st?.name ?? memberId,
        isLeader: memberId === grp.leaderId,
        uniId: st?.uniId || '—',
        phone: st?.phone || '—',
        email: st?.email || '—',
      };
    }),
  }));

  const assignedCount = students.length - unassignedStudents.length;

  return {
    stage: activeTask.stage,
    section: activeTask.section,
    subject: activeTask.subject,
    workType: activeTask.type,
    isOpen: activeTask.isOpen,
    generatedDate: new Intl.DateTimeFormat('ar-IQ', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date()),
    totalStudents: students.length,
    totalGroups: sortedGroups.length,
    assignedCount,
    unassignedCount: unassignedStudents.length,
    groups: printGroups,
    unassignedStudents,
  };
}

export function exportGroupsToExcel(
  activeTask: ActiveTask,
  students: Student[],
  groups: Group[]
): string {
  const groupRows = buildGroupExportRows(students, groups);
  const rosterRows = buildStudentRosterRows(students, groups);

  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };

  const wsGroups = XLSX.utils.json_to_sheet(
    groupRows.length > 0
      ? groupRows
      : [
          {
            'رمز المجموعة': '—',
            'التسلسل': 0,
            'اسم الطالب الكامل': 'لا توجد مجموعات مسجلة حالياً',
            'الصفة': '—',
            'الرقم الجامعي': '—',
            'رقم الهاتف': '—',
            'البريد الإلكتروني': '—',
            'عدد الأعضاء': '0 / 4',
          },
        ]
  );
  wsGroups['!cols'] = [
    { wch: 14 },
    { wch: 10 },
    { wch: 28 },
    { wch: 15 },
    { wch: 16 },
    { wch: 16 },
    { wch: 26 },
    { wch: 14 },
  ];

  const wsRoster = XLSX.utils.json_to_sheet(rosterRows);
  wsRoster['!cols'] = [
    { wch: 6 },
    { wch: 28 },
    { wch: 14 },
    { wch: 10 },
    { wch: 16 },
    { wch: 16 },
    { wch: 26 },
    { wch: 22 },
  ];

  XLSX.utils.book_append_sheet(wb, wsGroups, 'قائمة المجموعات');
  XLSX.utils.book_append_sheet(wb, wsRoster, 'سجل الطلاب');

  const safeSection = activeTask.section.replace(/[^\p{L}\p{N}_-]+/gu, '_');
  const safeSubject = activeTask.subject.replace(/[^\p{L}\p{N}_-]+/gu, '_');
  const fileName = `مجموعات_${safeSection}_${safeSubject}.xlsx`;

  XLSX.writeFile(wb, fileName);
  return fileName;
}
