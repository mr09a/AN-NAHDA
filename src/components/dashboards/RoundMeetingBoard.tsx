// এই ফাইলটি টিচার প্যানেলের নিচে সংরক্ষিত ও লাইভ "গোল মিটিং" আলোচ্য বিষয়, সিদ্ধান্ত ও কাজের বোর্ড সরবরাহ করে।
import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Edit3,
  MessageSquarePlus,
  Trash2,
} from 'lucide-react';
import {
  deleteMeetingNote,
  saveMeetingNote,
  toggleMeetingNoteStatus,
} from '../../lib/workspaceService';
import { ConfirmActionModal } from '../v2/ConfirmActionModal';
import { computeMeetingTaskStats } from '../../lib/governance';
import type {
  LangMode,
  MeetingNote,
  MeetingNoteCategory,
} from '../../types/madrasa';

interface RoundMeetingBoardProps {
  workspaceId: string;
  notes: MeetingNote[];
  loading: boolean;
  canPost: boolean;
  canModerateAll: boolean;
  currentUserUid: string;
  currentUserName: string;
  lang: LangMode;
  onRefresh: () => Promise<void>;
  onNotify?: (msg: string) => void;
}

const CATEGORY_META: Record<
  MeetingNoteCategory,
  { bn: string; en: string; cls: string }
> = {
  discussion: {
    bn: 'আলোচনা',
    en: 'Discussion',
    cls: 'bg-sky-500/20 text-sky-100 border-sky-300/30',
  },
  decision: {
    bn: 'সিদ্ধান্ত',
    en: 'Decision',
    cls: 'bg-emerald-500/20 text-emerald-100 border-emerald-300/30',
  },
  task: {
    bn: 'কাজ',
    en: 'Task',
    cls: 'bg-amber-500/20 text-amber-100 border-amber-300/30',
  },
};

export function RoundMeetingBoard({
  workspaceId,
  notes,
  loading,
  canPost,
  canModerateAll,
  currentUserUid,
  currentUserName,
  lang,
  onRefresh,
  onNotify,
}: RoundMeetingBoardProps) {
  const bn = lang === 'bn';
  const [filterCat, setFilterCat] = useState<'all' | 'open_tasks' | MeetingNoteCategory>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<MeetingNote | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState<MeetingNoteCategory>('discussion');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deletingNote, setDeletingNote] = useState<MeetingNote | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const visibleNotes = useMemo(() => {
    if (filterCat === 'all') return notes;
    if (filterCat === 'open_tasks') return notes.filter((n) => n.category === 'task' && n.status !== 'done');
    return notes.filter((n) => n.category === filterCat);
  }, [notes, filterCat]);

  const taskStats = useMemo(() => computeMeetingTaskStats(notes), [notes]);
  const openCount = useMemo(() => notes.filter((n) => n.status === 'open').length, [notes]);

  const openCreateForm = () => {
    setEditingNote(null);
    setTitle('');
    setBody('');
    setCategory('discussion');
    setError('');
    setFormOpen(true);
  };

  const openEditForm = (note: MeetingNote) => {
    setEditingNote(note);
    setTitle(note.title);
    setBody(note.body);
    setCategory(note.category);
    setError('');
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError(bn ? 'আলোচ্য বিষয়ের শিরোনাম লিখুন।' : 'Please enter a title.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await saveMeetingNote(
        workspaceId,
        { uid: currentUserUid, name: currentUserName },
        editingNote,
        { title: title.trim(), body: body.trim(), category }
      );
      setFormOpen(false);
      setEditingNote(null);
      setTitle('');
      setBody('');
      await onRefresh();
      onNotify?.(
        bn
          ? editingNote
            ? 'মিটিং নোট হালনাগাদ হয়েছে'
            : 'গোল মিটিংয়ে নতুন বিষয় যুক্ত হয়েছে'
          : editingNote
            ? 'Meeting note updated'
            : 'Meeting note added'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : bn
            ? 'সংরক্ষণ করা যায়নি, আবার চেষ্টা করুন।'
            : 'Failed to save note.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (note: MeetingNote) => {
    try {
      const next = note.status === 'done' ? 'open' : 'done';
      await toggleMeetingNoteStatus(workspaceId, note.id, next);
      await onRefresh();
      onNotify?.(
        bn
          ? next === 'done'
            ? 'বিষয়টি সম্পন্ন চিহ্নিত হয়েছে'
            : 'বিষয়টি আবার চলমান করা হয়েছে'
          : next === 'done'
            ? 'Marked as done'
            : 'Reopened'
      );
    } catch {
      onNotify?.(bn ? 'অবস্থা পরিবর্তন করা যায়নি।' : 'Could not update status.');
    }
  };

  const confirmDelete = async () => {
    if (!deletingNote) return;
    setDeleteBusy(true);
    try {
      await deleteMeetingNote(workspaceId, deletingNote.id);
      setDeletingNote(null);
      await onRefresh();
      onNotify?.(bn ? 'মিটিং নোট মুছে ফেলা হয়েছে' : 'Meeting note deleted');
    } catch {
      onNotify?.(bn ? 'নোটটি মুছে ফেলা যায়নি।' : 'Could not delete note.');
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="bg-[#092C44] text-white rounded-xl p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm sm:text-base font-bold">
              {bn ? 'গোল মিটিং বোর্ড' : 'Round Meeting Board'}
            </h4>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white/15 text-emerald-100">
              {bn ? `চলমান: ${openCount}` : `Open: ${openCount}`}
            </span>
          </div>
          <p className="text-xs text-white/80">
            {bn
              ? 'সব শিক্ষক একসঙ্গে রুটিন, পরীক্ষা ও শ্রেণির আলোচ্য বিষয়, সিদ্ধান্ত ও কাজ এখানে লিখে রাখতে পারবেন।'
              : 'Share routine, exam, and classroom discussions, decisions, and tasks.'}
          </p>
        </div>

        {canPost && !formOpen && (
          <button
            type="button"
            onClick={openCreateForm}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#E5A913] text-[#092C44] text-xs font-bold hover:bg-amber-400 cursor-pointer shrink-0"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>{bn ? 'নতুন বিষয় লিখুন' : 'Add Note'}</span>
          </button>
        )}
      </div>

      {formOpen && canPost && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="bg-white/10 border border-white/20 rounded-xl p-3.5 space-y-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            {(['discussion', 'decision', 'task'] as MeetingNoteCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                  category === cat
                    ? 'bg-white text-[#092C44] border-white'
                    : 'bg-transparent text-white/85 border-white/25 hover:bg-white/10'
                }`}
              >
                {bn ? CATEGORY_META[cat].bn : CATEGORY_META[cat].en}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={160}
            placeholder={bn ? 'আলোচ্য বিষয়ের শিরোনাম *' : 'Note title *'}
            className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-white text-slate-900 text-sm focus:outline-none"
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={1500}
            rows={3}
            placeholder={
              bn
                ? 'বিস্তারিত আলোচনা, সিদ্ধান্ত বা করণীয় (ঐচ্ছিক)...'
                : 'Details, decision, or action item (optional)...'
            }
            className="w-full px-3 py-2 rounded-lg bg-white text-slate-900 text-sm focus:outline-none resize-y"
          />
          {error && <p className="text-xs font-semibold text-amber-200">{error}</p>}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setFormOpen(false);
                setEditingNote(null);
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-white/30 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
            >
              {bn ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[38px] px-4 py-1.5 rounded-lg bg-[#E5A913] text-[#092C44] text-xs font-bold hover:bg-amber-400 cursor-pointer disabled:opacity-60"
            >
              {saving
                ? bn
                  ? 'সেভ হচ্ছে…'
                  : 'Saving…'
                : editingNote
                  ? bn
                    ? 'আপডেট করুন'
                    : 'Update'
                  : bn
                    ? 'পোস্ট করুন'
                    : 'Post'}
            </button>
          </div>
        </form>
      )}

      {taskStats.totalTasks > 0 && (
        <div className="rounded-lg bg-white/10 border border-white/15 px-3 py-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
            <span className="text-emerald-100">
              {bn
                ? `মিটিংয়ের কাজের হিসাব: মোট ${taskStats.totalTasks} · সম্পন্ন ${taskStats.doneTasks} · বাকি ${taskStats.openTasks}`
                : `Task Tracker: ${taskStats.totalTasks} total · ${taskStats.doneTasks} done · ${taskStats.openTasks} open`}
            </span>
            <span className="font-mono-tabular text-[#E5A913]">{taskStats.completionPercent}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#E5A913] transition-all"
              style={{ width: `${taskStats.completionPercent}%` }}
            />
          </div>
        </div>
      )}

      {notes.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'open_tasks', 'discussion', 'decision', 'task'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilterCat(cat)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                filterCat === cat
                  ? 'bg-white text-[#092C44]'
                  : 'bg-white/10 text-white/80 hover:bg-white/20'
              }`}
            >
              {cat === 'all'
                ? bn
                  ? `সব (${notes.length})`
                  : `All (${notes.length})`
                : cat === 'open_tasks'
                  ? bn
                    ? `বাকি কাজ (${taskStats.openTasks})`
                    : `Open Tasks (${taskStats.openTasks})`
                  : bn
                    ? CATEGORY_META[cat].bn
                    : CATEGORY_META[cat].en}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <p className="text-xs text-white/70 py-2">
          {bn ? 'মিটিং নোট লোড হচ্ছে…' : 'Loading meeting notes…'}
        </p>
      ) : visibleNotes.length === 0 ? (
        <p className="text-xs text-white/75 bg-white/5 border border-white/10 rounded-lg px-3.5 py-3">
          {bn
            ? 'এখনো কোনো মিটিং নোট নেই। প্রথম আলোচ্য বিষয়টি যোগ করতে উপরের বাটনে চাপুন।'
            : 'No meeting notes yet. Click above to add the first discussion item.'}
        </p>
      ) : (
        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {visibleNotes.map((note) => {
            const meta = CATEGORY_META[note.category];
            const isOwner = Boolean(currentUserUid && note.authorUid === currentUserUid);
            const canEditOrDelete = canPost && (isOwner || canModerateAll);
            const isDone = note.status === 'done';
            return (
              <div
                key={note.id}
                className={`rounded-lg border px-3 py-2.5 transition-colors ${
                  isDone
                    ? 'bg-white/5 border-white/10 opacity-75'
                    : 'bg-white/10 border-white/20'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    {canPost && (
                      <button
                        type="button"
                        onClick={() => void handleToggleStatus(note)}
                        aria-label={isDone ? 'চলমান করুন' : 'সম্পন্ন করুন'}
                        className="mt-0.5 text-emerald-300 hover:text-white cursor-pointer shrink-0"
                      >
                        {isDone ? (
                          <CheckCircle2 className="w-4 h-4" />
                        ) : (
                          <Circle className="w-4 h-4" />
                        )}
                      </button>
                    )}
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${meta.cls}`}
                        >
                          {bn ? meta.bn : meta.en}
                        </span>
                        <span
                          className={`text-xs font-bold break-words ${
                            isDone ? 'line-through text-white/70' : 'text-white'
                          }`}
                        >
                          {note.title}
                        </span>
                      </div>
                      {note.body && (
                        <p className="text-xs text-white/80 whitespace-pre-wrap break-words">
                          {note.body}
                        </p>
                      )}
                      <p className="text-[11px] text-white/60">
                        {note.authorName}
                        {note.createdAt?.toDate
                          ? ` · ${note.createdAt.toDate().toLocaleDateString(bn ? 'bn-BD' : 'en-GB')}`
                          : ''}
                      </p>
                    </div>
                  </div>
                  {canEditOrDelete && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditForm(note)}
                        aria-label={bn ? 'সম্পাদনা' : 'Edit'}
                        className="p-1.5 rounded hover:bg-white/15 text-white/80 hover:text-white cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingNote(note)}
                        aria-label={bn ? 'মুছুন' : 'Delete'}
                        className="p-1.5 rounded hover:bg-red-500/30 text-red-200 hover:text-white cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmActionModal
        open={Boolean(deletingNote)}
        lang={lang}
        title={bn ? 'মিটিং নোট মুছবেন?' : 'Delete meeting note?'}
        description={
          deletingNote
            ? bn
              ? `“${deletingNote.title}” নোটটি স্থায়ীভাবে মুছে ফেলা হবে।`
              : `“${deletingNote.title}” will be permanently deleted.`
            : ''
        }
        danger
        busy={deleteBusy}
        onCancel={() => setDeletingNote(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
