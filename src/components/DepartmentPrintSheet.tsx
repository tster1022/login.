import type { PrintReportData } from '../utils/exportReport';

interface DepartmentPrintSheetProps {
  report: PrintReportData;
}

export function DepartmentPrintSheet({ report }: DepartmentPrintSheetProps) {
  return (
    <article
      dir="rtl"
      className="bg-white text-slate-900 p-6 sm:p-8 rounded-2xl print:p-0 print:rounded-none font-sans"
    >
      {/* الترويسة الرسمية للقسم */}
      <header className="border-b-2 border-slate-900 pb-4 mb-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-slate-600">قسم الهندسة المدنية</p>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-950 mt-0.5">
            كشف المجموعات الطلابية الرسمي · {report.section}
          </h2>
          <p className="text-xs font-semibold text-slate-700 mt-1">
            {report.stage} · المادة: {report.subject} ({report.workType})
          </p>
        </div>

        <div className="text-xs text-slate-700 sm:text-left space-y-0.5 tabular-nums">
          <p className="font-bold">تاريخ التقرير: {report.generatedDate}</p>
          <p>
            عدد المجموعات: <span className="font-extrabold">{report.totalGroups}</span> · إجمالي
            الطلاب: <span className="font-extrabold">{report.totalStudents}</span>
          </p>
        </div>
      </header>

      {/* جدول المجموعات المسجلة */}
      <section className="mb-6">
        <h3 className="text-sm font-extrabold text-slate-950 mb-2.5">
          أولاً: قوائم المجموعات المعتمدة ({report.groups.length})
        </h3>

        {report.groups.length === 0 ? (
          <p className="text-xs text-slate-600 py-4 border border-slate-300 rounded-lg text-center">
            لا توجد مجموعات مسجلة حتى الآن.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs text-right tabular-nums">
              <thead>
                <tr className="bg-slate-100 text-slate-900">
                  <th className="border border-slate-300 px-2.5 py-2 font-extrabold w-20">المجموعة</th>
                  <th className="border border-slate-300 px-2 py-2 font-extrabold w-10 text-center">ت</th>
                  <th className="border border-slate-300 px-2.5 py-2 font-extrabold">اسم الطالب الكامل</th>
                  <th className="border border-slate-300 px-2.5 py-2 font-extrabold w-24">الصفة</th>
                  <th className="border border-slate-300 px-2.5 py-2 font-extrabold w-28">الرقم الجامعي</th>
                  <th className="border border-slate-300 px-2.5 py-2 font-extrabold w-28">رقم الهاتف</th>
                </tr>
              </thead>
              <tbody>
                {report.groups.flatMap((grp) =>
                  grp.members.map((member, idx) => (
                    <tr
                      key={`${grp.id}_${member.id}`}
                      className={member.isLeader ? 'bg-slate-50/70' : 'bg-white'}
                    >
                      {idx === 0 && (
                        <td
                          rowSpan={grp.members.length}
                          className="border border-slate-300 px-2.5 py-2 font-extrabold text-center align-middle bg-slate-50"
                        >
                          <div>{grp.name}</div>
                          <div className="text-[10px] font-semibold text-slate-600 mt-0.5">
                            {grp.capacityLabel}
                          </div>
                        </td>
                      )}
                      <td className="border border-slate-300 px-2 py-2 text-center font-semibold">
                        {member.index}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-2 font-bold text-slate-900">
                        {member.name}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-2 font-semibold">
                        {member.isLeader ? 'قائد المجموعة' : 'عضو'}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-2 font-mono text-[11px]" dir="ltr">
                        {member.uniId}
                      </td>
                      <td className="border border-slate-300 px-2.5 py-2 font-mono text-[11px]" dir="ltr">
                        {member.phone}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* الطلاب غير المنضمين (إن وجدوا) */}
      {report.unassignedStudents.length > 0 && (
        <section className="mb-6">
          <h3 className="text-sm font-extrabold text-slate-950 mb-2">
            ثانياً: الطلبة غير المنضمين لمجموعات ({report.unassignedStudents.length})
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs text-right tabular-nums">
              <thead>
                <tr className="bg-slate-100 text-slate-900">
                  <th className="border border-slate-300 px-2 py-1.5 font-extrabold w-10 text-center">ت</th>
                  <th className="border border-slate-300 px-2.5 py-1.5 font-extrabold">اسم الطالب الكامل</th>
                  <th className="border border-slate-300 px-2.5 py-1.5 font-extrabold w-28">الرقم الجامعي</th>
                  <th className="border border-slate-300 px-2.5 py-1.5 font-extrabold w-28">رقم الهاتف</th>
                </tr>
              </thead>
              <tbody>
                {report.unassignedStudents.map((st, idx) => (
                  <tr key={st.id}>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">{idx + 1}</td>
                    <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">{st.name}</td>
                    <td className="border border-slate-300 px-2.5 py-1.5 font-mono text-[11px]" dir="ltr">
                      {st.uniId || '—'}
                    </td>
                    <td className="border border-slate-300 px-2.5 py-1.5 font-mono text-[11px]" dir="ltr">
                      {st.phone || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* توقيع ممثل الشعبة */}
      <footer className="pt-4 border-t border-slate-300 flex items-center justify-between text-xs text-slate-700">
        <span>إعداد وتدقيق: ممثل {report.section}</span>
        <span>ختم / استلام مقرر قسم الهندسة المدنية: .......................</span>
      </footer>
    </article>
  );
}
