import { useMemo, useState } from 'react';
import { Ban, Scale, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import {
  ACCOUNT_METHODS,
  accountCategoriesFor,
  accountCategoryLabel,
  accountMethodLabel,
  cleanCustomCategoryName,
  formatReceiptNo,
  isDuplicateCategoryName,
  isFeeIncomeCategory,
  sortAccountEntries,
  summarizeAccounts,
  voidedAccountEntryIds,
} from '../lib/accounts';
import { formatNumber, toLatinDigits } from '../lib/i18n';
import type {
  AccountCategory,
  AccountCustomCategory,
  AccountEntry,
  AccountEntryKind,
  AccountEntryPayload,
  FeePayment,
  LangMode,
  PaymentMethod,
} from '../types/madrasa';

interface AccountsViewProps {
  lang: LangMode;
  entries: AccountEntry[];
  feePayments?: FeePayment[];
  customCategories: AccountCustomCategory[];
  isAdmin: boolean;
  onSave: (payload: AccountEntryPayload) => Promise<void>;
  onVoid: (entry: AccountEntry, reason: string) => Promise<void>;
  onAddCategory: (kind: AccountEntryKind, nameBn: string) => Promise<void>;
  onNotify?: (msg: string) => void;
}

const todayKey = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

export function AccountsView({ lang, entries, feePayments = [], customCategories, isAdmin, onSave, onVoid, onAddCategory, onNotify }: AccountsViewProps) {
  const bn = lang === 'bn';
  const [month, setMonth] = useState(todayKey().slice(0, 7));
  const [kind, setKind] = useState<AccountEntryKind>('income');
  const [category, setCategory] = useState<AccountCategory>('tuition');
  const [amount, setAmount] = useState('');
  const [dateKey, setDateKey] = useState(todayKey());
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [addingCategory, setAddingCategory] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [voidTarget, setVoidTarget] = useState<AccountEntry | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidError, setVoidError] = useState<string | null>(null);
  const [voiding, setVoiding] = useState(false);

  const summary = useMemo(() => summarizeAccounts(entries, month), [entries, month]);
  const monthFeeSummary = useMemo(() => {
    let total = 0;
    let count = 0;
    for (const p of feePayments) {
      if (!(p.dateKey || '').startsWith(month)) continue;
      const amt = Math.round(Number(p.paidAmount) || 0);
      total += amt;
      if ((p.entryType || 'payment') === 'payment' && amt > 0) count += 1;
    }
    return { total, count };
  }, [feePayments, month]);
  // Fee receipts are income automatically (added once, above); they are
  // listed read-only below so the register shows where the money came from.
  const monthFeeReceipts = useMemo(
    () =>
      feePayments
        .filter((p) => (p.dateKey || '').startsWith(month))
        .sort(
          (a, b) =>
            (b.dateKey || '').localeCompare(a.dateKey || '') ||
            (b.receiptNumber || 0) - (a.receiptNumber || 0)
        ),
    [feePayments, month]
  );
  const combinedIncome = monthFeeSummary.total + summary.income;
  const combinedBalance = combinedIncome - summary.expense;
  const voided = useMemo(() => voidedAccountEntryIds(entries), [entries]);
  const monthEntries = useMemo(
    () => sortAccountEntries(entries.filter((e) => e.dateKey.startsWith(month))),
    [entries, month]
  );
  const money = (value: number) => `৳${formatNumber(Math.round(value), lang)}`;

  const categories = accountCategoriesFor(kind, customCategories);

  const chooseKind = (next: AccountEntryKind) => {
    setKind(next);
    setCategory(accountCategoriesFor(next, customCategories)[0].key);
  };

  const handleAddCategory = async () => {
    const name = cleanCustomCategoryName(newCategoryName);
    if (!name) {
      setError(bn ? 'খাতের নাম লিখুন।' : 'Enter a head name.');
      return;
    }
    if (isDuplicateCategoryName(name, kind, customCategories)) {
      setError(bn ? 'এই খাত আগেই আছে।' : 'This head already exists.');
      return;
    }
    setAddingCategory(true);
    setError(null);
    try {
      await onAddCategory(kind, name);
      setNewCategoryName('');
      onNotify?.(bn ? 'নতুন খাত যোগ হয়েছে' : 'Head added');
    } catch (err) {
      setError(err instanceof Error ? err.message : bn ? 'খাত যোগ করা যায়নি' : 'Could not add head');
    } finally {
      setAddingCategory(false);
    }
  };

  const handleSave = async () => {
    const value = Math.round(Number(toLatinDigits(amount)) || 0);
    if (value <= 0 || saving) {
      setError(bn ? 'সঠিক টাকার পরিমাণ লিখুন।' : 'Enter a valid amount.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({
        kind,
        category,
        categoryLabelBn: categories.find((c) => c.key === category)?.bn || accountCategoryLabel(category, 'bn'),
        amount: value,
        dateKey,
        method,
        notes,
      });
      setAmount('');
      setNotes('');
      onNotify?.(bn ? 'হিসাব সংরক্ষণ হয়েছে' : 'Entry saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : bn ? 'সংরক্ষণ করা যায়নি' : 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  const handleVoid = (entry: AccountEntry) => {
    setVoidTarget(entry);
    setVoidReason('');
    setVoidError(null);
  };

  const confirmVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget) return;
    const reason = voidReason.trim();
    if (reason.length < 3) {
      setVoidError(bn ? 'কমপক্ষে ৩ অক্ষরের বাতিলের কারণ লিখুন।' : 'Enter a reason (at least 3 characters).');
      return;
    }
    setVoiding(true);
    setVoidError(null);
    try {
      await onVoid(voidTarget, reason);
      setVoidTarget(null);
      setVoidReason('');
      onNotify?.(bn ? 'রেকর্ড বাতিল করা হয়েছে' : 'Entry voided');
    } catch (err) {
      setVoidError(err instanceof Error ? err.message : bn ? 'বাতিল করা যায়নি' : 'Could not void');
    } finally {
      setVoiding(false);
    }
  };

  const inputClass =
    'w-full min-h-[48px] px-3 py-2 text-base bg-slate-50 border border-slate-200 rounded-lg';

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
          <Scale className="w-5 h-5 text-[#092C44]" />
          <span>{bn ? 'মাদ্রাসার অফিসিয়াল আয়-ব্যয় নিবন্ধন' : 'Madrasa Income & Expense'}</span>
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          {bn
            ? 'বেতন, ভর্তি ফি, পরীক্ষা ফি ও প্রাতিষ্ঠানিক ব্যয় নির্ধারিত খাতে লিপিবদ্ধ করুন। প্রয়োজনে নতুন খাত সংযোজন করা যাবে; কোনো ভুল এন্ট্রি না মুছে সমন্বয়/বাতিল হিসেবে চিহ্নিত করুন।'
            : 'Record tuition, admission and exam fees and expenses by head. You can add your own heads. Void mistakes instead of deleting.'}
        </p>
        <label className="text-sm font-semibold text-slate-700 space-y-1 block mt-4 max-w-xs">
          <span>{bn ? 'হিসাবের মাস নির্বাচন' : 'Month'}</span>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className={inputClass}
          />
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 min-w-0">
          <div className="min-w-0 overflow-hidden rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 sm:p-4">
            <p className="text-sm font-semibold text-emerald-800 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 shrink-0" /> {bn ? 'মোট আয়' : 'Total income'}
            </p>
            <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-emerald-900 mt-1 break-words">{money(combinedIncome)}</p>
            <p className="text-xs sm:text-sm text-emerald-800 mt-1 font-mono-tabular break-words">
              {bn ? 'ফি আদায়' : 'Fees'} {money(monthFeeSummary.total)} ({formatNumber(monthFeeSummary.count, lang)}{bn ? ' রসিদ' : ' rcpts'}) ·{' '}
              {bn ? 'খাতার আয় (ফি ছাড়া)' : 'Ledger income (excl. fees)'} {money(summary.income)}
            </p>
          </div>
          <div className="min-w-0 overflow-hidden rounded-xl border border-red-200 bg-red-50 p-3.5 sm:p-4">
            <p className="text-sm font-semibold text-red-800 flex items-center gap-1.5">
              <TrendingDown className="w-4 h-4 shrink-0" /> {bn ? 'মোট ব্যয়' : 'Total expense'}
            </p>
            <p className="font-mono-tabular text-xl sm:text-2xl font-bold text-red-900 mt-1 break-words">{money(summary.expense)}</p>
          </div>
          <div className="min-w-0 overflow-hidden rounded-xl border border-slate-300 bg-slate-50 p-3.5 sm:p-4">
            <p className="text-sm font-semibold text-slate-700 flex items-center gap-1.5">
              <Wallet className="w-4 h-4 shrink-0" /> {bn ? 'নিট স্থিতি (আয় − ব্যয়)' : 'Net Balance'}
            </p>
            <p className={`font-mono-tabular text-xl sm:text-2xl font-bold mt-1 break-words ${combinedBalance >= 0 ? 'text-[#092C44]' : 'text-red-700'}`}>
              {money(combinedBalance)}
            </p>
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h3 className="font-display text-base font-bold text-slate-900">
          {bn ? 'নতুন আয়-ব্যয় লিপিবদ্ধ করুন' : 'Add an entry'}
        </h3>
        <div className="flex gap-2" role="group" aria-label={bn ? 'আয় না ব্যয়' : 'Income or expense'}>
          {(
            [
              ['income', bn ? 'আয়' : 'Income'],
              ['expense', bn ? 'ব্যয়' : 'Expense'],
            ] as Array<[AccountEntryKind, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => chooseKind(key)}
              className={`min-h-[48px] flex-1 px-4 py-2 text-base font-bold rounded-lg border cursor-pointer ${
                kind === key
                  ? key === 'income'
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-red-700 text-white border-red-700'
                  : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-sm font-semibold text-slate-700 space-y-1 block">
            <span>{bn ? 'খাত' : 'Category'}</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as AccountCategory)}
              className={inputClass}
            >
              {categories.map((c) => (
                <option key={c.key} value={c.key}>
                  {bn ? c.bn : c.en}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold text-slate-700 space-y-1 block">
            <span>{bn ? 'টাকার পরিমাণ (৳)' : 'Amount (BDT)'}</span>
            <input
              type="text"
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="text-sm font-semibold text-slate-700 space-y-1 block">
            <span>{bn ? 'তারিখ' : 'Date'}</span>
            <input
              type="date"
              value={dateKey}
              onChange={(e) => setDateKey(e.target.value)}
              className={inputClass}
            />
          </label>
          <label className="text-sm font-semibold text-slate-700 space-y-1 block">
            <span>{bn ? 'মাধ্যম' : 'Method'}</span>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              className={inputClass}
            >
              {ACCOUNT_METHODS.map((m) => (
                <option key={m.key} value={m.key}>
                  {bn ? m.bn : m.en}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="rounded-xl border border-dashed border-slate-300 p-3 space-y-2">
          <p className="text-sm font-semibold text-slate-700">
            {kind === 'income'
              ? bn ? 'আয়ের খাত যোগ করুন' : 'Add an income head'
              : bn ? 'ব্যয়ের খাত যোগ করুন' : 'Add an expense head'}
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={80}
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              placeholder={bn ? 'নতুন খাতের নাম লিখুন' : 'New head name'}
              className={inputClass}
            />
            <button
              type="button"
              disabled={addingCategory}
              onClick={() => void handleAddCategory()}
              className="min-h-[48px] shrink-0 px-4 py-2 text-base font-bold rounded-lg bg-emerald-700 text-white cursor-pointer disabled:opacity-60"
            >
              {addingCategory ? (bn ? 'যোগ হচ্ছে…' : 'Adding…') : bn ? 'যোগ করুন' : 'Add'}
            </button>
          </div>
          <p className="text-sm text-slate-500">
            {bn
              ? 'যোগ করা খাত সংরক্ষিত থাকবে, পরের বার তালিকায় পাবেন।'
              : 'Added heads are saved and appear in the list next time.'}
          </p>
        </div>
        {kind === 'income' && isFeeIncomeCategory(category) && (
          <p className="text-sm font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2" role="note">
            {bn
              ? 'সতর্কতা: ফি পেজে আদায় করা টাকা রসিদ থেকে নিজে নিজেই আয়ে যোগ হয়। একই টাকা এখানে আবার লিখলে আয় দ্বিগুণ দেখাবে — শুধু ফি রসিদের বাইরের টাকা হলে লিখুন।'
              : 'Note: fees collected on the Fees page are added to income automatically from receipts. Entering the same money here would double-count it — only enter money outside fee receipts.'}
          </p>
        )}
        <label className="text-sm font-semibold text-slate-700 space-y-1 block">
          <span>{bn ? 'নোট (কার কাছ থেকে / কিসের জন্য)' : 'Note'}</span>
          <input
            type="text"
            maxLength={300}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={inputClass}
          />
        </label>
        {error && <p className="text-sm font-semibold text-red-700">{error}</p>}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setAmount('');
              setNotes('');
              setDateKey(todayKey());
              setMethod('cash');
              setError(null);
            }}
            className="min-h-[52px] sm:w-40 px-4 py-3 text-base font-bold rounded-lg bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 cursor-pointer disabled:opacity-60"
          >
            {bn ? 'বাতিল / রিসেট' : 'Cancel / Reset'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="min-h-[52px] flex-1 px-4 py-3 text-base font-bold rounded-lg bg-[#092C44] text-white cursor-pointer disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed"
          >
            {saving ? (bn ? 'সংরক্ষণ হচ্ছে…' : 'Saving…') : bn ? 'হিসাব সংরক্ষণ করুন' : 'Save entry'}
          </button>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="font-display text-base font-bold text-slate-900">
          {bn ? 'নির্বাচিত মাসের আয়-ব্যয় নিবন্ধন' : 'Entries this month'}
        </h3>
        {monthEntries.length === 0 ? (
          <p className="text-sm text-slate-500 mt-2">
            {bn ? 'নির্বাচিত মাসে এখনো কোনো আয়-ব্যয় লিপিবদ্ধ হয়নি।' : 'No entries this month yet.'}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 mt-2">
            {monthEntries.map((entry) => {
              const isVoid = entry.entryType === 'void';
              const isVoided = voided.has(entry.id);
              return (
                <li key={entry.id} className="py-3 flex items-start justify-between gap-3">
                  <div className={isVoid || isVoided ? 'opacity-60' : ''}>
                    <p className="text-base font-semibold text-slate-900">
                      {accountCategoryLabel(entry.category, lang, entry.categoryLabelBn)}
                      {isVoid && (
                        <span className="ml-2 text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded px-1.5 py-0.5">
                          {bn ? 'বাতিল রেকর্ড' : 'Void'}
                        </span>
                      )}
                      {isVoided && (
                        <span className="ml-2 text-xs font-bold text-slate-600 bg-slate-100 border border-slate-200 rounded px-1.5 py-0.5">
                          {bn ? 'বাতিল হয়েছে' : 'Voided'}
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-slate-500">
                      {entry.dateKey} · {accountMethodLabel(entry.method, lang)} ·{' '}
                      {bn ? 'লিখেছেন' : 'By'} {entry.recordedByName}
                      {entry.notes ? ` · ${entry.notes}` : ''}
                      {entry.reason ? ` · ${bn ? 'কারণ' : 'Reason'}: ${entry.reason}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`text-base font-bold ${
                        entry.kind === 'income' ? 'text-emerald-700' : 'text-red-700'
                      } ${isVoid || isVoided ? 'line-through' : ''}`}
                    >
                      {entry.kind === 'income' ? '+' : '−'}
                      {money(entry.amount)}
                    </p>
                    {isAdmin && !isVoid && !isVoided && (
                      <button
                        type="button"
                        onClick={() => handleVoid(entry)}
                        className="mt-1 inline-flex items-center gap-1 min-h-[40px] px-2.5 py-1 text-sm font-semibold text-red-700 border border-red-200 rounded-lg cursor-pointer hover:bg-red-50"
                      >
                        <Ban className="w-4 h-4" /> {bn ? 'বাতিল করুন' : 'Void'}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="font-display text-base font-bold text-slate-900">
          {bn ? 'নির্বাচিত মাসের ফি আদায় (রসিদ থেকে আয়ে যোগ)' : 'Fee collections this month (added to income from receipts)'}
        </h3>
        <p className="text-sm text-slate-500 mt-1">
          {bn
            ? 'এই টাকা উপরের মোট আয়ে একবারই যোগ হয়েছে; এখানে আবার লিখতে হবে না। বাতিল/ফেরত থাকলে তা বিয়োগ হয়ে দেখাবে।'
            : 'Already counted once in total income above; do not enter it again. Voids/refunds appear as deductions.'}
        </p>
        {monthFeeReceipts.length === 0 ? (
          <p className="text-sm text-slate-500 mt-2">
            {bn ? 'নির্বাচিত মাসে কোনো ফি রসিদ নেই।' : 'No fee receipts this month.'}
          </p>
        ) : (
          <>
            {/* Mobile card layout: zero horizontal clipping */}
            <ul className="md:hidden divide-y divide-slate-100 mt-2">
              {monthFeeReceipts.map((p) => (
                <li key={p.id} className="py-2.5 flex items-start justify-between gap-2.5 min-w-0">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 break-words">
                      {(bn ? p.periodLabelBn : p.periodLabelEn) || p.feeType}
                      {p.entryType && p.entryType !== 'payment' ? ` · ${p.entryType}` : ''}
                    </p>
                    <p className="text-xs font-mono-tabular text-slate-500 mt-0.5 break-words">
                      {formatReceiptNo(p)} · {p.dateKey || '—'}
                    </p>
                  </div>
                  <span
                    className={`font-mono-tabular text-sm font-bold whitespace-nowrap shrink-0 ${
                      p.paidAmount >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {p.paidAmount >= 0 ? '+' : '−'}{money(Math.abs(p.paidAmount))}
                  </span>
                </li>
              ))}
            </ul>

            {/* Desktop table layout */}
            <div className="hidden md:block overflow-x-auto mt-2">
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="border-b-2 border-slate-300 text-left text-[#092C44]">
                    <th className="py-2 pr-3">{bn ? 'রসিদ নং' : 'Receipt No.'}</th>
                    <th className="py-2 pr-3">{bn ? 'তারিখ' : 'Date'}</th>
                    <th className="py-2 pr-3">{bn ? 'খাত / সময়কাল' : 'Head / Period'}</th>
                    <th className="py-2 text-right">{bn ? 'আয় (৳)' : 'Income (৳)'}</th>
                  </tr>
                </thead>
                <tbody>
                  {monthFeeReceipts.map((p) => (
                    <tr key={p.id} className="border-b border-slate-100">
                      <td className="py-2 pr-3 font-mono-tabular font-semibold text-[#092C44] whitespace-nowrap">
                        {formatReceiptNo(p)}
                      </td>
                      <td className="py-2 pr-3 font-mono-tabular text-slate-600 whitespace-nowrap">{p.dateKey || '—'}</td>
                      <td className="py-2 pr-3 text-slate-700">
                        {(bn ? p.periodLabelBn : p.periodLabelEn) || p.feeType}
                        {p.entryType && p.entryType !== 'payment'
                          ? ` · ${p.entryType}`
                          : ''}
                      </td>
                      <td className={`py-2 text-right font-mono-tabular font-bold whitespace-nowrap ${p.paidAmount >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                        {p.paidAmount >= 0 ? '+' : '−'}{money(Math.abs(p.paidAmount))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {voidTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="accounts-void-title"
          onClick={() => {
            if (!voiding) setVoidTarget(null);
          }}
        >
          <form
            onSubmit={confirmVoid}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl p-5 space-y-4"
          >
            <div>
              <h3 id="accounts-void-title" className="text-base font-bold text-slate-900">
                {bn ? 'আয়-ব্যয়ের রেকর্ড বাতিল করুন' : 'Void Income/Expense Entry'}
              </h3>
              <p className="text-xs text-slate-600 mt-1">
                {bn
                  ? `মূল রেকর্ড সংরক্ষিত থাকবে এবং ${money(voidTarget.amount)}-এর বিপরীতে বাতিলের রেকর্ড যুক্ত হবে।`
                  : `Original entry stays in audit history; a void entry for ${money(voidTarget.amount)} will be recorded.`}
              </p>
            </div>
            <label className="block text-xs font-semibold text-slate-700 space-y-1">
              <span>{bn ? 'বাতিলের কারণ*' : 'Reason for voiding*'}</span>
              <input
                type="text"
                autoFocus
                required
                minLength={3}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder={bn ? 'যেমন: ভুল অঙ্ক লিপিবদ্ধ হয়েছে' : 'e.g. Wrong amount entered'}
                className={inputClass}
              />
            </label>
            {voidError && (
              <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2" role="alert">
                {voidError}
              </p>
            )}
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={voiding}
                onClick={() => setVoidTarget(null)}
                className="min-h-[42px] px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                {bn ? 'বন্ধ করুন' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={voiding}
                className="min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-60 cursor-pointer"
              >
                {voiding
                  ? bn ? 'বাতিল হচ্ছে...' : 'Voiding...'
                  : bn ? 'বাতিল নিশ্চিত করুন' : 'Confirm Void'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
