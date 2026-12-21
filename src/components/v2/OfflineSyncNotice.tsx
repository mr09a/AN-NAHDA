import { useEffect, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import type { LangMode } from '../../types/madrasa';

export function OfflineSyncNotice({ lang }: { lang: LangMode }) {
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [justReconnected, setJustReconnected] = useState(false);

  useEffect(() => {
    const onOffline = () => {
      setOnline(false);
      setJustReconnected(false);
    };
    const onOnline = () => {
      setOnline(true);
      setJustReconnected(true);
      window.setTimeout(() => setJustReconnected(false), 3500);
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  if (online && !justReconnected) return null;

  return (
    <div
      role="status"
      className={`no-print px-4 py-2 text-xs font-semibold flex items-center justify-center gap-2 border-b ${
        online
          ? 'bg-emerald-50 text-[#136F46] border-emerald-200'
          : 'bg-amber-50 text-amber-900 border-amber-200'
      }`}
    >
      {online ? (
        <>
          <Wifi className="w-3.5 h-3.5 shrink-0" />
          <span>
            {lang === 'bn'
              ? 'ইন্টারনেট সংযোগ ফিরেছে — সংরক্ষিত ডেটা স্বয়ংক্রিয়ভাবে সিঙ্ক হচ্ছে।'
              : 'Back online — syncing cached updates automatically.'}
          </span>
        </>
      ) : (
        <>
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>
            {lang === 'bn'
              ? 'আপনি অফলাইনে আছেন — সংরক্ষিত তথ্য দেখা যাবে এবং অনলাইন হলে পরিবর্তন সিঙ্ক হবে।'
              : 'Offline mode — cached data stays available and changes sync when reconnected.'}
          </span>
        </>
      )}
    </div>
  );
}
