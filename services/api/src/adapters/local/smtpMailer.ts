import nodemailer from 'nodemailer';
import type { Mailer, MailMessage } from '../../ports/mailer';

/** Sends real email over SMTP (Gmail, SES SMTP, Mailtrap, ...). Configured with SMTP_* env vars. */
export class SmtpMailer implements Mailer {
  private readonly transport;

  constructor(
    private readonly from: string,
    options: { host: string; port: number; user: string; pass: string },
  ) {
    this.transport = nodemailer.createTransport({
      host: options.host,
      port: options.port,
      secure: options.port === 465,
      auth: { user: options.user, pass: options.pass },
    });
  }

  async send(message: MailMessage): Promise<void> {
    await this.transport.sendMail({
      from: this.from,
      to: message.to,
      subject: message.subject,
      text: message.plainText ?? message.text,
      ...(message.html ? { html: message.html } : {}),
    });
  }
}

/**
 * Sends with `primary` (SMTP); if that fails (wrong app password, no network, Gmail limits), logs
 * why and hands the message to `fallback` (the terminal) instead, so a local login never gets
 * stuck on a mail problem.
 */
export class MailerWithFallback implements Mailer {
  constructor(
    private readonly primary: Mailer,
    private readonly fallback: Mailer,
    private readonly log: (line: string) => void = (line) => console.error(line),
  ) {}

  async send(message: MailMessage): Promise<void> {
    try {
      await this.primary.send(message);
    } catch (err) {
      this.log(
        `[mail] could not send the email (${err instanceof Error ? err.message : String(err)}); printing it in the terminal instead`,
      );
      await this.fallback.send(message);
    }
  }
}

/** Returns an SmtpMailer when SMTP_HOST/SMTP_USER/SMTP_PASS are set, otherwise undefined. */
export function smtpMailerFromEnv(env: NodeJS.ProcessEnv = process.env): SmtpMailer | undefined {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS } = env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return undefined;
  return new SmtpMailer(env.SMTP_FROM || `Secret Santa, Sorted <${SMTP_USER}>`, {
    host: SMTP_HOST,
    port: Number(env.SMTP_PORT) || 587,
    user: SMTP_USER,
    pass: SMTP_PASS,
  });
}
