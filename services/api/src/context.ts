import { randomInt, randomUUID } from 'node:crypto';
import type { Random } from '@sss/shared';
import { ConsoleMailer } from './adapters/local/consoleMailer';
import { MailerWithFallback, smtpMailerFromEnv } from './adapters/local/smtpMailer';
import { IntervalScheduler } from './adapters/local/intervalScheduler';
import { LocalAuthProvider } from './adapters/local/localAuth';
import { CognitoAuthProvider } from './adapters/aws/cognitoAuth';
import { NoopScheduler } from './adapters/aws/noopScheduler';
import { createClients } from './repo/client';
import { LocalGiftAdvisor } from './adapters/local/localGiftAdvisor';
import { TemplateMessageWriter } from './adapters/local/templateMessageWriter';
import type { AppConfig } from './config';
import type { AuthProvider } from './ports/auth';
import type { GiftAdvisor } from './ports/giftAdvisor';
import type { Mailer } from './ports/mailer';
import type { MessageWriter } from './ports/messageWriter';
import type { Repository } from './ports/repository';
import type { Scheduler } from './ports/scheduler';
import { createDynamoRepository } from './repo';
import { Cooldown } from './services/cooldown';

/** Everything a handler may use. Handlers never import an adapter; they only see these ports. */
export interface Context {
  config: AppConfig;
  repo: Repository;
  auth: AuthProvider;
  mailer: Mailer;
  giftAdvisor: GiftAdvisor;
  messageWriter: MessageWriter;
  /** Runs the recurring jobs (fulfilment simulator, reminders). */
  scheduler: Scheduler;
  /** Spaces out login-code requests (30 seconds per email). */
  authStartCooldown: Cooldown;
  now(): Date;
  random: Random;
  newId(): string;
  /** 8 characters from an alphabet without 0, O, 1 or I. */
  newInviteCode(): string;
  /** Logs a line. Callers pass ids and codes only, never names, addresses, phones or emails. */
  log(line: string): void;
}

export const AUTH_START_COOLDOWN_MS = 30_000;
const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 characters

function inviteCode(): string {
  let code = '';
  for (let i = 0; i < 8; i++) code += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)];
  return code;
}

/**
 * Real email when SMTP_HOST, SMTP_USER and SMTP_PASS are set (with the terminal as a fallback if a
 * send fails); otherwise login codes are only printed in the terminal.
 */
function pickMailer(): Mailer {
  const console_ = new ConsoleMailer();
  const smtp = smtpMailerFromEnv();
  if (!smtp) {
    console.log('[mail] no SMTP settings: login codes are printed here as [DEV OTP]');
    return console_;
  }
  console.log(`[mail] login codes are emailed via ${process.env.SMTP_HOST}`);
  return new MailerWithFallback(smtp, console_);
}

function makeAuth(config: AppConfig, mailer: Mailer, overrides: Partial<Context>): AuthProvider {
  if (config.appEnv === 'aws') {
    return new CognitoAuthProvider({
      userPoolId: config.cognitoUserPoolId!,
      clientId: config.cognitoClientId!,
      region: config.region,
      opsEmails: config.opsEmails,
      doc: createClients(config).doc,
      tableName: config.tableName,
      mailer: smtpMailerFromEnv(),
    });
  }
  return new LocalAuthProvider({
    secret: config.tokenSecret,
    opsEmails: config.opsEmails,
    mailer,
    ...(overrides.now ? { now: () => overrides.now!().getTime() } : {}),
  });
}

/**
 * The one place that picks adapters. Only APP_ENV=local exists today; an AWS twin is added here
 * later. Tests pass `overrides` to swap in fakes (a fixed clock, a mailer they can read, ...).
 */
export function createContext(config: AppConfig, overrides: Partial<Context> = {}): Context {
  const mailer = overrides.mailer ?? pickMailer();
  const random = overrides.random ?? Math.random;
  const log = overrides.log ?? ((line: string) => console.log(line));
  return {
    config,
    repo: createDynamoRepository(config),
    mailer,
    auth: makeAuth(config, mailer, overrides),
    giftAdvisor: new LocalGiftAdvisor(),
    messageWriter: new TemplateMessageWriter(random),
    scheduler: config.appEnv === 'aws' ? new NoopScheduler() : new IntervalScheduler(log),
    authStartCooldown: new Cooldown(AUTH_START_COOLDOWN_MS),
    now: () => new Date(),
    random,
    newId: randomUUID,
    newInviteCode: inviteCode,
    log,
    ...overrides,
  };
}
