export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  /** Optional rich version; the plain `text` is kept for clients that can't show HTML. */
  html?: string;
  /** Optional friendlier plain-text body for real email; `text` is used when it is missing. */
  plainText?: string;
  /** "OTP" lets the local adapter print the code in a form that is easy to copy. */
  kind?: 'OTP' | 'GENERAL';
}

/** Sends email. The local adapter writes to the terminal; SES can replace it later. */
export interface Mailer {
  send(message: MailMessage): Promise<void>;
}
