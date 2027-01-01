// এই ফাইলটি ভয়েস অ্যালার্টের Firestore সংরক্ষণ এবং সার্ভার API (Gemini TTS ও OBD গেটওয়ে) কল পরিচালনা করে।
import {
  collection,
  doc,
  limit,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  fsGetDocs,
  fsUpdateDoc,
  generateCleanId,
  sanitizeText,
} from './firestoreCounted';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import {
  computeCampaignCounts,
  normalizeDialablePhone,
  type VoiceAlertCampaign,
  type VoiceAlertCategory,
  type VoiceAlertLanguage,
  type VoiceAlertMode,
  type VoiceAlertRecipient,
  type VoiceAlertRecipientStatus,
  type VoiceAlertServerStatus,
  type VoiceAlertVoice,
} from '../voiceAlerts';

const CAMPAIGNS_COL = 'voiceAlertCampaigns';
const RECIPIENTS_COL = 'voiceAlertRecipients';

async function getIdTokenOrThrow(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('এই কাজটি করতে প্রথমে লগইন করুন।');
  }
  return user.getIdToken();
}

export async function fetchVoiceAlertServerStatus(
  workspaceId: string
): Promise<VoiceAlertServerStatus> {
  const token = await getIdTokenOrThrow();
  const resp = await fetch(
    `/api/voice-alerts/status?workspaceId=${encodeURIComponent(workspaceId)}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  const data = (await resp.json().catch(() => ({}))) as Partial<VoiceAlertServerStatus> & {
    messageBn?: string;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    throw new Error(data.messageBn || data.error || 'সার্ভারের অবস্থা যাচাই করা যায়নি।');
  }
  return {
    ok: true,
    ttsConfigured: Boolean(data.ttsConfigured),
    ttsModel: data.ttsModel || 'gemini-3.8-flash-lite-tts',
    gatewayConfigured: Boolean(data.gatewayConfigured),
    gatewayProvider: data.gatewayProvider || 'none',
    gatewayMissingFields: Array.isArray(data.gatewayMissingFields) ? data.gatewayMissingFields : [],
    maxBatchSize: Number(data.maxBatchSize || 100),
    rateLimitPerMinute: Number(data.rateLimitPerMinute || 20),
  };
}

export async function synthesizeVoiceAudio(input: {
  workspaceId: string;
  text: string;
  language: VoiceAlertLanguage;
  voice: VoiceAlertVoice;
  style?: string;
}): Promise<{ audioBase64: string; mimeType: string; model: string }> {
  const token = await getIdTokenOrThrow();
  const resp = await fetch('/api/voice-alerts/tts', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      workspaceId: input.workspaceId,
      text: input.text,
      language: input.language === 'bn' ? 'bn-BD' : 'en-US',
      voice: input.voice,
      style: input.style,
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    audioBase64?: string;
    mimeType?: string;
    model?: string;
    messageBn?: string;
    messageEn?: string;
  };
  if (!resp.ok || !data.ok || !data.audioBase64) {
    throw new Error(data.messageBn || data.messageEn || 'বাংলা AI ভয়েস তৈরি করা যায়নি।');
  }
  return {
    audioBase64: data.audioBase64,
    mimeType: data.mimeType || 'audio/wav',
    model: data.model || 'gemini-3.8-flash-lite-tts',
  };
}

export interface GatewayDispatchResultItem {
  recipientId: string;
  status: 'queued' | 'failed';
  providerCallId?: string;
  error?: string;
}

export interface GatewayDispatchResponse {
  ok: boolean;
  configured: boolean;
  code?: string;
  provider?: string;
  queuedCount?: number;
  failedCount?: number;
  messageBn?: string;
  messageEn?: string;
  results?: GatewayDispatchResultItem[];
}

export async function dispatchVoiceGatewayBatch(input: {
  workspaceId: string;
  campaignId: string;
  language: VoiceAlertLanguage;
  voice: VoiceAlertVoice;
  recipients: Array<{ id: string; phone: string; message: string }>;
}): Promise<GatewayDispatchResponse> {
  const token = await getIdTokenOrThrow();
  const resp = await fetch('/api/voice-alerts/dispatch', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      workspaceId: input.workspaceId,
      campaignId: input.campaignId,
      language: input.language === 'bn' ? 'bn-BD' : 'en-US',
      voice: input.voice,
      recipients: input.recipients,
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as GatewayDispatchResponse;
  return {
    ok: Boolean(resp.ok && data.ok),
    configured: Boolean(data.configured),
    code: data.code,
    provider: data.provider,
    queuedCount: data.queuedCount,
    failedCount: data.failedCount,
    messageBn: data.messageBn,
    messageEn: data.messageEn,
    results: Array.isArray(data.results) ? data.results : [],
  };
}

export async function listVoiceAlertCampaigns(
  workspaceId: string
): Promise<VoiceAlertCampaign[]> {
  const q = query(
    collection(db, 'workspaces', workspaceId, CAMPAIGNS_COL),
    orderBy('createdAt', 'desc'),
    limit(50)
  );
  const snap = await fsGetDocs(q);
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<VoiceAlertCampaign, 'id'>),
  }));
}

export async function listVoiceAlertRecipients(
  workspaceId: string,
  campaignId: string
): Promise<VoiceAlertRecipient[]> {
  const q = query(
    collection(db, 'workspaces', workspaceId, RECIPIENTS_COL),
    where('campaignId', '==', campaignId),
    limit(500)
  );
  const snap = await fsGetDocs(q);
  const rows = snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<VoiceAlertRecipient, 'id'>),
  }));
  rows.sort((a, b) => {
    if (a.className !== b.className) return a.className.localeCompare(b.className, 'bn');
    return (a.classRoll || 0) - (b.classRoll || 0);
  });
  return rows;
}

export interface CreateVoiceCampaignInput {
  title: string;
  category: VoiceAlertCategory;
  language: VoiceAlertLanguage;
  templateText: string;
  voice: VoiceAlertVoice;
  mode: VoiceAlertMode;
  dateKey: string;
  recipients: Array<{
    studentId: string;
    studentName: string;
    classId: string;
    className: string;
    classRoll: number;
    guardianName: string;
    phone: string;
    dueAmount: number;
    finalMessage: string;
  }>;
}

export async function createVoiceAlertCampaignWithRecipients(
  workspaceId: string,
  actor: {
    uid: string;
    name: string;
    email: string;
    role: 'admin' | 'head_teacher' | 'moderator';
    hijriOffsetDays?: number;
  },
  input: CreateVoiceCampaignInput
): Promise<{ campaign: VoiceAlertCampaign; recipients: VoiceAlertRecipient[] }> {
  const campaignId = generateCleanId('vac');
  const preparedRecipients: VoiceAlertRecipient[] = input.recipients.map((r) => {
    const cleanPhone = normalizeDialablePhone(r.phone);
    const initialStatus: VoiceAlertRecipientStatus = cleanPhone ? 'pending' : 'no_phone';
    return {
      id: generateCleanId('var'),
      campaignId,
      studentId: r.studentId,
      studentName: sanitizeText(r.studentName, 120) || 'ছাত্র',
      classId: r.classId,
      className: sanitizeText(r.className, 80),
      classRoll: Math.max(0, Math.min(5000, Math.round(Number(r.classRoll) || 0))),
      guardianName: sanitizeText(r.guardianName, 120),
      phone: sanitizeText(cleanPhone || r.phone, 25),
      dueAmount: Math.max(0, Math.min(500000, Math.round(Number(r.dueAmount) || 0))),
      finalMessage: sanitizeText(r.finalMessage, 800) || sanitizeText(input.templateText, 800),
      status: initialStatus,
      attempts: 0,
      providerCallId: '',
      lastNote: '',
    };
  });

  const counts = computeCampaignCounts(preparedRecipients);

  const campaignPayload: Omit<VoiceAlertCampaign, 'id'> = {
    title: sanitizeText(input.title, 160) || 'ভয়েস অ্যালার্ট ক্যাম্পেইন',
    category: input.category,
    language: input.language,
    templateText: sanitizeText(input.templateText, 800),
    voice: input.voice,
    mode: input.mode,
    status: counts.status,
    totalCount: counts.totalCount,
    noPhoneCount: counts.noPhoneCount,
    answeredCount: counts.answeredCount,
    missedCount: counts.missedCount,
    busyCount: counts.busyCount,
    failedCount: counts.failedCount,
    queuedCount: counts.queuedCount,
    createdByUid: actor.uid,
    createdByName: sanitizeText(actor.name, 120) || 'মাদ্রাসা অফিস',
    createdByRole: actor.role,
    dateKey: input.dateKey,
  };

  // Write campaign doc + recipients in chunks <= 400 ops (Firestore batch cap is 500).
  const firstBatch = writeBatch(db);
  firstBatch.set(doc(db, 'workspaces', workspaceId, CAMPAIGNS_COL, campaignId), {
    ...campaignPayload,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const firstChunk = preparedRecipients.slice(0, 350);
  for (const r of firstChunk) {
    const { id, ...rest } = r;
    firstBatch.set(doc(db, 'workspaces', workspaceId, RECIPIENTS_COL, id), {
      ...rest,
      lastCalledAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await firstBatch.commit();

  for (let i = 350; i < preparedRecipients.length; i += 400) {
    const batch = writeBatch(db);
    const slice = preparedRecipients.slice(i, i + 400);
    for (const r of slice) {
      const { id, ...rest } = r;
      batch.set(doc(db, 'workspaces', workspaceId, RECIPIENTS_COL, id), {
        ...rest,
        lastCalledAt: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  }

  void logWorkspaceActivity(workspaceId, {
    moduleKey: 'messages',
    locationBn: 'ভয়েস অ্যালার্ট কেন্দ্র',
    locationEn: 'Voice Alert Center',
    actionType: 'message',
    targetId: campaignId,
    targetLabel: campaignPayload.title,
    summaryBn: `ভয়েস অ্যালার্ট তৈরি হয়েছে: "${campaignPayload.title}" (${counts.totalCount} জন, নম্বর নেই ${counts.noPhoneCount} জন)।`,
    summaryEn: `Created voice alert campaign "${campaignPayload.title}" (${counts.totalCount} recipients, ${counts.noPhoneCount} missing phone).`,
    scope: 'office',
    actorUid: actor.uid,
    actorName: actor.name,
    actorEmail: actor.email,
    actorRole: actor.role,
    hijriOffsetDays: actor.hijriOffsetDays,
  });

  return {
    campaign: { id: campaignId, ...campaignPayload },
    recipients: preparedRecipients,
  };
}

export async function updateVoiceAlertRecipientStatus(
  workspaceId: string,
  recipient: VoiceAlertRecipient,
  nextStatus: VoiceAlertRecipientStatus,
  opts?: {
    incrementAttempt?: boolean;
    providerCallId?: string;
    lastNote?: string;
  }
): Promise<VoiceAlertRecipient> {
  const attempts = Math.min(
    50,
    Math.max(0, recipient.attempts + (opts?.incrementAttempt ? 1 : 0))
  );
  const providerCallId = sanitizeText(opts?.providerCallId ?? recipient.providerCallId, 128);
  const lastNote = sanitizeText(opts?.lastNote ?? recipient.lastNote, 300);

  const patch: Record<string, unknown> = {
    campaignId: recipient.campaignId,
    studentId: recipient.studentId,
    studentName: recipient.studentName,
    classId: recipient.classId,
    className: recipient.className,
    classRoll: recipient.classRoll,
    guardianName: recipient.guardianName,
    phone: recipient.phone,
    dueAmount: recipient.dueAmount,
    finalMessage: recipient.finalMessage,
    status: nextStatus,
    attempts,
    providerCallId,
    lastNote,
    updatedAt: serverTimestamp(),
  };

  if (opts?.incrementAttempt || nextStatus === 'answered' || nextStatus === 'missed' || nextStatus === 'busy') {
    patch.lastCalledAt = serverTimestamp();
  }

  await fsUpdateDoc(doc(db, 'workspaces', workspaceId, RECIPIENTS_COL, recipient.id), patch);

  return {
    ...recipient,
    status: nextStatus,
    attempts,
    providerCallId,
    lastNote,
  };
}

export async function syncCampaignCounts(
  workspaceId: string,
  campaign: VoiceAlertCampaign,
  recipients: VoiceAlertRecipient[],
  modeOverride?: VoiceAlertMode
): Promise<VoiceAlertCampaign> {
  const counts = computeCampaignCounts(recipients);
  const mode = modeOverride || campaign.mode;
  await fsUpdateDoc(doc(db, 'workspaces', workspaceId, CAMPAIGNS_COL, campaign.id), {
    title: campaign.title,
    category: campaign.category,
    language: campaign.language,
    templateText: campaign.templateText,
    voice: campaign.voice,
    mode,
    status: counts.status,
    totalCount: counts.totalCount,
    noPhoneCount: counts.noPhoneCount,
    answeredCount: counts.answeredCount,
    missedCount: counts.missedCount,
    busyCount: counts.busyCount,
    failedCount: counts.failedCount,
    queuedCount: counts.queuedCount,
    createdByUid: campaign.createdByUid,
    createdByName: campaign.createdByName,
    createdByRole: campaign.createdByRole,
    dateKey: campaign.dateKey,
    updatedAt: serverTimestamp(),
  });
  return {
    ...campaign,
    mode,
    status: counts.status,
    totalCount: counts.totalCount,
    noPhoneCount: counts.noPhoneCount,
    answeredCount: counts.answeredCount,
    missedCount: counts.missedCount,
    busyCount: counts.busyCount,
    failedCount: counts.failedCount,
    queuedCount: counts.queuedCount,
  };
}
