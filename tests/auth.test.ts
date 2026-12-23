import { describe, expect, it } from 'vitest';
import { createSalt, hashPassword } from '../src/state/save';

describe('password hashing', () => {
  it('is deterministic for the same password and salt', async () => {
    const salt = '0123456789abcdef0123456789abcdef';
    const first = await hashPassword('clinic123', salt);
    const second = await hashPassword('clinic123', salt);
    expect(first).toBe(second);
    expect(first).toHaveLength(64);
  });

  it('differs across salts and passwords', async () => {
    const saltA = createSalt();
    const saltB = createSalt();
    expect(saltA).toHaveLength(32);
    expect(saltB).toHaveLength(32);
    const hashA = await hashPassword('clinic123', saltA);
    const hashOtherSalt = await hashPassword('clinic123', saltB);
    const hashOtherPassword = await hashPassword('other-pass', saltA);
    expect(hashOtherSalt).not.toBe(hashA);
    expect(hashOtherPassword).not.toBe(hashA);
  });
});
