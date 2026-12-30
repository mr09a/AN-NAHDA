// টিচার প্যানেল: ড্যাশবোর্ডে সংরক্ষিত শিক্ষক তালিকা (কার্ডে চাপ দিলে মোবাইল নম্বরসহ বিস্তারিত দেখাবে) ও নিচে লাইভ গোল মিটিং বোর্ড।
// শিক্ষক যুক্ত/সম্পাদনা/বাদ দেওয়ার নিরাপদ ব্যবস্থাপনা আলাদাভাবে সেটিংস → শিক্ষক তালিকা পেজে রাখা হয়েছে।
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, GraduationCap, Hash, Lock, Phone, X } from 'lucide-react';
import { useBackLayer } from '../../lib/backNavigation';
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
  const [selectedTeacher, setSelectedTeacher] = useState<TeacherProfile | null>(null);

  useBackLayer(Boolean(selectedTeacher), 'teacher-profile-detail', () => {
    setSelectedTeacher(null);
  });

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

  const handleCopyPhone = async (phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      onNotify?.(bn ? `মোবাইল নম্বর কপি হয়েছে: ${phone}` : `Copied: ${phone}`);
    } catch {
      onNotify?.(bn ? 'নম্বর কপি করা যায়নি' : 'Could not copy phone number');
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="text-sm sm:text-base font-bold text-[#092C44]">
            {bn ? 'টিচার প্যানেল — সব শিক্ষক' : 'Teacher Panel — All Teachers'}
          </h3>
          <p className="text-[11px] text-slate-500">
            {bn
              ? 'যেকোনো শিক্ষকের কার্ডে চাপ দিলে মোবাইল নম্বরসহ বিস্তারিত তথ্য দেখাবে।'
              : 'Tap any teacher card to view full details and contact number.'}
          </p>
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
          <button
            key={t.id}
            type="button"
            onClick={() => setSelectedTeacher(t)}
            className="border border-slate-200 rounded-xl p-3 text-center space-y-1 bg-white hover:border-[#092C44] hover:bg-slate-50/70 transition-all cursor-pointer group focus:outline-none focus:ring-2 focus:ring-[#E5A913]"
          >
            <div className="mx-auto h-10 w-10 rounded-full bg-[#092C44] text-[#E5A913] flex items-center justify-center font-bold group-hover:scale-105 transition-transform">
              {t.name.slice(0, 1)}
            </div>
            <p className="text-xs font-bold text-slate-800 break-words">{t.name}</p>
            <p className="text-[11px] text-slate-500 break-words">{t.duty}</p>
            {t.phone ? (
              <span className="inline-flex items-center justify-center gap-1 text-[10px] font-mono-tabular text-[#136F46]">
                <Phone className="w-2.5 h-2.5" />
                {t.phone}
              </span>
            ) : (
              <span className="inline-block text-[10px] text-slate-400">
                {bn ? 'বিস্তারিত দেখুন' : 'View details'}
              </span>
            )}
          </button>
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

      {/* Teacher Profile Detail Modal */}
      {selectedTeacher && (
        <div
          className="fixed inset-0 z-[90] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={bn ? 'শিক্ষকের বিস্তারিত তথ্য' : 'Teacher Profile Details'}
          onClick={() => setSelectedTeacher(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="bg-gradient-to-br from-[#092C44] to-[#0E3D5E] px-5 pt-5 pb-6 text-white relative">
              <button
                type="button"
                onClick={() => setSelectedTeacher(null)}
                aria-label={bn ? 'বন্ধ করুন' : 'Close'}
                className="absolute top-3 right-3 p-1.5 rounded-lg text-white/80 hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-3.5 pr-7">
                <div className="h-14 w-14 rounded-2xl bg-[#E5A913] text-[#092C44] flex items-center justify-center font-display text-xl font-bold shrink-0 shadow-sm">
                  {selectedTeacher.name.slice(0, 1)}
                </div>
                <div className="min-w-0">
                  <h4 className="font-display text-lg font-bold leading-snug break-words">
                    {selectedTeacher.name}
                  </h4>
                  <p className="text-xs text-emerald-100/95 mt-0.5 break-words">
                    {selectedTeacher.duty}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-5 space-y-3.5">
              <div className="grid grid-cols-1 gap-2.5 text-sm">
                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                  <span className="inline-flex items-center gap-2 text-xs text-slate-500">
                    <GraduationCap className="w-4 h-4 text-[#092C44]" />
                    {bn ? 'নির্ধারিত শ্রেণি' : 'Assigned Class'}
                  </span>
                  <span className="text-xs font-bold text-[#092C44] text-right">
                    {selectedTeacher.assignedClassLabel || (bn ? 'সাধারণ / সকল শ্রেণি' : 'General / All')}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                  <span className="inline-flex items-center gap-2 text-xs text-slate-500">
                    <Hash className="w-4 h-4 text-[#092C44]" />
                    {bn ? 'তালিকা ক্রম' : 'Roster Order'}
                  </span>
                  <span className="text-xs font-mono-tabular font-bold text-[#092C44]">
                    {selectedTeacher.order}
                  </span>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-[#0F5A38]">
                      <Phone className="w-4 h-4" />
                      {bn ? 'মোবাইল নম্বর' : 'Mobile Number'}
                    </span>
                    <span className="text-sm font-mono-tabular font-bold text-[#092C44]">
                      {selectedTeacher.phone || (bn ? 'যুক্ত নেই' : 'Not added')}
                    </span>
                  </div>

                  {selectedTeacher.phone && (
                    <div className="flex items-center gap-2 pt-0.5">
                      <a
                        href={`tel:${selectedTeacher.phone}`}
                        className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#136F46] px-3 py-2 text-xs font-bold text-white hover:bg-[#0F5A38] transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>{bn ? 'সরাসরি কল করুন' : 'Call Now'}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopyPhone(selectedTeacher.phone!)}
                        className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#136F46]/40 bg-white px-3 py-2 text-xs font-bold text-[#136F46] hover:bg-emerald-50 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>{bn ? 'কপি' : 'Copy'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedTeacher(null)}
                className="w-full min-h-[42px] rounded-xl bg-[#092C44] text-xs font-bold text-white hover:bg-[#0E3D5E] cursor-pointer"
              >
                {bn ? 'বন্ধ করুন' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
