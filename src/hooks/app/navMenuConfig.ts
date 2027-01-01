// এই ফাইলটি অ্যাপের রোল-ভিত্তিক অনুমোদিত ট্যাব ও ন্যাভিগেশন মেনু তালিকা তৈরি করে।
import {
  Award,
  Banknote,
  Calendar,
  CalendarDays,
  ClipboardCheck,
  Clock,
  FileText,
  FileWarning,
  GraduationCap,
  LayoutDashboard,
  Mail,
  PhoneCall,
  Scale,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { UI_TEXT } from '../../lib/i18n';
import type {
  ActivePortalRole,
  ActiveTab,
  HolidayEntry,
  LangMode,
  RoutineEntry,
  StaffAccessRequest,
  StudentAdmission,
} from '../../types/madrasa';

export function getAllowedTabsForRole(displayRole: ActivePortalRole): ActiveTab[] {
  switch (displayRole) {
    case 'admin':
      return [
        'overview',
        'routine',
        'holidays',
        'fees',
        'accounts',
        'reports',
        'daily_log',
        'classes',
        'students',
        'missing_docs',
        'results',
        'messages',
        'voice_alerts',
        'change_requests',
        'complaints',
        'settings',
      ];
    case 'moderator':
      return [
        'overview',
        'fees',
        'accounts',
        'reports',
        'students',
        'missing_docs',
        'classes',
        'daily_log',
        'routine',
        'holidays',
        'messages',
        'voice_alerts',
      ];
    case 'head_teacher':
      return [
        'overview',
        'routine',
        'holidays',
        'fees',
        'accounts',
        'reports',
        'daily_log',
        'classes',
        'students',
        'missing_docs',
        'results',
        'messages',
        'voice_alerts',
        'change_requests',
        'complaints',
        'settings',
      ];
    case 'class_teacher':
    case 'subject_teacher':
      return [
        'overview',
        'classes',
        'students',
        'missing_docs',
        'results',
        'messages',
        'routine',
        'holidays',
        'daily_log',
        'change_requests',
        'complaints',
      ];
    case 'guardian':
      return ['overview', 'messages', 'fees', 'results', 'routine', 'holidays'];
    default:
      return ['overview', 'routine', 'holidays'];
  }
}

export function buildAllNavItems(params: {
  lang: LangMode;
  displayRole: ActivePortalRole;
  effectiveCanAdmin: boolean;
  routines: RoutineEntry[];
  holidays: HolidayEntry[];
  activeStudents: StudentAdmission[];
  missingDocsCount: number;
  unreadMessageCount: number;
  accessRequests: StaffAccessRequest[];
}): Array<{
  id: ActiveTab;
  label: string;
  icon: typeof LayoutDashboard;
  count?: number;
}> {
  const {
    lang,
    displayRole,
    effectiveCanAdmin,
    routines,
    holidays,
    activeStudents,
    missingDocsCount,
    unreadMessageCount,
    accessRequests,
  } = params;
  const t = UI_TEXT[lang];
  const pendingReqCount = accessRequests.filter((r) => r.status === 'pending').length;

  return [
    { id: 'overview', label: t.navOverview, icon: LayoutDashboard },
    {
      id: 'routine',
      label: t.navRoutine,
      icon: Calendar,
      count: routines.length > 0 ? routines.length : undefined,
    },
    {
      id: 'holidays',
      label: t.navHolidays,
      icon: CalendarDays,
      count: holidays.length > 0 ? holidays.length : undefined,
    },
    {
      id: 'fees',
      label:
        displayRole === 'guardian'
          ? lang === 'bn'
            ? 'বেতন ও রসিদ'
            : 'Fees & Receipts'
          : t.navFees,
      icon: Banknote,
    },
    { id: 'accounts', label: lang === 'bn' ? 'আয়-ব্যয়' : 'Income & Expense', icon: Scale },
    { id: 'reports', label: lang === 'bn' ? 'রসিদ ও রিপোর্ট' : 'Receipts & Report', icon: FileText },
    {
      id: 'daily_log',
      label:
        displayRole === 'class_teacher' || displayRole === 'subject_teacher'
          ? lang === 'bn'
            ? 'অ্যাক্টিভিটি লগ'
            : 'Activity Log'
          : lang === 'bn'
            ? 'অ্যাক্টিভিটি ও দৈনিক লগ'
            : 'Activity & Daily Log',
      icon: Clock,
    },
    { id: 'classes', label: t.navClasses, icon: GraduationCap },
    { id: 'students', label: t.navStudents, icon: Users, count: activeStudents.length },
    { id: 'missing_docs', label: t.navMissing, icon: FileWarning, count: missingDocsCount },
    {
      id: 'results',
      label:
        displayRole === 'guardian'
          ? lang === 'bn'
            ? 'ফলাফল ও রিপোর্ট কার্ড'
            : 'Results & Report Card'
          : t.navResults,
      icon: Award,
    },
    {
      id: 'messages',
      label: lang === 'bn' ? 'অভিভাবক বার্তা' : 'Guardian Messages',
      icon: Mail,
      count: unreadMessageCount > 0 ? unreadMessageCount : undefined,
    },
    {
      id: 'voice_alerts',
      label: lang === 'bn' ? 'ভয়েস ট্রায়াল (আলাদা)' : 'Voice Trial (Lab)',
      icon: PhoneCall,
    },
    {
      id: 'change_requests',
      label: lang === 'bn' ? 'পরিবর্তন আবেদন' : 'Change Requests',
      icon: ClipboardCheck,
    },
    {
      id: 'complaints',
      label: lang === 'bn' ? 'অভিযোগ কেন্দ্র (বেনামি)' : 'Anonymous Complaints',
      icon: ShieldCheck,
    },
    {
      id: 'settings',
      label: t.navSettings,
      icon: Settings,
      count: effectiveCanAdmin && pendingReqCount > 0 ? pendingReqCount : undefined,
    },
  ];
}
