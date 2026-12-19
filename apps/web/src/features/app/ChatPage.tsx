import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useMutation, useQuery } from '@tanstack/react-query';
import { HelpCircle, MessageCircleQuestion, Smile } from 'lucide-react';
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

const THREADS: { id: ThreadName; label: string; blurb: string }[] = [
  { id: 'to-my-receiver', label: 'My receiver', blurb: 'Ask the person you’re gifting. They don’t know it’s you.' },
  { id: 'to-my-santa', label: 'My Santa', blurb: 'Your mystery Santa. Answer their questions, send a sticker.' },
  { id: 'event', label: 'Everyone', blurb: 'The whole group, by nickname. Stickers and cheers only.' },
];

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

  const myRole = thread === 'to-my-receiver' ? 'SANTA' : thread === 'to-my-santa' ? 'RECEIVER' : myNickname;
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
        <Empty icon={<Smile size={22} />} title="Nothing here yet">
          {thread === 'to-my-receiver' ? 'Ask them a question. It helps you pick the perfect gift.' : thread === 'to-my-santa' ? 'When your Santa asks something, you’ll answer here.' : 'Be the first to cheer!'}
        </Empty>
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
              <button className={`${s.trayBtn} ${tray === 'ask' ? s.trayOn : ''}`} onClick={() => setTray((t) => (t === 'ask' ? null : 'ask'))} aria-expanded={tray === 'ask'}>
                <HelpCircle size={16} /> Ask a question
              </button>
            )}
            <button className={`${s.trayBtn} ${tray === 'sticker' ? s.trayOn : ''}`} onClick={() => setTray((t) => (t === 'sticker' ? null : 'sticker'))} aria-expanded={tray === 'sticker'}>
              <Smile size={16} /> Sticker
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Screen 10: three chats, all taps (fixed questions, answers and stickers), so nobody can give themselves away. */
export default function ChatPage() {
  const { event, me } = useEventCtx();
  const [thread, setThread] = useState<ThreadName>('to-my-receiver');
  const info = THREADS.find((t) => t.id === thread)!;
  return (
    <Page eyebrow="Chats">
      <div className={s.tabs} role="tablist">
        {THREADS.map((t) => (
          <button key={t.id} role="tab" aria-selected={thread === t.id} className={`${s.tab} ${thread === t.id ? s.tabOn : ''}`} onClick={() => setThread(t.id)}>
            {thread === t.id && <motion.span layoutId="chat-tab" className={s.tabPill} />}
            <span>{t.label}</span>
          </button>
        ))}
      </div>
      <p className={s.blurb}>{info.blurb}</p>
      <Thread key={thread} eventId={event.eventId} thread={thread} myNickname={me.nickname} />
    </Page>
  );
}
