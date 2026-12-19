import { describe, expect, it } from 'vitest';
import { otpEmailHtml, otpEmailSubject, otpEmailText } from '../../src/services/otpEmail';

describe('login-code email', () => {
  it('puts the code first in the subject so it reads from a notification', () => {
    expect(otpEmailSubject('482915')).toContain('482915');
  });

  it('shows each digit as its own tile plus a copyable code, and the expiry', () => {
    const html = otpEmailHtml('482915', 5);
    for (const d of '482915') expect(html).toContain(`>${d}</td>`);
    expect(html).toContain('>482915</span>');
    expect(html).toContain('5 minutes');
    expect(html).not.toMatch(/<img|<script|https?:\/\//i);
  });

  it('has a friendly plain-text version with the code and expiry', () => {
    const text = otpEmailText('482915', 5);
    expect(text).toContain('4 8 2 9 1 5');
    expect(text).toContain('5 minutes');
  });
});
