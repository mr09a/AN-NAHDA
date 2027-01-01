import { describe, expect, it } from 'bun:test';
import {
  VOICE_ALERT_CATEGORIES,
  computeCampaignCounts,
  formatSmsHref,
  formatTelHref,
  formatWhatsAppHref,
  getCurrentMonthLabel,
  normalizeDialablePhone,
  renderVoiceTemplate,
  sanitizeVoiceFilename,
} from '../src/lib/voiceAlerts';
import { getAllowedTabsForRole } from '../src/hooks/app/navMenuConfig';
import { TAB_REQUIRED_SCOPES } from '../src/lib/v2/cachePolicy';
import { tabFromHash } from '../src/lib/globalSearch';

describe('voiceAlerts pure helpers', () => {
  it('defines all 5 requested alert categories', () => {
    const ids = VOICE_ALERT_CATEGORIES.map((c) => c.id);
    expect(ids).toEqual(['due', 'exam', 'holiday', 'absence', 'urgent']);
  });

  it('renders dynamic Bengali tokens accurately', () => {
    const out = renderVoiceTemplate(
      'আসসালামু আলাইকুম, {মাদ্রাসা} থেকে বলছি। {ছাত্রের_নাম} (শ্রেণি: {শ্রেণি}, রোল: {রোল})-এর {মাস} মাসের বকেয়া {বকেয়া} টাকা।',
      {
        studentName: 'ওমর ফারুক',
        className: 'পঞ্চম',
        classRoll: 12,
        monthLabel: 'ডিসেম্বর ২০২৬',
        dueAmount: 2500,
        madrasaName: 'আন-নাহদা মাদ্রাসা',
        dateLabel: '2027-01-01',
      }
    );
    expect(out).toContain('আন-নাহদা মাদ্রাসা');
    expect(out).toContain('ওমর ফারুক');
    expect(out).toContain('পঞ্চম');
    expect(out).toContain('12');
    expect(out).toContain('ডিসেম্বর ২০২৬');
    expect(out).toContain('2,500');
  });

  it('normalizes dialable phones and creates tel/sms/WhatsApp links', () => {
    expect(normalizeDialablePhone('01712-345678')).toBe('01712345678');
    expect(normalizeDialablePhone('')).toBe('');
    expect(normalizeDialablePhone('abc')).toBe('');

    expect(formatTelHref('01712-345678')).toBe('tel:01712345678');
    expect(formatSmsHref('01712345678', 'টেস্ট')).toBe(
      `sms:01712345678?body=${encodeURIComponent('টেস্ট')}`
    );
    expect(formatWhatsAppHref('01712345678', 'সালাম')).toBe(
      `https://wa.me/8801712345678?text=${encodeURIComponent('সালাম')}`
    );
    expect(formatWhatsAppHref('invalid', 'hello')).toBeNull();
  });

  it('computes campaign status counts and completion state', () => {
    const active = computeCampaignCounts([
      { status: 'answered' },
      { status: 'missed' },
      { status: 'pending' },
      { status: 'no_phone' },
    ]);
    expect(active.totalCount).toBe(4);
    expect(active.answeredCount).toBe(1);
    expect(active.missedCount).toBe(1);
    expect(active.pendingCount).toBe(1);
    expect(active.noPhoneCount).toBe(1);
    expect(active.status).toBe('active');

    const completed = computeCampaignCounts([
      { status: 'answered' },
      { status: 'missed' },
      { status: 'no_phone' },
    ]);
    expect(completed.status).toBe('completed');
  });

  it('formats month labels and sanitizes download filenames', () => {
    expect(getCurrentMonthLabel('2026-12-15', 'bn')).toBe('ডিসেম্বর 2026');
    expect(getCurrentMonthLabel('2026-12-15', 'en')).toBe('December 2026');
    expect(sanitizeVoiceFilename('মাসিক বেতন / অ্যালার্ট!')).toContain('মাসিক');
    expect(sanitizeVoiceFilename('***')).toBe('voice_alert');
  });

  it('wires voice_alerts strictly to admin, head_teacher, and moderator roles', () => {
    expect(getAllowedTabsForRole('admin')).toContain('voice_alerts');
    expect(getAllowedTabsForRole('head_teacher')).toContain('voice_alerts');
    expect(getAllowedTabsForRole('moderator')).toContain('voice_alerts');
    expect(getAllowedTabsForRole('teacher' as never)).not.toContain('voice_alerts');
    expect(getAllowedTabsForRole('class_teacher')).not.toContain('voice_alerts');
    expect(getAllowedTabsForRole('subject_teacher')).not.toContain('voice_alerts');
    expect(getAllowedTabsForRole('guardian')).not.toContain('voice_alerts');
    expect(TAB_REQUIRED_SCOPES.voice_alerts).toEqual(['public_core', 'students', 'fees']);
    expect(tabFromHash('#voice_alerts')).toBe('voice_alerts');
  });
});
