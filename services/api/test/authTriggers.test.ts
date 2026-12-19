import { beforeEach, describe, expect, it, vi } from 'vitest';

// An in-memory stand-in for the DynamoDB document client, shared by the triggers.
const store = new Map<string, Record<string, unknown>>();
const k = (key: { PK: string; SK: string }) => `${key.PK}|${key.SK}`;
vi.mock('@aws-sdk/client-dynamodb', () => ({ DynamoDBClient: class {} }));
vi.mock('@aws-sdk/lib-dynamodb', () => {
  class Cmd { constructor(public input: any) {} }
  class PutCommand extends Cmd {}
  class GetCommand extends Cmd {}
  class DeleteCommand extends Cmd {}
  return {
    PutCommand, GetCommand, DeleteCommand,
    DynamoDBDocumentClient: {
      from: () => ({
        async send(c: Cmd) {
          if (c instanceof PutCommand) store.set(k(c.input.Item), c.input.Item);
          else if (c instanceof GetCommand) return { Item: store.get(k(c.input.Key)) };
          else if (c instanceof DeleteCommand) store.delete(k(c.input.Key));
          return {};
        },
      }),
    },
  };
});

const { handler, authCodeKey } = await import('../src/authTriggers');

const email = 'friend@example.com';
const ev = (triggerSource: string, extra: Record<string, unknown> = {}, session: unknown[] = []) =>
  ({ triggerSource, request: { userAttributes: { email }, session, ...extra }, response: {} }) as any;
const create = (session: unknown[] = []) => handler(ev('CreateAuthChallenge_Authentication', {}, session));
const verify = (answer: string) => handler(ev('VerifyAuthChallengeResponse_Authentication', { challengeAnswer: answer }));
const emailedCode = () => store.get(k({ PK: authCodeKey(email), SK: 'CODE' }))!.code as string;

beforeEach(() => {
  store.clear();
  process.env.TABLE_NAME = 'T';
});

describe('login code triggers', () => {
  it('the emailed code works', async () => {
    await create();
    expect((await verify(emailedCode())).response.answerCorrect).toBe(true);
  });

  it('a wrong code is rejected, and the right code still works afterwards', async () => {
    await create();
    const code = emailedCode();
    const wrong = code === '000000' ? '111111' : '000000';
    expect((await verify(wrong)).response.answerCorrect).toBe(false);
    // Cognito asks for a new challenge after the wrong try: it must not change the code.
    await create([{ challengeName: 'CUSTOM_CHALLENGE', challengeResult: false }]);
    expect(emailedCode()).toBe(code);
    expect((await verify(code)).response.answerCorrect).toBe(true);
  });

  it('a code works once', async () => {
    await create();
    const code = emailedCode();
    expect((await verify(code)).response.answerCorrect).toBe(true);
    expect((await verify(code)).response.answerCorrect).toBe(false);
  });

  it('an expired code is rejected', async () => {
    await create();
    const code = emailedCode();
    const hashItem = [...store.values()].find((i) => i.SK === 'HASH')!;
    hashItem.expiresAt = Date.now() - 1;
    expect((await verify(code)).response.answerCorrect).toBe(false);
  });

  it('two people at once do not mix codes', async () => {
    await create();
    const mine = emailedCode();
    const other = ev('VerifyAuthChallengeResponse_Authentication', { challengeAnswer: mine });
    other.request.userAttributes.email = 'someone-else@example.com';
    expect((await handler(other)).response.answerCorrect).toBe(false);
  });

  it('defines three tries, then fails', async () => {
    const def = (n: number) =>
      handler(ev('DefineAuthChallenge_Authentication', {}, Array.from({ length: n }, () => ({ challengeName: 'CUSTOM_CHALLENGE', challengeResult: false }))));
    expect((await def(0)).response.challengeName).toBe('CUSTOM_CHALLENGE');
    expect((await def(2)).response.challengeName).toBe('CUSTOM_CHALLENGE');
    expect((await def(3)).response.failAuthentication).toBe(true);
  });
});
