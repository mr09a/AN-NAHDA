import { summarizeAccounts } from '../accounts';
import { sanitizeCsvCell } from '../security';
import { buildGuardianAppGuideBlock } from './appShareGuide';
import type { AccountEntry, FeePayment, LangMode } from '../../types/madrasa';

export interface AnnualAuditMonthRow {
  monthKey: string; // YYYY-MM
  monthIndex: number; // 0-11
  labelBn: string;
  labelEn: string;
  feeCollected: number;
  otherIncome: number;
  feeWaiver: number;
  income: number;
  expense: number;
  netBalance: number;
  cumulativeBalance: number;
  receiptCount: number;
}

export interface AnnualAuditSummary {
  year: string;
  months: AnnualAuditMonthRow[];
  totalFeeCollected: number;
  totalOtherIncome: number;
  totalFeeWaiver: number;
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
  totalReceipts: number;
  peakIncomeMonth: AnnualAuditMonthRow | null;
  peakExpenseMonth: AnnualAuditMonthRow | null;
}

const MONTH_LABELS: Array<{ bn: string; en: string }> = [
  { bn: 'জানুয়ারি', en: 'Jan' },
  { bn: 'ফেব্রুয়ারি', en: 'Feb' },
  { bn: 'মার্চ', en: 'Mar' },
  { bn: 'এপ্রিল', en: 'Apr' },
  { bn: 'মে', en: 'May' },
  { bn: 'জুন', en: 'Jun' },
  { bn: 'জুলাই', en: 'Jul' },
  { bn: 'আগস্ট', en: 'Aug' },
  { bn: 'সেপ্টেম্বর', en: 'Sep' },
  { bn: 'অক্টোবর', en: 'Oct' },
  { bn: 'নভেম্বর', en: 'Nov' },
  { bn: 'ডিসেম্বর', en: 'Dec' },
];

export function buildAnnualAuditSummary(input: {
  year: string;
  feePayments: FeePayment[];
  accountEntries: AccountEntry[];
}): AnnualAuditSummary {
  const year = /^\d{4}/.test(input.year) ? input.year.slice(0, 4) : String(new Date().getFullYear());
  const months: AnnualAuditMonthRow[] = [];
  let cumulative = 0;

  for (let m = 0; m < 12; m += 1) {
    const mm = String(m + 1).padStart(2, '0');
    const monthKey = `${year}-${mm}`;

    const monthFees = input.feePayments.filter((p) => (p.dateKey || '').startsWith(monthKey));
    const feeCollected = monthFees.reduce((sum, p) => sum + Math.round(Number(p.paidAmount) || 0), 0);
    const feeWaiver = monthFees.reduce((sum, p) => sum + Math.max(0, Math.round(Number(p.waiverAmount) || 0)), 0);
    const receiptCount = monthFees.filter(
      (p) => (p.entryType || 'payment') === 'payment' && (Number(p.paidAmount) || 0) > 0
    ).length;

    const acctSummary = summarizeAccounts(input.accountEntries, monthKey);
    const otherIncome = Math.round(acctSummary.income);
    const income = feeCollected + otherIncome;
    const expense = Math.round(acctSummary.expense);
    const netBalance = income - expense;
    cumulative += netBalance;

    months.push({
      monthKey,
      monthIndex: m,
      labelBn: MONTH_LABELS[m].bn,
      labelEn: MONTH_LABELS[m].en,
      feeCollected,
      otherIncome,
      feeWaiver,
      income,
      expense,
      netBalance,
      cumulativeBalance: cumulative,
      receiptCount,
    });
  }

  const totalFeeCollected = months.reduce((s, r) => s + r.feeCollected, 0);
  const totalOtherIncome = months.reduce((s, r) => s + r.otherIncome, 0);
  const totalFeeWaiver = months.reduce((s, r) => s + r.feeWaiver, 0);
  const totalIncome = months.reduce((s, r) => s + r.income, 0);
  const totalExpense = months.reduce((s, r) => s + r.expense, 0);
  const totalReceipts = months.reduce((s, r) => s + r.receiptCount, 0);

  const peakIncomeMonth = months.reduce<AnnualAuditMonthRow | null>(
    (best, row) => (row.income > 0 && (!best || row.income > best.income) ? row : best),
    null
  );
  const peakExpenseMonth = months.reduce<AnnualAuditMonthRow | null>(
    (best, row) => (row.expense > 0 && (!best || row.expense > best.expense) ? row : best),
    null
  );

  return {
    year,
    months,
    totalFeeCollected,
    totalOtherIncome,
    totalFeeWaiver,
    totalIncome,
    totalExpense,
    netBalance: totalIncome - totalExpense,
    totalReceipts,
    peakIncomeMonth,
    peakExpenseMonth,
  };
}

export function buildAnnualAuditCsv(summary: AnnualAuditSummary, lang: LangMode): string {
  const headers =
    lang === 'bn'
      ? ['মাস', 'ফি আদায় (৳)', 'ছাড় (৳)', 'রসিদ সংখ্যা', 'মোট আয় (৳)', 'মোট ব্যয় (৳)', 'নিট স্থিতি (৳)', 'ক্রমপুঞ্জিত স্থিতি (৳)']
      : ['Month', 'Fees Collected', 'Waiver', 'Receipts', 'Income', 'Expense', 'Net Balance', 'Cumulative'];

  const rows = summary.months.map((r) => [
    `${lang === 'bn' ? r.labelBn : r.labelEn} ${summary.year}`,
    r.feeCollected,
    r.feeWaiver,
    r.receiptCount,
    r.income,
    r.expense,
    r.netBalance,
    r.cumulativeBalance,
  ]);
  rows.push([
    lang === 'bn' ? `মোট (${summary.year})` : `TOTAL (${summary.year})`,
    summary.totalFeeCollected,
    summary.totalFeeWaiver,
    summary.totalReceipts,
    summary.totalIncome,
    summary.totalExpense,
    summary.netBalance,
    summary.netBalance,
  ]);

  return [headers, ...rows]
    .map((cols) => cols.map((c) => sanitizeCsvCell(String(c))).join(','))
    .join('\n');
}

/** Normalize Bangladesh mobile number to wa.me digits (e.g. 8801XXXXXXXXX). */
export function normalizeBdWhatsAppDigits(rawPhone: string | undefined): string | null {
  if (!rawPhone) return null;
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('8801') && digits.length === 13) return digits;
  if (digits.startsWith('01') && digits.length === 11) return `88${digits}`;
  if (digits.startsWith('1') && digits.length === 10) return `880${digits}`;
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

export function buildFeeReminderText(input: {
  madrasaName: string;
  studentName: string;
  className: string;
  roll?: number;
  dueAmount: number;
  lang: LangMode;
  includeAppGuide?: boolean;
  compactGuide?: boolean;
}): string {
  const amt = Math.round(input.dueAmount).toLocaleString(input.lang === 'bn' ? 'bn-BD' : 'en-US');
  const guideSuffix = input.includeAppGuide
    ? buildGuardianAppGuideBlock({ lang: input.lang, compact: input.compactGuide })
    : '';
  if (input.lang === 'bn') {
    const rollText = input.roll ? `, রোল: ${input.roll}` : '';
    return `আসসালামু আলাইকুম। ${input.madrasaName} থেকে জানানো যাচ্ছে যে, ${input.studentName} (${input.className}${rollText})-এর বর্তমান বকেয়া ফি ৳${amt}। অনুগ্রহ করে দ্রুত অফিস কাউন্টারে পরিশোধ করার অনুরোধ করা হলো। জাযাকাল্লাহু খাইরান।${guideSuffix}`;
  }
  const rollText = input.roll ? `, Roll: ${input.roll}` : '';
  return `Assalamu Alaikum. From ${input.madrasaName}: ${input.studentName} (${input.className}${rollText}) currently has an outstanding fee due of BDT ${amt}. Kindly arrange payment at the office counter. JazakAllah Khair.${guideSuffix}`;
}

export function buildWhatsAppReminderUrl(phone: string | undefined, message: string): string | null {
  const digits = normalizeBdWhatsAppDigits(phone);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildSmsReminderUrl(phone: string | undefined, message: string): string | null {
  const digits = normalizeBdWhatsAppDigits(phone);
  if (!digits) return null;
  const local = digits.startsWith('8801') ? `0${digits.slice(3)}` : digits;
  return `sms:${local}?body=${encodeURIComponent(message)}`;
}
