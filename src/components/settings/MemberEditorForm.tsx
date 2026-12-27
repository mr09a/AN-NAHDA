// এই ফাইলটি নতুন অ্যাডমিন/শিক্ষক তৈরি বা বিদ্যমান সদস্যের দায়িত্ব ও শ্রেণি সম্পাদনার ফর্ম দেখায়।
import { Eye, EyeOff, KeyRound, UserPlus } from 'lucide-react';
import type { StaffRole } from '../../types/madrasa';
import type { SettingsCtx } from './useSettingsController';

export function MemberEditorForm({ ctx }: { ctx: SettingsCtx }) {
  const {
    editingMemberEmail,
    generateStaffPassword,
    handleSaveMemberSubmit,
    lang,
    memberClassIds,
    memberCreateMode,
    memberEmail,
    memberName,
    memberPassword,
    memberRole,
    resetMemberForm,
    savingMember,
    setMemberClassIds,
    setMemberCreateMode,
    setMemberEmail,
    setMemberName,
    setMemberPassword,
    setMemberRole,
    setShowMemberForm,
    setShowMemberPassword,
    showMemberPassword,
    sortedClasses,
  } = ctx;
  const bn = lang === 'bn';

  return (
    <form
      id="member-invite-form"
      onSubmit={handleSaveMemberSubmit}
      className="rounded-xl border-2 border-[#092C44]/20 bg-slate-50 p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm sm:text-base font-bold text-[#092C44] flex items-center gap-2">
          <UserPlus className="h-4 w-4" />
          <span>
            {editingMemberEmail
              ? bn ? 'সদস্যের দায়িত্ব সম্পাদনা' : 'Edit Member Role'
              : bn ? 'নতুন অ্যাডমিন / শিক্ষক তৈরি' : 'Create Staff Member'}
          </span>
        </h3>
        {!editingMemberEmail && (
          <div className="flex gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setMemberCreateMode('direct')}
              className={`rounded-lg px-3 py-1.5 font-bold cursor-pointer ${
                memberCreateMode === 'direct'
                  ? 'bg-[#092C44] text-white'
                  : 'bg-white border border-slate-300 text-slate-700'
              }`}
            >
              {bn ? 'সরাসরি তৈরি' : 'Direct'}
            </button>
            <button
              type="button"
              onClick={() => setMemberCreateMode('invite')}
              className={`rounded-lg px-3 py-1.5 font-bold cursor-pointer ${
                memberCreateMode === 'invite'
                  ? 'bg-[#092C44] text-white'
                  : 'bg-white border border-slate-300 text-slate-700'
              }`}
            >
              {bn ? 'আমন্ত্রণ' : 'Invite'}
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            {bn ? 'নাম' : 'Display Name'}
          </label>
          <input
            type="text"
            required
            value={memberName}
            onChange={(e) => setMemberName(e.target.value)}
            className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            {bn ? 'ইমেইল' : 'Email'}
          </label>
          <input
            type="email"
            required
            disabled={Boolean(editingMemberEmail)}
            value={memberEmail}
            onChange={(e) => setMemberEmail(e.target.value)}
            className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm disabled:bg-slate-100"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            {bn ? 'দায়িত্ব (রোল)' : 'Role'}
          </label>
          <select
            value={memberRole}
            onChange={(e) => setMemberRole(e.target.value as StaffRole)}
            className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold"
          >
            <option value="admin">{bn ? '👑 অ্যাডমিন (Admin)' : 'Admin'}</option>
            <option value="head_teacher">{bn ? '🎖️ প্রধান শিক্ষক (Head Teacher)' : 'Head Teacher'}</option>
            <option value="moderator">{bn ? '🧮 অ্যাকাউন্ট্যান্ট' : 'Accountant'}</option>
            <option value="class_teacher">{bn ? '🏫 শ্রেণি শিক্ষক' : 'Class Teacher'}</option>
            <option value="teacher">{bn ? '🎓 বিষয় শিক্ষক' : 'Subject Teacher'}</option>
          </select>
        </div>

        {!editingMemberEmail && memberCreateMode === 'direct' && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {bn ? 'অস্থায়ী পাসওয়ার্ড' : 'Temporary Password'}
            </label>
            <div className="flex gap-1.5">
              <div className="relative flex-1">
                <input
                  type={showMemberPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={memberPassword}
                  onChange={(e) => setMemberPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white pl-3 pr-9 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowMemberPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 cursor-pointer"
                  aria-label="Toggle password"
                >
                  {showMemberPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <button
                type="button"
                onClick={generateStaffPassword}
                className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                title={bn ? 'নতুন পাসওয়ার্ড তৈরি' : 'Generate password'}
              >
                <KeyRound className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {(memberRole === 'teacher' || memberRole === 'class_teacher') && (
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-slate-700">
            {bn ? 'নির্ধারিত শ্রেণিসমূহ' : 'Assigned Classes'}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {sortedClasses.map((c) => {
              const active = memberClassIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    setMemberClassIds((prev) =>
                      active ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                    )
                  }
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                    active
                      ? 'bg-[#092C44] text-white border-[#092C44]'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {active ? '✓ ' : ''}
                  {bn ? c.nameBn : c.nameEn}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={savingMember}
          className="min-h-[44px] rounded-xl bg-[#136F46] px-5 py-2 text-sm font-bold text-white hover:bg-[#0F5C3A] disabled:opacity-60 cursor-pointer"
        >
          {savingMember
            ? bn ? 'সংরক্ষণ হচ্ছে...' : 'Saving...'
            : bn ? 'সংরক্ষণ করুন' : 'Save Member'}
        </button>
        <button
          type="button"
          onClick={() => {
            resetMemberForm(false);
            setShowMemberForm(false);
          }}
          className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 cursor-pointer"
        >
          {bn ? 'বাতিল' : 'Cancel'}
        </button>
      </div>
    </form>
  );
}
