import { useMemo, useState } from 'react';
import { Ban, Scale, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import {
  ACCOUNT_METHODS,
  accountCategoriesFor,
  accountCategoryLabel,
  accountMethodLabel,
  sortAccountEntries,
  summarizeAccounts,
  voidedAccountEntryIds,
} from '../lib/accounts';
import { formatNumber } from '../lib/i18n';
import type {
  AccountCategory,
  AccountEntry,
  AccountEntryKind,
  AccountEntryPayload,
  LangMode,
  PaymentMethod,
} from '../types/madrasa';

interface AccountsViewProps {
  lang: LangMode;
  entries: AccountEntry[];
  isAdmin: boolean;
  onSave: (payload: AccountEntryPayload) => Promise<void>;
  onVoid: (entry: AccountEntry, reason: string) => Promise<void>;
  onNotify?: (msg: string) => void;
}

const todayKey = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

export function AccountsView({ lang, entries, isAdmin, onSave, onVoid, onNotify }: AccountsViewProps) {
  const bn = lang === 'bn';
  const [month, setMonth] = useState(todayKey().slice(0, 7));
  const [kind, setKind] = useState<AccountEntryKind>('income');
  const [category, setCategory] = useState<AccountCategory>('donation');
  const [amount, setAmount] = useState('');
  const [dateKey, setDateKey] = useState(todayKey());
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const summary = useMemo(() => summarizeAccounts(entries, month), [entries, month]);
  const voided = useMemo(() => voidedAccountEntryIds(entries), [entries]);
  const monthEntries = useMemo(
    () => sortAccountEntries(entries.filter((e) => e.dateKey.startsWith(month))),
    [entries, month]
  );
  const money = (value: number) => `৳${formatNumber(Math.round(value), lang)}`;

  const chooseKind = (next: AccountEntryKind) => {
    setKind(next);
    setCategory(accountCategoriesFor(next)[0].key);
  };

  const handleSave = async () => {
    const value = Math.round(Number(amount) || 0);
    if (value <= 0 || saving) {
      setError(bn ? 'সঠিক টাকার পরিমাণ লিখুন।' : 'Enter a valid amount.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({ kind, category, amount: value, dateKey, method, notes });
      setAmount('');
      setNotes('');
      onNotify?.(bn ? 'হিসাব সংরক্ষণ হয়েছে' : 'Entry saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : bn ? 'সংরক্ষণ করা যায়নি' : 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  const handleVoid = async (entry: AccountEntry) => {
    const reason = window.prompt(
      bn ? 'বাতিলের কারণ লিখুন:' : 'Reason for voiding this entry:'
    );
    if (!reason || reason.trim().length < 3) return;
    try {
      await onVoid(entry, reason.trim());
      onNotify?.(bn ? 'রেকর্ড বাতিল করা হয়েছে' : 'Entry voided');
    } catch (err) {
      setError(err instanceof Error ? err.message : bn ? 'বাতিল করা যায়নি' : 'Could not void');
    }
  };

  const inputClass =
    'w-full min-h-[48px] px-3 py-2 text-base bg-slate-50 border border-slate-200 rounded-lg';

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
          <Scale className="w-5 h-5 text-[#092C44]" />
          <span>{bn ? 'মাদ্রাসার আয়-ব্যয়' : 'Madrasa Income & Expense'}</span>
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          {bn
            ? 'দান, যাকাত ও অন্য আয় আলাদা খাতে লিখুন। ভুল হলে মুছবেন না — বাতিল করুন, হিসাব মিলবে।'
            : 'Record donation, zakat and other income separately. Void mistakes instead of deleting.'}
        </p>
        <label className="text-sm font-semibold text-slate-700 space-y-1 block mt-4 max-w-xs">
          <span>{bn ? 'মাস বেছে নিন' : 'Month'}</span>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className={inputClass}
          />
        </label>
        <div className="grid sm:grid-cols-3 gap-3 mt-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-sm font-semibold text-emerald-800 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4" /> {bn ? 'মোট আয়' : 'Total income'}
            </p>
            <p className="text-2xl font-bold text-emerald-900 mt-1">{money(summary.income)}</p>
            <p className="text-sm text-emerald-800 mt-1">
              {bn ? 'দান' : 'Donation'} {money(summary.byCategory.donation || 0)} ·{' '}
              {bn ? 'যাকাত' : 'Zakat'} {money(summary.byCategory.zakat || 0)} ·{' '}
              {bn ? 'অন্য আয়' : 'Other'} {money(summary.byCategory.other_income || 0)}
            </p>
          </div>
          <div className="rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="text-sm font-semibold text-red-800 flex items-center gap-1.5">
              <TrendingDown className="w-4 h-4" /> {bn ? 'মোট ব্যয়' : 'Total expense'}
            </p>
            <p className="text-2xl font-bold text-red-900 mt-1">{money(summary.expense)}</p>
          </div>
          <div className="rounded-xl border border-slate-300 bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-700 flex items-center gap-1.5">
              <Wallet className="w-4 h-4" /> {bn ? 'জের (আয় − ব্যয়)' : 'Balance'}
            </p>
            <p className={`text-2xl font-bold mt-1 ${summary.balance >= 0 ? 'text-[#092C44]' : 'text-red-700'}`}>
              {money(summary.balance)}
            </p>
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h3 className="font-display text-base font-bold text-slate-900">
          {bn ? 'নতুন হিসাব লিখুন' : 'Add an entry'}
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
              {accountCategoriesFor(kind).map((c) => (
                <option key={c.key} value={c.key}>
                  {bn ? c.bn : c.en}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-semibold text-slate-700 space-y-1 block">
            <span>{bn ? 'টাকার পরিমাণ (৳)' : 'Amount (BDT)'}</span>
            <input
              type="number"
              min={1}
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
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="min-h-[52px] w-full px-4 py-3 text-base font-bold rounded-lg bg-[#092C44] text-white cursor-pointer disabled:opacity-60"
        >
          {saving ? (bn ? 'সংরক্ষণ হচ্ছে…' : 'Saving…') : bn ? 'হিসাব সংরক্ষণ করুন' : 'Save entry'}
        </button>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="font-display text-base font-bold text-slate-900">
          {bn ? 'এই মাসের হিসাব' : 'Entries this month'}
        </h3>
        {monthEntries.length === 0 ? (
          <p className="text-sm text-slate-500 mt-2">
            {bn ? 'এই মাসে এখনো কোনো হিসাব লেখা হয়নি।' : 'No entries this month yet.'}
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
                      {accountCategoryLabel(entry.category, lang)}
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
                        onClick={() => void handleVoid(entry)}
                        className="mt-1 inline-flex items-center gap-1 min-h-[40px] px-2.5 py-1 text-sm font-semibold text-red-700 border border-red-200 rounded-lg cursor-pointer"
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
    </div>
  );
}
