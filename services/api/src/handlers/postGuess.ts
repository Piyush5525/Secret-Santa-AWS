import { AppError, validateGuess } from '@sss/shared';
import { ok } from '../http';
import { RepoConflict } from '../ports/repository';
import { userRoute } from '../route';
import { param, requireMember } from '../services/access';
import { isRightGuess } from '../services/guess';
import { loadReveal } from '../services/reveal';

const notDelivered = () =>
  new AppError('NOT_DELIVERED', 'You can guess your Santa once your gift has been delivered.');
const alreadyGuessed = () =>
  new AppError('ALREADY_GUESSED', 'You have already made your guess. Wait for the reveal!');
const alreadyRevealed = () =>
  new AppError('ALREADY_REVEALED', 'The Santas have already been revealed, so guessing is closed.');

/**
 * POST /events/:id/me/guess: "Guess your Santa". Once my gift is DELIVERED, I type the real name
 * of the person I think gave it, from what I know about them (no list of names is ever shown).
 * One guess, before the reveal. The typed name is not stored: only right/wrong is, and nobody
 * (me included) learns which until the organizer reveals. The reply is the same whether the
 * guess was right or wrong.
 */
export const postGuess = userRoute('postGuess', async ({ ctx, user, params, body }) => {
  const { event, member } = await requireMember(ctx, user, param(params, 'id'));
  const name = validateGuess(body);
  if (event.revealedAt) throw alreadyRevealed();

  const order = await ctx.repo.getOrderByReceiver(event.eventId, member.memberId);
  if (!order || order.status !== 'DELIVERED') throw notDelivered();
  if (order.guess) throw alreadyGuessed();

  // Everyone the guesser could have meant: the other members, plus the Santa even if they left.
  const members = await ctx.repo.listMembers(event.eventId);
  const otherIds = new Set(
    members
      .filter((m) => m.memberId !== member.memberId && m.status === 'ACTIVE')
      .map((m) => m.memberId),
  );
  otherIds.add(order.giverId);
  const infos = await Promise.all([...otherIds].map((id) => ctx.repo.getPrivateInfo(id)));
  const santa = await ctx.repo.getPrivateInfo(order.giverId);
  const correct = santa
    ? isRightGuess(
        name,
        santa.realName,
        infos.flatMap((i) => (i ? [i.realName] : [])),
      )
    : false;

  try {
    await ctx.repo.setOrderGuess(order.orderId, event.eventId, {
      correct,
      at: ctx.now().toISOString(),
    });
  } catch (err) {
    if (err instanceof RepoConflict) {
      if (err.reason === 'ALREADY_GUESSED') throw alreadyGuessed();
      if (err.reason === 'ALREADY_REVEALED') throw alreadyRevealed();
      if (err.reason === 'STATUS_CHANGED') throw notDelivered();
    }
    throw err;
  }

  return ok(await loadReveal(ctx, event, member));
});
