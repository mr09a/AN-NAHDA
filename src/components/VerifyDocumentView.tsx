import { useMemo, useState } from 'react';
import { BadgeCheck, ShieldAlert } from 'lucide-react';
import {
  DOC_KIND_LABEL_BN,
  parseVerificationCode,
} from '../lib/v2/qrVerify';

/** Public QR verification page (#/verify?code=ANH-...). No login, no PII. */
export function VerifyDocumentView() {
  const params = useMemo(() => {
    const hash = window.location.hash || '';
    const q = hash.includes('?') ? hash.slice(hash.indexOf('?') + 1) : '';
    return new URLSearchParams(q);
  }, []);
  const [manualCode, setManualCode] = useState('');
  const code = (params.get('code') || manualCode).trim().toUpperCase();
  const parsed = code ? parseVerificationCode(code) : null;
  const className = params.get('class') || '';
  const exam = params.get('exam') || '';

  return (
    <main className="min-h-screen bg-[#F4F7F5] px-4 py-10">
      <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <div className="text-center space-y-1">
          <h1 className="text-xl font-bold text-[#092C44]">আন-নাহদা গ্লোবাল মডেল মাদ্রাসা</h1>
          <p className="text-sm text-slate-600">পাকেরহাট, খানসামা, দিনাজপুর</p>
          <p className="text-base font-bold text-[#136F46]">নথি যাচাই</p>
        </div>

        {!params.get('code') && (
          <label className="block space-y-1">
            <span className="text-sm font-semibold">যাচাই কোড লিখুন</span>
            <input
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="ANH-MS-2026-XXXXXX"
              className="w-full min-h-[48px] rounded-xl border border-slate-300 px-3"
            />
          </label>
        )}

        {code && parsed && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 space-y-2 text-sm">
            <p className="flex items-center gap-2 font-bold text-emerald-900">
              <BadgeCheck className="w-5 h-5 shrink-0" />
              <span>কোডটি আন-নাহদার আসল ফরম্যাটের (Verified Format)</span>
            </p>
            <p>নথি / Document: <strong>{DOC_KIND_LABEL_BN[parsed.kind]}</strong></p>
            <p>শিক্ষাবর্ষ / Session: <strong>{parsed.year}</strong></p>
            {className && <p>শ্রেণি / Class: <strong>{className}</strong></p>}
            {exam && <p>পরীক্ষা / Exam: <strong>{exam}</strong></p>}
            <p className="font-mono text-xs break-all text-[#092C44] font-semibold">{code}</p>
            <p className="text-slate-600 text-xs">
              নিরাপত্তার স্বার্থে এই পেজে কোনো ব্যক্তিগত তথ্য (নাম, ফোন, ঠিকানা বা ফলাফল) দেখানো হয় না। কাগজের নথির কোড মিলিয়ে দেখুন; সন্দেহ হলে মাদ্রাসা অফিসে যোগাযোগ করুন।
            </p>
          </div>
        )}

        {code && !parsed && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-2 text-sm">
            <p className="flex items-center gap-2 font-bold text-red-900">
              <ShieldAlert className="w-5 h-5" /> এই কোডটি চেনা যাচ্ছে না
            </p>
            <p>কোডটি ভুল হতে পারে, অথবা নথিটি আন-নাহদার নয়। অফিসে যোগাযোগ করুন।</p>
          </div>
        )}

        <a href="#/" className="block text-center text-sm font-bold text-[#136F46]">
          মাদ্রাসার অ্যাপে যান
        </a>
      </div>
    </main>
  );
}
