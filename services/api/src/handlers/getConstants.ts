import {
  CATEGORIES,
  CHAT_QUESTIONS,
  CITIES,
  EVENT_CHEERS,
  INDIAN_STATES,
  INTEREST_TAGS,
  OTHER_CITY,
  REACTIONS,
  STICKERS,
} from '@sss/shared';
import { ok } from '../http';
import { publicRoute } from '../route';

/** GET /constants: the fixed lists the frontend needs (no login). */
export const getConstants = publicRoute('getConstants', async () =>
  ok({
    categories: CATEGORIES,
    interestTags: INTEREST_TAGS,
    cities: CITIES,
    otherCity: OTHER_CITY,
    states: INDIAN_STATES,
    chatQuestions: CHAT_QUESTIONS,
    stickers: STICKERS,
    eventCheers: EVENT_CHEERS,
    reactions: REACTIONS,
  }),
);
