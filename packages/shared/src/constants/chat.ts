/**
 * All chat is predefined. A message can only reference ids from this file.
 * Answer ids are globally unique ("<questionId>:<slug>") so an answer always names its question.
 */

export interface ChatAnswer {
  id: string;
  label: string;
}

export interface ChatQuestion {
  id: string;
  label: string;
  answers: ChatAnswer[];
}

function q(id: string, label: string, answers: string[]): ChatQuestion {
  return {
    id,
    label,
    answers: answers.map((a) => ({
      id: `${id}:${a
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')}`,
      label: a,
    })),
  };
}

export const CHAT_QUESTIONS: ChatQuestion[] = [
  q('q-colour', 'Favourite colour?', [
    'Red',
    'Blue',
    'Green',
    'Pink',
    'Black',
    'White',
    'Surprise me!',
  ]),
  q('q-size', 'Big or small gift?', ['Big', 'Small', 'Surprise me!']),
  q('q-taste', 'Sweet or savoury?', ['Sweet', 'Savoury', 'Both']),
  q('q-practical', 'Practical or fun?', ['Practical', 'Fun', 'Both']),
  q('q-drink', 'Tea or coffee?', ['Tea', 'Coffee', 'Neither']),
  q('q-place', 'Indoor or outdoor person?', ['Indoor', 'Outdoor', 'Both']),
  q('q-handmade', 'Do you like handmade things?', ['Yes', 'No']),
  q('q-season', 'Favourite season?', ['Summer', 'Monsoon', 'Winter']),
  q('q-desk', 'Would you like something for your desk?', ['Yes', 'No']),
  q('q-category', "Any category you're loving lately?", [
    'Books',
    'Tech gadgets',
    'Fashion',
    'Beauty and skincare',
    'Home decor',
    'Stationery',
    'Food and chocolates',
    'Fitness',
    'Music',
    'Games',
    'Plants',
    'Handmade',
  ]),
  q('q-daypart', 'Morning person or night owl?', ['Morning person', 'Night owl', 'Both']),
  q('q-evening', 'Movie night or game night?', ['Movie night', 'Game night', 'Both']),
];

export interface Sticker {
  id: string;
  label: string;
}

export const STICKERS: Sticker[] = [
  { id: 'santa-wave', label: 'Santa waving' },
  { id: 'gift-box', label: 'Gift box' },
  { id: 'snowman', label: 'Snowman' },
  { id: 'xmas-tree', label: 'Christmas tree' },
  { id: 'thank-you-santa', label: 'Thank you, Santa!' },
  { id: 'hot-cocoa', label: 'Hot cocoa' },
  { id: 'reindeer', label: 'Reindeer' },
  { id: 'star', label: 'Star' },
  { id: 'bells', label: 'Jingle bells' },
  { id: 'cookie', label: 'Cookie' },
  { id: 'party', label: 'Party popper' },
  { id: 'heart', label: 'Heart' },
];

/**
 * Event-thread cheers. They travel in the `stickerId` field (so a message keeps exactly the
 * three allowed shapes) but are only accepted in the EVENT thread.
 *
 * Only "Can't wait!" exists. There is deliberately NO "Order placed!" or "Gift arrived!" cheer:
 * a Santa posting one under their nickname would let their receiver match it, by timing, to the
 * "your gift is on its way" notice and so discover who their Santa is.
 */
export const EVENT_CHEERS: Sticker[] = [{ id: 'cheer-cant-wait', label: "Can't wait!" }];

export const THANK_YOU_STICKER_ID = 'thank-you-santa';

export function findQuestion(questionId: string): ChatQuestion | undefined {
  return CHAT_QUESTIONS.find((x) => x.id === questionId);
}

export function answerBelongsToQuestion(questionId: string, answerId: string): boolean {
  return !!findQuestion(questionId)?.answers.some((a) => a.id === answerId);
}

export function isStickerId(id: string): boolean {
  return STICKERS.some((s) => s.id === id);
}

export function isEventCheerId(id: string): boolean {
  return EVENT_CHEERS.some((s) => s.id === id);
}
