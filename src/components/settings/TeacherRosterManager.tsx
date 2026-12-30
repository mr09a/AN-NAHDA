// সেটিংসের ভেতরের আলাদা ও সুরক্ষিত শিক্ষক তালিকা ব্যবস্থাপনা (Admin-only)।
// যোগ/সম্পাদনার জন্য ২-ধাপ যাচাই + চেকবক্স এবং বাদ দেওয়ার জন্য শিক্ষকের হুবহু নাম টাইপ + চেকবক্স আবশ্যক।
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  Lock,
  Phone,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useBackLayer } from '../../lib/backNavigation';
import {
  DEFAULT_TEACHER_PROFILES,
  deleteTeacherProfile,
  saveTeacherProfile,
  seedDefaultTeacherProfiles,
  subscribeTeacherProfiles,
} from '../../lib/workspaceService';
import type { TeacherProfile } from '../../types/madrasa';
import type { SettingsCtx } from './useSettingsController';

export function TeacherRosterManager({ ctx }: { ctx: SettingsCtx }) {
  const { workspace, currentUserUid, lang, onNotify, canAdmin } = ctx;
  const bn = lang === 'bn';
  const workspaceId = workspace.id;

  const [savedProfiles, setSavedProfiles] = useState<TeacherProfile[] | null>(null);
  const [loading, setLoading] = useState(true);

  // Add / Edit 2-step state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorStep, setEditorStep] = useState<'form' | 'confirm'>('form');
  const [editingProfile, setEditingProfile] = useState<TeacherProfile | null>(null);
  const [name, setName] = useState('');
  const [duty, setDuty] = useState('');
  const [assignedClassLabel, setAssignedClassLabel] = useState('');
  const [phone, setPhone] = useState('');
  const [order, setOrder] = useState(1);
  const [saveAckChecked, setSaveAckChecked] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileErr, setProfileErr] = useState('');

  // Seed default roster 2-step confirmation
  const [seedOpen, setSeedOpen] = useState(false);
  const [seedAckChecked, setSeedAckChecked] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Hardened delete state (must type exact name + check box)
  const [deletingProfile, setDeletingProfile] = useState<TeacherProfile | null>(null);
  const [deleteTypedName, setDeleteTypedName] = useState('');
  const [deleteAckChecked, setDeleteAckChecked] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteErr, setDeleteErr] = useState('');

  useBackLayer(editorOpen && !savingProfile, 'settings-teacher-editor', () => {
    setEditorOpen(false);
  });
  useBackLayer(Boolean(deletingProfile) && !deleteBusy, 'settings-teacher-delete', () => {
    setDeletingProfile(null);
  });
  useBackLayer(seedOpen && !seeding, 'settings-teacher-seed', () => {
    setSeedOpen(false);
  });

  useEffect(() => {
    if (!canAdmin || !workspaceId) return;
    setLoading(true);
    const unsub = subscribeTeacherProfiles(
      workspaceId,
      (rows) => {
        setSavedProfiles(rows);
        setLoading(false);
      },
      () => {
        setSavedProfiles((prev) => prev ?? []);
        setLoading(false);
      }
    );
    return () => {
      unsub();
    };
  }, [canAdmin, workspaceId]);

  const usingDefaults = savedProfiles !== null && savedProfiles.length === 0;
  const displayedTeachers: TeacherProfile[] = useMemo(() => {
    if (savedProfiles && savedProfiles.length > 0) {
      return savedProfiles;
    }
    return DEFAULT_TEACHER_PROFILES.map((t) => ({
      ...t,
      updatedBy: '',
      updatedAt: null,
    }));
  }, [savedProfiles]);

  if (!canAdmin) return null;

  const openAddModal = () => {
    setEditingProfile(null);
    setName('');
    setDuty('');
    setAssignedClassLabel('');
    setPhone('');
    setOrder(displayedTeachers.length + 1);
    setProfileErr('');
    setSaveAckChecked(false);
    setEditorStep('form');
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
    setSaveAckChecked(false);
    setEditorStep('form');
    setEditorOpen(true);
  };

  const handleGoToConfirmStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !duty.trim()) {
      setProfileErr(bn ? 'শিক্ষকের নাম ও দায়িত্ব/পদবি আবশ্যক।' : 'Name and duty are required.');
      return;
    }
    setProfileErr('');
    setSaveAckChecked(false);
    setEditorStep('confirm');
  };

  const handleConfirmedSave = async () => {
    if (!workspaceId || !currentUserUid || !saveAckChecked) return;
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
      onNotify?.(
        bn
          ? editingProfile
            ? `“${name.trim()}”-এর তথ্য নিরাপদে হালনাগাদ হয়েছে`
            : `“${name.trim()}” টিচার প্যানেলে যুক্ত হয়েছেন`
          : 'Teacher profile saved'
      );
    } catch (err) {
      setProfileErr(
        err instanceof Error
          ? err.message
          : bn
            ? 'সংরক্ষণ করা যায়নি।'
            : 'Failed to save profile.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSeedDefaults = async () => {
    if (!workspaceId || !currentUserUid || !seedAckChecked) return;
    setSeeding(true);
    try {
      await seedDefaultTeacherProfiles(workspaceId, currentUserUid);
      setSeedOpen(false);
      setSeedAckChecked(false);
      onNotify?.(
        bn
          ? 'স্থায়ী শিক্ষকদের তালিকা সংরক্ষিত হয়েছে — এখন যাচাই করে সম্পাদনা করা যাবে'
          : 'Default teacher list saved for guarded editing'
      );
    } catch {
      onNotify?.(bn ? 'তালিকা সংরক্ষণ করা যায়নি।' : 'Could not save default list.');
    } finally {
      setSeeding(false);
    }
  };

  const openDeleteModal = (t: TeacherProfile) => {
    setDeletingProfile(t);
    setDeleteTypedName('');
    setDeleteAckChecked(false);
    setDeleteErr('');
  };

  const deleteNameMatches =
    Boolean(deletingProfile) && deleteTypedName.trim() === deletingProfile!.name.trim();
  const canConfirmDelete = deleteNameMatches && deleteAckChecked && !deleteBusy;

  const handleConfirmedDelete = async () => {
    if (!workspaceId || !deletingProfile || !canConfirmDelete) return;
    setDeleteBusy(true);
    setDeleteErr('');
    try {
      await deleteTeacherProfile(workspaceId, deletingProfile.id);
      const removedName = deletingProfile.name;
      setDeletingProfile(null);
      onNotify?.(
        bn
          ? `“${removedName}” টিচার প্যানেল থেকে সরানো হয়েছে`
          : `Removed “${removedName}” from teacher roster`
      );
    } catch (err) {
      setDeleteErr(
        err instanceof Error
          ? err.message
          : bn
            ? 'মুছে ফেলা যায়নি।'
            : 'Could not remove teacher profile.'
      );
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-sm">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-start gap-3 min-w-0">
          <div className="p-2.5 rounded-xl bg-[#092C44] text-[#E5A913] shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base sm:text-lg font-bold text-[#092C44]">
                {bn ? 'শিক্ষক তালিকা ব্যবস্থাপনা (সুরক্ষিত)' : 'Teacher Roster Management (Guarded)'}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-[#136F46]/25 px-2 py-0.5 text-[11px] font-semibold text-[#136F46]">
                <Lock className="w-3 h-3" />
                {bn ? 'শুধু অ্যাডমিন' : 'Admin Only'}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {bn
                ? 'মূল ড্যাশবোর্ড থেকে সরাসরি শিক্ষক যোগ/বাদ দেওয়া বন্ধ রাখা হয়েছে। ভুলবশত পরিবর্তন ঠেকাতে এখানে প্রতিটি সংযোজন ২-ধাপ যাচাই এবং প্রতিটি বিয়োগে শিক্ষকের হুবহু নাম টাইপ করতে হবে।'
                : 'Direct edits are disabled on the main dashboard. Every addition requires 2-step verification and every removal requires typing the teacher’s exact name.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {usingDefaults && (
            <button
              type="button"
              onClick={() => {
                setSeedAckChecked(false);
                setSeedOpen(true);
              }}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#092C44]/30 bg-slate-50 text-xs font-bold text-[#092C44] hover:bg-slate-100 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{bn ? 'ডিফল্ট তালিকা সম্পাদনাযোগ্য করুন' : 'Enable Default List Editing'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={openAddModal}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#092C44] text-white text-xs sm:text-sm font-bold hover:bg-[#0E3D5E] cursor-pointer"
          >
            <UserPlus className="w-4 h-4 text-[#E5A913]" />
            <span>{bn ? 'নতুন শিক্ষক যুক্ত করুন' : 'Add New Teacher'}</span>
          </button>
        </div>
      </div>

      {/* Warning notice */}
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-950">
        <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          {bn
            ? 'সতর্কতা: এখানে সংরক্ষিত পরিবর্তনগুলো সরাসরি সব ড্যাশবোর্ডের “টিচার প্যানেল”-এ দেখাবে এবং অ্যাক্টিভিটি লগে রেকর্ড থাকবে। শুধুমাত্র নিশ্চিত হয়ে পরিবর্তন করুন।'
            : 'Notice: Changes saved here update the Teacher Panel across all dashboards and are recorded in the Activity Log.'}
        </p>
      </div>

      {usingDefaults && !loading && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700">
          {bn
            ? 'বর্তমানে স্থায়ী ডিফল্ট তালিকা প্রদর্শিত হচ্ছে। বিদ্যমান কোনো কার্ড সম্পাদনা বা বাদ দিতে প্রথমে উপরের “ডিফল্ট তালিকা সম্পাদনাযোগ্য করুন” বাটনে গিয়ে নিশ্চিত করুন।'
            : 'Currently displaying the built-in default roster. To edit or remove an existing default card, first enable default list editing above.'}
        </div>
      )}

      {/* Teacher Roster Table / Cards */}
      {loading ? (
        <div className="py-10 text-center text-sm text-slate-500">
          {bn ? 'শিক্ষক তালিকা লোড হচ্ছে…' : 'Loading teacher roster…'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {displayedTeachers.map((t) => (
            <div
              key={t.id}
              className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3 hover:border-[#092C44]/35 transition-colors"
            >
              <div className="flex items-start gap-3">
                <div className="h-11 w-11 rounded-full bg-[#092C44] text-[#E5A913] flex items-center justify-center font-bold text-sm shrink-0">
                  {t.name.slice(0, 1)}
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-sm font-bold text-[#092C44] break-words">{t.name}</p>
                  <p className="text-xs text-slate-600 break-words">{t.duty}</p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pt-0.5 text-[11px] text-slate-500">
                    {t.assignedClassLabel && <span>{t.assignedClassLabel}</span>}
                    <span className="font-mono-tabular">
                      {bn ? `ক্রম: ${t.order}` : `Order: ${t.order}`}
                    </span>
                  </div>
                  {t.phone && (
                    <a
                      href={`tel:${t.phone}`}
                      className="inline-flex items-center gap-1 text-[11px] font-mono-tabular text-[#136F46] hover:underline pt-0.5"
                    >
                      <Phone className="w-3 h-3" />
                      {t.phone}
                    </a>
                  )}
                </div>
              </div>

              {!usingDefaults && (
                <div className="flex items-center justify-end gap-2 pt-2.5 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => openEditModal(t)}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#092C44] hover:bg-slate-50 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{bn ? 'সম্পাদনা' : 'Edit'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openDeleteModal(t)}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{bn ? 'বাদ দিন' : 'Remove'}</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 2-Step Add/Edit Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-[90] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!savingProfile) setEditorOpen(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div>
                <h3 className="font-display text-base font-bold text-[#092C44]">
                  {editingProfile
                    ? bn
                      ? 'শিক্ষকের তথ্য সম্পাদনা'
                      : 'Edit Teacher Profile'
                    : bn
                      ? 'নতুন শিক্ষক যুক্ত করুন'
                      : 'Add New Teacher'}
                </h3>
                <p className="text-[11px] font-semibold text-[#136F46] mt-0.5">
                  {editorStep === 'form'
                    ? bn
                      ? 'ধাপ ১/২: তথ্য পূরণ করুন'
                      : 'Step 1/2: Enter details'
                    : bn
                      ? 'ধাপ ২/২: যাচাই ও চূড়ান্ত নিশ্চিতকরণ'
                      : 'Step 2/2: Review & confirm'}
                </p>
              </div>
              <button
                type="button"
                disabled={savingProfile}
                onClick={() => setEditorOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editorStep === 'form' ? (
              <form onSubmit={handleGoToConfirmStep} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {bn ? 'শিক্ষকের পূর্ণ নাম *' : 'Full Name *'}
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

                {profileErr && <p className="text-xs font-semibold text-red-700">{profileErr}</p>}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditorOpen(false)}
                    className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {bn ? 'বাতিল' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="min-h-[42px] px-4 py-2 rounded-lg bg-[#092C44] text-xs font-bold text-white hover:bg-[#0E3D5E] cursor-pointer"
                  >
                    {bn ? 'পরবর্তী ধাপ: যাচাই করুন' : 'Next: Review'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2 text-xs">
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500">{bn ? 'নাম' : 'Name'}</span>
                    <span className="font-bold text-[#092C44] text-right">{name.trim()}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500">{bn ? 'দায়িত্ব / পদবি' : 'Duty'}</span>
                    <span className="font-semibold text-slate-800 text-right">{duty.trim()}</span>
                  </div>
                  {assignedClassLabel.trim() && (
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">{bn ? 'শ্রেণি' : 'Class'}</span>
                      <span className="font-semibold text-slate-800 text-right">
                        {assignedClassLabel.trim()}
                      </span>
                    </div>
                  )}
                  {phone.trim() && (
                    <div className="flex justify-between gap-3">
                      <span className="text-slate-500">{bn ? 'মোবাইল' : 'Phone'}</span>
                      <span className="font-mono-tabular font-semibold text-slate-800 text-right">
                        {phone.trim()}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500">{bn ? 'ক্রম নম্বর' : 'Order'}</span>
                    <span className="font-mono-tabular font-semibold text-slate-800">{order}</span>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 rounded-xl border border-[#136F46]/30 bg-emerald-50/60 p-3 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={saveAckChecked}
                    onChange={(e) => setSaveAckChecked(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#136F46] shrink-0"
                  />
                  <span className="leading-relaxed font-medium">
                    {bn
                      ? 'আমি যাচাই করে নিশ্চিতভাবে সংরক্ষণ করছি যে এই তথ্য সব ড্যাশবোর্ডের টিচার প্যানেলে যুক্ত/হালনাগাদ হবে।'
                      : 'I have verified these details and confirm saving them to the Teacher Panel.'}
                  </span>
                </label>

                {profileErr && <p className="text-xs font-semibold text-red-700">{profileErr}</p>}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={savingProfile}
                    onClick={() => setEditorStep('form')}
                    className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{bn ? 'পিছনে যান' : 'Back'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!saveAckChecked || savingProfile}
                    onClick={() => void handleConfirmedSave()}
                    className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#136F46] text-xs font-bold text-white hover:bg-[#0F5A38] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {savingProfile
                        ? bn
                          ? 'সংরক্ষণ হচ্ছে…'
                          : 'Saving…'
                        : bn
                          ? 'নিশ্চিত করে সংরক্ষণ করুন'
                          : 'Confirm & Save'}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2-Step Seed Defaults Modal */}
      {seedOpen && (
        <div
          className="fixed inset-0 z-[90] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!seeding) setSeedOpen(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display text-base font-bold text-[#092C44]">
                {bn ? 'ডিফল্ট তালিকা সংরক্ষণ নিশ্চিতকরণ' : 'Confirm Enabling Default Roster'}
              </h3>
              <button
                type="button"
                disabled={seeding}
                onClick={() => setSeedOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {bn
                ? 'বর্তমান স্থায়ী শিক্ষক তালিকাটি ডাটাবেজে সংরক্ষণ করলে পরবর্তীতে এই সুরক্ষিত সেটিংস পেজ থেকে প্রতিটি শিক্ষকের তথ্য সম্পাদনা বা যাচাইপূর্বক বাদ দেওয়া যাবে।'
                : 'Saving the default teacher roster into the database lets admins edit or carefully remove profiles from this guarded Settings page.'}
            </p>
            <label className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 cursor-pointer">
              <input
                type="checkbox"
                checked={seedAckChecked}
                onChange={(e) => setSeedAckChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#092C44] shrink-0"
              />
              <span className="font-medium leading-relaxed">
                {bn
                  ? 'আমি বুঝেছি এবং ডিফল্ট শিক্ষক তালিকা ডাটাবেজে সংরক্ষণ করতে নিশ্চিত করছি।'
                  : 'I understand and confirm saving the default teacher roster to the database.'}
              </span>
            </label>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={seeding}
                onClick={() => setSeedOpen(false)}
                className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {bn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={!seedAckChecked || seeding}
                onClick={() => void handleSeedDefaults()}
                className="min-h-[42px] px-4 py-2 rounded-lg bg-[#092C44] text-xs font-bold text-white hover:bg-[#0E3D5E] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {seeding
                  ? bn
                    ? 'সংরক্ষণ হচ্ছে…'
                    : 'Saving…'
                  : bn
                    ? 'নিশ্চিত করে সংরক্ষণ করুন'
                    : 'Confirm & Enable'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hardened Remove Modal (Must type exact name + checkbox) */}
      {deletingProfile && (
        <div
          className="fixed inset-0 z-[95] bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!deleteBusy) setDeletingProfile(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-red-200 shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-red-100 text-red-700 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-base font-bold text-red-900">
                  {bn ? 'শিক্ষকের নাম চূড়ান্তভাবে বাদ দেবেন?' : 'Permanently remove teacher?'}
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {bn
                    ? `এই কাজটি সম্পন্ন করলে সব ড্যাশবোর্ডের টিচার প্যানেল থেকে “${deletingProfile.name}”-এর কার্ড মুছে যাবে।`
                    : `This will remove “${deletingProfile.name}” from the Teacher Panel on all dashboards.`}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-800">
                {bn ? 'নিশ্চিত করতে শিক্ষকের হুবহু নাম নিচে লিখুন:' : 'Type the teacher’s exact name to confirm:'}
              </label>
              <div className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-[#092C44] select-all">
                {deletingProfile.name}
              </div>
              <input
                type="text"
                value={deleteTypedName}
                onChange={(e) => setDeleteTypedName(e.target.value)}
                placeholder={deletingProfile.name}
                autoComplete="off"
                className="w-full min-h-[42px] px-3 py-2 border border-red-300 rounded-lg text-sm focus:outline-none focus:border-red-600"
              />
              {deleteTypedName.length > 0 && !deleteNameMatches && (
                <p className="text-[11px] font-medium text-red-700">
                  {bn ? 'নামটি হুবহু মেলেনি।' : 'Name does not match exactly.'}
                </p>
              )}
            </div>

            <label className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/70 p-3 text-xs text-red-950 cursor-pointer">
              <input
                type="checkbox"
                checked={deleteAckChecked}
                onChange={(e) => setDeleteAckChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-red-700 shrink-0"
              />
              <span className="font-medium leading-relaxed">
                {bn
                  ? 'আমি জেনেশুনে এবং নিশ্চিতভাবে এই শিক্ষকের কার্ডটি টিচার প্যানেল থেকে বাদ দিচ্ছি।'
                  : 'I intentionally confirm removing this teacher card from the panel.'}
              </span>
            </label>

            {deleteErr && <p className="text-xs font-semibold text-red-700">{deleteErr}</p>}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeletingProfile(null)}
                className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {bn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={!canConfirmDelete}
                onClick={() => void handleConfirmedDelete()}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-700 text-xs font-bold text-white hover:bg-red-800 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>
                  {deleteBusy
                    ? bn
                      ? 'বাদ দেওয়া হচ্ছে…'
                      : 'Removing…'
                    : bn
                      ? 'স্থায়ীভাবে বাদ দিন'
                      : 'Confirm Remove'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
