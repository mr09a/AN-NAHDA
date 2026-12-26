// এই ফাইলটি ব্যবহারকারীর রোল অনুযায়ী উপযুক্ত ড্যাশবোর্ড (অভিভাবক, প্রধান শিক্ষক, বিষয় শিক্ষক, শ্রেণি শিক্ষক, দর্শক, মডারেটর বা অ্যাডমিন) দেখায়।
export type { RoleDashboardProps } from './dashboards/shared';
import type { RoleDashboardProps } from './dashboards/shared';
import { useRoleDashboardData } from './dashboards/useRoleDashboardData';
import { GuardianDashboard } from './dashboards/GuardianDashboard';
import { HeadTeacherDashboard } from './dashboards/HeadTeacherDashboard';
import { SubjectTeacherDashboard } from './dashboards/SubjectTeacherDashboard';
import { ClassTeacherDashboard } from './dashboards/ClassTeacherDashboard';
import { ViewerDashboard } from './dashboards/ViewerDashboard';
import { ModeratorDashboard } from './dashboards/ModeratorDashboard';
import { AdminDashboard } from './dashboards/AdminDashboard';

export function RoleDashboards(props: RoleDashboardProps) {
  const ctx = useRoleDashboardData(props);
  if (props.portalRole === 'guardian') return <GuardianDashboard ctx={ctx} />;
  if (props.portalRole === 'head_teacher') return <HeadTeacherDashboard ctx={ctx} />;
  if (props.portalRole === 'subject_teacher') return <SubjectTeacherDashboard ctx={ctx} />;
  if (props.portalRole === 'class_teacher') return <ClassTeacherDashboard ctx={ctx} />;
  if (props.portalRole === 'viewer') return <ViewerDashboard ctx={ctx} />;
  if (props.portalRole === 'moderator') return <ModeratorDashboard ctx={ctx} />;
  return <AdminDashboard ctx={ctx} />;
}
