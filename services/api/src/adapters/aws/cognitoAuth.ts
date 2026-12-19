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

export interface CognitoAuthOptions {
  userPoolId: string;
  clientId: string;
  region: string;
  /** Emails that join the Cognito "ops" group. */
  opsEmails: readonly string[];
  /** Where the Cognito challenge session lives between "send code" and "verify code". */
  doc: DynamoDBDocumentClient;
  tableName: string;
}

/** Cognito's auth session is valid for 3 minutes; keep ours just as long. */
const SESSION_TTL_MS = 3 * 60 * 1000;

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
          expiresAt: Date.now() + SESSION_TTL_MS,
        },
      }),
    );
  }

  async verifyOtp(emailInput: string, code: string): Promise<Session> {
    const email = this.requireEmail(emailInput);
    if (!isOtpCode(code)) throw new AppError('VALIDATION_ERROR', 'The code is 6 digits.');

    const key = { PK: this.sessionKey(email), SK: 'SESSION' };
    const stored = await this.opts.doc.send(
      new GetCommand({ TableName: this.opts.tableName, Key: key }),
    );
    const item = stored.Item as { session?: string; expiresAt?: number } | undefined;
    if (!item?.session || (item.expiresAt ?? 0) < Date.now()) throw this.wrongCode();
    // A session works once: remove it before trying the code, so a wrong guess needs a new code.
    await this.opts.doc.send(new DeleteCommand({ TableName: this.opts.tableName, Key: key }));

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
      throw this.wrongCode();
    }
    const auth = result.AuthenticationResult;
    if (!auth?.IdToken) throw this.wrongCode();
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
