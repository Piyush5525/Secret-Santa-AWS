// Cognito custom-auth triggers (one Lambda, told apart by `triggerSource`): they turn Cognito's
// CUSTOM_AUTH flow into "email me a 6-digit code". Cognito still owns users, sessions and tokens.
import { randomInt } from 'node:crypto';
import { smtpMailerFromEnv } from './adapters/local/smtpMailer';
import { otpEmailHtml, otpEmailSubject, otpEmailText } from './services/otpEmail';

const CODE_TTL_MINUTES = 3;
const MAX_TRIES = 3;

interface Session {
  challengeName: string;
  challengeResult: boolean;
  challengeMetadata?: string;
}
// Only the fields these triggers touch (the real events carry much more).
interface TriggerEvent {
  triggerSource: string;
  request: {
    session?: Session[];
    userAttributes?: Record<string, string>;
    privateChallengeAnswer?: string;
    challengeAnswer?: string;
  };
  response: {
    issueTokens?: boolean;
    failAuthentication?: boolean;
    challengeName?: string;
    publicChallengeParameters?: Record<string, string>;
    privateChallengeParameters?: Record<string, string>;
    challengeMetadata?: string;
    answerCorrect?: boolean;
  };
}

export async function handler(event: TriggerEvent): Promise<TriggerEvent> {
  const session = event.request.session ?? [];

  if (event.triggerSource === 'DefineAuthChallenge_Authentication') {
    const last = session[session.length - 1];
    if (last?.challengeResult === true) {
      event.response.issueTokens = true;
      event.response.failAuthentication = false;
    } else if (session.length >= MAX_TRIES) {
      event.response.issueTokens = false;
      event.response.failAuthentication = true;
    } else {
      event.response.issueTokens = false;
      event.response.failAuthentication = false;
      event.response.challengeName = 'CUSTOM_CHALLENGE';
    }
  } else if (event.triggerSource === 'CreateAuthChallenge_Authentication') {
    // First try: make and email a code. Retries inside the same session reuse the same code.
    const previous = session[session.length - 1]?.challengeMetadata;
    let code = previous?.startsWith('CODE-') ? previous.slice(5) : '';
    if (!code) {
      code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      const mailer = smtpMailerFromEnv();
      if (!mailer) throw new Error('SMTP is not configured');
      await mailer.send({
        to: event.request.userAttributes?.email ?? '',
        subject: otpEmailSubject(code),
        text: code,
        html: otpEmailHtml(code, CODE_TTL_MINUTES),
        plainText: otpEmailText(code, CODE_TTL_MINUTES),
        kind: 'OTP',
      });
    }
    event.response.publicChallengeParameters = { hint: 'email' };
    event.response.privateChallengeParameters = { answer: code };
    event.response.challengeMetadata = `CODE-${code}`;
  } else if (event.triggerSource === 'VerifyAuthChallengeResponse_Authentication') {
    event.response.answerCorrect =
      !!event.request.privateChallengeAnswer &&
      event.request.privateChallengeAnswer === event.request.challengeAnswer;
  }
  return event;
}
