import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChevronRight, HelpCircle, Lock, MessageCircleQuestion, Smile } from 'lucide-react';
import type { MessageDto } from '@sss/shared';
import { api, call, ApiError, keys, POLL_MS, queryClient, useConstants, type Constants } from '../../services/api';
import type { ChatMessageInput, ThreadName } from '../../services/apiClient';
import { Empty, ErrorState, InlineError, Loading, Page } from '../../components/app/ui';
import { formatDay, relativeDay } from '../../utils/dates';
import { useEventCtx } from './EventLayout';
import { stickerArt } from './stickers';
import { scrollToTarget } from '../../utils/smoothScroll';
import { toast } from '../../components/app/motion';
import s from './Chat.module.css';

const THREADS: { id: ThreadName; label: string; emoji: string; blurb: string; idle: string }[] = [
  { id: 'to-my-receiver', label: 'My receiver', emoji: '🎁', blurb: 'They don’t know it’s you', idle: 'Ask a question to get gift hints' },
  { id: 'to-my-santa', label: 'My Santa', emoji: '🎅', blurb: 'Your mystery Santa', idle: 'No messages yet' },
  { id: 'event', label: 'Everyone', emoji: '🎄', blurb: 'The whole group, by nickname', idle: 'Be the first to cheer!' },
];

const roleIn = (thread: ThreadName, nickname: string) => (thread === 'to-my-receiver' ? 'SANTA' : thread === 'to-my-santa' ? 'RECEIVER' : nickname);

/** The last message this device has seen in each chat, for the "new" dot in the list. */
const seenKey = (eventId: string, thread: ThreadName) => `sss-chat-seen:${eventId}:${thread}`;
const readSeen = (eventId: string, thread: ThreadName) => {
  try {
    return localStorage.getItem(seenKey(eventId, thread));
  } catch {
    return null;
  }
};
const markSeen = (eventId: string, thread: ThreadName, msgId: string) => {
  try {
    localStorage.setItem(seenKey(eventId, thread), msgId);
  } catch {
    /* private mode: no dots, that's fine */
  }
};

const EMPTY: Record<ThreadName, { art: string; title: string; text: string }> = {
  'to-my-receiver': { art: '💌', title: 'Break the ice', text: 'Ask a question. Their answers help you pick the perfect gift.' },
  'to-my-santa': { art: '🤫', title: 'Your Santa is plotting…', text: 'When they ask something, you’ll answer here. Send a sticker to say hi!' },
  event: { art: '🎉', title: 'Start the cheer!', text: 'Be the first to send the group a sticker.' },
};

function useLookups(c: Constants | undefined) {
  return useMemo(() => {
    const q = new Map(c?.chatQuestions.map((x) => [x.id, x]) ?? []);
    const a = new Map(c?.chatQuestions.flatMap((x) => x.answers.map((ans) => [ans.id, ans.label] as const)) ?? []);
    const st = new Map([...(c?.stickers ?? []), ...(c?.eventCheers ?? [])].map((x) => [x.id, x.label]));
    return { q, a, st };
  }, [c]);
}

function Bubble({ m, mine, who, look }: { m: MessageDto; mine: boolean; who: string; look: ReturnType<typeof useLookups> }) {
  let body;
  if (m.stickerId) {
    body = (
      <span className={s.sticker}>
        <span className={s.stickerArt} aria-hidden>{stickerArt(m.stickerId)}</span>
        <span>{look.st.get(m.stickerId) ?? m.stickerId}</span>
      </span>
    );
  } else if (m.answerId) {
    body = (
      <span className={s.answer}>
        <small>{look.q.get(m.questionId ?? '')?.label}</small>
        {look.a.get(m.answerId) ?? m.answerId}
      </span>
    );
  } else {
    body = (
      <span className={s.question}>
        <HelpCircle size={14} /> {look.q.get(m.questionId ?? '')?.label ?? m.questionId}
      </span>
    );
  }
  return (
    <motion.li className={`${s.msg} ${mine ? s.mine : ''}`} initial={{ opacity: 0, y: 8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} layout>
      {!mine && <span className={s.who}>{who}</span>}
      <div className={s.bubble}>{body}</div>
    </motion.li>
  );
}

function Thread({ eventId, thread, myNickname }: { eventId: string; thread: ThreadName; myNickname: string }) {
  const constants = useConstants();
  const look = useLookups(constants.data);
  const [tray, setTray] = useState<'ask' | 'sticker' | null>(thread === 'event' ? 'sticker' : null);
  const end = useRef<HTMLDivElement>(null);
  const msgs = useQuery({ queryKey: keys.messages(eventId, thread), queryFn: () => call(api.messages(eventId, thread)), refetchInterval: POLL_MS });
  const send = useMutation({
    mutationFn: (m: ChatMessageInput) => call(api.postMessage(eventId, thread, m)),
    onSuccess: (msg) => {
      queryClient.setQueryData(keys.messages(eventId, thread), (old: { messages: MessageDto[] } | undefined) => ({ messages: [...(old?.messages ?? []), msg] }));
      queryClient.invalidateQueries({ queryKey: keys.messages(eventId, thread) });
      if (thread !== 'event') setTray(null);
    },
    onError: (e) => toast(e instanceof Error ? e.message : 'Could not send', 'error'),
  });

  const list = msgs.data?.messages ?? [];
  useEffect(() => {
    if (end.current) scrollToTarget(document.documentElement.scrollHeight);
  }, [list.length]);

  const myRole = roleIn(thread, myNickname);
  const lastId = list[list.length - 1]?.msgId;
  useEffect(() => {
    if (lastId) markSeen(eventId, thread, lastId);
  }, [eventId, thread, lastId]);
  const otherName = thread === 'to-my-receiver' ? 'Your receiver' : thread === 'to-my-santa' ? 'Your Santa 🎅' : '';

  // Questions my Santa asked that I haven't answered yet.
  const unanswered = useMemo(() => {
    if (thread !== 'to-my-santa') return [];
    const answered = new Set(list.filter((m) => m.answerId).map((m) => m.questionId));
    const asked = [...new Set(list.filter((m) => m.questionId && !m.answerId && m.fromRole === 'SANTA').map((m) => m.questionId!))];
    return asked.filter((q) => !answered.has(q)).map((q) => look.q.get(q)).filter(Boolean);
  }, [list, thread, look]);
  const askedOpen = useMemo(() => {
    const answered = new Set(list.filter((m) => m.answerId).map((m) => m.questionId));
    return new Set(list.filter((m) => m.questionId && !m.answerId && !answered.has(m.questionId)).map((m) => m.questionId));
  }, [list]);

  if (msgs.isLoading || constants.isLoading) return <Loading rows={4} />;
  if (msgs.error) {
    if (msgs.error instanceof ApiError && msgs.error.status === 404) {
      return <Empty title="This chat has closed">The other person left the group. The circle was repaired, so check your match.</Empty>;
    }
    return <ErrorState error={msgs.error} onRetry={() => msgs.refetch()} />;
  }
  const c = constants.data!;
  const stickers = thread === 'event' ? [...c.eventCheers, ...c.stickers] : c.stickers;

  return (
    <div className={s.thread}>
      {list.length === 0 ? (
        <div className={s.empty}>
          <motion.div className={s.emptyArt} animate={{ y: [0, -8, 0], rotate: [0, -6, 6, 0] }} transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }} aria-hidden>
            {EMPTY[thread].art}
          </motion.div>
          <strong className={s.emptyTitle}>{EMPTY[thread].title}</strong>
          <p className={s.emptyText}>{EMPTY[thread].text}</p>
          {thread === 'to-my-receiver' && c.chatQuestions.length > 0 && (
            <div className={s.suggest}>
              <span className={s.suggestLabel}>✨ Try one of these</span>
              <div className={s.suggestChips}>
                {c.chatQuestions.slice(0, 3).map((q, i) => (
                  <motion.button
                    key={q.id}
                    className={s.suggestChip}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0, transition: { delay: 0.1 + i * 0.08 } }}
                    whileHover={{ y: -2 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => send.mutate({ questionId: q.id })}
                    disabled={send.isPending}
                  >
                    {q.label}
                  </motion.button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <ol className={s.msgs} aria-live="polite">
          {list.map((m, i) => (
            <Fragment key={m.msgId}>
              {(i === 0 || list[i - 1].date !== m.date) && (
                <li className={s.day}>
                  <span>{relativeDay(m.date) === 'Today' || relativeDay(m.date) === 'Yesterday' ? relativeDay(m.date) : formatDay(m.date)}</span>
                </li>
              )}
              <Bubble m={m} mine={m.fromRole === myRole} who={thread === 'event' ? m.fromRole : otherName} look={look} />
            </Fragment>
          ))}
        </ol>
      )}
      <div ref={end} />

      <div className={s.composer}>
        <InlineError error={send.error} />

        {unanswered.length > 0 && (
          <div className={s.toAnswer}>
            {unanswered.map((q) => (
              <div key={q!.id} className={s.answerBlock}>
                <span className={s.answerQ}>
                  <MessageCircleQuestion size={15} /> {q!.label}
                </span>
                <div className={s.chips}>
                  {q!.answers.map((a) => (
                    <button key={a.id} className={s.chip} onClick={() => send.mutate({ questionId: q!.id, answerId: a.id })} disabled={send.isPending}>
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <AnimatePresence initial={false}>
          {tray && (
            <motion.div className={s.tray} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
              {tray === 'ask' ? (
                <div className={s.chips} data-lenis-prevent>
                  {c.chatQuestions.map((q) => (
                    <button key={q.id} className={s.chip} onClick={() => send.mutate({ questionId: q.id })} disabled={send.isPending || askedOpen.has(q.id)} title={askedOpen.has(q.id) ? 'Waiting for their answer' : undefined}>
                      {q.label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className={s.stickers} data-lenis-prevent>
                  {stickers.map((st) => (
                    <motion.button key={st.id} className={s.stickerBtn} whileTap={{ scale: 0.88 }} whileHover={{ y: -3 }} onClick={() => send.mutate({ stickerId: st.id })} disabled={send.isPending} aria-label={`Send ${st.label}`}>
                      <span aria-hidden>{stickerArt(st.id)}</span>
                      <small>{st.label}</small>
                    </motion.button>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {thread !== 'event' && (
          <div className={s.trayBtns}>
            {thread === 'to-my-receiver' && (
              <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }} className={`${s.trayBtn} ${s.trayBtnAsk} ${tray === 'ask' ? s.trayOn : ''}`} onClick={() => setTray((t) => (t === 'ask' ? null : 'ask'))} aria-expanded={tray === 'ask'}>
                <span className={s.trayIcon}><HelpCircle size={16} /></span> Ask a question
              </motion.button>
            )}
            <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }} className={`${s.trayBtn} ${tray === 'sticker' ? s.trayOn : ''}`} onClick={() => setTray((t) => (t === 'sticker' ? null : 'sticker'))} aria-expanded={tray === 'sticker'}>
              <span className={s.trayIcon}><Smile size={16} /></span> Sticker
              <span className={s.trayPeek} aria-hidden>🎄🎁⛄</span>
            </motion.button>
          </div>
        )}
      </div>
    </div>
  );
}

function previewText(m: MessageDto, look: ReturnType<typeof useLookups>) {
  if (m.stickerId) return `${stickerArt(m.stickerId)} ${look.st.get(m.stickerId) ?? 'Sticker'}`;
  if (m.answerId) return look.a.get(m.answerId) ?? 'Answered';
  return `❓ ${look.q.get(m.questionId ?? '')?.label ?? 'Asked a question'}`;
}

/** One row of the chat list: avatar, name, last message, day and a dot for anything new. */
function ChatRow({ eventId, info, myNickname, onOpen, index }: { eventId: string; info: (typeof THREADS)[number]; myNickname: string; onOpen: () => void; index: number }) {
  const constants = useConstants();
  const look = useLookups(constants.data);
  const msgs = useQuery({ queryKey: keys.messages(eventId, info.id), queryFn: () => call(api.messages(eventId, info.id)), refetchInterval: POLL_MS });
  const list = msgs.data?.messages ?? [];
  const last = list[list.length - 1];
  const myRole = roleIn(info.id, myNickname);
  const mine = last?.fromRole === myRole;
  const isNew = !!last && !mine && readSeen(eventId, info.id) !== last.msgId;

  // My Santa's questions I haven't answered yet.
  const waiting = useMemo(() => {
    if (info.id !== 'to-my-santa') return 0;
    const answered = new Set(list.filter((m) => m.answerId).map((m) => m.questionId));
    return new Set(list.filter((m) => m.questionId && !m.answerId && m.fromRole === 'SANTA' && !answered.has(m.questionId)).map((m) => m.questionId)).size;
  }, [list, info.id]);

  let line: string;
  if (msgs.isLoading) line = '…';
  else if (msgs.error) line = msgs.error instanceof ApiError && msgs.error.status === 404 ? 'This chat has closed' : 'Couldn’t load';
  else if (waiting > 0) line = waiting === 1 ? 'Your Santa asked you something!' : `Your Santa asked you ${waiting} things!`;
  else if (last) line = `${mine ? 'You: ' : info.id === 'event' ? `${last.fromRole}: ` : ''}${previewText(last, look)}`;
  else line = info.idle;

  return (
    <motion.li initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: { delay: index * 0.06 } }}>
      <motion.button className={s.row} onClick={onOpen} whileTap={{ scale: 0.985 }}>
        <span className={s.avatar} aria-hidden>
          {info.emoji}
        </span>
        <span className={s.rowMain}>
          <span className={s.rowTop}>
            <strong className={s.rowName}>{info.label}</strong>
            {last && <span className={`${s.rowDay} ${isNew || waiting ? s.rowDayNew : ''}`}>{relativeDay(last.date) === 'Today' || relativeDay(last.date) === 'Yesterday' ? relativeDay(last.date) : formatDay(last.date)}</span>}
          </span>
          <span className={s.rowBottom}>
            <span className={`${s.rowLine} ${waiting ? s.rowLineGold : ''} ${!last && !waiting ? s.rowLineIdle : ''}`}>{line}</span>
            {(isNew || waiting > 0) && <span className={s.dot}>{waiting > 0 ? waiting : ''}</span>}
          </span>
          <span className={s.rowSub}>{info.blurb}</span>
        </span>
        <ChevronRight size={18} className={s.rowArrow} aria-hidden />
      </motion.button>
    </motion.li>
  );
}

/** Screen 10: a list of three chats, all taps (fixed questions, answers and stickers), so nobody can give themselves away. */
export default function ChatPage() {
  const { event, me } = useEventCtx();
  const [thread, setThread] = useState<ThreadName | null>(null);
  const info = THREADS.find((t) => t.id === thread);

  if (!info) {
    return (
      <Page eyebrow="Chats" title="Your chats">
        <ul className={s.list}>
          {THREADS.map((t, i) => (
            <ChatRow key={t.id} index={i} eventId={event.eventId} info={t} myNickname={me.nickname} onOpen={() => setThread(t.id)} />
          ))}
        </ul>
        <p className={s.privacy}>
          <Lock size={13} /> Taps only: questions, answers and stickers. Nobody can give themselves away.
        </p>
      </Page>
    );
  }

  return (
    <Page eyebrow="Chats">
      <motion.div key={info.id} className={s.chatHead} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25 }}>
        <button className={s.back} onClick={() => setThread(null)} aria-label="Back to all chats">
          <ArrowLeft size={20} />
        </button>
        <span className={`${s.avatar} ${s.avatarSm}`} aria-hidden>
          {info.emoji}
        </span>
        <span className={s.chatHeadText}>
          <strong>{info.label}</strong>
          <small>{info.blurb}</small>
        </span>
      </motion.div>
      <Thread key={info.id} eventId={event.eventId} thread={info.id} myNickname={me.nickname} />
    </Page>
  );
}
