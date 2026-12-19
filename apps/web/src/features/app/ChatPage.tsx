import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Lock, MessageSquareText, SendHorizonal, Smile } from 'lucide-react';
import type { MessageDto } from '@sss/shared';
import { api, call, ApiError, keys, POLL_MS, queryClient, useConstants, type Constants } from '../../services/api';
import type { ChatMessageInput, ThreadName } from '../../services/apiClient';
import { Empty, ErrorState, InlineError, Loading, Page } from '../../components/app/ui';
import { formatDay, relativeDay } from '../../utils/dates';
import { useEventCtx } from './EventLayout';
import { stickerArt } from './stickers';
import { useWheelScrollX } from '../../hooks/useWheelScrollX';
import { scrollToTarget } from '../../utils/smoothScroll';
import { toast } from '../../components/app/motion';
import s from './Chat.module.css';

/**
 * Three chats on one screen, switched with tabs (no list, no back button):
 *  - Everyone: the whole group, stickers only, shown by nickname.
 *  - My receiver: I am their Santa. I send pre-made quick chats or a short note of my own.
 *  - My Santa: I am the receiver. I send emojis and stickers, and react to my Santa's messages.
 */
const THREADS: { id: ThreadName; label: string; emoji: string; empty: { art: string; title: string; text: string } }[] = [
  { id: 'event', label: 'Everyone', emoji: '🎄', empty: { art: '🎉', title: 'Start the cheer!', text: 'Send the group a sticker.' } },
  { id: 'to-my-receiver', label: 'My receiver', emoji: '🎁', empty: { art: '💌', title: 'Say hello, secretly', text: 'Pick a quick chat or write a short note. They’ll never know it’s you.' } },
  { id: 'to-my-santa', label: 'My Santa', emoji: '🎅', empty: { art: '🤫', title: 'Your Santa is plotting…', text: 'When they write, you can react with an emoji or send a sticker.' } },
];

/** The last message this device has seen in each chat, for the "new" dot on the tabs. */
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

function useLookups(c: Constants | undefined) {
  return useMemo(() => {
    const quick = new Map(c?.quickChatGroups.flatMap((g) => g.chats.map((q) => [q.id, q.label] as const)) ?? []);
    const emoji = new Map(c?.emojis.map((e) => [e.id, e.emoji]) ?? []);
    const st = new Map([...(c?.stickers ?? []), ...(c?.eventCheers ?? [])].map((x) => [x.id, x.label]));
    return { quick, emoji, st };
  }, [c]);
}
type Look = ReturnType<typeof useLookups>;

function Bubble({ m, mine, who, look, reactions, onReact, reacting }: { m: MessageDto; mine: boolean; who: string; look: Look; reactions: MessageDto[]; onReact?: () => void; reacting?: boolean }) {
  let body;
  if (m.stickerId) {
    body = (
      <span className={s.sticker}>
        <span className={s.stickerArt} aria-hidden>{stickerArt(m.stickerId)}</span>
        <span>{look.st.get(m.stickerId) ?? m.stickerId}</span>
      </span>
    );
  } else if (m.emojiId) {
    body = <span className={s.emojiBig} aria-label="emoji">{look.emoji.get(m.emojiId) ?? '🎄'}</span>;
  } else {
    body = <span className={s.answer}>{m.quickId ? (look.quick.get(m.quickId) ?? m.quickId) : m.text}</span>;
  }
  return (
    <motion.li className={`${s.msg} ${mine ? s.mine : ''}`} initial={{ opacity: 0, y: 8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} layout>
      {!mine && <span className={s.who}>{who}</span>}
      <div className={s.bubbleRow}>
        <div className={s.bubble}>{body}</div>
        {onReact && (
          <button className={`${s.reactBtn} ${reacting ? s.reactBtnOn : ''}`} onClick={onReact} aria-label="React to this message" aria-expanded={reacting}>
            <Smile size={15} />
          </button>
        )}
      </div>
      {reactions.length > 0 && (
        <span className={s.reactions}>
          {reactions.map((r) => (
            <span key={r.msgId} className={s.reaction}>{r.emojiId ? (look.emoji.get(r.emojiId) ?? '🎄') : ''}</span>
          ))}
        </span>
      )}
    </motion.li>
  );
}

function Thread({ eventId, thread, myNickname }: { eventId: string; thread: ThreadName; myNickname: string }) {
  const info = THREADS.find((t) => t.id === thread)!;
  const constants = useConstants();
  const look = useLookups(constants.data);
  const isEvent = thread === 'event';
  const iAmSanta = thread === 'to-my-receiver';
  const [tray, setTray] = useState<'emoji' | 'sticker' | 'quick' | null>(iAmSanta ? 'quick' : isEvent ? 'sticker' : null);
  const [group, setGroup] = useState<string>('');
  const [reactTo, setReactTo] = useState<string | null>(null);
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const groupStrip = useWheelScrollX<HTMLDivElement>();
  const msgs = useQuery({ queryKey: keys.messages(eventId, thread), queryFn: () => call(api.messages(eventId, thread)), refetchInterval: POLL_MS });
  const send = useMutation({
    mutationFn: (m: ChatMessageInput) => call(api.postMessage(eventId, thread, m)),
    onSuccess: (msg) => {
      queryClient.setQueryData(keys.messages(eventId, thread), (old: { messages: MessageDto[] } | undefined) => ({ messages: [...(old?.messages ?? []), msg] }));
      queryClient.invalidateQueries({ queryKey: keys.messages(eventId, thread) });
      setReactTo(null);
      if (!iAmSanta && !isEvent) setTray(null);
    },
    onError: (e) => toast(e instanceof Error ? e.message : 'Could not send', 'error'),
  });

  const all = msgs.data?.messages ?? [];
  // Reactions are shown on the message they answer, not as bubbles of their own.
  const { list, reactionsOf } = useMemo(() => {
    const by = new Map<string, MessageDto[]>();
    const plain: MessageDto[] = [];
    for (const m of all) {
      if (m.replyTo) by.set(m.replyTo, [...(by.get(m.replyTo) ?? []), m]);
      else plain.push(m);
    }
    return { list: plain, reactionsOf: by };
  }, [all]);
  useEffect(() => {
    if (end.current) scrollToTarget(document.documentElement.scrollHeight);
  }, [list.length]);

  const myRole = isEvent ? myNickname : iAmSanta ? 'SANTA' : 'RECEIVER';
  const lastId = all[all.length - 1]?.msgId;
  useEffect(() => {
    if (lastId) markSeen(eventId, thread, lastId);
  }, [eventId, thread, lastId]);
  const otherName = iAmSanta ? 'Your receiver' : 'Your Santa 🎅';

  if (msgs.isLoading || constants.isLoading) return <Loading rows={4} />;
  if (msgs.error) {
    if (msgs.error instanceof ApiError && (msgs.error.status === 404 || msgs.error.status === 409)) {
      return <Empty title={msgs.error.status === 409 ? 'Chats open after the draw' : 'This chat has closed'}>{msgs.error.status === 409 ? 'Once names are drawn you can chat with your Santa and your receiver.' : 'The other person left the group. The circle was repaired, so check your match.'}</Empty>;
    }
    return <ErrorState error={msgs.error} onRetry={() => msgs.refetch()} />;
  }
  const c = constants.data!;
  const activeGroup = c.quickChatGroups.find((g) => g.id === group) ?? c.quickChatGroups[0];
  const stickers = isEvent ? [...c.eventCheers, ...c.stickers] : c.stickers;
  const submitText = () => {
    const t = text.trim();
    if (!t) return;
    send.mutate({ text: t }, { onSuccess: () => setText('') });
  };

  return (
    <div className={s.thread}>
      {list.length === 0 ? (
        <div className={s.empty}>
          <motion.div className={s.emptyArt} animate={{ y: [0, -8, 0], rotate: [0, -6, 6, 0] }} transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }} aria-hidden>
            {info.empty.art}
          </motion.div>
          <strong className={s.emptyTitle}>{info.empty.title}</strong>
          <p className={s.emptyText}>{info.empty.text}</p>
        </div>
      ) : (
        <ol className={s.msgs} aria-live="polite">
          {list.map((m, i) => (
            <Fragment key={m.msgId}>
              {(i === 0 || list[i - 1]!.date !== m.date) && (
                <li className={s.day}>
                  <span>{relativeDay(m.date) === 'Today' || relativeDay(m.date) === 'Yesterday' ? relativeDay(m.date) : formatDay(m.date)}</span>
                </li>
              )}
              <Bubble
                m={m}
                mine={m.fromRole === myRole}
                who={isEvent ? m.fromRole : otherName}
                look={look}
                reactions={reactionsOf.get(m.msgId) ?? []}
                onReact={thread === 'to-my-santa' && m.fromRole === 'SANTA' ? () => setReactTo((r) => (r === m.msgId ? null : m.msgId)) : undefined}
                reacting={reactTo === m.msgId}
              />
              {reactTo === m.msgId && (
                <li className={`${s.reactBar} ${s.mine}`}>
                  {c.emojis.map((e) => (
                    <button key={e.id} onClick={() => send.mutate({ emojiId: e.id, replyTo: m.msgId })} disabled={send.isPending} aria-label={`React with ${e.label}`}>
                      {e.emoji}
                    </button>
                  ))}
                </li>
              )}
            </Fragment>
          ))}
        </ol>
      )}
      <div ref={end} />

      <div className={s.composer}>
        <InlineError error={send.error} />

        <AnimatePresence initial={false}>
          {tray && (
            <motion.div className={s.tray} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
              {tray === 'quick' ? (
                <>
                  <div ref={groupStrip} className={s.groupTabs} role="tablist">
                    {c.quickChatGroups.map((g) => (
                      <button key={g.id} role="tab" aria-selected={activeGroup?.id === g.id} className={`${s.groupTab} ${activeGroup?.id === g.id ? s.groupTabOn : ''}`} onClick={() => setGroup(g.id)}>
                        <span aria-hidden>{g.emoji}</span> {g.label}
                      </button>
                    ))}
                  </div>
                  <div className={s.chips} data-lenis-prevent>
                    {activeGroup?.chats.map((q) => (
                      <button key={q.id} className={s.chip} onClick={() => send.mutate({ quickId: q.id })} disabled={send.isPending}>
                        {q.label}
                      </button>
                    ))}
                  </div>
                </>
              ) : tray === 'emoji' ? (
                <div className={s.emojiGrid} data-lenis-prevent>
                  {c.emojis.map((e) => (
                    <motion.button key={e.id} className={s.emojiBtn} whileTap={{ scale: 0.85 }} whileHover={{ y: -3 }} onClick={() => send.mutate({ emojiId: e.id })} disabled={send.isPending} aria-label={`Send ${e.label}`}>
                      {e.emoji}
                    </motion.button>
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

        {iAmSanta ? (
          <div className={s.textRow}>
            <button className={`${s.trayBtn} ${s.trayBtnSmall} ${tray === 'quick' ? s.trayOn : ''}`} onClick={() => setTray((t) => (t === 'quick' ? null : 'quick'))} aria-expanded={tray === 'quick'}>
              <MessageSquareText size={16} /> Quick chats
            </button>
            <input className={s.textInput} value={text} maxLength={100} placeholder="Or type a short note…" aria-label="Custom message" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submitText()} />
            <button className={s.sendBtn} onClick={submitText} disabled={!text.trim() || send.isPending} aria-label="Send message">
              <SendHorizonal size={18} />
            </button>
          </div>
        ) : (
          <div className={s.trayBtns}>
            {!isEvent && (
              <button className={`${s.trayBtn} ${tray === 'emoji' ? s.trayOn : ''}`} onClick={() => setTray((t) => (t === 'emoji' ? null : 'emoji'))} aria-expanded={tray === 'emoji'}>
                <span className={s.trayIcon}><Smile size={16} /></span> Emoji
              </button>
            )}
            <button className={`${s.trayBtn} ${tray === 'sticker' ? s.trayOn : ''}`} onClick={() => setTray((t) => (t === 'sticker' ? null : 'sticker'))} aria-expanded={tray === 'sticker'}>
              <span className={s.trayIcon}>🎄</span> Sticker
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** A tab with a dot when the latest message in that chat hasn't been seen on this device. */
function useHasNew(eventId: string, thread: ThreadName, active: boolean, myNickname: string) {
  const msgs = useQuery({ queryKey: keys.messages(eventId, thread), queryFn: () => call(api.messages(eventId, thread)), refetchInterval: POLL_MS });
  const last = msgs.data?.messages.at(-1);
  const mineRole = thread === 'event' ? myNickname : thread === 'to-my-receiver' ? 'SANTA' : 'RECEIVER';
  return !active && !!last && last.fromRole !== mineRole && readSeen(eventId, thread) !== last.msgId;
}

function Tab({ eventId, info, active, onPick, myNickname }: { eventId: string; info: (typeof THREADS)[number]; active: boolean; onPick: () => void; myNickname: string }) {
  const isNew = useHasNew(eventId, info.id, active, myNickname);
  return (
    <button role="tab" aria-selected={active} className={`${s.chatTab} ${active ? s.chatTabOn : ''}`} onClick={onPick}>
      <span aria-hidden>{info.emoji}</span> {info.label}
      {isNew && <span className={s.tabDot} aria-label="new message" />}
    </button>
  );
}

/** Screen 10: the chats. Santas send quick chats; receivers send emojis, stickers and reactions. */
export default function ChatPage() {
  const { event, me } = useEventCtx();
  const [thread, setThread] = useState<ThreadName>('to-my-santa');

  return (
    <Page eyebrow="Chats" title="Your chats">
      <div className={s.chatTabs} role="tablist" aria-label="Chats">
        {THREADS.map((t) => (
          <Tab key={t.id} eventId={event.eventId} info={t} active={thread === t.id} onPick={() => setThread(t.id)} myNickname={me.nickname} />
        ))}
      </div>
      <Thread key={thread} eventId={event.eventId} thread={thread} myNickname={me.nickname} />
      <p className={s.privacy}>
        <Lock size={13} /> Santas send quick chats and notes. Receivers send emojis, stickers and reactions. Nobody gives themselves away.
      </p>
    </Page>
  );
}
