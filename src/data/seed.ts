import type { ActiveTask, SectionCode } from '../types';

export const MAX_GROUPS = 30;
export const MAX_MEMBERS_PER_GROUP = 4;

export function createDefaultTaskForSection(sectionCode: SectionCode): ActiveTask {
  return {
    stage: 'المرحلة الثانية',
    section: sectionCode === 'M' ? 'الشعبة المسائية' : `شعبة ${sectionCode}`,
    sectionCode,
    subject: 'مقاومة المواد',
    type: 'مشروع بروجكت',
    isOpen: true,
    deadlineAt: null,
  };
}

export const DEFAULT_ACTIVE_TASK: ActiveTask = createDefaultTaskForSection('D');

export interface RosterEntry {
  id: string;
  name: string;
}

export const SECTION_D_ROSTER: RosterEntry[] = [
  { id: 'st_01', name: 'أمير أحمد حمادة أحنيت' },
  { id: 'st_02', name: 'سيف الإسلام خضير عباس' },
  { id: 'st_03', name: 'إبراهيم محمد إبراهيم' },
  { id: 'st_04', name: 'براء محمود شريف' },
  { id: 'st_05', name: 'عبدالرحمان راكان جاسم' },
  { id: 'st_06', name: 'محمد روكان خلف' },
  { id: 'st_07', name: 'عبدالعزيز نومان سعود' },
  { id: 'st_08', name: 'مصطفى كامل حسن' },
  { id: 'st_09', name: 'علي حسين علوان' },
  { id: 'st_10', name: 'عمر فاروق عبدالجبار' },
  { id: 'st_11', name: 'ياسر عمار طارق' },
  { id: 'st_12', name: 'نور الهدى صباح مهدي' },
  { id: 'st_13', name: 'زهراء عادل كريم' },
  { id: 'st_14', name: 'مريم سعدون فاضل' },
  { id: 'st_15', name: 'حيدر باسم محمد' },
  { id: 'st_16', name: 'أحمد صلاح الدين نوري' },
];
