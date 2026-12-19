/**
 * A private copy of the backend for scripts: DynamoDB Local, its own temporary table (with the
 * catalog loaded) and the real HTTP API on a spare port. It never touches your dev data.
 * Login codes are captured instead of printed, and the clock can be moved forward so a script can
 * "wait" 30 seconds for the next delivery step without waiting.
 */
import { randomUUID } from 'node:crypto';
import { mulberry32 } from '@sss/core';
import type { AppConfig } from '../../services/api/src/config';
import { createContext, type Context } from '../../services/api/src/context';
import type { MailMessage } from '../../services/api/src/ports/mailer';
import {
  createClients,
  deleteTable,
  DynamoRepository,
  ensureTable,
} from '../../services/api/src/repo';
import { createHttpServer } from '../../services/api/src/server';
import { loadProducts, writeProductImages } from '../../seed/catalog';
import { startDynamoLocal } from '../dynamodb-local.mjs';

export interface Stack {
  apiUrl: string;
  ctx: Context;
  /** Every email "sent" so far (login codes). */
  mails: MailMessage[];
  /** The login code most recently sent to this address. */
  lastCode(email: string): string;
  /** Moves the server's clock forward. */
  advanceClock(ms: number): void;
  stop(): Promise<void>;
}

export interface StackOptions {
  apiPort: number;
  /** The browser origin allowed by CORS. */
  webOrigin?: string;
  /** Used in the temporary table's name. */
  name: string;
  secret?: string;
  /**
   * Makes the run reproducible: every random choice (nicknames, the draw, the repair) and every
   * generated id comes from this seed. Without it the run is random each time.
   */
  seed?: number;
  /** Freeze the clock at this moment (it only moves when advanceClock is called). */
  startAt?: Date;
}

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const seededInviteCode = (random: () => number): string =>
  Array.from(
    { length: 8 },
    () => INVITE_ALPHABET[Math.floor(random() * INVITE_ALPHABET.length)],
  ).join('');

/** A UUID-shaped id from a seeded random source (so member ids, and so the draw order, repeat). */
function seededId(random: () => number): string {
  const hex = Array.from({ length: 32 }, () => Math.floor(random() * 16).toString(16)).join('');
  const variant = '89ab'[Math.floor(random() * 4)]!;
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export async function startStack(options: StackOptions): Promise<Stack> {
  const cleanup: Array<() => Promise<void> | void> = [];
  const stop = async () => {
    for (const fn of cleanup.reverse()) await Promise.resolve(fn()).catch(() => undefined);
  };

  try {
    cleanup.push(await startDynamoLocal());

    const tableName = `SSS_${options.name}_${randomUUID().slice(0, 8)}`;
    const db = {
      region: 'ap-south-1',
      dynamoEndpoint: 'http://localhost:8000',
      accessKeyId: 'local',
      secretAccessKey: 'local',
    };
    const { raw, doc } = createClients({ ...db, tableName });
    await ensureTable(raw, tableName);
    cleanup.push(() => deleteTable(raw, tableName));
    writeProductImages(loadProducts());
    await new DynamoRepository(doc, tableName).putProducts(loadProducts());

    const config: AppConfig = {
      appEnv: 'local',
      port: options.apiPort,
      tableName,
      ...db,
      tokenSecret: options.secret ?? `${options.name}-secret`,
      opsEmails: ['ops@local.test'],
      fulfilmentSpeed: 'demo',
      webOrigin: options.webOrigin ?? 'http://localhost:5173',
      webOrigins: [options.webOrigin ?? 'http://localhost:5173'],
    };
    const mails: MailMessage[] = [];
    let skewMs = 0;
    const random = options.seed === undefined ? undefined : mulberry32(options.seed);
    const ctx = createContext(config, {
      mailer: { send: async (m) => void mails.push(m) },
      now: () => new Date((options.startAt?.getTime() ?? Date.now()) + skewMs),
      log: () => undefined,
      ...(random
        ? { random, newId: () => seededId(random), newInviteCode: () => seededInviteCode(random) }
        : {}),
    });
    const server = createHttpServer(ctx);
    await new Promise<void>((resolve) => server.listen(options.apiPort, resolve));
    cleanup.push(() => new Promise<void>((resolve) => server.close(() => resolve())));

    return {
      apiUrl: `http://localhost:${options.apiPort}`,
      ctx,
      mails,
      lastCode(email) {
        const mail = [...mails].reverse().find((m) => m.to === email);
        if (!mail) throw new Error(`No login code was sent to ${email}`);
        return mail.text;
      },
      advanceClock(ms) {
        skewMs += ms;
      },
      stop,
    };
  } catch (err) {
    await stop();
    throw err;
  }
}
