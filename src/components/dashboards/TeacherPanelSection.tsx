// টিচার প্যানেল: ড্যাশবোর্ডে সংরক্ষিত শিক্ষক তালিকা (শুধু দেখার জন্য) ও নিচে লাইভ গোল মিটিং বোর্ড।
// শিক্ষক যুক্ত/সম্পাদনা/বাদ দেওয়ার নিরাপদ ব্যবস্থাপনা আলাদাভাবে সেটিংস → শিক্ষক তালিকা পেজে রাখা হয়েছে।
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Lock, Phone } from 'lucide-react';
import {
  DEFAULT_TEACHER_PROFILES,
  subscribeMeetingNotes,
  subscribeTeacherProfiles,
} from '../../lib/workspaceService';
import { RoundMeetingBoard } from './RoundMeetingBoard';
import type {
  ActivePortalRole,
  LangMode,
  MeetingNote,
  TeacherProfile,
} from '../../types/madrasa';

export interface TeacherPanelSectionProps {
  lang: LangMode;
  workspaceId?: string;
  portalRole?: ActivePortalRole;
  currentUserUid?: string;
  currentUserName?: string;
  isPreviewMode?: boolean;
  onNotify?: (msg: string) => void;
}

export function TeacherPanelSection({
  lang,
  workspaceId,
  portalRole,
  currentUserUid = '',
  currentUserName = '',
  isPreviewMode = false,
  onNotify,
}: TeacherPanelSectionProps) {
  const bn = lang === 'bn';
  const canLiveSync = Boolean(workspaceId && currentUserUid && !isPreviewMode);
  const canModerateMeetings =
    canLiveSync && (portalRole === 'admin' || portalRole === 'head_teacher');
  const isAdminOrHead =
    portalRole === 'admin' || portalRole === 'head_teacher';
  const canPostMeeting =
    canLiveSync &&
    (portalRole === 'admin' ||
      portalRole === 'head_teacher' ||
      portalRole === 'moderator' ||
      portalRole === 'class_teacher' ||
      portalRole === 'subject_teacher');

  const [savedProfiles, setSavedProfiles] = useState<TeacherProfile[] | null>(null);
  const [meetingNotes, setMeetingNotes] = useState<MeetingNote[]>([]);
  const [loadingNotes, setLoadingNotes] = useState(false);

  const noopRefresh = useCallback(async () => {
    // Live onSnapshot listeners keep teacher profiles and meeting notes synced automatically.
  }, []);

  useEffect(() => {
    if (!canLiveSync || !workspaceId) return;
    setLoadingNotes(true);
    const unsubProfiles = subscribeTeacherProfiles(
      workspaceId,
      (rows) => setSavedProfiles(rows),
      () => setSavedProfiles((prev) => prev ?? [])
    );
    const unsubNotes = subscribeMeetingNotes(
      workspaceId,
      (rows) => {
        setMeetingNotes(rows);
        setLoadingNotes(false);
      },
      () => setLoadingNotes(false)
    );
    return () => {
      unsubProfiles();
      unsubNotes();
    };
  }, [canLiveSync, workspaceId]);

  const displayedTeachers: TeacherProfile[] = useMemo(() => {
    if (savedProfiles && savedProfiles.length > 0) {
      return savedProfiles.filter((t) => t.active !== false);
    }
    return DEFAULT_TEACHER_PROFILES.map((t) => ({
      ...t,
      updatedBy: '',
      updatedAt: null,
    }));
  }, [savedProfiles]);

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="text-sm sm:text-base font-bold text-[#092C44]">
            {bn ? 'টিচার প্যানেল — সব শিক্ষক' : 'Teacher Panel — All Teachers'}
          </h3>
          {isAdminOrHead && (
            <p className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
              <Lock className="w-3 h-3 text-[#136F46] shrink-0" />
              <span>
                {bn
                  ? 'নতুন শিক্ষক যুক্ত বা বাদ দিতে সেটিংস → শিক্ষক তালিকা ব্যবস্থাপনায় যান'
                  : 'To add or remove teachers, open Settings → Teacher Roster Management'}
              </span>
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {displayedTeachers.map((t) => (
          <div
            key={t.id}
            className="border border-slate-200 rounded-xl p-3 text-center space-y-1 bg-white hover:border-[#092C44]/30 transition-colors"
          >
            <div className="mx-auto h-10 w-10 rounded-full bg-[#092C44] text-white flex items-center justify-center font-bold">
              {t.name.slice(0, 1)}
            </div>
            <p className="text-xs font-bold text-slate-800 break-words">{t.name}</p>
            <p className="text-[11px] text-slate-500 break-words">{t.duty}</p>
            {t.phone && (
              <a
                href={`tel:${t.phone}`}
                className="inline-flex items-center justify-center gap-1 text-[10px] font-mono-tabular text-[#136F46] hover:underline"
              >
                <Phone className="w-2.5 h-2.5" />
                {t.phone}
              </a>
            )}
          </div>
        ))}
      </div>

      {canLiveSync && workspaceId ? (
        <RoundMeetingBoard
          workspaceId={workspaceId}
          notes={meetingNotes}
          loading={loadingNotes}
          canPost={canPostMeeting}
          canModerateAll={canModerateMeetings}
          currentUserUid={currentUserUid}
          currentUserName={currentUserName}
          lang={lang}
          onRefresh={noopRefresh}
          onNotify={onNotify}
        />
      ) : (
        <div className="bg-[#092C44] text-white rounded-xl p-4 space-y-1.5">
          <h4 className="text-sm font-bold">{bn ? 'গোল মিটিং বোর্ড' : 'Round Meeting Board'}</h4>
          <p className="text-xs text-white/80">
            {bn
              ? 'সব শিক্ষক একসঙ্গে বসে রুটিন, পরীক্ষা আর ক্লাসের আলোচ্য বিষয় ও সিদ্ধান্ত শেয়ার করতে পারবেন (লগইন করার পর লাইভ বোর্ড চালু হবে)।'
              : 'Sign in to post and track live round-meeting discussions, decisions, and tasks.'}
          </p>
        </div>
      )}
    </section>
  );
}
