import type { FeePaymentPayload } from '../../types/madrasa';

/**
 * Offline fee outbox. Fee receipts need a server transaction for the
 * receipt number, which cannot run offline — so offline payments are
 * stored on the device with their idempotency key and replayed once
 * when the network returns. Replay is safe: the same key maps to the
 * same payment document, so a retry can never double-charge.
 */
export interface QueuedFeePayment {
  workspaceId: string;
  actorName: string;
  hijriOffsetDays: number;
  payload: FeePaymentPayload;
  studentName: string;
  queuedAtMs: number;
}

const KEY = 'annahda_fee_outbox_v1';

export function loadFeeOutbox(): QueuedFeePayment[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function save(items: QueuedFeePayment[]): void {
  try {
    if (items.length) localStorage.setItem(KEY, JSON.stringify(items));
    else localStorage.removeItem(KEY);
  } catch {
    // storage full — caller still shows queued state via pending writes
  }
}

export function enqueueFeePayment(item: QueuedFeePayment): number {
  const items = loadFeeOutbox();
  const key = item.payload.idempotencyKey;
  if (key && items.some((x) => x.payload.idempotencyKey === key)) return items.length;
  items.push(item);
  save(items);
  return items.length;
}

export async function flushFeeOutbox(
  send: (item: QueuedFeePayment) => Promise<unknown>
): Promise<{ sent: number; remaining: number }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { sent: 0, remaining: loadFeeOutbox().length };
  }
  let items = loadFeeOutbox();
  let sent = 0;
  for (const item of [...items]) {
    try {
      await send(item);
      items = items.filter((x) => x !== item);
      save(items);
      sent += 1;
    } catch {
      break; // keep the rest queued, in order
    }
  }
  return { sent, remaining: items.length };
}
