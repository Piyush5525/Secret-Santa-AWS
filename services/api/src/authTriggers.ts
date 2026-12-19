// Cognito custom-auth triggers (one Lambda, told apart by `triggerSource`): they turn Cognito's
// CUSTOM_AUTH flow into "email me a 6-digit code". Cognito still owns users, sessions and tokens.
//
// Cognito gives a trigger only 5 seconds, and SMTP (Gmail) can take longer than that. So this
// Lambda never sends mail: it makes the code and parks it in DynamoDB for a few seconds, and the
// API Lambda (CognitoAuthProvider.startOtp) picks it up and emails it with a much longer budget.
import { createHash, randomInt } from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';

const MAX_TRIES = 3;
const CODE_HANDOFF_TTL_MS = 60_000;

/** Where the API finds the fresh code. Keyed by a hash so no email address is stored in a key. */
export function authCodeKey(email: string): string {
  return `AUTHCODE#${createHash('sha256').update(email.trim().toLowerCase()).digest('hex').slice(0, 32)}`;
}

const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));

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
    // First try: make a code and hand it to the API. Retries inside the same session reuse it
    // and send nothing new.
    const previous = session[session.length - 1]?.challengeMetadata;
    let code = previous?.startsWith('CODE-') ? previous.slice(5) : '';
    if (!code) {
      code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      await doc.send(
        new PutCommand({
          TableName: process.env.TABLE_NAME,
          Item: {
            PK: authCodeKey(event.request.userAttributes?.email ?? ''),
            SK: 'CODE',
            code,
            expiresAt: Date.now() + CODE_HANDOFF_TTL_MS,
          },
        }),
      );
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
