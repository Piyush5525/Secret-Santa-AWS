export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  /** "OTP" lets the local adapter print the code in a form that is easy to copy. */
  kind?: 'OTP' | 'GENERAL';
}

/** Sends email. The local adapter writes to the terminal; SES can replace it later. */
export interface Mailer {
  send(message: MailMessage): Promise<void>;
}
