import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId?: string;
}

const PORT = Number(process.env.PORT || 3000) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const ALLOWED_ROLES = new Set(['admin', 'head_teacher', 'moderator']);
const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);
const ALLOWED_LANGUAGES = new Set(['bn-BD', 'en-US']);
const PHONE_DIGITS_RE = /^\+?\d{8,16}$/;

const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const TTS_RATE_LIMIT_MAX = 20;
const TTS_RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_TTS_TEXT_LEN = 800;
const MAX_DISPATCH_BATCH = 100;

// Module-scope audioAi client configured on v1beta as required by @google/genai >= 3.0 for TTS.
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || '',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsRateBuckets = new Map<string, number[]>();

function loadFirebaseConfig(): FirebaseAppletConfig | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Partial<FirebaseAppletConfig>;
    if (!parsed.projectId || !parsed.apiKey) return null;
    return {
      projectId: String(parsed.projectId),
      apiKey: String(parsed.apiKey),
      firestoreDatabaseId: parsed.firestoreDatabaseId
        ? String(parsed.firestoreDatabaseId)
        : '(default)',
    };
  } catch {
    return null;
  }
}

const firebaseConfig = loadFirebaseConfig();

function isConfiguredSecret(value: string | undefined, placeholders: string[] = []): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return !placeholders.includes(trimmed);
}

function getGatewayStatus() {
  const rawProvider = (process.env.VOICE_GATEWAY_PROVIDER || '').trim().toLowerCase();
  const provider: 'twilio' | 'custom_obd' | 'none' =
    rawProvider === 'twilio'
      ? 'twilio'
      : rawProvider === 'custom_obd'
        ? 'custom_obd'
        : 'none';

  const missingFields: string[] = [];
  if (provider === 'twilio') {
    if (!isConfiguredSecret(process.env.TWILIO_ACCOUNT_SID)) missingFields.push('TWILIO_ACCOUNT_SID');
    if (!isConfiguredSecret(process.env.TWILIO_AUTH_TOKEN)) missingFields.push('TWILIO_AUTH_TOKEN');
    if (!isConfiguredSecret(process.env.TWILIO_FROM_NUMBER)) missingFields.push('TWILIO_FROM_NUMBER');
  } else if (provider === 'custom_obd') {
    if (!isConfiguredSecret(process.env.VOICE_GATEWAY_API_URL)) missingFields.push('VOICE_GATEWAY_API_URL');
    if (!isConfiguredSecret(process.env.VOICE_GATEWAY_API_KEY)) missingFields.push('VOICE_GATEWAY_API_KEY');
    if (!isConfiguredSecret(process.env.VOICE_GATEWAY_CALLER_ID)) missingFields.push('VOICE_GATEWAY_CALLER_ID');
  } else {
    missingFields.push('VOICE_GATEWAY_PROVIDER');
  }

  return {
    provider,
    configured: provider !== 'none' && missingFields.length === 0,
    missingFields,
  };
}

function isTtsConfigured(): boolean {
  return isConfiguredSecret(process.env.GEMINI_API_KEY, ['MY_GEMINI_API_KEY']);
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 20 ? token : null;
}

interface VerifiedCaller {
  uid: string;
  email: string;
  role: string;
  idToken: string;
}

async function verifyFirebaseIdToken(idToken: string): Promise<{ uid: string; email: string } | null> {
  if (!firebaseConfig) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; disabled?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.localId || user.disabled) return null;
    return {
      uid: user.localId,
      email: user.email || '',
    };
  } catch {
    return null;
  }
}

async function getFirestoreDoc(
  relativePath: string,
  idToken: string
): Promise<Record<string, { stringValue?: string }> | null> {
  if (!firebaseConfig) return null;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/${relativePath}`;
  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!resp.ok) return null;
    const body = (await resp.json()) as {
      fields?: Record<string, { stringValue?: string }>;
    };
    return body.fields || null;
  } catch {
    return null;
  }
}

async function requireAuthorizedStaff(
  req: Request,
  res: Response,
  workspaceId: string
): Promise<VerifiedCaller | null> {
  if (!VALID_ID_RE.test(workspaceId)) {
    res.status(400).json({ ok: false, error: 'Invalid workspaceId.' });
    return null;
  }
  const idToken = extractBearerToken(req);
  if (!idToken) {
    res.status(401).json({
      ok: false,
      error: 'Authentication required.',
      messageBn: 'এই কাজটি করতে প্রথমে লগইন করুন।',
    });
    return null;
  }
  const verified = await verifyFirebaseIdToken(idToken);
  if (!verified) {
    res.status(401).json({
      ok: false,
      error: 'Invalid or expired session.',
      messageBn: 'লগইন সেশনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে আবার লগইন করুন।',
    });
    return null;
  }

  // Verify role via Firestore REST API using caller's own ID token (enforces firestore.rules natively).
  const memberFields = await getFirestoreDoc(
    `workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(verified.uid)}`,
    idToken
  );
  const memberRole = (memberFields?.role?.stringValue || '').toLowerCase();
  const memberStatus = (memberFields?.status?.stringValue || 'active').toLowerCase();

  let effectiveRole = memberStatus !== 'suspended' ? memberRole : '';

  if (!ALLOWED_ROLES.has(effectiveRole)) {
    // Allow workspace owner bootstrap access.
    const wsFields = await getFirestoreDoc(
      `workspaces/${encodeURIComponent(workspaceId)}`,
      idToken
    );
    if (wsFields?.ownerId?.stringValue === verified.uid) {
      effectiveRole = 'admin';
    }
  }

  if (!ALLOWED_ROLES.has(effectiveRole)) {
    res.status(403).json({
      ok: false,
      error: 'Forbidden: staff role required.',
      messageBn: 'ভয়েস অ্যালার্ট ব্যবহারের অনুমতি কেবল অ্যাডমিন, প্রধান শিক্ষক ও মডারেটরের আছে।',
    });
    return null;
  }

  return {
    uid: verified.uid,
    email: verified.email,
    role: effectiveRole,
    idToken,
  };
}

function consumeTtsRateLimit(uid: string): boolean {
  const now = Date.now();
  const prev = (ttsRateBuckets.get(uid) || []).filter((ts) => now - ts < TTS_RATE_LIMIT_WINDOW_MS);
  if (prev.length >= TTS_RATE_LIMIT_MAX) {
    ttsRateBuckets.set(uid, prev);
    return false;
  }
  prev.push(now);
  ttsRateBuckets.set(uid, prev);
  return true;
}

function normalizePhoneForGateway(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-()]/g, '');
  if (!PHONE_DIGITS_RE.test(cleaned)) return null;
  if (cleaned.startsWith('+')) return cleaned;
  if (cleaned.startsWith('01') && cleaned.length === 11) return `+88${cleaned}`;
  if (cleaned.startsWith('8801') && cleaned.length === 13) return `+${cleaned}`;
  return cleaned.length >= 10 ? cleaned : null;
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function buildApiRouter() {
  const router = express.Router();

  router.get('/voice-alerts/status', async (req: Request, res: Response) => {
    const workspaceId = typeof req.query.workspaceId === 'string' ? req.query.workspaceId : '';
    const caller = await requireAuthorizedStaff(req, res, workspaceId);
    if (!caller) return;

    const gateway = getGatewayStatus();
    res.json({
      ok: true,
      ttsConfigured: isTtsConfigured(),
      ttsModel: TTS_MODEL,
      gatewayConfigured: gateway.configured,
      gatewayProvider: gateway.provider,
      gatewayMissingFields: gateway.missingFields,
      maxBatchSize: MAX_DISPATCH_BATCH,
      rateLimitPerMinute: TTS_RATE_LIMIT_MAX,
    });
  });

  router.post('/voice-alerts/tts', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      workspaceId?: unknown;
      text?: unknown;
      language?: unknown;
      voice?: unknown;
      style?: unknown;
    };

    const workspaceId = typeof body.workspaceId === 'string' ? body.workspaceId.trim() : '';
    const caller = await requireAuthorizedStaff(req, res, workspaceId);
    if (!caller) return;

    if (!isTtsConfigured()) {
      res.status(503).json({
        ok: false,
        code: 'tts_not_configured',
        messageBn: 'সার্ভারে GEMINI_API_KEY সেট করা নেই, তাই AI বাংলা ভয়েস তৈরি করা যাচ্ছে না।',
        messageEn: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    if (!consumeTtsRateLimit(caller.uid)) {
      res.status(429).json({
        ok: false,
        code: 'rate_limited',
        messageBn: 'এক মিনিটে সর্বোচ্চ ২০টি ভয়েস অডিও তৈরি করা যায়। অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করুন।',
        messageEn: 'Rate limit reached (max 20 TTS clips per minute). Please wait a moment.',
      });
      return;
    }

    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text || text.length > MAX_TTS_TEXT_LEN) {
      res.status(400).json({
        ok: false,
        code: 'invalid_text',
        messageBn: `বার্তাটি ১ থেকে ${MAX_TTS_TEXT_LEN} অক্ষরের মধ্যে হতে হবে।`,
        messageEn: `Message text must be between 1 and ${MAX_TTS_TEXT_LEN} characters.`,
      });
      return;
    }

    const languageRaw = typeof body.language === 'string' ? body.language : 'bn-BD';
    const language = ALLOWED_LANGUAGES.has(languageRaw) ? languageRaw : 'bn-BD';
    const voiceRaw = typeof body.voice === 'string' ? body.voice : 'Kore';
    const voice = ALLOWED_VOICES.has(voiceRaw) ? voiceRaw : 'Kore';
    const styleRaw =
      typeof body.style === 'string' && body.style.trim()
        ? body.style.trim().slice(0, 140)
        : language === 'bn-BD'
          ? 'Warm, respectful, clear Bangladeshi madrasa office voice announcement'
          : 'Warm, respectful, clear school office voice announcement';

    try {
      const interaction = await audioAi.interactions.create({
        model: TTS_MODEL,
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style: styleRaw,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language,
              voice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({
          ok: false,
          code: 'empty_audio',
          messageBn: 'ভয়েস অডিও তৈরি করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
          messageEn: 'Voice synthesis returned empty audio.',
        });
        return;
      }

      res.json({
        ok: true,
        mimeType: 'audio/wav',
        audioBase64: audio.data,
        voice,
        language,
        model: TTS_MODEL,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'TTS generation failed.';
      console.error('[voice-alerts/tts] Error:', message);
      res.status(502).json({
        ok: false,
        code: 'tts_failed',
        messageBn: 'AI ভয়েস তৈরিতে সমস্যা হয়েছে। একটু পরে আবার চেষ্টা করুন।',
        messageEn: 'Failed to synthesize voice audio. Please retry.',
      });
    }
  });

  router.post('/voice-alerts/dispatch', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      workspaceId?: unknown;
      campaignId?: unknown;
      language?: unknown;
      voice?: unknown;
      recipients?: unknown;
    };

    const workspaceId = typeof body.workspaceId === 'string' ? body.workspaceId.trim() : '';
    const campaignId = typeof body.campaignId === 'string' ? body.campaignId.trim() : '';
    const caller = await requireAuthorizedStaff(req, res, workspaceId);
    if (!caller) return;

    if (!VALID_ID_RE.test(campaignId)) {
      res.status(400).json({ ok: false, error: 'Invalid campaignId.' });
      return;
    }

    if (!Array.isArray(body.recipients) || body.recipients.length === 0) {
      res.status(400).json({ ok: false, error: 'At least one recipient is required.' });
      return;
    }
    if (body.recipients.length > MAX_DISPATCH_BATCH) {
      res.status(400).json({
        ok: false,
        error: `Batch limit exceeded (max ${MAX_DISPATCH_BATCH} recipients).`,
      });
      return;
    }

    const gateway = getGatewayStatus();
    if (!gateway.configured) {
      res.status(503).json({
        ok: false,
        configured: false,
        code: 'gateway_not_configured',
        provider: gateway.provider,
        missingFields: gateway.missingFields,
        messageBn:
          'স্বয়ংক্রিয় ফোন কল গেটওয়ে (Twilio / BD OBD API) এখনো সার্ভারে সংযুক্ত করা হয়নি। এখন আপনি ফ্রি স্মার্ট ডায়ালার কিউ ও AI ভয়েস প্রিভিউ ব্যবহার করতে পারবেন।',
        messageEn:
          'Automated Voice/OBD telephony gateway is not configured on the server. Use the free smart dialer queue and AI voice preview in the meantime.',
      });
      return;
    }

    const languageRaw = typeof body.language === 'string' ? body.language : 'bn-BD';
    const language = ALLOWED_LANGUAGES.has(languageRaw) ? languageRaw : 'bn-BD';

    const results: Array<{
      recipientId: string;
      status: 'queued' | 'failed';
      providerCallId?: string;
      error?: string;
    }> = [];

    for (const rawItem of body.recipients) {
      const item = (rawItem || {}) as {
        id?: unknown;
        phone?: unknown;
        message?: unknown;
      };
      const recipientId = typeof item.id === 'string' ? item.id.trim() : '';
      const rawPhone = typeof item.phone === 'string' ? item.phone.trim() : '';
      const message = typeof item.message === 'string' ? item.message.trim() : '';

      if (!VALID_ID_RE.test(recipientId) || !message || message.length > MAX_TTS_TEXT_LEN) {
        results.push({
          recipientId: recipientId || 'unknown',
          status: 'failed',
          error: 'Invalid recipient payload.',
        });
        continue;
      }

      const phone = normalizePhoneForGateway(rawPhone);
      if (!phone) {
        results.push({
          recipientId,
          status: 'failed',
          error: 'Invalid phone number.',
        });
        continue;
      }

      try {
        if (gateway.provider === 'twilio') {
          const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
          const token = process.env.TWILIO_AUTH_TOKEN!.trim();
          const from = process.env.TWILIO_FROM_NUMBER!.trim();
          const twiml = `<Response><Say language="${language}">${escapeXml(message)}</Say></Response>`;
          const form = new URLSearchParams({
            To: phone,
            From: from,
            Twiml: twiml,
          });
          const authHeader = `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`;
          const resp = await fetch(
            `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Calls.json`,
            {
              method: 'POST',
              headers: {
                Authorization: authHeader,
                'Content-Type': 'application/x-www-form-urlencoded',
              },
              body: form.toString(),
            }
          );
          if (!resp.ok) {
            results.push({ recipientId, status: 'failed', error: `Twilio HTTP ${resp.status}` });
            continue;
          }
          const payload = (await resp.json()) as { sid?: string };
          results.push({
            recipientId,
            status: 'queued',
            providerCallId: payload.sid || '',
          });
        } else {
          // Generic BD BTRC-approved OBD webhook adapter.
          const apiUrl = process.env.VOICE_GATEWAY_API_URL!.trim();
          const apiKey = process.env.VOICE_GATEWAY_API_KEY!.trim();
          const callerId = process.env.VOICE_GATEWAY_CALLER_ID!.trim();
          const resp = await fetch(apiUrl, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              campaignId,
              recipientId,
              to: phone,
              callerId,
              language,
              message,
            }),
          });
          if (!resp.ok) {
            results.push({ recipientId, status: 'failed', error: `Gateway HTTP ${resp.status}` });
            continue;
          }
          const payload = (await resp.json().catch(() => ({}))) as { callId?: string; id?: string };
          results.push({
            recipientId,
            status: 'queued',
            providerCallId: payload.callId || payload.id || '',
          });
        }
      } catch {
        results.push({ recipientId, status: 'failed', error: 'Gateway network error' });
      }
    }

    res.json({
      ok: true,
      configured: true,
      provider: gateway.provider,
      queuedCount: results.filter((r) => r.status === 'queued').length,
      failedCount: results.filter((r) => r.status === 'failed').length,
      results,
    });
  });

  return router;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '256kb' }));
  app.use('/api', buildApiRouter());

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ ok: false, error: 'API route not found.' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
