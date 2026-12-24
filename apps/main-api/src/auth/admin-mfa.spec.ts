import { adminCodeEmail, hashAdminCode, maskEmail, sameHash } from './admin-mfa';

describe('admin sign-in codes', () => {
  const challenge = '6f1c1c38-5c1e-4a52-9e0e-2a8f8d3b8a11';

  it('hash to 64 hex chars, salted by the challenge id', () => {
    expect(hashAdminCode(challenge, '012345')).toMatch(/^[0-9a-f]{64}$/);
    expect(hashAdminCode(challenge, '012345')).toBe(hashAdminCode(challenge, '012345'));
    expect(hashAdminCode(challenge, '012345')).not.toBe(hashAdminCode(challenge, '012346'));
    expect(hashAdminCode(challenge, '012345')).not.toBe(hashAdminCode('another-challenge', '012345'));
  });

  it('compare in constant time and reject different lengths', () => {
    const h = hashAdminCode(challenge, '111111');
    expect(sameHash(h, h)).toBe(true);
    expect(sameHash(h, hashAdminCode(challenge, '111112'))).toBe(false);
    expect(sameHash(h, h.slice(1))).toBe(false);
  });
});

describe('maskEmail', () => {
  it('keeps the first letter and the domain only', () => {
    expect(maskEmail('operator@fleetline.test')).toBe('o*******@fleetline.test');
    expect(maskEmail('ab@x.io')).toBe('a***@x.io');
  });

  it('never echoes something that is not an address', () => {
    expect(maskEmail('no-at-sign')).toBe('***');
    expect(maskEmail('@x.io')).toBe('***');
  });
});

describe('adminCodeEmail', () => {
  it('keeps the code out of the subject (subjects are logged)', () => {
    const mail = adminCodeEmail('Booth Operator', '482913', 5);
    expect(mail.subject).not.toContain('482913');
    expect(mail.text).toContain('482913');
    expect(mail.html).toContain('482913');
  });

  it('escapes the admin name in the HTML body', () => {
    expect(adminCodeEmail('<script>x</script>', '000001', 5).html).not.toContain('<script>');
  });
});
