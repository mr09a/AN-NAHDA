import type {
  GuardianRequest,
  GuardianRequestStatus,
  GuardianRequestType,
} from '../../types/madrasa';

export const GUARDIAN_REQUEST_TYPE_LABELS: Record<
  GuardianRequestType,
  { bn: string; en: string }
> = {
  feedback: { bn: 'মতামত / পরামর্শ', en: 'Feedback' },
  complaint: { bn: 'অভিযোগ', en: 'Complaint' },
  inquiry: { bn: 'সাধারণ জিজ্ঞাসা', en: 'Inquiry' },
  document: { bn: 'প্রত্যয়নপত্র / টিসি আবেদন', en: 'Certificate / TC Request' },
};

export const GUARDIAN_REQUEST_STATUS_LABELS: Record<
  GuardianRequestStatus,
  { bn: string; en: string }
> = {
  pending: { bn: 'অপেক্ষমাণ', en: 'Pending' },
  reviewed: { bn: 'পর্যালোচনায়', en: 'In Review' },
  resolved: { bn: 'সমাধান হয়েছে', en: 'Resolved' },
};

export function sortGuardianRequestsNewestFirst(items: GuardianRequest[]): GuardianRequest[] {
  return [...items].sort((a, b) => {
    const aTs = (a.createdAt as { toMillis?: () => number } | null)?.toMillis?.() ?? 0;
    const bTs = (b.createdAt as { toMillis?: () => number } | null)?.toMillis?.() ?? 0;
    if (bTs !== aTs) return bTs - aTs;
    return (b.dateKey || '').localeCompare(a.dateKey || '');
  });
}

export function countPendingGuardianRequests(items: GuardianRequest[]): number {
  return items.filter((item) => item.status === 'pending').length;
}
