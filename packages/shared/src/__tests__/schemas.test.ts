import { describe, expect, it } from 'vitest';
import {
  registerSchema,
  createCallSchema,
  updateProfileSchema,
  respondContactRequestSchema,
  sendMessageSchema,
} from '../index.js';

describe('@connectly/shared schemas', () => {
  it('validates registration payload and normalizes email', () => {
    const parsed = registerSchema.parse({
      name: '  Alice Mercer  ',
      email: 'ALICE@Example.com ',
      password: 'Password123',
      confirmPassword: 'Password123',
    });

    expect(parsed.name).toBe('Alice Mercer');
    expect(parsed.email).toBe('alice@example.com');
  });

  it('rejects weak or mismatched registration passwords', () => {
    const result = registerSchema.safeParse({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'weak',
      confirmPassword: 'different',
    });
    expect(result.success).toBe(false);
  });

  it('requires recipientId for direct calls and participantIds for group calls', () => {
    const validId = '507f1f77bcf86cd799439011';
    expect(
      createCallSchema.safeParse({ scope: 'direct', callType: 'audio' }).success,
    ).toBe(false);
    expect(
      createCallSchema.safeParse({
        scope: 'direct',
        callType: 'video',
        recipientId: validId,
      }).success,
    ).toBe(true);
    expect(
      createCallSchema.safeParse({ scope: 'group', callType: 'video', participantIds: [] })
        .success,
    ).toBe(false);
    expect(
      createCallSchema.safeParse({
        scope: 'group',
        callType: 'audio',
        participantIds: [validId],
        title: 'Standup',
      }).success,
    ).toBe(true);
  });

  it('rejects unsafe javascript: avatar URLs', () => {
    const result = updateProfileSchema.safeParse({
      avatarUrl: 'javascript:alert(1)',
    });
    expect(result.success).toBe(false);

    const safeResult = updateProfileSchema.safeParse({
      avatarUrl: 'https://example.com/avatar.png',
    });
    expect(safeResult.success).toBe(true);
  });

  it('validates contact request responses', () => {
    expect(respondContactRequestSchema.safeParse({ action: 'accept' }).success).toBe(true);
    expect(respondContactRequestSchema.safeParse({ action: 'block' }).success).toBe(false);
  });

  it('validates chat messages and trims whitespace', () => {
    const valid = sendMessageSchema.parse({ body: '  Hello there!  ' });
    expect(valid.body).toBe('Hello there!');
    expect(sendMessageSchema.safeParse({ body: '   ' }).success).toBe(false);
    expect(sendMessageSchema.safeParse({ body: 'x'.repeat(2001) }).success).toBe(false);
  });
});
