import { checkProductAllowed, suggestGifts } from '@sss/core';
import { toProductDto } from '../dto/product';
import { ok } from '../http';
import { userRoute } from '../route';
import { param, requireMember } from '../services/access';
import { loadMyReceiver } from '../services/receiver';

const MAX_IDEAS = 5;
const MIN_IDEAS = 3;
const MAX_WHY_LENGTH = 200;

/**
 * GET /events/:id/me/suggestions: three to five allowed gift ideas, each with a "why".
 *
 * Whatever the GiftAdvisor says (our scorer today, Bedrock later), the backend checks every idea
 * again: it must be a real catalog product that the receiver likes, does not dislike and that is
 * within budget. Anything else is dropped. If too few ideas survive, the local scorer fills up.
 */
export const getSuggestions = userRoute('getSuggestions', async ({ ctx, user, params }) => {
  const { event, member } = await requireMember(ctx, user, param(params, 'id'));
  const mine = await loadMyReceiver(ctx, event, member);
  const catalog = await ctx.repo.listProducts();
  const byId = new Map(catalog.map((p) => [p.productId, p]));
  const allowed = (id: string) =>
    checkProductAllowed(id, catalog, mine.profile, event.budgetInr) === 'OK';

  const ideas: Array<{ productId: string; why: string }> = [];
  const take = (productId: string, why: unknown) => {
    if (ideas.length >= MAX_IDEAS || ideas.some((i) => i.productId === productId)) return;
    if (!byId.has(productId) || !allowed(productId)) return;
    const text = typeof why === 'string' ? why.trim() : '';
    ideas.push({
      productId,
      why:
        text && text.length <= MAX_WHY_LENGTH ? text : 'A thoughtful pick that fits your budget.',
    });
  };

  try {
    const advised = await ctx.giftAdvisor.suggest({
      catalog,
      receiver: mine.profile,
      budgetInr: event.budgetInr,
      limit: MAX_IDEAS,
    });
    for (const idea of advised) take(idea.product?.productId, idea.why);
  } catch (err) {
    // An advisor outage must not break the screen: log the error type and use the local scorer.
    ctx.log(`[error] giftAdvisor failed ${err instanceof Error ? err.name : 'unknown'}`);
  }

  if (ideas.length < MIN_IDEAS) {
    for (const idea of suggestGifts(catalog, mine.profile, event.budgetInr, MAX_IDEAS)) {
      take(idea.product.productId, idea.why);
    }
  }
  return ok({
    ideas: ideas.map((i) => ({ product: toProductDto(byId.get(i.productId)!), why: i.why })),
  });
});
