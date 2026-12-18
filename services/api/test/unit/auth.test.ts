import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { AppError } from '@sss/shared';
import {
  LocalAuthProvider,
  OTP_MAX_ATTEMPTS,
  OTP_TTL_MS,
  TOKEN_TTL_SECONDS,
  type LocalAuthOptions,
} from '../../src/adapters/local/localAuth';
import { ConsoleMailer } from '../../src/adapters/local/consoleMailer';
import { signToken, verifySignedToken, type TokenPayload } from '../../src/adapters/local/token';
import type { Mailer, MailMessage } from '../../src/ports/mailer';

const SECRET = 'test-secret-one';

class FakeMailer implements Mailer {
  sent: MailMessage[] = [];
  async send(m: MailMessage) {
    this.sent.push(m);
  }
  get lastCode() {
    return this.sent.at(-1)!.text;
  }
}

function setup(over: Partial<LocalAuthOptions> = {}) {
  const mailer = new FakeMailer();
  const clock = { now: 1_800_000_000_000 };
  const auth = new LocalAuthProvider({
    secret: SECRET,
    opsEmails: ['ops@local.test'],
    mailer,
    now: () => clock.now,
    ...over,
  });
  return { auth, mailer, clock };
}

async function codeFor(code: string | Promise<unknown>) {
  try {
    await code;
  } catch (e) {
    return e as AppError;
  }
  throw new Error('expected an error');
}

describe('local OTP login', () => {
  it('sends a 6-digit code and exchanges it for a signed token', async () => {
    const { auth, mailer } = setup();
    await auth.startOtp('Friend@Example.com');
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]).toMatchObject({ to: 'friend@example.com', kind: 'OTP' });
    expect(mailer.lastCode).toMatch(/^\d{6}$/);

    const session = await auth.verifyOtp('friend@example.com', mailer.lastCode);
    expect(session.token.split('.')).toHaveLength(2);
    const claims = await auth.verifyToken(session.token);
    expect(claims.email).toBe('friend@example.com');
    expect(claims.groups).toEqual([]);
    expect(claims.userId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('is not case or whitespace sensitive for the email', async () => {
    const { auth, mailer } = setup();
    await auth.startOtp('  Friend@Example.COM ');
    await expect(auth.verifyOtp('friend@example.com', mailer.lastCode)).resolves.toBeDefined();
  });

  it('rejects a wrong code with UNAUTHORIZED and a generic message', async () => {
    const { auth, mailer } = setup({ generateCode: () => '123456' });
    await auth.startOtp('a@b.co');
    const err = await codeFor(auth.verifyOtp('a@b.co', '654321'));
    expect(err).toBeInstanceOf(AppError);
    expect(err.code).toBe('UNAUTHORIZED');
    expect(err.message).not.toContain('123456');
    expect(err.message).not.toContain('a@b.co');
    expect(mailer.lastCode).toBe('123456');
  });

  it('rejects an expired code, exactly at 5 minutes', async () => {
    const { auth, clock } = setup({ generateCode: () => '111111' });
    await auth.startOtp('a@b.co');
    clock.now += OTP_TTL_MS - 1;
    // still valid one millisecond before expiry
    await expect(auth.verifyOtp('a@b.co', '111111')).resolves.toBeDefined();

    await auth.startOtp('a@b.co');
    clock.now += OTP_TTL_MS;
    expect((await codeFor(auth.verifyOtp('a@b.co', '111111'))).code).toBe('UNAUTHORIZED');
  });

  it('allows 5 tries, then the code is dead even if the right one is entered', async () => {
    const { auth } = setup({ generateCode: () => '222222' });
    await auth.startOtp('a@b.co');
    for (let i = 0; i < OTP_MAX_ATTEMPTS; i++) {
      expect((await codeFor(auth.verifyOtp('a@b.co', '000000'))).code).toBe('UNAUTHORIZED');
    }
    expect((await codeFor(auth.verifyOtp('a@b.co', '222222'))).code).toBe('UNAUTHORIZED');
    // asking again gives a fresh code and fresh attempts
    await auth.startOtp('a@b.co');
    await expect(auth.verifyOtp('a@b.co', '222222')).resolves.toBeDefined();
  });

  it('accepts the right code on the 5th try', async () => {
    const { auth } = setup({ generateCode: () => '333333' });
    await auth.startOtp('a@b.co');
    for (let i = 0; i < OTP_MAX_ATTEMPTS - 1; i++)
      await codeFor(auth.verifyOtp('a@b.co', '000000'));
    await expect(auth.verifyOtp('a@b.co', '333333')).resolves.toBeDefined();
  });

  it('works only once', async () => {
    const { auth } = setup({ generateCode: () => '444444' });
    await auth.startOtp('a@b.co');
    await auth.verifyOtp('a@b.co', '444444');
    expect((await codeFor(auth.verifyOtp('a@b.co', '444444'))).code).toBe('UNAUTHORIZED');
  });

  it('replaces an earlier code when a new one is requested', async () => {
    const codes = ['111111', '222222'];
    const { auth } = setup({ generateCode: () => codes.shift()! });
    await auth.startOtp('a@b.co');
    await auth.startOtp('a@b.co');
    expect((await codeFor(auth.verifyOtp('a@b.co', '111111'))).code).toBe('UNAUTHORIZED');
    await expect(auth.verifyOtp('a@b.co', '222222')).resolves.toBeDefined();
  });

  it('does not accept a code requested for a different email', async () => {
    const { auth } = setup({ generateCode: () => '555555' });
    await auth.startOtp('a@b.co');
    expect((await codeFor(auth.verifyOtp('other@b.co', '555555'))).code).toBe('UNAUTHORIZED');
  });

  it('never started: UNAUTHORIZED', async () => {
    const { auth } = setup();
    expect((await codeFor(auth.verifyOtp('nobody@b.co', '123456'))).code).toBe('UNAUTHORIZED');
  });

  it('rejects malformed emails and codes with VALIDATION_ERROR', async () => {
    const { auth } = setup();
    for (const bad of ['', 'nope', 'a@b', 'a b@c.co', 'x'.repeat(260) + '@b.co']) {
      expect((await codeFor(auth.startOtp(bad))).code).toBe('VALIDATION_ERROR');
    }
    await auth.startOtp('a@b.co');
    for (const bad of ['12345', '1234567', 'abcdef', '', '12 456']) {
      expect((await codeFor(auth.verifyOtp('a@b.co', bad))).code).toBe('VALIDATION_ERROR');
    }
    expect((await codeFor(auth.verifyOtp('bad', '123456'))).code).toBe('VALIDATION_ERROR');
  });

  it('malformed codes do not use up attempts', async () => {
    const { auth } = setup({ generateCode: () => '666666' });
    await auth.startOtp('a@b.co');
    for (let i = 0; i < 10; i++) await codeFor(auth.verifyOtp('a@b.co', 'abc'));
    await expect(auth.verifyOtp('a@b.co', '666666')).resolves.toBeDefined();
  });

  it('generates different, zero-padded 6-digit codes by default', async () => {
    const { auth, mailer } = setup();
    const seen = new Set<string>();
    for (let i = 0; i < 30; i++) {
      await auth.startOtp(`u${i}@b.co`);
      expect(mailer.lastCode).toMatch(/^\d{6}$/);
      seen.add(mailer.lastCode);
    }
    expect(seen.size).toBeGreaterThan(20);
  });
});

describe('tokens', () => {
  it('give the ops group only to OPS_EMAILS', async () => {
    const { auth, mailer } = setup({ opsEmails: ['Ops@Local.test', ' second@ops.test '] });
    for (const [email, groups] of [
      ['ops@local.test', ['ops']],
      ['second@ops.test', ['ops']],
      ['friend@b.co', []],
    ] as const) {
      await auth.startOtp(email);
      const { token } = await auth.verifyOtp(email, mailer.lastCode);
      expect((await auth.verifyToken(token)).groups).toEqual(groups);
    }
  });

  it('expire after 12 hours', async () => {
    const { auth, mailer, clock } = setup();
    await auth.startOtp('a@b.co');
    const session = await auth.verifyOtp('a@b.co', mailer.lastCode);
    expect(new Date(session.expiresAt).getTime()).toBe(clock.now + TOKEN_TTL_SECONDS * 1000);

    clock.now += TOKEN_TTL_SECONDS * 1000 - 1000;
    await expect(auth.verifyToken(session.token)).resolves.toBeDefined();
    clock.now += 1000;
    expect((await codeFor(auth.verifyToken(session.token))).code).toBe('UNAUTHORIZED');
  });

  it('keep the same userId for the same email across logins and servers, and differ per email/secret', async () => {
    const a = setup();
    const b = setup(); // a "restarted" server with the same secret
    const c = setup({ secret: 'another-secret' });
    const idOf = async (s: ReturnType<typeof setup>, email: string) => {
      await s.auth.startOtp(email);
      const { token } = await s.auth.verifyOtp(email, s.mailer.lastCode);
      return (await s.auth.verifyToken(token)).userId;
    };
    const first = await idOf(a, 'x@y.co');
    expect(await idOf(a, 'x@y.co')).toBe(first);
    expect(await idOf(b, 'x@y.co')).toBe(first);
    expect(await idOf(a, 'z@y.co')).not.toBe(first);
    expect(await idOf(c, 'x@y.co')).not.toBe(first);
  });

  it('survive a server restart (they are stateless)', async () => {
    const a = setup();
    await a.auth.startOtp('a@b.co');
    const { token } = await a.auth.verifyOtp('a@b.co', a.mailer.lastCode);
    const restarted = setup();
    expect((await restarted.auth.verifyToken(token)).email).toBe('a@b.co');
  });

  it('are rejected when tampered with, truncated, malformed or signed with another secret', async () => {
    const { auth, mailer } = setup();
    await auth.startOtp('a@b.co');
    const { token } = await auth.verifyOtp('a@b.co', mailer.lastCode);
    const [body, sig] = token.split('.') as [string, string];

    const forgedPayload = Buffer.from(
      JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url').toString()), groups: ['ops'] }),
    ).toString('base64url');

    const bad = [
      '',
      'garbage',
      'a.b.c',
      `${forgedPayload}.${sig}`, // payload changed, old signature
      `${body}.${sig.slice(0, -2)}AA`, // signature changed
      `${body}.`, // empty signature
      `.${sig}`,
      token.slice(0, token.length - 5),
      'x'.repeat(5000),
      signToken('another-secret', JSON.parse(Buffer.from(body, 'base64url').toString())),
    ];
    for (const t of bad) {
      expect((await codeFor(auth.verifyToken(t))).code).toBe('UNAUTHORIZED');
    }
    expect((await codeFor(auth.verifyToken(undefined as unknown as string))).code).toBe(
      'UNAUTHORIZED',
    );
  });

  it('are rejected when the payload is validly signed but has the wrong shape', () => {
    const now = 1_800_000_000_000;
    const shape: TokenPayload = {
      v: 1,
      sub: 's',
      email: 'e',
      groups: [],
      iat: 1,
      exp: now / 1000 + 100,
    };
    expect(verifySignedToken(SECRET, signToken(SECRET, shape), now).sub).toBe('s');
    for (const broken of [
      { ...shape, v: 2 },
      { ...shape, sub: 5 },
      { ...shape, email: undefined },
      { ...shape, groups: 'ops' },
      { ...shape, exp: 'soon' },
    ]) {
      expect(() => verifySignedToken(SECRET, signToken(SECRET, broken as never), now)).toThrow(
        AppError,
      );
    }
    // validly signed but not JSON
    const body = Buffer.from('not json').toString('base64url');
    const sig = createHmac('sha256', SECRET).update(body).digest('base64url');
    expect(() => verifySignedToken(SECRET, `${body}.${sig}`, now)).toThrow(AppError);
  });

  it('do not contain the login code', async () => {
    const { auth } = setup({ generateCode: () => '987654' });
    await auth.startOtp('a@b.co');
    const { token } = await auth.verifyOtp('a@b.co', '987654');
    expect(Buffer.from(token.split('.')[0]!, 'base64url').toString()).not.toContain('987654');
  });
});

describe('ConsoleMailer', () => {
  it('prints OTPs as "[DEV OTP] email -> code" and other mail as a one-line note', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const mailer = new ConsoleMailer();
    await mailer.send({ to: 'a@b.co', subject: 's', text: '123456', kind: 'OTP' });
    await mailer.send({ to: 'a@b.co', subject: 'Hello', text: 'body text' });
    expect(log).toHaveBeenNthCalledWith(1, '[DEV OTP] a@b.co -> 123456');
    expect(log).toHaveBeenNthCalledWith(2, '[DEV MAIL] a@b.co -> Hello');
    expect(log.mock.calls.flat().join(' ')).not.toContain('body text');
    log.mockRestore();
  });
});
