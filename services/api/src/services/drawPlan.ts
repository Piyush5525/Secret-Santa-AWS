import { analyzeDraw, type DrawAnalysis } from '@sss/core';
import {
  MIN_MEMBERS,
  AppError,
  type BlockingGroupDto,
  type DrawFixDto,
  type MemberRecord,
  type RuleRecord,
} from '@sss/shared';
import type { Context } from '../context';
import { toDrawFixDto } from '../dto/organizer';
import { loadRealNames, NO_PROFILE_NAME } from './names';

export interface DrawInputs {
  members: MemberRecord[]; // active only
  rules: RuleRecord[];
  names: Map<string, string | null>;
  analysis: DrawAnalysis;
}

/** Loads who is in, the rules and real names (organizer-only data), and checks the draw is possible. */
export async function analyzeEvent(ctx: Context, eventId: string): Promise<DrawInputs> {
  const [all, rules] = await Promise.all([
    ctx.repo.listMembers(eventId),
    ctx.repo.listRules(eventId),
  ]);
  const members = all.filter((m) => m.status === 'ACTIVE');
  if (members.length < MIN_MEMBERS) {
    throw new AppError('TOO_FEW_MEMBERS', `You need at least ${MIN_MEMBERS} people to draw.`);
  }
  const names = await loadRealNames(ctx, members);
  const nameOf = (id: string) => names.get(id) ?? NO_PROFILE_NAME;
  const analysis = analyzeDraw(
    members.map((m) => m.memberId),
    rules,
    nameOf,
  );
  return { members, rules, names, analysis };
}

export interface DrawProblem {
  blockingGroup: BlockingGroupDto;
  message: string;
  fixes: DrawFixDto[];
}

/** The organizer-facing explanation of why a draw is impossible (real names are fine here). */
export function describeProblem(inputs: DrawInputs): DrawProblem | null {
  const { analysis, names } = inputs;
  if (analysis.ok) return null;
  const nameOf = (id: string) => names.get(id) ?? NO_PROFILE_NAME;
  return {
    blockingGroup: {
      stuckMembers: analysis.blockingGroup.givers.map(nameOf).sort(),
      canOnlyGiveTo: analysis.blockingGroup.receivers.map(nameOf).sort(),
    },
    message: analysis.message,
    fixes: analysis.fixes.map(toDrawFixDto),
  };
}
