// এই ফাইলটি সব বড় ভিউ কম্পোনেন্টকে নামকৃত এক্সপোর্টসহ React.lazy দিয়ে আলাদা চাঙ্কে লোড করে।
import { lazy } from 'react';

export const OverviewAndClassesView = lazy(() =>
  import('../OverviewAndClassesView').then((m) => ({ default: m.OverviewAndClassesView }))
);

export const StudentsAndMissingView = lazy(() =>
  import('../StudentsAndMissingView').then((m) => ({ default: m.StudentsAndMissingView }))
);

export const ExamResultsView = lazy(() =>
  import('../ExamResultsView').then((m) => ({ default: m.ExamResultsView }))
);

export const FeesView = lazy(() =>
  import('../FeesView').then((m) => ({ default: m.FeesView }))
);

export const AccountsView = lazy(() =>
  import('../AccountsView').then((m) => ({ default: m.AccountsView }))
);

export const ReportsView = lazy(() =>
  import('../ReportsView').then((m) => ({ default: m.ReportsView }))
);

export const RoutineView = lazy(() =>
  import('../RoutineView').then((m) => ({ default: m.RoutineView }))
);

export const HolidaysAndNoticesView = lazy(() =>
  import('../HolidaysAndNoticesView').then((m) => ({ default: m.HolidaysAndNoticesView }))
);

export const DailyLogView = lazy(() =>
  import('../DailyLogView').then((m) => ({ default: m.DailyLogView }))
);

export const GuardianMessagesView = lazy(() =>
  import('../GuardianMessagesView').then((m) => ({ default: m.GuardianMessagesView }))
);

export const SettingsView = lazy(() =>
  import('../SettingsView').then((m) => ({ default: m.SettingsView }))
);

export const ClassChangeRequestsView = lazy(() =>
  import('../ClassChangeRequestsView').then((m) => ({ default: m.ClassChangeRequestsView }))
);

export const TeacherComplaintsView = lazy(() =>
  import('../TeacherComplaintsView').then((m) => ({ default: m.TeacherComplaintsView }))
);

export const VoiceAlertsView = lazy(() =>
  import('../VoiceAlertsView').then((m) => ({ default: m.VoiceAlertsView }))
);

