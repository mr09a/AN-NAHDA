// এই ফাইলটি নোটিফিকেশন, স্থায়ী অফলাইন স্টোরেজ ও থিম/অ্যাম্বিয়েন্স সেটিংস কার্ড দেখায়।
import { Bell, HardDrive } from 'lucide-react';
import { MadrasaAppearanceCard } from '../MadrasaAppearanceCard';
import type { SettingsCtx } from './useSettingsController';

export function NotificationsStorageCard({ ctx }: { ctx: SettingsCtx }) {
  const {
    ambiencePrefs,
    lang,
    notificationPermission,
    notificationPrefs,
    onEnableNotificationsAndStorage,
    onTestNotification,
    onUpdateAmbiencePrefs,
    onUpdateNotificationPrefs,
    storageHealth,
  } = ctx;
  const bn = lang === 'bn';

  return (
    <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
        <Bell className="h-5 w-5 text-[#092C44]" />
        <h2 className="text-base font-bold text-[#092C44]">
          {bn ? 'নোটিফিকেশন ও অফলাইন স্টোরেজ' : 'Notifications & Offline Storage'}
        </h2>
      </div>

      <div className="grid grid-cols-2 gap-2.5 text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-slate-500">{bn ? 'নোটিফিকেশন অনুমতি' : 'Permission'}</p>
          <p className="mt-1 font-bold text-slate-900">
            {notificationPermission === 'granted'
              ? bn ? 'চালু আছে' : 'Enabled'
              : notificationPermission === 'denied'
                ? bn ? 'বন্ধ করা' : 'Blocked'
                : bn ? 'অনুমতি বাকি' : 'Not requested'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-slate-500 flex items-center gap-1">
            <HardDrive className="h-3.5 w-3.5" />
            <span>{bn ? 'স্টোরেজ' : 'Storage'}</span>
          </p>
          <p className="mt-1 font-bold text-slate-900">
            {storageHealth?.usageLabel || (bn ? 'স্বাভাবিক' : 'Normal')}
          </p>
        </div>
      </div>

      {notificationPrefs && onUpdateNotificationPrefs && (
        <div className="flex flex-wrap gap-2 text-xs">
          {(
            [
              { key: 'noticesAndHolidays', bn: 'নোটিশ ও ছুটি', en: 'Notices & Holidays' },
              { key: 'feesAndDocs', bn: 'ফি ও ডকুমেন্ট', en: 'Fees & Docs' },
              { key: 'storageAndBackup', bn: 'ব্যাকআপ ও স্টোরেজ', en: 'Backup & Storage' },
              { key: 'appUpdates', bn: 'অ্যাপ আপডেট', en: 'Updates' },
            ] as const
          ).map((item) => {
            const checked = Boolean(notificationPrefs[item.key]);
            return (
              <label
                key={item.key}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-700 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) =>
                    onUpdateNotificationPrefs({
                      ...notificationPrefs,
                      [item.key]: e.target.checked,
                    })
                  }
                />
                <span>{bn ? item.bn : item.en}</span>
              </label>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap gap-2.5">
        {onEnableNotificationsAndStorage && (
          <button
            type="button"
            onClick={() => void onEnableNotificationsAndStorage()}
            className="min-h-[42px] rounded-xl bg-[#092C44] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#0E3D5E] cursor-pointer"
          >
            {bn ? 'নোটিফিকেশন ও ক্যাশ সুরক্ষা চালু করুন' : 'Enable Alerts & Storage Guard'}
          </button>
        )}
        {onTestNotification && (
          <button
            type="button"
            onClick={() => void onTestNotification()}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            {bn ? 'টেস্ট নোটিফিকেশন' : 'Send Test'}
          </button>
        )}
      </div>

      {ambiencePrefs && onUpdateAmbiencePrefs && (
        <div className="pt-2 border-t border-slate-100">
          <MadrasaAppearanceCard
            prefs={ambiencePrefs}
            onChange={onUpdateAmbiencePrefs}
            lang={lang}
          />
        </div>
      )}
    </section>
  );
}
