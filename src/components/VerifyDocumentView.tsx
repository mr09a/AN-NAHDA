import { useMemo, useState } from 'react';
import { BadgeCheck, ShieldAlert } from 'lucide-react';
import { getAssetUrl } from '../lib/appVersion';
import {
  DOC_KIND_LABEL_BN,
  parseVerificationCode,
} from '../lib/v2/qrVerify';

/**
 * Public QR verification page (#/verify?code=ANH-...).
 * Displays institution logo/name, authenticity headline, student academic
 * summary (name, class, roll, exam, session, total, GPA, merit, result).
 * Guardian mobile number and contact info are NEVER shown or accepted here.
 */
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
  const studentName = params.get('name') || '';
  const roll = params.get('roll') || '';
  const totalMarks = params.get('total') || '';
  const gpa = params.get('gpa') || '';
  const merit = params.get('merit') || '';
  const result = params.get('result') || '';
  const isMarksheet = parsed?.kind === 'marksheet';

  return (
    <main className="min-h-screen bg-[#F4F7F5] px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-lg rounded-2xl border-2 border-[#092C44]/15 bg-white p-5 sm:p-7 shadow-sm space-y-5">
        <div className="text-center space-y-1.5 border-b border-slate-200 pb-4">
          <img
            src={getAssetUrl('assets/madrasa-logo.png')}
            alt="An-Nahda Global Model Madrasa"
            referrerPolicy="no-referrer"
            className="mx-auto h-20 w-20 object-contain"
          />
          <h1 className="text-xl font-bold text-[#092C44]">
            আন-নাহদা গ্লোবাল মডেল মাদ্রাসা
          </h1>
          <p className="text-xs font-semibold tracking-wide text-[#092C44]/80 uppercase">
            An-Nahda Global Model Madrasa
          </p>
          <p className="text-xs text-slate-600">পাকেরহাট, খানসামা, দিনাজপুর</p>
        </div>

        {!params.get('code') && (
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold text-[#092C44]">যাচাই কোড লিখুন</span>
            <input
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="ANH-MS-2026-XXXXXX"
              className="w-full min-h-[48px] rounded-xl border border-slate-300 px-3 text-sm"
            />
          </label>
        )}

        {code && parsed && (
          <div className="space-y-4">
            <div className="rounded-xl border-2 border-[#136F46] bg-emerald-50 px-4 py-4 text-center space-y-1">
              <BadgeCheck className="mx-auto h-10 w-10 text-[#136F46]" />
              <p className="text-xl sm:text-2xl font-extrabold text-[#136F46] leading-tight">
                {isMarksheet ? 'এই মার্কশীটটি আসল' : `এই ${DOC_KIND_LABEL_BN[parsed.kind]}টি আসল`}
              </p>
              <p className="text-xs font-mono font-semibold text-[#092C44] break-all">
                যাচাই কোড: {code}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 divide-y divide-slate-200 text-sm">
              {studentName && (
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="text-slate-600 font-medium">ছাত্রের নাম</span>
                  <strong className="text-[#092C44] text-right">{studentName}</strong>
                </div>
              )}
              {className && (
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="text-slate-600 font-medium">শ্রেণি</span>
                  <strong className="text-[#092C44] text-right">{className}</strong>
                </div>
              )}
              {roll && (
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="text-slate-600 font-medium">রোল</span>
                  <strong className="text-[#092C44] tabular-nums text-right">{roll}</strong>
                </div>
              )}
              {exam && (
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="text-slate-600 font-medium">পরীক্ষা</span>
                  <strong className="text-[#092C44] text-right">{exam}</strong>
                </div>
              )}
              <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                <span className="text-slate-600 font-medium">শিক্ষাবর্ষ</span>
                <strong className="text-[#092C44] tabular-nums text-right">{parsed.year}</strong>
              </div>
              {isMarksheet && totalMarks && (
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="text-slate-600 font-medium">মোট নম্বর</span>
                  <strong className="text-[#092C44] tabular-nums text-right">{totalMarks}</strong>
                </div>
              )}
              {isMarksheet && gpa && (
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="text-slate-600 font-medium">GPA</span>
                  <strong className="text-[#092C44] tabular-nums text-right">{gpa}</strong>
                </div>
              )}
              {isMarksheet && merit && (
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="text-slate-600 font-medium">Merit Position</span>
                  <strong className="text-[#092C44] tabular-nums text-right">{merit}</strong>
                </div>
              )}
              {isMarksheet && result && (
                <div className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="text-slate-600 font-medium">Result</span>
                  <strong
                    className={`text-right ${
                      result === 'Passed'
                        ? 'text-[#136F46]'
                        : result === 'Incomplete'
                          ? 'text-amber-700'
                          : 'text-red-700'
                    }`}
                  >
                    {result}
                  </strong>
                </div>
              )}
            </div>

            <p className="text-center text-xs text-slate-600">
              নিরাপত্তার স্বার্থে এখানে অভিভাবকের মোবাইল নম্বর দেখানো হয় না। কাগজের মার্কশীটের তথ্যের সাথে মিলিয়ে দেখুন; কোনো অমিল থাকলে মাদ্রাসা অফিসে যোগাযোগ করুন।
            </p>
          </div>
        )}

        {code && !parsed && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-2 text-sm text-center">
            <ShieldAlert className="mx-auto w-8 h-8 text-red-700" />
            <p className="font-bold text-red-900">এই কোডটি চেনা যাচ্ছে না</p>
            <p className="text-red-800 text-xs">
              কোডটি ভুল হতে পারে, অথবা নথিটি আন-নাহদার নয়। অফিসে যোগাযোগ করুন।
            </p>
          </div>
        )}

        <a
          href="#/"
          className="block rounded-xl bg-[#092C44] px-4 py-2.5 text-center text-sm font-bold text-white hover:bg-[#0E3D5E]"
        >
          মাদ্রাসার অ্যাপে যান
        </a>
      </div>
    </main>
  );
}
