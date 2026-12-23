import { hashResetCode, newResetCode, resetEmail, tokenRejectedByPasswordChange } from './password-reset';

describe('reset codes', () => {
  it('are 6 digits, leading zeros kept', () => {
    for (let i = 0; i < 200; i++) expect(newResetCode()).toMatch(/^\d{6}$/);
  });

  it('hash to 64 hex chars, per user', () => {
    expect(hashResetCode(1, '012345')).toMatch(/^[0-9a-f]{64}$/);
    expect(hashResetCode(1, '012345')).toBe(hashResetCode(1, '012345'));
    expect(hashResetCode(1, '012345')).not.toBe(hashResetCode(2, '012345'));
    expect(hashResetCode(1, '012345')).not.toBe(hashResetCode(1, '012346'));
  });
});

describe('tokenRejectedByPasswordChange', () => {
  const changed = new Date('2026-12-09T10:00:00.700Z');

  it('never rejects when the password was never changed', () => {
    expect(tokenRejectedByPasswordChange(1, null)).toBe(false);
  });

  it('rejects a token issued before the change', () => {
    expect(tokenRejectedByPasswordChange(changed.getTime() / 1000 - 5, changed)).toBe(true);
  });

  it('accepts a token issued in the same second (new login right after the reset)', () => {
    expect(tokenRejectedByPasswordChange(Math.floor(changed.getTime() / 1000), changed)).toBe(false);
  });

  it('accepts a token issued after the change', () => {
    expect(tokenRejectedByPasswordChange(Math.floor(changed.getTime() / 1000) + 60, changed)).toBe(false);
  });

  it('rejects a token without iat once the password changed', () => {
    expect(tokenRejectedByPasswordChange(undefined, changed)).toBe(true);
  });
});

describe('resetEmail', () => {
  it('shows the code and the validity, and escapes the name in HTML', () => {
    const m = resetEmail('<Rina>', '048213', 30);
    expect(m.subject).not.toContain('048213'); // subjects are logged
    expect(m.text).toContain('048213');
    expect(m.text).toContain('30 menit');
    expect(m.html).toContain('048213');
    expect(m.html).toContain('&lt;Rina&gt;');
    expect(m.text).not.toMatch(/https?:\/\//);
  });
});
