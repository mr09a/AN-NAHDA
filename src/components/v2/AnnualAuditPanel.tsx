import { useMemo, useRef, useState } from 'react';
import { BarChart3, Download, Printer } from 'lucide-react';
import { getAssetUrl } from '../../lib/appVersion';
import { formatNumber } from '../../lib/i18n';
import { exportPrintableHtmlFile, triggerSmartPrint } from '../../lib/printDocument';
import { buildAnnualAuditCsv, buildAnnualAuditSummary } from '../../lib/v2/annualAudit';
import type { AccountEntry, FeePayment, LangMode } from '../../types/madrasa';

interface AnnualAuditPanelProps {
  lang: LangMode;
  madrasaName: string;
  academicYear: string;
  feePayments: FeePayment[];
  accountEntries: AccountEntry[];
  onNotify?: (msg: string) => void;
}

export function AnnualAuditPanel({
  lang,
  madrasaName,
  academicYear,
  feePayments,
  accountEntries,
  onNotify,
}: AnnualAuditPanelProps) {
  const bn = lang === 'bn';
  const currentYear = String(new Date().getFullYear());
  const yearOptions = useMemo(() => {
    const set = new Set<string>([currentYear, String(Number(currentYear) - 1)]);
    if (/^\d{4}/.test(academicYear)) set.add(academicYear.slice(0, 4));
    for (const p of feePayments) if (p.dateKey?.length >= 4) set.add(p.dateKey.slice(0, 4));
    for (const a of accountEntries) if (a.dateKey?.length >= 4) set.add(a.dateKey.slice(0, 4));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [currentYear, academicYear, feePayments, accountEntries]);

  const [selectedYear, setSelectedYear] = useState<string>(
    yearOptions.includes(academicYear.slice(0, 4)) ? academicYear.slice(0, 4) : currentYear
  );
  const printRef = useRef<HTMLDivElement | null>(null);

  const summary = useMemo(
    () =>
      buildAnnualAuditSummary({
        year: selectedYear,
        feePayments,
        accountEntries,
      }),
    [selectedYear, feePayments, accountEntries]
  );

  const maxBar = useMemo(() => {
    let maxVal = 1;
    for (const r of summary.months) {
      maxVal = Math.max(maxVal, r.income, r.expense, r.feeCollected);
    }
    return maxVal;
  }, [summary.months]);

  const money = (v: number) => `৳${formatNumber(Math.round(v), lang)}`;

  const handleDownloadCsv = () => {
    const csv = `\uFEFF${buildAnnualAuditCsv(summary, lang)}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `annahda-annual-audit-${selectedYear}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify?.(
      bn
        ? `${selectedYear} সালের বার্ষিক হিসাব CSV ডাউনলোড হয়েছে`
        : `Exported annual audit CSV for ${selectedYear}`
    );
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h3 className="font-display text-lg font-bold text-[#092C44] flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#136F46]" />
            <span>{bn ? 'বার্ষিক হিসাব সারাংশ (১২ মাসের অডিট)' : 'Annual Financial Audit Summary (12 Months)'}</span>
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {bn
              ? 'মাসওয়ারি ফি আদায়, মোট আয়, মোট ব্যয় ও ক্রমপুঞ্জিত স্থিতির সম্পূর্ণ অডিট চিত্র'
              : 'Month-by-month fees, total income, expense, and running balance overview'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="min-h-[38px] px-3 py-1.5 text-xs sm:text-sm font-semibold bg-slate-50 border border-slate-200 rounded-xl"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {bn ? `${formatNumber(y, 'bn')} সাল` : y}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0f5838] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() =>
              exportPrintableHtmlFile(
                printRef.current,
                `${madrasaName} - Annual_Audit_${selectedYear}`,
                lang,
                onNotify
              )
            }
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{bn ? 'ফাইল' : 'File'}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              triggerSmartPrint({
                targetElement: printRef.current,
                title: `${madrasaName} - Annual_Audit_${selectedYear}`,
                lang,
                onNotify,
              })
            }
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>{bn ? 'প্রিন্ট / PDF' : 'Print'}</span>
          </button>
        </div>
      </div>

      <div ref={printRef} className="print-clean-container space-y-5">
        <div className="hidden print-only border-b border-slate-300 pb-3 flex items-center gap-3">
          <img
            src={getAssetUrl('assets/madrasa-logo.png')}
            alt={madrasaName}
            referrerPolicy="no-referrer"
            className="w-10 h-10 object-contain"
          />
          <div>
            <p className="font-display text-lg font-bold text-[#092C44]">{madrasaName}</p>
            <p className="text-xs text-slate-600">
              {bn ? `বার্ষিক হিসাব অডিট সারাংশ — ${formatNumber(selectedYear, 'bn')}` : `Annual Financial Audit — ${selectedYear}`}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: bn ? 'বার্ষিক ফি আদায়' : 'Annual Fee Collection', val: money(summary.totalFeeCollected), tone: 'text-[#136F46]' },
            { label: bn ? 'মোট আয়' : 'Total Income', val: money(summary.totalIncome), tone: 'text-[#092C44]' },
            { label: bn ? 'মোট ব্যয়' : 'Total Expense', val: money(summary.totalExpense), tone: 'text-red-700' },
            { label: bn ? 'বার্ষিক নিট স্থিতি' : 'Net Balance', val: money(summary.netBalance), tone: summary.netBalance >= 0 ? 'text-[#136F46]' : 'text-red-700' },
          ].map((kpi) => (
            <div key={kpi.label} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <p className="text-xs font-semibold text-slate-500">{kpi.label}</p>
              <p className={`mt-1 font-mono-tabular text-xl sm:text-2xl font-bold ${kpi.tone}`}>
                {kpi.val}
              </p>
            </div>
          ))}
        </div>

        {/* 12-Month Visual SVG Bar Chart */}
        <div className="border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-600">
            <span>{bn ? 'মাসওয়ারি আয় বনাম ব্যয় চিত্র' : 'Monthly Income vs Expense'}</span>
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#136F46] inline-block" aria-hidden="true" />
                {bn ? 'আয়' : 'Income'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#B45309] inline-block" aria-hidden="true" />
                {bn ? 'ব্যয়' : 'Expense'}
              </span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <svg viewBox="0 0 720 190" className="w-full min-w-[540px] block" role="img" aria-label="Annual chart">
              <line x1="20" x2="700" y1="150" y2="150" stroke="#cbd5e1" strokeWidth="1" />
              {summary.months.map((row, idx) => {
                const xBase = 28 + idx * 56;
                const incH = Math.round((Math.max(0, row.income) / maxBar) * 125);
                const expH = Math.round((Math.max(0, row.expense) / maxBar) * 125);
                return (
                  <g key={row.monthKey}>
                    <rect x={xBase} y={150 - incH} width="18" height={incH} rx="2" fill="#136F46" />
                    <rect x={xBase + 20} y={150 - expH} width="18" height={expH} rx="2" fill="#B45309" />
                    <text x={xBase + 19} y="168" textAnchor="middle" fontSize="10" fill="#475569">
                      {row.labelEn}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-xs sm:text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-3">{bn ? 'মাস' : 'Month'}</th>
                <th className="py-2.5 px-3 text-right">{bn ? 'ফি আদায়' : 'Fees'}</th>
                <th className="py-2.5 px-3 text-right">{bn ? 'ছাড়' : 'Waiver'}</th>
                <th className="py-2.5 px-3 text-right">{bn ? 'মোট আয়' : 'Income'}</th>
                <th className="py-2.5 px-3 text-right">{bn ? 'মোট ব্যয়' : 'Expense'}</th>
                <th className="py-2.5 px-3 text-right">{bn ? 'নিট' : 'Net'}</th>
                <th className="py-2.5 px-3 text-right">{bn ? 'ক্রমপুঞ্জিত' : 'Cumulative'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono-tabular">
              {summary.months.map((r) => (
                <tr key={r.monthKey} className="hover:bg-slate-50/70">
                  <td className="py-2 px-3 font-sans font-semibold text-slate-900">
                    {bn ? r.labelBn : r.labelEn}
                  </td>
                  <td className="py-2 px-3 text-right text-[#136F46]">{money(r.feeCollected)}</td>
                  <td className="py-2 px-3 text-right text-slate-600">{money(r.feeWaiver)}</td>
                  <td className="py-2 px-3 text-right text-[#092C44] font-semibold">{money(r.income)}</td>
                  <td className="py-2 px-3 text-right text-red-700">{money(r.expense)}</td>
                  <td className={`py-2 px-3 text-right font-semibold ${r.netBalance >= 0 ? 'text-[#136F46]' : 'text-red-700'}`}>
                    {money(r.netBalance)}
                  </td>
                  <td className="py-2 px-3 text-right font-bold text-[#092C44]">
                    {money(r.cumulativeBalance)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-100 border-t-2 border-slate-300 font-mono-tabular font-bold">
              <tr>
                <td className="py-2.5 px-3 font-sans text-[#092C44]">{bn ? 'বার্ষিক মোট' : 'Annual Total'}</td>
                <td className="py-2.5 px-3 text-right text-[#136F46]">{money(summary.totalFeeCollected)}</td>
                <td className="py-2.5 px-3 text-right text-slate-700">{money(summary.totalFeeWaiver)}</td>
                <td className="py-2.5 px-3 text-right text-[#092C44]">{money(summary.totalIncome)}</td>
                <td className="py-2.5 px-3 text-right text-red-700">{money(summary.totalExpense)}</td>
                <td className="py-2.5 px-3 text-right text-[#092C44]">{money(summary.netBalance)}</td>
                <td className="py-2.5 px-3 text-right text-[#092C44]">{money(summary.netBalance)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </section>
  );
}
