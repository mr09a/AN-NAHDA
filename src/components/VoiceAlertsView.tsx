// এই ফাইলটি মূল অ্যাপ থেকে সম্পূর্ণ আলাদা রাখা "ভয়েস ট্রায়াল কেন্দ্র" — প্রতিটি শ্রেণির জন্য আলাদা আলাদা দরজা এবং ডাউনলোড ছাড়াই সরাসরি অ্যাপে বাংলা AI ভয়েস শোনার সুবিধা।
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  DoorOpen,
  ExternalLink,
  FlaskConical,
  History,
  Loader2,
  MessageCircle,
  Phone,
  PhoneCall,
  PhoneMissed,
  PhoneOff,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Volume2,
} from 'lucide-react';
import type {
  AcademicClass,
  ActivePortalRole,
  FeePayment,
  LangMode,
  StudentAdmission,
} from '../types/madrasa';
import { todayLocalDateKey } from '../lib/calendar';
import { isDuesActiveStudent, summarizeOutstandingDues } from '../lib/dues';
import {
  VOICE_ALERT_CATEGORIES,
  VOICE_ALERT_MAX_TEXT_LEN,
  VOICE_ALERT_TOKENS,
  VOICE_ALERT_VOICES,
  computeCampaignCounts,
  formatSmsHref,
  formatTelHref,
  formatWhatsAppHref,
  getCurrentMonthLabel,
  getRecipientStatusLabel,
  getVoiceCategoryMeta,
  normalizeDialablePhone,
  renderVoiceTemplate,
  sanitizeVoiceFilename,
  type VoiceAlertCampaign,
  type VoiceAlertCategory,
  type VoiceAlertLanguage,
  type VoiceAlertRecipient,
  type VoiceAlertRecipientStatus,
  type VoiceAlertServerStatus,
  type VoiceAlertVoice,
} from '../lib/voiceAlerts';
import {
  createVoiceAlertCampaignWithRecipients,
  fetchVoiceAlertServerStatus,
  listVoiceAlertCampaigns,
  listVoiceAlertRecipients,
  syncCampaignCounts,
  synthesizeVoiceAudio,
  updateVoiceAlertRecipientStatus,
} from '../lib/workspace/voiceAlertsService';
import { DirectVoicePlayer } from './voice/DirectVoicePlayer';

interface VoiceAlertsViewProps {
  workspaceId: string;
  madrasaNameBn: string;
  madrasaNameEn: string;
  academicYear: string;
  classes: AcademicClass[];
  students: StudentAdmission[];
  feePayments: FeePayment[];
  displayRole: ActivePortalRole;
  currentUserUid: string;
  currentUserName: string;
  currentUserEmail: string;
  hijriOffsetDays?: number;
  lang: LangMode;
  initialCategory?: VoiceAlertCategory;
  onOpenMissingPhoneTab: () => void;
  onNotify: (msg: string) => void;
}

type ClassRoomTab = 'listen' | 'queue';

interface CachedClip {
  base64: string;
  mimeType: string;
  playKey: number;
}

export function VoiceAlertsView({
  workspaceId,
  madrasaNameBn,
  madrasaNameEn,
  academicYear,
  classes,
  students,
  feePayments,
  displayRole,
  currentUserUid,
  currentUserName,
  currentUserEmail,
  hijriOffsetDays = 0,
  lang,
  initialCategory = 'due',
  onOpenMissingPhoneTab,
  onNotify,
}: VoiceAlertsViewProps) {
  const bn = lang === 'bn';
  const todayKey = useMemo(() => todayLocalDateKey(), []);
  const currentPeriodKey = todayKey.slice(0, 7);
  const currentMonthLabel = useMemo(() => getCurrentMonthLabel(todayKey, lang), [todayKey, lang]);
  const madrasaDisplayName = bn ? madrasaNameBn : madrasaNameEn || madrasaNameBn;

  const canManage =
    displayRole === 'admin' || displayRole === 'head_teacher' || displayRole === 'moderator';

  // Isolated class door navigation: null = all class doors grid, string = opened single class room.
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [roomTab, setRoomTab] = useState<ClassRoomTab>('listen');

  const [serverStatus, setServerStatus] = useState<VoiceAlertServerStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState('');

  // Composer state inside the opened class door
  const [category, setCategory] = useState<VoiceAlertCategory>(initialCategory);
  const [voiceLang, setVoiceLang] = useState<VoiceAlertLanguage>(bn ? 'bn' : 'en');
  const [voice, setVoice] = useState<VoiceAlertVoice>('Kore');
  const [title, setTitle] = useState(() =>
    bn ? getVoiceCategoryMeta(initialCategory).titleBn : getVoiceCategoryMeta(initialCategory).titleEn
  );
  const [templateText, setTemplateText] = useState(() =>
    bn
      ? getVoiceCategoryMeta(initialCategory).templateBn
      : getVoiceCategoryMeta(initialCategory).templateEn
  );
  const [dateLabel, setDateLabel] = useState(todayKey);
  const [onlyDues, setOnlyDues] = useState(initialCategory === 'due');
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [previewStudentId, setPreviewStudentId] = useState<string | null>(null);
  const [creatingCampaign, setCreatingCampaign] = useState(false);

  // Direct in-app listener cache (raw base64 WAV decoded via Web Audio API — no download needed!)
  const [previewClip, setPreviewClip] = useState<CachedClip | null>(null);
  const [previewGenerating, setPreviewGenerating] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [clipLoadingId, setClipLoadingId] = useState<string | null>(null);
  const [studentClips, setStudentClips] = useState<Record<string, CachedClip>>({});
  const [deviceSpeaking, setDeviceSpeaking] = useState(false);

  // Campaigns & Queue state (strictly scoped to the opened class door)
  const [campaigns, setCampaigns] = useState<VoiceAlertCampaign[]>([]);
  const [campaignsLoading, setCampaignsLoading] = useState(true);
  const [activeCampaignId, setActiveCampaignId] = useState<string | null>(null);
  const [recipients, setRecipients] = useState<VoiceAlertRecipient[]>([]);
  const [recipientsLoading, setRecipientsLoading] = useState(false);
  const [queueSearch, setQueueSearch] = useState('');
  const [queueStatusFilter, setQueueStatusFilter] = useState<VoiceAlertRecipientStatus | 'all' | 'retry'>('all');
  const [busyRecipientId, setBusyRecipientId] = useState<string | null>(null);

  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => (a.order ?? 99) - (b.order ?? 99)),
    [classes]
  );

  const classMap = useMemo(() => new Map(sortedClasses.map((c) => [c.id, c])), [sortedClasses]);

  const activeStudents = useMemo(
    () =>
      students.filter((s) => isDuesActiveStudent(s, academicYear)).sort((a, b) => {
        return (a.classRoll || 9999) - (b.classRoll || 9999);
      }),
    [students, academicYear]
  );

  const duesSummary = useMemo(
    () =>
      summarizeOutstandingDues({
        students,
        classes,
        feePayments,
        periodKey: currentPeriodKey,
        academicYear,
      }),
    [students, classes, feePayments, currentPeriodKey, academicYear]
  );

  // Per-class door summaries (so every class has its own independent door card).
  const classDoors = useMemo(() => {
    return sortedClasses.map((cls) => {
      const clsStudents = activeStudents.filter((s) => s.classId === cls.id);
      let dueCount = 0;
      let dueAmount = 0;
      let noPhoneCount = 0;
      for (const s of clsStudents) {
        const d = duesSummary.byStudentId.get(s.id) || 0;
        if (d > 0) {
          dueCount += 1;
          dueAmount += d;
        }
        if (!normalizeDialablePhone(s.guardianPhone)) {
          noPhoneCount += 1;
        }
      }
      return {
        cls,
        studentCount: clsStudents.length,
        dueCount,
        dueAmount,
        noPhoneCount,
      };
    });
  }, [sortedClasses, activeStudents, duesSummary]);

  const selectedClass = selectedClassId ? classMap.get(selectedClassId) || null : null;

  const classStudents = useMemo(() => {
    if (!selectedClassId) return [];
    const q = studentSearch.trim().toLowerCase();
    return activeStudents.filter((s) => {
      if (s.classId !== selectedClassId) return false;
      if (onlyDues && (duesSummary.byStudentId.get(s.id) || 0) <= 0) return false;
      if (q) {
        const hay = `${s.nameBn} ${s.nameEn} ${s.guardianName} ${s.guardianPhone} ${s.classRoll || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeStudents, selectedClassId, onlyDues, duesSummary, studentSearch]);

  // Reset selections cleanly whenever user enters a different class door.
  useEffect(() => {
    if (!selectedClassId) {
      setSelectedIds(new Set());
      setPreviewStudentId(null);
      setPreviewClip(null);
      setPreviewError('');
      return;
    }
    const clsAll = activeStudents.filter((s) => s.classId === selectedClassId);
    const matching = onlyDues
      ? clsAll.filter((s) => (duesSummary.byStudentId.get(s.id) || 0) > 0)
      : clsAll;
    setSelectedIds(new Set(matching.map((s) => s.id)));
    setPreviewStudentId(matching[0]?.id || clsAll[0]?.id || null);
    setPreviewClip(null);
    setPreviewError('');
    setQueueStatusFilter('all');
    setQueueSearch('');
  }, [selectedClassId, onlyDues, activeStudents, duesSummary]);

  // Stop any device speech synthesis on unmount.
  useEffect(() => {
    return () => {
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
    };
  }, []);

  const loadServerStatus = useCallback(async () => {
    setStatusLoading(true);
    setStatusError('');
    try {
      const status = await fetchVoiceAlertServerStatus(workspaceId);
      setServerStatus(status);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'সার্ভারের অবস্থা জানা যায়নি।');
    } finally {
      setStatusLoading(false);
    }
  }, [workspaceId]);

  const loadCampaigns = useCallback(async () => {
    setCampaignsLoading(true);
    try {
      const list = await listVoiceAlertCampaigns(workspaceId);
      setCampaigns(list);
      setActiveCampaignId((prev) => prev || list[0]?.id || null);
    } catch {
      onNotify(bn ? 'ভয়েস ট্রায়াল ইতিহাস লোড করা যায়নি।' : 'Failed to load trial history.');
    } finally {
      setCampaignsLoading(false);
    }
  }, [workspaceId, bn, onNotify]);

  useEffect(() => {
    if (!canManage) return;
    void loadServerStatus();
    void loadCampaigns();
  }, [canManage, loadServerStatus, loadCampaigns]);

  useEffect(() => {
    if (!activeCampaignId || !canManage) {
      setRecipients([]);
      return;
    }
    let cancelled = false;
    setRecipientsLoading(true);
    void listVoiceAlertRecipients(workspaceId, activeCampaignId)
      .then((rows) => {
        if (!cancelled) setRecipients(rows);
      })
      .catch(() => {
        if (!cancelled) onNotify(bn ? 'কল তালিকা লোড করা যায়নি।' : 'Failed to load call queue.');
      })
      .finally(() => {
        if (!cancelled) setRecipientsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, activeCampaignId, canManage, bn, onNotify]);

  const renderForStudent = useCallback(
    (s: StudentAdmission) => {
      const cls = classMap.get(s.classId);
      return renderVoiceTemplate(templateText, {
        studentName: bn ? s.nameBn || s.nameEn : s.nameEn || s.nameBn,
        className: bn ? cls?.nameBn || '' : cls?.nameEn || cls?.nameBn || '',
        classRoll: s.classRoll || '',
        monthLabel: currentMonthLabel,
        dueAmount: duesSummary.byStudentId.get(s.id) || 0,
        madrasaName: madrasaDisplayName,
        dateLabel,
      });
    },
    [classMap, templateText, bn, currentMonthLabel, duesSummary, madrasaDisplayName, dateLabel]
  );

  const previewStudent = useMemo(() => {
    if (!selectedClassId) return null;
    return (
      activeStudents.find((s) => s.id === previewStudentId && s.classId === selectedClassId) ||
      classStudents[0] ||
      activeStudents.find((s) => s.classId === selectedClassId) ||
      null
    );
  }, [selectedClassId, activeStudents, previewStudentId, classStudents]);

  const sampleRenderedText = useMemo(() => {
    if (previewStudent) return renderForStudent(previewStudent);
    return renderVoiceTemplate(templateText, {
      studentName: bn ? 'ওমর ফারুক' : 'Omar Faruk',
      className: bn ? selectedClass?.nameBn || 'পঞ্চম' : selectedClass?.nameEn || 'Class 5',
      classRoll: '12',
      monthLabel: currentMonthLabel,
      dueAmount: 2500,
      madrasaName: madrasaDisplayName,
      dateLabel,
    });
  }, [previewStudent, renderForStudent, templateText, bn, selectedClass, currentMonthLabel, madrasaDisplayName, dateLabel]);

  const selectedStudents = useMemo(
    () =>
      selectedClassId
        ? activeStudents.filter((s) => s.classId === selectedClassId && selectedIds.has(s.id))
        : [],
    [activeStudents, selectedClassId, selectedIds]
  );

  const handleSelectCategory = (nextCat: VoiceAlertCategory) => {
    setCategory(nextCat);
    const meta = getVoiceCategoryMeta(nextCat);
    const clsName = selectedClass
      ? bn
        ? selectedClass.nameBn
        : selectedClass.nameEn
      : '';
    setTitle(
      clsName
        ? `[ট্রায়াল] ${clsName} — ${bn ? meta.labelBn : meta.labelEn}`
        : `[ট্রায়াল] ${bn ? meta.titleBn : meta.titleEn}`
    );
    setTemplateText(voiceLang === 'bn' ? meta.templateBn : meta.templateEn);
    setPreviewError('');
    setOnlyDues(nextCat === 'due');
  };

  const handleEnterClassDoor = (classId: string) => {
    const cls = classMap.get(classId);
    const meta = getVoiceCategoryMeta(category);
    setSelectedClassId(classId);
    setRoomTab('listen');
    setTitle(
      cls
        ? `[ট্রায়াল] ${bn ? cls.nameBn : cls.nameEn} — ${bn ? meta.labelBn : meta.labelEn}`
        : meta.titleBn
    );
  };

  const handleToggleLanguage = (nextLang: VoiceAlertLanguage) => {
    setVoiceLang(nextLang);
    const meta = getVoiceCategoryMeta(category);
    setTemplateText(nextLang === 'bn' ? meta.templateBn : meta.templateEn);
  };

  const handleInsertToken = (token: string) => {
    setTemplateText((prev) =>
      `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}${token}`.slice(0, VOICE_ALERT_MAX_TEXT_LEN)
    );
  };

  const handleToggleStudent = (studentId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(studentId)) next.delete(studentId);
      else next.add(studentId);
      return next;
    });
  };

  const handleSelectAllClassVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const allSel = classStudents.length > 0 && classStudents.every((s) => next.has(s.id));
      if (allSel) {
        for (const s of classStudents) next.delete(s.id);
      } else {
        for (const s of classStudents) next.add(s.id);
      }
      return next;
    });
  };

  // Generate & immediately auto-play directly inside the app (no download required!).
  const handleListenDirectPreview = async () => {
    if (!sampleRenderedText.trim()) return;
    try {
      window.speechSynthesis?.cancel();
      setDeviceSpeaking(false);
    } catch {
      // ignore
    }
    setPreviewGenerating(true);
    setPreviewError('');
    try {
      const result = await synthesizeVoiceAudio({
        workspaceId,
        text: sampleRenderedText,
        language: voiceLang,
        voice,
      });
      setPreviewClip({
        base64: result.audioBase64,
        mimeType: result.mimeType,
        playKey: Date.now(),
      });
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'বাংলা AI ভয়েস তৈরি করা যায়নি।');
    } finally {
      setPreviewGenerating(false);
    }
  };

  // Direct in-app listen button for any single student row inside this class door.
  const handleListenForStudent = async (student: StudentAdmission) => {
    setPreviewStudentId(student.id);
    const cacheKey = `${student.id}:${voice}:${voiceLang}:${renderForStudent(student).slice(0, 60)}`;
    const existing = studentClips[cacheKey];
    if (existing) {
      const replayed = { ...existing, playKey: Date.now() };
      setStudentClips((prev) => ({ ...prev, [cacheKey]: replayed }));
      setPreviewClip(replayed);
      return;
    }

    setClipLoadingId(student.id);
    setPreviewError('');
    try {
      const text = renderForStudent(student);
      const result = await synthesizeVoiceAudio({
        workspaceId,
        text,
        language: voiceLang,
        voice,
      });
      const clip: CachedClip = {
        base64: result.audioBase64,
        mimeType: result.mimeType,
        playKey: Date.now(),
      };
      setStudentClips((prev) => ({ ...prev, [cacheKey]: clip }));
      setPreviewClip(clip);
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : 'ভয়েস শোনা যায়নি।');
    } finally {
      setClipLoadingId(null);
    }
  };

  // Explicit optional device-voice test if server AI TTS is temporarily unavailable.
  const handleDeviceVoiceTest = () => {
    if (!('speechSynthesis' in window)) {
      onNotify(bn ? 'এই ডিভাইসে সরাসরি রিডার সাপোর্ট নেই।' : 'Speech synthesis not supported.');
      return;
    }
    try {
      if (deviceSpeaking) {
        window.speechSynthesis.cancel();
        setDeviceSpeaking(false);
        return;
      }
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(sampleRenderedText);
      utter.lang = voiceLang === 'bn' ? 'bn-BD' : 'en-US';
      utter.rate = 0.95;
      utter.onend = () => setDeviceSpeaking(false);
      utter.onerror = () => setDeviceSpeaking(false);
      setDeviceSpeaking(true);
      window.speechSynthesis.speak(utter);
    } catch {
      setDeviceSpeaking(false);
    }
  };

  const handleCreateClassTrialQueue = async () => {
    if (!selectedClass || selectedStudents.length === 0) {
      onNotify(bn ? 'এই শ্রেণির অন্তত একজন ছাত্র নির্বাচন করুন।' : 'Select at least one student.');
      return;
    }
    setCreatingCampaign(true);
    try {
      const actorRole =
        displayRole === 'admin' || displayRole === 'head_teacher' || displayRole === 'moderator'
          ? displayRole
          : 'moderator';

      const { campaign, recipients: createdRecipients } =
        await createVoiceAlertCampaignWithRecipients(
          workspaceId,
          {
            uid: currentUserUid,
            name: currentUserName || currentUserEmail || 'মাদ্রাসা অফিস',
            email: currentUserEmail,
            role: actorRole,
            hijriOffsetDays,
          },
          {
            title:
              title.trim() ||
              `[ট্রায়াল] ${bn ? selectedClass.nameBn : selectedClass.nameEn}`,
            category,
            language: voiceLang,
            templateText: templateText.trim(),
            voice,
            mode: 'manual_queue',
            dateKey: todayKey,
            recipients: selectedStudents.map((s) => ({
              studentId: s.id,
              studentName: bn ? s.nameBn || s.nameEn : s.nameEn || s.nameBn,
              classId: s.classId,
              className: bn ? selectedClass.nameBn : selectedClass.nameEn,
              classRoll: s.classRoll || 0,
              guardianName: s.guardianName || '',
              phone: s.guardianPhone || '',
              dueAmount: duesSummary.byStudentId.get(s.id) || 0,
              finalMessage: renderForStudent(s),
            })),
          }
        );

      setCampaigns((prev) => [campaign, ...prev]);
      setActiveCampaignId(campaign.id);
      setRecipients(createdRecipients);
      setRoomTab('queue');
      onNotify(
        bn
          ? `${selectedClass.nameBn} শ্রেণির ট্রায়াল কিউ তৈরি হয়েছে (${createdRecipients.length} জন)।`
          : `Trial queue created for ${selectedClass.nameEn}.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : bn ? 'কিউ তৈরি হয়নি।' : 'Failed to create queue.');
    } finally {
      setCreatingCampaign(false);
    }
  };

  const activeCampaign = useMemo(
    () => campaigns.find((c) => c.id === activeCampaignId) || null,
    [campaigns, activeCampaignId]
  );

  // Strictly show recipients belonging to the currently opened class door!
  const classQueueRecipients = useMemo(
    () => (selectedClassId ? recipients.filter((r) => r.classId === selectedClassId) : []),
    [recipients, selectedClassId]
  );

  const classQueueCounts = useMemo(
    () => computeCampaignCounts(classQueueRecipients),
    [classQueueRecipients]
  );

  const filteredQueueRecipients = useMemo(() => {
    const q = queueSearch.trim().toLowerCase();
    return classQueueRecipients.filter((r) => {
      if (queueStatusFilter === 'retry') {
        if (!['missed', 'busy', 'failed'].includes(r.status)) return false;
      } else if (queueStatusFilter !== 'all' && r.status !== queueStatusFilter) {
        return false;
      }
      if (q) {
        const hay = `${r.studentName} ${r.guardianName} ${r.phone} ${r.classRoll}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [classQueueRecipients, queueSearch, queueStatusFilter]);

  const handleUpdateRecipientStatus = async (
    recipient: VoiceAlertRecipient,
    nextStatus: VoiceAlertRecipientStatus
  ) => {
    if (!activeCampaign) return;
    setBusyRecipientId(recipient.id);
    try {
      const updated = await updateVoiceAlertRecipientStatus(workspaceId, recipient, nextStatus, {
        incrementAttempt: true,
      });
      const nextRows = recipients.map((r) => (r.id === updated.id ? updated : r));
      setRecipients(nextRows);
      const synced = await syncCampaignCounts(workspaceId, activeCampaign, nextRows);
      setCampaigns((prev) => prev.map((c) => (c.id === synced.id ? synced : c)));
    } catch {
      onNotify(bn ? 'কলের অবস্থা সংরক্ষণ করা যায়নি।' : 'Failed to update status.');
    } finally {
      setBusyRecipientId(null);
    }
  };

  const handleListenForQueueRecipient = async (recipient: VoiceAlertRecipient) => {
    const cacheKey = `q:${recipient.id}`;
    const existing = studentClips[cacheKey];
    if (existing) {
      setStudentClips((prev) => ({
        ...prev,
        [cacheKey]: { ...existing, playKey: Date.now() },
      }));
      return;
    }
    setClipLoadingId(recipient.id);
    try {
      const result = await synthesizeVoiceAudio({
        workspaceId,
        text: recipient.finalMessage,
        language: activeCampaign?.language || voiceLang,
        voice: activeCampaign?.voice || voice,
      });
      setStudentClips((prev) => ({
        ...prev,
        [cacheKey]: {
          base64: result.audioBase64,
          mimeType: result.mimeType,
          playKey: Date.now(),
        },
      }));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : bn ? 'ভয়েস তৈরি হয়নি।' : 'Failed to load voice.');
    } finally {
      setClipLoadingId(null);
    }
  };

  if (!canManage) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <h2 className="text-base font-semibold">
              {bn ? 'অনুমতি সীমিত' : 'Restricted Access'}
            </h2>
            <p className="mt-1 text-sm text-amber-800">
              {bn
                ? 'এই ট্রায়াল ভয়েস কেন্দ্র কেবল অ্যাডমিন, প্রধান শিক্ষক এবং মডারেটরের জন্য আলাদা রাখা হয়েছে।'
                : 'This isolated Voice Trial lab is restricted to Admin, Head Teacher, and Moderator roles.'}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Isolated Trial Banner Header */}
      <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <FlaskConical className="h-5 w-5 text-amber-700" />
              <h1 className="text-lg font-bold text-[#092C44]">
                {bn ? 'ভয়েস ট্রায়াল কেন্দ্র (আলাদা পরীক্ষামূলক অংশ)' : 'Voice Trial Lab (Isolated)'}
              </h1>
              <span className="rounded border border-amber-400 bg-white px-2 py-0.5 text-[11px] font-bold text-amber-800">
                {bn ? 'শুধুমাত্র ট্রায়াল' : 'TRIAL ONLY'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-700">
              {bn
                ? 'এটি মূল বেতন ও ফি পাতা থেকে সম্পূর্ণ আলাদা রাখা হয়েছে। প্রতিটি শ্রেণির আলাদা দরজায় ঢুকে ডাউনলোড ছাড়াই সরাসরি অ্যাপে বাংলা AI ভয়েস শুনে পরীক্ষা করুন।'
                : 'Completely separate from live Fee workflows. Enter any class door to test and listen directly inside the app without downloading.'}
            </p>
          </div>

          <div className="text-xs">
            {statusLoading ? (
              <span className="inline-flex items-center gap-1.5 text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {bn ? 'যাচাই হচ্ছে...' : 'Checking...'}
              </span>
            ) : statusError ? (
              <span className="text-red-700">{statusError}</span>
            ) : (
              <span
                className={`inline-flex items-center gap-1.5 font-semibold ${
                  serverStatus?.ttsConfigured ? 'text-emerald-800' : 'text-amber-800'
                }`}
              >
                <Volume2 className="h-3.5 w-3.5" />
                {serverStatus?.ttsConfigured
                  ? bn
                    ? 'AI সরাসরি লিসেনার প্রস্তুত'
                    : 'Direct AI listener ready'
                  : bn
                    ? 'AI চাবি সেট নেই (ডিভাইস রিডার ব্যবহারযোগ্য)'
                    : 'Server AI key missing'}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* VIEW 1: Separate Class Doors Grid (NO mixing all classes together!) */}
      {!selectedClass ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#092C44]">
              <DoorOpen className="h-4 w-4 text-[#136F46]" />
              {bn ? 'প্রতি শ্রেণির আলাদা দরজা (যেকোনো শ্রেণিতে ঢুকুন)' : 'Select a Class Door'}
            </h2>
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {classDoors.length} {bn ? 'টি শ্রেণি' : 'classes'}
            </span>
          </div>

          {classDoors.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              {bn ? 'এখনো কোনো শ্রেণি তৈরি করা হয়নি।' : 'No classes configured yet.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {classDoors.map(({ cls, studentCount, dueCount, dueAmount, noPhoneCount }) => (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => handleEnterClassDoor(cls.id)}
                  className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-[#136F46] hover:bg-emerald-50/30"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#092C44]/5 text-[#092C44] group-hover:bg-[#136F46] group-hover:text-white">
                        <DoorOpen className="h-4 w-4" />
                      </span>
                      <ChevronRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#136F46]" />
                    </div>
                    <h3 className="mt-3 text-base font-bold text-[#092C44]">
                      {bn ? cls.nameBn : cls.nameEn}
                    </h3>
                    <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2 text-xs">
                      <div>
                        <div className="font-mono text-sm font-bold tabular-nums text-slate-900">
                          {studentCount}
                        </div>
                        <div className="text-[11px] text-slate-500">{bn ? 'ছাত্র' : 'Students'}</div>
                      </div>
                      <div>
                        <div className="font-mono text-sm font-bold tabular-nums text-amber-700">
                          {dueCount}
                        </div>
                        <div className="text-[11px] text-slate-500">{bn ? 'বকেয়াদার' : 'With Dues'}</div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px]">
                    <span className="font-mono tabular-nums text-slate-600">
                      {dueAmount > 0 ? `৳${dueAmount.toLocaleString('en-US')}` : bn ? 'বকেয়া নেই' : 'No dues'}
                    </span>
                    {noPhoneCount > 0 ? (
                      <span className="font-medium text-red-600 tabular-nums">
                        {noPhoneCount} {bn ? 'নম্বর নেই' : 'no phone'}
                      </span>
                    ) : (
                      <span className="font-semibold text-[#136F46]">
                        {bn ? 'দরজা খুলুন' : 'Open Door'}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Subtle future note tucked at bottom (not cluttering workflow) */}
          <details className="rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-600">
            <summary className="cursor-pointer font-semibold text-slate-700">
              {bn
                ? 'ভবিষ্যতের পরিকল্পনা: এক চাপে অটো ফোন কল (OBD / Twilio) — এখন বন্ধ রাখা আছে'
                : 'Future plan: Automated OBD/Twilio bulk phone calls (disabled for trial)'}
            </summary>
            <p className="mt-2 leading-relaxed text-slate-600">
              {bn
                ? 'ভয়েস ট্রায়াল পছন্দ হলে পরে যেকোনো BTRC-অনুমোদিত OBD কোম্পানি বা Twilio অ্যাকাউন্টের গোপন তথ্য সার্ভারের পরিবেশে (env) যুক্ত করলেই এক চাপে অটো-কল চালু হয়ে যাবে।'
                : 'Once you finish testing the voice trial, connect a Twilio or BD BTRC-approved OBD provider via server env variables to enable automated bulk calls.'}
            </p>
          </details>
        </section>
      ) : (
        /* VIEW 2: Inside One Specific Class Door */
        <div className="space-y-4">
          {/* Class Door Header */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSelectedClassId(null)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#092C44] hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {bn ? 'সব শ্রেণির দরজা' : 'All Class Doors'}
              </button>
              <div>
                <h2 className="text-base font-bold text-[#092C44]">
                  {bn ? `${selectedClass.nameBn} — ট্রায়াল কক্ষ` : `${selectedClass.nameEn} — Trial Room`}
                </h2>
                <p className="text-xs text-slate-500">
                  {bn
                    ? 'এখানে কেবল এই শ্রেণির ছাত্ররাই দেখা যাচ্ছে।'
                    : 'Showing students from this class only.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setRoomTab('listen')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  roomTab === 'listen'
                    ? 'border-[#092C44] bg-[#092C44] text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Volume2 className="h-3.5 w-3.5" />
                {bn ? 'সরাসরি শুনুন ও বার্তা' : 'Direct Listen & Test'}
              </button>
              <button
                type="button"
                onClick={() => setRoomTab('queue')}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  roomTab === 'queue'
                    ? 'border-[#092C44] bg-[#092C44] text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <History className="h-3.5 w-3.5" />
                {bn ? 'এই শ্রেণির কল কিউ' : 'Class Queue'}
              </button>
            </div>
          </div>

          {roomTab === 'listen' ? (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
              {/* Left: Direct Listener + Message Composer */}
              <div className="space-y-4 xl:col-span-7">
                {/* Direct In-App Listener Card */}
                <section className="rounded-xl border border-emerald-300 bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="flex items-center gap-2 text-sm font-bold text-[#092C44]">
                        <Volume2 className="h-4 w-4 text-[#136F46]" />
                        {bn ? 'সরাসরি লিসেনার (ডাউনলোড ছাড়াই অ্যাপে শুনুন)' : 'Direct In-App Listener'}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {bn
                          ? `নমুনা ছাত্র: ${previewStudent ? `${previewStudent.nameBn || previewStudent.nameEn} (রোল ${previewStudent.classRoll || '—'})` : 'নমুনা'}`
                          : `Preview: ${previewStudent ? previewStudent.nameEn || previewStudent.nameBn : 'Sample'}`}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={previewGenerating || !sampleRenderedText.trim()}
                        onClick={() => void handleListenDirectPreview()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#136F46] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#0f5a38] disabled:opacity-60"
                      >
                        {previewGenerating ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Play className="h-4 w-4" />
                        )}
                        {bn ? 'সরাসরি বাংলা AI ভয়েস শুনুন' : 'Listen to AI Voice Now'}
                      </button>
                      <button
                        type="button"
                        onClick={handleDeviceVoiceTest}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        title={bn ? 'ফোনের নিজস্ব স্পিকারে খসড়া পড়িয়ে শুনুন' : 'Test with device voice'}
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        {deviceSpeaking
                          ? bn
                            ? 'থামান'
                            : 'Stop'
                          : bn
                            ? 'ডিভাইস ভয়েস টেস্ট'
                            : 'Device Read'}
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-800">
                    {sampleRenderedText}
                  </div>

                  {previewGenerating && (
                    <div className="mt-3 flex h-12 animate-pulse items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-medium text-emerald-800">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {bn ? 'বাংলা AI ভয়েস তৈরি হচ্ছে, শেষ হলেই সরাসরি বাজবে...' : 'Generating voice...'}
                    </div>
                  )}

                  {previewError && (
                    <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      {previewError}
                    </p>
                  )}

                  {previewClip && !previewGenerating && (
                    <div className="mt-3">
                      <DirectVoicePlayer
                        audioBase64={previewClip.base64}
                        mimeType={previewClip.mimeType}
                        autoPlayKey={previewClip.playKey}
                        label={
                          bn
                            ? `${previewStudent?.nameBn || selectedClass.nameBn} — সরাসরি চলছে`
                            : `${previewStudent?.nameEn || selectedClass.nameEn} — Playing`
                        }
                        downloadName={`${sanitizeVoiceFilename(previewStudent?.nameBn || selectedClass.nameBn)}.wav`}
                        lang={lang}
                      />
                    </div>
                  )}
                </section>

                {/* Message Template Settings */}
                <section className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#092C44]">
                      {bn ? 'বার্তার ধরন ও ভাষা' : 'Alert Type & Template'}
                    </h3>
                    <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => handleToggleLanguage('bn')}
                        className={`px-2.5 py-1 ${voiceLang === 'bn' ? 'bg-[#092C44] text-white' : 'bg-white text-slate-600'}`}
                      >
                        বাংলা
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleLanguage('en')}
                        className={`px-2.5 py-1 ${voiceLang === 'en' ? 'bg-[#092C44] text-white' : 'bg-white text-slate-600'}`}
                      >
                        English
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {VOICE_ALERT_CATEGORIES.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectCategory(item.id)}
                        className={`rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                          category === item.id
                            ? 'border-[#136F46] bg-[#136F46] text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {bn ? item.labelBn : item.labelEn}
                      </button>
                    ))}
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        maxLength={160}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-[#092C44] focus:outline-none"
                        placeholder={bn ? 'ট্রায়াল শিরোনাম' : 'Trial title'}
                      />
                    </div>
                    <input
                      type="text"
                      value={dateLabel}
                      onChange={(e) => setDateLabel(e.target.value)}
                      maxLength={40}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums text-slate-900 focus:border-[#092C44] focus:outline-none"
                    />
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {VOICE_ALERT_TOKENS.map((tok) => (
                      <button
                        key={tok.token}
                        type="button"
                        onClick={() => handleInsertToken(tok.token)}
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-[#092C44] hover:border-[#E5A913] hover:bg-amber-50"
                      >
                        {tok.token}
                      </button>
                    ))}
                  </div>

                  <textarea
                    rows={3}
                    value={templateText}
                    onChange={(e) => setTemplateText(e.target.value.slice(0, VOICE_ALERT_MAX_TEXT_LEN))}
                    className="mt-2 w-full rounded-lg border border-slate-300 p-2.5 text-sm leading-relaxed text-slate-900 focus:border-[#092C44] focus:outline-none"
                  />

                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {VOICE_ALERT_VOICES.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setVoice(v.id)}
                        className={`rounded-lg border px-2 py-1.5 text-left transition ${
                          voice === v.id
                            ? 'border-[#092C44] bg-[#092C44]/5 text-[#092C44]'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-xs font-bold">{v.id}</div>
                        <div className="text-[10px] text-slate-500">{bn ? v.toneBn : v.toneEn}</div>
                      </button>
                    ))}
                  </div>
                </section>
              </div>

              {/* Right: ONLY this class's students with 1-tap "শুনুন" button */}
              <div className="space-y-4 xl:col-span-5">
                <section className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#092C44]">
                      {bn ? `${selectedClass.nameBn}-এর ছাত্র তালিকা` : `${selectedClass.nameEn} Students`}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setOnlyDues((prev) => !prev)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                        onlyDues
                          ? 'border-amber-400 bg-amber-50 text-amber-900'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                      }`}
                    >
                      {onlyDues
                        ? bn
                          ? 'শুধু বকেয়াদার'
                          : 'Dues Only'
                        : bn
                          ? 'এই শ্রেণির সবাই'
                          : 'All in Class'}
                    </button>
                  </div>

                  <div className="relative mt-2.5">
                    <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder={bn ? 'নাম, রোল বা ফোন খুঁজুন...' : 'Search name, roll, or phone...'}
                      className="w-full rounded-lg border border-slate-300 py-1.5 pl-8 pr-2.5 text-xs focus:border-[#092C44] focus:outline-none"
                    />
                  </div>

                  <div className="mt-2 flex items-center justify-between border-b border-slate-100 pb-1.5 text-xs">
                    <button
                      type="button"
                      onClick={handleSelectAllClassVisible}
                      className="font-semibold text-[#092C44] hover:underline"
                    >
                      {classStudents.length > 0 && classStudents.every((s) => selectedIds.has(s.id))
                        ? bn
                          ? 'সব বাদ দিন'
                          : 'Unselect all'
                        : bn
                          ? 'এই শ্রেণির সবাইকে বাছুন'
                          : 'Select all in class'}
                    </button>
                    <span className="font-mono tabular-nums text-slate-500">
                      {selectedStudents.length}/{classStudents.length}
                    </span>
                  </div>

                  <div className="mt-1 max-h-[360px] divide-y divide-slate-100 overflow-y-auto">
                    {classStudents.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-500">
                        {bn
                          ? onlyDues
                            ? 'এই শ্রেণিতে কোনো বকেয়াদার নেই।'
                            : 'এই শ্রেণিতে কোনো ছাত্র নেই।'
                          : 'No students found in this class.'}
                      </p>
                    ) : (
                      classStudents.map((s) => {
                        const due = duesSummary.byStudentId.get(s.id) || 0;
                        const hasPhone = Boolean(normalizeDialablePhone(s.guardianPhone));
                        const isPreview = previewStudent?.id === s.id;
                        return (
                          <div
                            key={s.id}
                            className={`flex items-center gap-2 px-1 py-2 ${
                              isPreview ? 'bg-emerald-50/60' : 'hover:bg-slate-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={selectedIds.has(s.id)}
                              onChange={() => handleToggleStudent(s.id)}
                              className="h-4 w-4 rounded border-slate-300 text-[#136F46] focus:ring-[#136F46]"
                            />
                            <div
                              onClick={() => setPreviewStudentId(s.id)}
                              className="min-w-0 flex-1 cursor-pointer"
                            >
                              <div className="truncate text-xs font-semibold text-slate-900">
                                {bn ? s.nameBn || s.nameEn : s.nameEn || s.nameBn}
                                <span className="ml-1 font-normal text-slate-500">
                                  ({bn ? 'রোল' : 'Roll'} {s.classRoll || '—'})
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-[11px]">
                                <span className={hasPhone ? 'font-mono tabular-nums text-slate-600' : 'text-red-600'}>
                                  {hasPhone ? s.guardianPhone : bn ? 'নম্বর নেই' : 'No phone'}
                                </span>
                                {due > 0 && (
                                  <span className="font-mono font-semibold tabular-nums text-amber-700">
                                    ৳{due.toLocaleString('en-US')}
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={clipLoadingId === s.id}
                              onClick={() => void handleListenForStudent(s)}
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                              title={bn ? 'সরাসরি এই ছাত্রের ভয়েস শুনুন' : 'Listen directly'}
                            >
                              {clipLoadingId === s.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Play className="h-3 w-3" />
                              )}
                              {bn ? 'শুনুন' : 'Play'}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      disabled={creatingCampaign || selectedStudents.length === 0}
                      onClick={() => void handleCreateClassTrialQueue()}
                      className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#092C44] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#0d3b5c] disabled:opacity-60"
                    >
                      {creatingCampaign ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <PhoneCall className="h-4 w-4" />
                      )}
                      {bn
                        ? `${selectedClass.nameBn}-এর ট্রায়াল কল কিউ সংরক্ষণ করুন (${selectedStudents.length} জন)`
                        : `Save Trial Queue for ${selectedClass.nameEn} (${selectedStudents.length})`}
                    </button>
                    <button
                      type="button"
                      onClick={onOpenMissingPhoneTab}
                      className="mt-2 inline-flex w-full items-center justify-center gap-1 text-[11px] font-medium text-slate-600 hover:text-[#092C44] hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" />
                      {bn ? 'অভিভাবকের মোবাইল নেই তালিকা দেখুন' : 'Open missing phone list'}
                    </button>
                  </div>
                </section>
              </div>
            </div>
          ) : (
            /* Class-scoped Queue & Tracking */
            <section className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={activeCampaignId || ''}
                    onChange={(e) => setActiveCampaignId(e.target.value || null)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800"
                  >
                    {campaigns.length === 0 && (
                      <option value="">{bn ? 'কোনো কিউ নেই' : 'No queues'}</option>
                    )}
                    {campaigns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} ({c.dateKey})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void loadCampaigns()}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                    title={bn ? 'রিফ্রেশ' : 'Refresh'}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${campaignsLoading ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                {classQueueCounts.missedCount + classQueueCounts.busyCount + classQueueCounts.failedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setQueueStatusFilter('retry')}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {bn
                      ? `যারা ধরেননি (${classQueueCounts.missedCount + classQueueCounts.busyCount + classQueueCounts.failedCount})`
                      : 'Retry Unanswered'}
                  </button>
                )}
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
                {[
                  { labelBn: 'এই শ্রেণি মোট', labelEn: 'Total', v: classQueueCounts.totalCount, cls: 'text-slate-900' },
                  { labelBn: 'বাকি', labelEn: 'Pending', v: classQueueCounts.pendingCount + classQueueCounts.queuedCount, cls: 'text-amber-700' },
                  { labelBn: 'ধরেছে', labelEn: 'Answered', v: classQueueCounts.answeredCount, cls: 'text-emerald-700' },
                  { labelBn: 'ধরেনি', labelEn: 'Missed', v: classQueueCounts.missedCount, cls: 'text-red-700' },
                  { labelBn: 'ব্যস্ত/ব্যর্থ', labelEn: 'Busy/Fail', v: classQueueCounts.busyCount + classQueueCounts.failedCount, cls: 'text-red-600' },
                  { labelBn: 'নম্বর নেই', labelEn: 'No Phone', v: classQueueCounts.noPhoneCount, cls: 'text-slate-500' },
                ].map((st) => (
                  <div key={st.labelEn} className="rounded-lg border border-slate-100 bg-slate-50 px-2 py-1.5">
                    <div className={`font-mono text-base font-bold tabular-nums ${st.cls}`}>{st.v}</div>
                    <div className="text-[11px] text-slate-500">{bn ? st.labelBn : st.labelEn}</div>
                  </div>
                ))}
              </div>

              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={queueSearch}
                  onChange={(e) => setQueueSearch(e.target.value)}
                  placeholder={bn ? 'ছাত্র, অভিভাবক বা ফোন...' : 'Search...'}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-[#092C44] focus:outline-none"
                />
                <select
                  value={queueStatusFilter}
                  onChange={(e) =>
                    setQueueStatusFilter(e.target.value as VoiceAlertRecipientStatus | 'all' | 'retry')
                  }
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-[#092C44] focus:outline-none"
                >
                  <option value="all">{bn ? 'সব অবস্থা' : 'All'}</option>
                  <option value="pending">{bn ? 'বাকি আছে' : 'Pending'}</option>
                  <option value="answered">{bn ? 'ধরেছে' : 'Answered'}</option>
                  <option value="retry">{bn ? 'ধরেনি / ব্যস্ত (রিট্রাই)' : 'Unanswered'}</option>
                  <option value="no_phone">{bn ? 'নম্বর নেই' : 'No Phone'}</option>
                </select>
              </div>

              {recipientsLoading ? (
                <div className="mt-3 space-y-2">
                  <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
                  <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
                </div>
              ) : filteredQueueRecipients.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  {bn
                    ? `${selectedClass.nameBn} শ্রেণির জন্য নির্বাচিত ক্যাম্পেইনে কোনো ছাত্র নেই।`
                    : 'No students from this class in the selected campaign.'}
                </div>
              ) : (
                <div className="mt-3 space-y-2">
                  {filteredQueueRecipients.map((r) => {
                    const clip = studentClips[`q:${r.id}`];
                    const telHref = formatTelHref(r.phone);
                    const waHref = formatWhatsAppHref(r.phone, r.finalMessage);
                    const smsHref = formatSmsHref(r.phone, r.finalMessage);
                    const isBusy = busyRecipientId === r.id;
                    return (
                      <div key={r.id} className="rounded-lg border border-slate-200 p-3">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-900">
                              <span>{r.studentName}</span>
                              <span className="font-normal text-slate-500">
                                ({bn ? 'রোল' : 'Roll'} {r.classRoll || '—'})
                              </span>
                              <span className="font-mono tabular-nums text-slate-600">{r.phone || '—'}</span>
                              {r.dueAmount > 0 && (
                                <span className="font-mono tabular-nums text-amber-700">
                                  ৳{r.dueAmount.toLocaleString('en-US')}
                                </span>
                              )}
                              <span
                                className={
                                  r.status === 'answered'
                                    ? 'text-emerald-700'
                                    : r.status === 'missed' || r.status === 'busy' || r.status === 'failed'
                                      ? 'text-red-700'
                                      : 'text-amber-700'
                                }
                              >
                                {getRecipientStatusLabel(r.status, lang)}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              disabled={clipLoadingId === r.id}
                              onClick={() => void handleListenForQueueRecipient(r)}
                              className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                            >
                              {clipLoadingId === r.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Play className="h-3 w-3" />
                              )}
                              {bn ? 'সরাসরি শুনুন' : 'Listen'}
                            </button>
                            {telHref && (
                              <a
                                href={telHref}
                                className="inline-flex items-center gap-1 rounded border border-[#092C44]/20 bg-[#092C44]/5 px-2.5 py-1 text-[11px] font-semibold text-[#092C44]"
                              >
                                <Phone className="h-3 w-3" />
                                {bn ? 'কল' : 'Call'}
                              </a>
                            )}
                            {waHref && (
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center rounded border border-emerald-200 p-1 text-emerald-700 hover:bg-emerald-50"
                                title="WhatsApp"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                              </a>
                            )}
                            {smsHref && (
                              <a
                                href={smsHref}
                                className="rounded border border-slate-200 px-1.5 py-1 text-[11px] text-slate-600"
                              >
                                SMS
                              </a>
                            )}
                            {r.status !== 'no_phone' && (
                              <div className="ml-1 inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleUpdateRecipientStatus(r, 'answered')}
                                  className="rounded border border-emerald-200 p-1 text-emerald-700 hover:bg-emerald-50"
                                  title={bn ? 'ধরেছে' : 'Answered'}
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleUpdateRecipientStatus(r, 'missed')}
                                  className="rounded border border-red-200 p-1 text-red-700 hover:bg-red-50"
                                  title={bn ? 'ধরেনি' : 'Missed'}
                                >
                                  <PhoneMissed className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleUpdateRecipientStatus(r, 'busy')}
                                  className="rounded border border-amber-200 p-1 text-amber-700 hover:bg-amber-50"
                                  title={bn ? 'ব্যস্ত' : 'Busy'}
                                >
                                  <PhoneOff className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {clip && (
                          <div className="mt-2">
                            <DirectVoicePlayer
                              compact
                              audioBase64={clip.base64}
                              mimeType={clip.mimeType}
                              autoPlayKey={clip.playKey}
                              downloadName={`${sanitizeVoiceFilename(r.studentName)}.wav`}
                              lang={lang}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
