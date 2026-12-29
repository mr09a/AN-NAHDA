// টিচার প্যানেল: স্থায়ী + সম্পাদনাযোগ্য শিক্ষক তালিকা ও নিচে লাইভ গোল মিটিং বোর্ড।
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Edit3, Phone, Plus, Trash2, X } from 'lucide-react';
import { useBackLayer } from '../../lib/backNavigation';
import {
  DEFAULT_TEACHER_PROFILES,
  deleteTeacherProfile,
  listMeetingNotes,
  listTeacherProfiles,
  saveTeacherProfile,
  seedDefaultTeacherProfiles,
} from '../../lib/workspaceService';
import { ConfirmActionModal } from '../v2/ConfirmActionModal';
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
  const canEditProfiles =
    canLiveSync && (portalRole === 'admin' || portalRole === 'head_teacher');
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

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<TeacherProfile | null>(null);
  const [name, setName] = useState('');
  const [duty, setDuty] = useState('');
  const [assignedClassLabel, setAssignedClassLabel] = useState('');
  const [phone, setPhone] = useState('');
  const [order, setOrder] = useState(1);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileErr, setProfileErr] = useState('');
  const [seeding, setSeeding] = useState(false);
  const [deletingProfile, setDeletingProfile] = useState<TeacherProfile | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  useBackLayer(editorOpen && !savingProfile, 'teacher-profile-editor', () =>
    setEditorOpen(false)
  );

  const refreshProfiles = useCallback(async () => {
    if (!workspaceId || !currentUserUid) return;
    const rows = await listTeacherProfiles(workspaceId);
    setSavedProfiles(rows);
  }, [workspaceId, currentUserUid]);

  const refreshNotes = useCallback(async () => {
    if (!workspaceId || !currentUserUid) return;
    setLoadingNotes(true);
    try {
      const rows = await listMeetingNotes(workspaceId);
      setMeetingNotes(rows);
    } finally {
      setLoadingNotes(false);
    }
  }, [workspaceId, currentUserUid]);

  useEffect(() => {
    if (!canLiveSync) return;
    void refreshProfiles();
    void refreshNotes();
  }, [canLiveSync, refreshProfiles, refreshNotes]);

  const usingDefaults = savedProfiles === null || savedProfiles.length === 0;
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

  const handleSeedDefaults = async () => {
    if (!workspaceId || !currentUserUid) return;
    setSeeding(true);
    try {
      await seedDefaultTeacherProfiles(workspaceId, currentUserUid);
      await refreshProfiles();
      onNotify?.(
        bn
          ? 'স্থায়ী শিক্ষকদের তালিকা সংরক্ষিত হয়েছে — এখন যেকোনো কার্ড এডিট করতে পারবেন'
          : 'Default teacher list saved and ready to edit'
      );
    } catch {
      onNotify?.(bn ? 'তালিকা সংরক্ষণ করা যায়নি।' : 'Could not save default list.');
    } finally {
      setSeeding(false);
    }
  };

  const openAddModal = () => {
    setEditingProfile(null);
    setName('');
    setDuty('');
    setAssignedClassLabel('');
    setPhone('');
    setOrder(displayedTeachers.length + 1);
    setProfileErr('');
    setEditorOpen(true);
  };

  const openEditModal = (t: TeacherProfile) => {
    setEditingProfile(t);
    setName(t.name);
    setDuty(t.duty);
    setAssignedClassLabel(t.assignedClassLabel || '');
    setPhone(t.phone || '');
    setOrder(t.order || 1);
    setProfileErr('');
    setEditorOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceId || !currentUserUid) return;
    if (!name.trim() || !duty.trim()) {
      setProfileErr(bn ? 'নাম ও দায়িত্ব/পদবি আবশ্যক।' : 'Name and duty are required.');
      return;
    }
    setSavingProfile(true);
    setProfileErr('');
    try {
      await saveTeacherProfile(
        workspaceId,
        currentUserUid,
        editingProfile ? editingProfile.id : null,
        {
          name: name.trim(),
          duty: duty.trim(),
          assignedClassLabel: assignedClassLabel.trim(),
          phone: phone.trim(),
          order: Math.max(0, Math.min(500, Math.round(Number(order) || 1))),
          active: true,
        }
      );
      setEditorOpen(false);
      await refreshProfiles();
      onNotify?.(
        bn
          ? editingProfile
            ? `“${name.trim()}”-এর তথ্য হালনাগাদ হয়েছে`
            : `“${name.trim()}” টিচার প্যানেলে যুক্ত হয়েছেন`
          : 'Teacher profile saved'
      );
    } catch (err) {
      setProfileErr(
        err instanceof Error
          ? err.message
          : bn
            ? 'সেভ করা যায়নি।'
            : 'Failed to save profile.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const confirmDeleteProfile = async () => {
    if (!workspaceId || !deletingProfile) return;
    setDeleteBusy(true);
    try {
      await deleteTeacherProfile(workspaceId, deletingProfile.id);
      setDeletingProfile(null);
      await refreshProfiles();
      onNotify?.(bn ? 'শিক্ষকের কার্ডটি সরানো হয়েছে' : 'Teacher card removed');
    } catch {
      onNotify?.(bn ? 'কার্ডটি সরানো যায়নি।' : 'Could not remove teacher card.');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="text-sm sm:text-base font-bold text-[#092C44]">
            {bn ? 'টিচার প্যানেল — সব শিক্ষক' : 'Teacher Panel — All Teachers'}
          </h3>
          {usingDefaults && canEditProfiles && (
            <p className="text-[11px] text-slate-500">
              {bn
                ? 'বর্তমানে স্থায়ী ডিফল্ট তালিকা দেখানো হচ্ছে; পরিবর্তন করতে সংরক্ষণ করুন বা নতুন শিক্ষক যোগ করুন।'
                : 'Showing default permanent roster; save defaults or add a teacher to customize.'}
            </p>
          )}
        </div>
        {canEditProfiles && (
          <div className="flex flex-wrap items-center gap-2">
            {usingDefaults && (
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeedDefaults()}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#092C44]/30 bg-slate-50 text-xs font-semibold text-[#092C44] hover:bg-slate-100 cursor-pointer disabled:opacity-60"
              >
                <span>
                  {seeding
                    ? bn
                      ? 'সংরক্ষণ হচ্ছে…'
                      : 'Saving…'
                    : bn
                      ? 'ডিফল্ট তালিকা এডিটযোগ্য করুন'
                      : 'Enable Editing Defaults'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={openAddModal}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#092C44] text-white text-xs font-semibold hover:bg-[#0E3D5E] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{bn ? 'শিক্ষক যোগ করুন' : 'Add Teacher'}</span>
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {displayedTeachers.map((t) => (
          <div
            key={t.id}
            className="relative border border-slate-200 rounded-xl p-3 text-center space-y-1 bg-white hover:border-[#092C44]/30 transition-colors"
          >
            {canEditProfiles && !usingDefaults && (
              <div className="absolute top-1.5 right-1.5 flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => openEditModal(t)}
                  aria-label={bn ? 'সম্পাদনা' : 'Edit'}
                  className="p-1 rounded-md text-slate-400 hover:text-[#092C44] hover:bg-slate-100 cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeletingProfile(t)}
                  aria-label={bn ? 'সরান' : 'Remove'}
                  className="p-1 rounded-md text-slate-400 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            )}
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
          canModerateAll={canEditProfiles}
          currentUserUid={currentUserUid}
          currentUserName={currentUserName}
          lang={lang}
          onRefresh={refreshNotes}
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

      {editorOpen && (
        <div
          className="fixed inset-0 z-[85] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!savingProfile) setEditorOpen(false);
          }}
        >
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display text-base font-bold text-[#092C44]">
                {editingProfile
                  ? bn
                    ? 'শিক্ষকের তথ্য সম্পাদনা'
                    : 'Edit Teacher Card'
                  : bn
                    ? 'নতুন শিক্ষক যুক্ত করুন'
                    : 'Add Teacher Card'}
              </h4>
              <button
                type="button"
                disabled={savingProfile}
                onClick={() => setEditorOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {bn ? 'শিক্ষকের নাম *' : 'Teacher Name *'}
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={120}
                  className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#092C44]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {bn ? 'দায়িত্ব / পদবি *' : 'Duty / Role *'}
                </label>
                <input
                  type="text"
                  value={duty}
                  onChange={(e) => setDuty(e.target.value)}
                  maxLength={120}
                  placeholder={bn ? 'যেমন: ৫ম শ্রেণি শিক্ষক · আরবি' : 'e.g. Class 5 Teacher'}
                  className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#092C44]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {bn ? 'শ্রেণি (ঐচ্ছিক)' : 'Class (optional)'}
                  </label>
                  <input
                    type="text"
                    value={assignedClassLabel}
                    onChange={(e) => setAssignedClassLabel(e.target.value)}
                    maxLength={80}
                    className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#092C44]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {bn ? 'ক্রম নম্বর' : 'Display Order'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={order}
                    onChange={(e) => setOrder(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono-tabular focus:outline-none focus:border-[#092C44]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {bn ? 'মোবাইল নম্বর (ঐচ্ছিক)' : 'Mobile (optional)'}
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  maxLength={25}
                  placeholder="01XXXXXXXXX"
                  className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono-tabular focus:outline-none focus:border-[#092C44]"
                />
              </div>
            </div>

            {profileErr && <p className="text-xs font-semibold text-red-700">{profileErr}</p>}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={savingProfile}
                onClick={() => setEditorOpen(false)}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {bn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[#092C44] text-xs font-bold text-white hover:bg-[#0E3D5E] cursor-pointer disabled:opacity-60"
              >
                {savingProfile
                  ? bn
                    ? 'সেভ হচ্ছে…'
                    : 'Saving…'
                  : bn
                    ? 'সংরক্ষণ করুন'
                    : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmActionModal
        open={Boolean(deletingProfile)}
        lang={lang}
        title={bn ? 'শিক্ষকের কার্ড সরাবেন?' : 'Remove teacher card?'}
        description={
          deletingProfile
            ? bn
              ? `“${deletingProfile.name}” কার্ডটি টিচার প্যানেল থেকে সরানো হবে।`
              : `“${deletingProfile.name}” will be removed from the teacher panel.`
            : ''
        }
        danger
        busy={deleteBusy}
        onCancel={() => setDeletingProfile(null)}
        onConfirm={confirmDeleteProfile}
      />
    </section>
  );
}
