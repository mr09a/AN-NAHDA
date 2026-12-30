import { describe, expect, test } from 'bun:test';
import {
  buildAnonymousComplaintWriteData,
  canDirectEditClass,
  canReviewClassChangeRequest,
  FORBIDDEN_COMPLAINT_IDENTITY_KEYS,
} from '../src/lib/classChangeAccess';

describe('classChangeAccess', () => {
  test('canDirectEditClass restricts teachers to assigned classes only', () => {
    expect(canDirectEditClass('admin', [], 'class-1')).toBe(true);
    expect(canDirectEditClass('head_teacher', [], 'class-2')).toBe(true);
    expect(canDirectEditClass('class_teacher', ['class-1'], 'class-1')).toBe(true);
    expect(canDirectEditClass('class_teacher', ['class-1'], 'class-2')).toBe(false);
    expect(canDirectEditClass('subject_teacher', ['class-3'], 'class-3')).toBe(true);
    expect(canDirectEditClass('subject_teacher', ['class-3'], 'class-1')).toBe(false);
    expect(canDirectEditClass('guardian', ['class-1'], 'class-1')).toBe(false);
    expect(canDirectEditClass('viewer', ['class-1'], 'class-1')).toBe(false);
  });

  test('canReviewClassChangeRequest permits admin, head_teacher, and assigned class_teacher only', () => {
    expect(canReviewClassChangeRequest('admin', [], 'class-1')).toBe(true);
    expect(canReviewClassChangeRequest('head_teacher', [], 'class-1')).toBe(true);
    expect(canReviewClassChangeRequest('class_teacher', ['class-1'], 'class-1')).toBe(true);
    expect(canReviewClassChangeRequest('class_teacher', ['class-1'], 'class-2')).toBe(false);
    expect(canReviewClassChangeRequest('subject_teacher', ['class-1'], 'class-1')).toBe(false);
    expect(canReviewClassChangeRequest('moderator', ['class-1'], 'class-1')).toBe(false);
    expect(canReviewClassChangeRequest('guardian', ['class-1'], 'class-1')).toBe(false);
  });

  test('buildAnonymousComplaintWriteData strips all forbidden identity keys', () => {
    const poisoned = {
      category: 'academic' as const,
      subject: 'শ্রেণিকক্ষের ফ্যান নষ্ট',
      message: '৩য় শ্রেণির কক্ষে ফ্যান কাজ করছে না।',
      authorUid: 'uid-123',
      authorName: 'Test Teacher',
      authorEmail: 't@example.com',
      createdBy: 'uid-123',
      updatedBy: 'uid-123',
      repliedByUid: 'uid-999',
      repliedByName: 'Admin',
      uid: 'uid-123',
      email: 't@example.com',
    };
    const clean = buildAnonymousComplaintWriteData(poisoned, '2026-12-30');
    expect(clean.status).toBe('open');
    expect(clean.adminReply).toBe('');
    expect(clean.dateKey).toBe('2026-12-30');
    for (const key of FORBIDDEN_COMPLAINT_IDENTITY_KEYS) {
      expect(key in clean).toBe(false);
    }
  });
});
