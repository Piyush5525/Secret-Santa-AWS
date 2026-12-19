import type { Mailer, MailMessage } from '../../ports/mailer';

/**
 * "Sends" email by printing it in the terminal. This is the local delivery channel for login
 * codes, so the developer can read them. It is the only place an email address is printed;
 * request logs and everything else use ids.
 */
export class ConsoleMailer implements Mailer {
  async send(message: MailMessage): Promise<void> {
    if (message.kind === 'OTP') {
      console.log(`[DEV OTP] ${message.to} -> ${message.text}`);
    } else {
      console.log(`[DEV MAIL] ${message.to} -> ${message.subject}`);
    }
  }
}
