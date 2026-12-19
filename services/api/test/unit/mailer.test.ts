import { describe, expect, it, vi } from 'vitest';
import type { Mailer, MailMessage } from '../../src/ports/mailer';
import {
  MailerWithFallback,
  SmtpMailer,
  smtpMailerFromEnv,
} from '../../src/adapters/local/smtpMailer';

const otp = {
  to: 'a@example.com',
  subject: 'Your code',
  text: '123456',
  kind: 'OTP',
} as MailMessage;

const recorder = () => {
  const sent: MailMessage[] = [];
  const mailer: Mailer = { send: async (m) => void sent.push(m) };
  return { sent, mailer };
};

describe('smtpMailerFromEnv', () => {
  it('is off unless host, user and password are all set', () => {
    expect(smtpMailerFromEnv({})).toBeUndefined();
    expect(
      smtpMailerFromEnv({ SMTP_HOST: 'smtp.gmail.com', SMTP_USER: 'me@gmail.com' }),
    ).toBeUndefined();
    expect(
      smtpMailerFromEnv({ SMTP_HOST: 'smtp.gmail.com', SMTP_USER: 'me@gmail.com', SMTP_PASS: 'x' }),
    ).toBeInstanceOf(SmtpMailer);
  });
});

describe('MailerWithFallback', () => {
  it('sends by email when that works, and prints nothing', async () => {
    const primary = recorder();
    const fallback = recorder();
    await new MailerWithFallback(primary.mailer, fallback.mailer, () => {}).send(otp);
    expect(primary.sent).toEqual([otp]);
    expect(fallback.sent).toEqual([]);
  });

  it('falls back to the terminal (and says why) when the email cannot be sent', async () => {
    const fallback = recorder();
    const failing: Mailer = { send: async () => Promise.reject(new Error('Invalid login')) };
    const log = vi.fn();
    await new MailerWithFallback(failing, fallback.mailer, log).send(otp);
    expect(fallback.sent).toEqual([otp]);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('Invalid login'));
  });
});
