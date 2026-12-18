import type { EventRecord, MemberRecord, OrderRecord, RevealDto } from '@sss/shared';

/**
 * Builds the "Guess your Santa" view for one member.
 *
 * Before the reveal it says only whether I may still guess and whether I did, never whether a
 * guess was right, so the game cannot be used to test names one by one.
 *
 * After the reveal it adds my Santa's nickname, whether my guess was right, whether the person I
 * gifted guessed me, and the leaderboard. Everyone is named by event nickname only: real names
 * (the thing people guess) never leave the server, and there are no dates.
 */
export function toRevealDto(input: {
  event: EventRecord;
  me: MemberRecord;
  members: MemberRecord[];
  /** Active orders of the event (only needed after the reveal). */
  orders: OrderRecord[];
  /** The order for the gift I receive, if any. */
  incoming: OrderRecord | null;
  /** Who gives to me in the current draw, used when no order says who did. */
  assignedGiverId: string | null;
}): RevealDto {
  const { event, me, incoming } = input;
  const guessed = Boolean(incoming?.guess);
  if (!event.revealedAt) {
    return { revealed: false, canGuess: incoming?.status === 'DELIVERED' && !guessed, guessed };
  }

  const nicknameOf = new Map(input.members.map((m) => [m.memberId, m.nickname]));
  const santaId = incoming?.giverId ?? input.assignedGiverId;
  const santaNickname = santaId ? nicknameOf.get(santaId) : undefined;
  const mine = input.orders.find((o) => o.giverId === me.memberId);

  const withGuess = input.orders.filter((o) => o.guess);
  const detectives = withGuess
    .filter((o) => o.guess!.correct)
    .sort((a, b) => a.guess!.at.localeCompare(b.guess!.at) || a.orderId.localeCompare(b.orderId))
    .map((o) => nicknameOf.get(o.receiverId))
    .filter((n): n is string => Boolean(n))
    .map((nickname, i) => ({ rank: i + 1, nickname }));

  return {
    revealed: true,
    guessed,
    guessedRight: incoming?.guess ? incoming.guess.correct : null,
    mySecretSanta: santaNickname ? { nickname: santaNickname } : null,
    myReceiverGuessedMe: mine?.guess ? mine.guess.correct : null,
    leaderboard: {
      guesses: withGuess.length,
      correct: detectives.length,
      detectives,
    },
  };
}
