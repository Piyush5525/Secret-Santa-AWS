import { createHash, randomBytes } from 'node:crypto';
import {
  AdminAddUserToGroupCommand,
  AdminCreateUserCommand,
  AdminSetUserPasswordCommand,
  CognitoIdentityProviderClient,
  InitiateAuthCommand,
  RespondToAuthChallengeCommand,
  UsernameExistsException,
} from '@aws-sdk/client-cognito-identity-provider';
import { DeleteCommand, GetCommand, PutCommand, type DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
import { AppError, isOtpCode, normalizeEmail } from '@sss/shared';
import type { AuthProvider, Session, TokenClaims } from '../../ports/auth';
import type { Mailer } from '../../ports/mailer';
import { authCodeKey } from '../../authTriggers';
import { otpEmailHtml, otpEmailSubject, otpEmailText } from '../../services/otpEmail';

export interface CognitoAuthOptions {
  userPoolId: string;
  clientId: string;
  region: string;
  /** Emails that join the Cognito "ops" group. */
  opsEmails: readonly string[];
  /** Where the Cognito challenge session lives between "send code" and "verify code". */
  doc: DynamoDBDocumentClient;
  tableName: string;
  /** Sends the login code. Must be a real mailer: a failure has to reach the user, not a log. */
  mailer: Mailer | undefined;
}

/** Cognito's auth session validity (set on the app client); keep ours the same. */
const SESSION_TTL_MS = 5 * 60 * 1000;
const CODE_MINUTES = 5;
/** Minimum gap between two code emails to the same address (matches the web app's Resend timer). */
const RESEND_MS = 30_000;

/**
 * Passwordless email login with Amazon Cognito (CUSTOM_AUTH flow with Lambda triggers, see authTriggers.ts).
 * The trigger Lambda emails a 6-digit code and Cognito checks the answer; the token the web app holds is the
 * Cognito ID token, verified here against the pool's public keys. The user id is the Cognito `sub`.
 *
 * Lambda keeps no memory between calls, so the challenge session Cognito returns is parked in the
 * DynamoDB table (one short-lived item per email, keyed by a hash so no email is stored in a key).
 */
export class CognitoAuthProvider implements AuthProvider {
  private readonly cognito: CognitoIdentityProviderClient;
  private readonly verifier;
  private readonly ops: Set<string>;

  constructor(private readonly opts: CognitoAuthOptions) {
    this.cognito = new CognitoIdentityProviderClient({ region: opts.region });
    this.verifier = CognitoJwtVerifier.create({
      userPoolId: opts.userPoolId,
      tokenUse: 'id',
      clientId: opts.clientId,
    });
    this.ops = new Set(opts.opsEmails.map((e) => e.trim().toLowerCase()));
  }

  async startOtp(emailInput: string): Promise<void> {
    const email = this.requireEmail(emailInput);

    // One code per 30 seconds per email, enforced in the table so every Lambda instance agrees.
    // (A second email would silently replace the first code, and the first email would then look
    // valid but fail.)
    const existing = await this.opts.doc.send(
      new GetCommand({ TableName: this.opts.tableName, Key: { PK: this.sessionKey(email), SK: 'SESSION' } }),
    );
    const sentAt = (existing.Item as { createdAt?: number } | undefined)?.createdAt ?? 0;
    const waitS = Math.ceil((sentAt + RESEND_MS - Date.now()) / 1000);
    if (waitS > 0) {
      throw new AppError(
        'RATE_LIMITED',
        `Please wait ${waitS} seconds before asking for another code.`,
        { retryAfterSeconds: waitS },
      );
    }

    await this.ensureUser(email);

    const res = await this.cognito.send(
      new InitiateAuthCommand({
        AuthFlow: 'CUSTOM_AUTH',
        ClientId: this.opts.clientId,
        AuthParameters: { USERNAME: email },
      }),
    );
    if (res.ChallengeName !== 'CUSTOM_CHALLENGE' || !res.Session) {
      throw new AppError('INTERNAL_ERROR', 'Could not send the code. Please try again.');
    }
    await this.opts.doc.send(
      new PutCommand({
        TableName: this.opts.tableName,
        Item: {
          PK: this.sessionKey(email),
          SK: 'SESSION',
          session: res.Session,
          createdAt: Date.now(),
          expiresAt: Date.now() + SESSION_TTL_MS,
        },
      }),
    );
    try {
      await this.emailCode(email);
    } catch (err) {
      // Nothing was sent, so do not make the person wait out the resend gap.
      await this.opts.doc.send(
        new DeleteCommand({ TableName: this.opts.tableName, Key: { PK: this.sessionKey(email), SK: 'SESSION' } }),
      );
      throw err;
    }
  }

  async verifyOtp(emailInput: string, code: string): Promise<Session> {
    const email = this.requireEmail(emailInput);
    if (!isOtpCode(code)) throw new AppError('VALIDATION_ERROR', 'The code is 6 digits.');

    const key = { PK: this.sessionKey(email), SK: 'SESSION' };
    const stored = await this.opts.doc.send(
      new GetCommand({ TableName: this.opts.tableName, Key: key }),
    );
    const item = stored.Item as
      | { session?: string; expiresAt?: number; createdAt?: number }
      | undefined;
    if (!item?.session || (item.expiresAt ?? 0) < Date.now()) throw this.wrongCode();

    let result;
    try {
      result = await this.cognito.send(
        new RespondToAuthChallengeCommand({
          ChallengeName: 'CUSTOM_CHALLENGE',
          ClientId: this.opts.clientId,
          Session: item.session,
          ChallengeResponses: { USERNAME: email, ANSWER: code },
        }),
      );
    } catch {
      // Cognito gave up on this session (too many wrong tries, or it was already used).
      await this.opts.doc.send(new DeleteCommand({ TableName: this.opts.tableName, Key: key }));
      throw this.wrongCode();
    }
    const auth = result.AuthenticationResult;
    if (!auth?.IdToken) {
      // Wrong code: Cognito hands back a fresh session for the next try (3 tries per code).
      // Keep it, so a typo does not force the person to ask for a whole new email.
      if (result.Session) {
        await this.opts.doc.send(
          new PutCommand({
            TableName: this.opts.tableName,
            Item: { ...item, PK: key.PK, SK: key.SK, session: result.Session },
          }),
        );
      }
      throw this.wrongCode();
    }
    // Signed in: the session is spent.
    await this.opts.doc.send(new DeleteCommand({ TableName: this.opts.tableName, Key: key }));
    const expiresAt = new Date(Date.now() + (auth.ExpiresIn ?? 3600) * 1000).toISOString();
    return { token: auth.IdToken, expiresAt };
  }

  async verifyToken(token: string): Promise<TokenClaims> {
    try {
      const p = await this.verifier.verify(token);
      const email = typeof p.email === 'string' ? p.email.toLowerCase() : '';
      const groups = Array.isArray(p['cognito:groups']) ? (p['cognito:groups'] as string[]) : [];
      return { userId: p.sub, email, groups };
    } catch {
      throw new AppError('UNAUTHORIZED', 'Please log in again.');
    }
  }

  /* ----------------------------------------------------------------------- */

  /** Picks up the code the trigger just made and emails it (the API has time the trigger lacks). */
  private async emailCode(email: string): Promise<void> {
    const key = { PK: authCodeKey(email), SK: 'CODE' };
    const got = await this.opts.doc.send(
      new GetCommand({ TableName: this.opts.tableName, Key: key, ConsistentRead: true }),
    );
    const code = (got.Item as { code?: string } | undefined)?.code;
    // Remove it straight away: the code should live in the table for seconds, not minutes.
    await this.opts.doc.send(new DeleteCommand({ TableName: this.opts.tableName, Key: key }));
    if (!code || !this.opts.mailer) {
      throw new AppError('INTERNAL_ERROR', 'Could not send the code. Please try again.');
    }
    await this.opts.mailer.send({
      to: email,
      subject: otpEmailSubject(code),
      text: code,
      html: otpEmailHtml(code, CODE_MINUTES),
      plainText: otpEmailText(code, CODE_MINUTES),
      kind: 'OTP',
    });
  }

  /** Creates the Cognito user on first login (no invitation email), and adds ops staff to "ops". */
  private async ensureUser(email: string): Promise<void> {
    try {
      await this.cognito.send(
        new AdminCreateUserCommand({
          UserPoolId: this.opts.userPoolId,
          Username: email,
          UserAttributes: [
            { Name: 'email', Value: email },
            { Name: 'email_verified', Value: 'true' },
          ],
          MessageAction: 'SUPPRESS',
        }),
      );
      // Passwordless users still need a confirmed status; give them a random password nobody knows.
      await this.cognito.send(
        new AdminSetUserPasswordCommand({
          UserPoolId: this.opts.userPoolId,
          Username: email,
          Password: `Aa1!${randomBytes(18).toString('base64url')}`,
          Permanent: true,
        }),
      );
    } catch (err) {
      if (!(err instanceof UsernameExistsException)) throw err;
    }
    if (this.ops.has(email)) {
      await this.cognito.send(
        new AdminAddUserToGroupCommand({
          UserPoolId: this.opts.userPoolId,
          Username: email,
          GroupName: 'ops',
        }),
      );
    }
  }

  private sessionKey(email: string): string {
    return `AUTHSESSION#${createHash('sha256').update(email).digest('hex').slice(0, 32)}`;
  }

  private requireEmail(input: string): string {
    const email = normalizeEmail(input);
    if (!email) throw new AppError('VALIDATION_ERROR', 'Please enter a valid email address.');
    return email;
  }

  private wrongCode(): AppError {
    return new AppError('UNAUTHORIZED', 'That code is not valid. Please ask for a new one.');
  }
}
