// Cognito custom-auth triggers (one Lambda, told apart by `triggerSource`): they turn Cognito's
// CUSTOM_AUTH flow into "email me a 6-digit code". Cognito still owns users, sessions and tokens.
//
// Two things shape this file:
//  1. Cognito gives a trigger only 5 seconds and SMTP (Gmail) can take longer, so this Lambda never
//     sends mail. It makes the code and parks it in DynamoDB for a few seconds; the API Lambda
//     (CognitoAuthProvider.startOtp) picks it up, emails it and deletes it.
//  2. A wrong try must not break the right code. So the code is not kept in Cognito's challenge
//     state (which does not reliably survive a retry). Its hash lives in DynamoDB and the verify
//     step checks the typed code against that, whichever attempt it is.
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';

const MAX_TRIES = 3;
/** The plaintext code waits this long for the API to pick it up and email it. */
const CODE_HANDOFF_TTL_MS = 60_000;
/** How long a code can be typed in. Matches the Cognito session validity on the app client. */
const CODE_VALID_MS = 5 * 60_000;

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const emailId = (email: string) => sha(email.trim().toLowerCase()).slice(0, 32);

/** Where the API finds the fresh code (plaintext, deleted right after it is emailed). */
export function authCodeKey(email: string): string {
  return `AUTHCODE#${emailId(email)}`;
}
/** Where the verify step finds the hash of the code to check against. */
const authHashKey = (email: string) => `AUTHHASH#${emailId(email)}`;
const codeHash = (email: string, code: string) => sha(`${email.trim().toLowerCase()}:${code}`);

const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const table = () => process.env.TABLE_NAME;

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
  const email = event.request.userAttributes?.email ?? '';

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
    // Only the first challenge of a login makes a code. A retry after a wrong try keeps the code
    // that was already emailed.
    if (session.length === 0) {
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      const now = Date.now();
      await doc.send(
        new PutCommand({
          TableName: table(),
          Item: { PK: authCodeKey(email), SK: 'CODE', code, expiresAt: now + CODE_HANDOFF_TTL_MS },
        }),
      );
      await doc.send(
        new PutCommand({
          TableName: table(),
          Item: { PK: authHashKey(email), SK: 'HASH', hash: codeHash(email, code), expiresAt: now + CODE_VALID_MS },
        }),
      );
    }
    event.response.publicChallengeParameters = { hint: 'email' };
    // Cognito insists on an answer here; the real check happens in the verify step below.
    event.response.privateChallengeParameters = { answer: 'unused' };
    console.log(JSON.stringify({ t: 'create', first: session.length === 0 }));
  } else if (event.triggerSource === 'VerifyAuthChallengeResponse_Authentication') {
    const got = await doc.send(
      new GetCommand({ TableName: table(), Key: { PK: authHashKey(email), SK: 'HASH' }, ConsistentRead: true }),
    );
    const item = got.Item as { hash?: string; expiresAt?: number } | undefined;
    let correct = false;
    if (item?.hash && (item.expiresAt ?? 0) > Date.now() && event.request.challengeAnswer) {
      const a = Buffer.from(item.hash);
      const b = Buffer.from(codeHash(email, event.request.challengeAnswer));
      correct = a.length === b.length && timingSafeEqual(a, b);
    }
    if (correct) {
      // Spent: the same code cannot log in twice.
      await doc.send(new DeleteCommand({ TableName: table(), Key: { PK: authHashKey(email), SK: 'HASH' } }));
    }
    event.response.answerCorrect = correct;
    // Counts and outcomes only, never the code or the address.
    console.log(JSON.stringify({ t: 'verify', correct, found: !!item, expired: !!item && (item.expiresAt ?? 0) <= Date.now() }));
  }
  return event;
}
