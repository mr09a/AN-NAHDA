/** Deleted/archived students stay restorable for 30 days (Admin trash). */
export const TRASH_RETENTION_DAYS = 30;

export function trashDaysLeft(
  archivedAt: unknown,
  nowMs: number = Date.now()
): number | null {
  let ms: number | null = null;
  if (typeof archivedAt === 'string') ms = new Date(archivedAt).getTime();
  else if (archivedAt && typeof archivedAt === 'object') {
    const v = archivedAt as { toDate?: () => Date; seconds?: number };
    if (typeof v.toDate === 'function') ms = v.toDate().getTime();
    else if (typeof v.seconds === 'number') ms = v.seconds * 1000;
  }
  if (ms === null || !Number.isFinite(ms)) return null;
  const elapsedDays = Math.floor((nowMs - ms) / 86_400_000);
  return Math.max(0, TRASH_RETENTION_DAYS - elapsedDays);
}
