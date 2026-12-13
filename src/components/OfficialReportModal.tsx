import { useEffect } from 'react';
import { FileSpreadsheet, Printer, X } from 'lucide-react';
import type { PrintReportData } from '../utils/exportReport';
import { DepartmentPrintSheet } from './DepartmentPrintSheet';

interface OfficialReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  report: PrintReportData;
  onPrintPdf: () => void;
  onExportExcel: () => void;
}

export function OfficialReportModal({
  isOpen,
  onClose,
  report,
  onPrintPdf,
  onExportExcel,
}: OfficialReportModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-preview-title"
      className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-2 sm:p-6 print:hidden"
      onClick={onClose}
    >
      <div
        className="bg-obsidian-850 border border-white/10 w-full max-w-4xl rounded-[28px] shadow-2xl max-h-[92vh] flex flex-col overflow-hidden animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* شريط أدوات المعاينة */}
        <div className="px-5 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3 bg-obsidian-900/90">
          <div>
            <h2 id="report-preview-title" className="text-sm sm:text-base font-extrabold text-white">
              معاينة الكشف الرسمي للقسم
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              جاهز للطباعة أو الحفظ بصيغة PDF أو تنزيل ملف Excel
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onExportExcel}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>تنزيل Excel</span>
            </button>

            <button
              type="button"
              onClick={onPrintPdf}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة / حفظ PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق معاينة التقرير"
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* معاينة الورقة الرسمية البيضاء */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-6 bg-slate-900/60">
          <div className="max-w-3xl mx-auto shadow-xl rounded-2xl overflow-hidden">
            <DepartmentPrintSheet report={report} />
          </div>
        </div>
      </div>
    </div>
  );
}
