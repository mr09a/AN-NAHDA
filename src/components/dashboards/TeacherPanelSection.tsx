// টিচার প্যানেল: সব শিক্ষক একসঙ্গে, প্রত্যেকের আলাদা কার্ড, গোল মিটিংয়ের জায়গা।
const TEACHERS = [
  { name: 'মোঃ শহিদুজ্জামান', duty: 'পরিচালক ও প্রধান শিক্ষক' },
  { name: 'নীলুফা', duty: 'প্লে শ্রেণী শিক্ষক' },
  { name: 'রেজাউল করিম', duty: 'নার্সারি শ্রেণী শিক্ষক · আরবি' },
  { name: 'উম্মে হাবিবা', duty: '১ম শ্রেণী শিক্ষক' },
  { name: 'ছাব্বির ইসলাম', duty: '২য় শ্রেণী শিক্ষক' },
  { name: 'জেরিন', duty: '৩য় শ্রেণী শিক্ষক' },
  { name: 'মোক্তার ইসলাম', duty: '৪র্থ শ্রেণী শিক্ষক' },
  { name: 'সেকেন্দার আলী', duty: '৫ম শ্রেণী শিক্ষক' },
  { name: 'আল আমিন', duty: '৬ষ্ঠ শ্রেণী শিক্ষক' },
  { name: 'দুলি আক্তার', duty: 'শিক্ষক' },
];

export function TeacherPanelSection({ lang }: { lang: 'bn' | 'en' }) {
  return (
    <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
      <h3 className="text-sm font-bold text-[#092C44]">
        {lang === 'bn' ? 'টিচার প্যানেল — সব শিক্ষক' : 'Teacher Panel — All Teachers'}
      </h3>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {TEACHERS.map((t) => (
          <div key={t.name} className="border border-slate-200 rounded-xl p-3 text-center space-y-1">
            <div className="mx-auto h-10 w-10 rounded-full bg-[#092C44] text-white flex items-center justify-center font-bold">
              {t.name.slice(0, 1)}
            </div>
            <p className="text-xs font-bold text-slate-800">{t.name}</p>
            <p className="text-[11px] text-slate-500">{t.duty}</p>
          </div>
        ))}
      </div>
      <div className="bg-[#092C44] text-white rounded-xl p-4 space-y-2">
        <h4 className="text-sm font-bold">{lang === 'bn' ? 'গোল মিটিং' : 'Round Meeting'}</h4>
        <p className="text-xs text-white/80">
          {lang === 'bn'
            ? 'সব শিক্ষক একসঙ্গে বসে রুটিন, পরীক্ষা আর ক্লাসের কাজ নিয়ে আলোচনার জায়গা। রুটিন পেজের ছক থেকে একসঙ্গে রুটিন তৈরি করুন।'
            : 'Sit together to discuss routine, exams and class work.'}
        </p>
      </div>
    </section>
  );
}
