/**
 * Public madrasa information taken from the official admission poster:
 * the features list and the class-wise fee structure.
 *
 * Poster rates are the displayed default. Once an admin saves the fee
 * structure from the app (which writes sessionFee/developmentFee too),
 * the admin-saved rates take over — see getClassFeeRates in i18n.ts.
 */

export interface PosterFeeRow {
  classId: string;
  nameBn: string;
  nameEn: string;
  admissionFee: number;
  sessionFee: number;
  developmentFee: number;
  monthlyFee: number;
}

export const POSTER_FEE_STRUCTURE: PosterFeeRow[] = [
  { classId: 'play', nameBn: 'প্লে-গ্রুপ', nameEn: 'Play Group', admissionFee: 600, sessionFee: 500, developmentFee: 500, monthlyFee: 600 },
  { classId: 'nursery', nameBn: 'নার্সারি', nameEn: 'Nursery', admissionFee: 600, sessionFee: 500, developmentFee: 500, monthlyFee: 600 },
  { classId: 'class-1', nameBn: 'প্রথম শ্রেণি', nameEn: 'Class 1', admissionFee: 650, sessionFee: 500, developmentFee: 500, monthlyFee: 650 },
  { classId: 'class-2', nameBn: 'দ্বিতীয় শ্রেণি', nameEn: 'Class 2', admissionFee: 650, sessionFee: 500, developmentFee: 500, monthlyFee: 650 },
  { classId: 'class-3', nameBn: 'তৃতীয় শ্রেণি', nameEn: 'Class 3', admissionFee: 700, sessionFee: 500, developmentFee: 500, monthlyFee: 700 },
  { classId: 'class-4', nameBn: 'চতুর্থ শ্রেণি', nameEn: 'Class 4', admissionFee: 700, sessionFee: 500, developmentFee: 500, monthlyFee: 700 },
  { classId: 'class-5', nameBn: 'পঞ্চম শ্রেণি', nameEn: 'Class 5', admissionFee: 800, sessionFee: 500, developmentFee: 500, monthlyFee: 800 },
  { classId: 'class-6', nameBn: 'ষষ্ঠ শ্রেণি', nameEn: 'Class 6', admissionFee: 800, sessionFee: 500, developmentFee: 500, monthlyFee: 800 },
  { classId: 'class-7', nameBn: 'সপ্তম শ্রেণি', nameEn: 'Class 7', admissionFee: 850, sessionFee: 500, developmentFee: 500, monthlyFee: 850 },
  { classId: 'class-8', nameBn: 'অষ্টম শ্রেণি', nameEn: 'Class 8', admissionFee: 850, sessionFee: 500, developmentFee: 500, monthlyFee: 850 },
  { classId: 'class-9', nameBn: 'নবম শ্রেণি', nameEn: 'Class 9', admissionFee: 1000, sessionFee: 500, developmentFee: 500, monthlyFee: 1000 },
  { classId: 'class-10', nameBn: 'দশম শ্রেণি', nameEn: 'Class 10', admissionFee: 1000, sessionFee: 500, developmentFee: 500, monthlyFee: 1000 },
];

export function posterFeeRowForClass(classId: string | undefined): PosterFeeRow | undefined {
  if (!classId) return undefined;
  return POSTER_FEE_STRUCTURE.find((row) => row.classId === classId);
}

export const MADRASA_FEATURES: Array<{ bn: string; en: string }> = [
  { bn: 'আধুনিক শিক্ষার সাথে ইসলামিক শিক্ষার সমন্বয়', en: 'Modern education combined with Islamic education' },
  { bn: 'সুন্দর ও নিরিবিলি পরিবেশে পাঠদান', en: 'Teaching in a beautiful, quiet environment' },
  { bn: 'গরীব ও মেধাবীদের জন্য বিশেষ ছাড়', en: 'Special concessions for poor and meritorious students' },
  { bn: 'দুর্বল ছাত্র-ছাত্রীদের বিশেষ গুরুত্ব প্রদান', en: 'Special attention for weaker students' },
  { bn: 'অভিজ্ঞ শিক্ষক-শিক্ষিকা দ্বারা পাঠদান', en: 'Teaching by experienced teachers' },
  { bn: 'শিক্ষার্থীদের নৈতিক মানোন্নয়নে বিশেষ তদারকি', en: 'Special care for students’ moral development' },
  { bn: 'সহজ ও উন্নত যোগাযোগ ব্যবস্থা', en: 'Easy and improved communication system' },
  { bn: 'সাপ্তাহিক ও মাসিক পরীক্ষার ব্যবস্থা', en: 'Weekly and monthly examinations' },
  { bn: '৫ম ও ৮ম শ্রেণির বৃত্তির জন্য স্পেশাল ব্যাচ গঠন', en: 'Special scholarship batches for Class 5 and 8' },
  { bn: 'সিসিটিভি ক্যামেরার আওতাভুক্ত ও সার্বক্ষণিক পর্যবেক্ষণাধীন প্রতিষ্ঠান', en: 'CCTV-covered campus under round-the-clock supervision' },
  { bn: 'সুন্দর হাতের লিখার প্রতি বিশেষ গুরুত্ব প্রদান', en: 'Special emphasis on beautiful handwriting' },
  { bn: '৬ষ্ঠ থেকে দাখিল (১০ম) শ্রেণী পর্যন্ত ১০০% উপবৃত্তি প্রদান', en: '100% stipend from Class 6 to Dakhil (Class 10)' },
  { bn: 'কম্পিউটার ও তথ্য প্রযুক্তি শিক্ষা বাধ্যতামূলক', en: 'Compulsory computer and ICT education' },
  { bn: 'শারীরিক শাস্তি নয়, আদর স্নেহ ও উন্নত পাঠদানের মাধ্যমে গড়ে তোলা', en: 'No physical punishment — raised with love, care and quality teaching' },
  { bn: 'শিক্ষার্থীদের নিরাপদ যাতায়াত ও সুশৃঙ্খল নিজস্ব পরিবহন সুবিধা', en: 'Safe travel with the madrasa’s own disciplined transport' },
];
