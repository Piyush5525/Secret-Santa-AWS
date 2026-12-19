import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeftRight, ArrowRight, ExternalLink, Ban, CheckCircle2, Dices, Gift, Link2Off, ShieldCheck, Trash2, Users, Wand2 } from 'lucide-react';
import type { DrawCheckDto } from '@sss/shared';
import { api, call, ApiError, keys, POLL_MS, productPhoto, queryClient } from '../../services/api';
import { useSession } from '../../stores/session';
import { Badge, Button, Card, CardTitle, Empty, ErrorState, InlineError, Loading, Modal, Page, Select } from '../../components/app/ui';
import { formatDay, inr } from '../../utils/dates';
import { OrderTracker, ReviewView } from './OrderExtras';
import { useEventCtx } from './EventLayout';
import { SharePanel } from './SharePanel';
import s from './screens.module.css';
import { Confetti, CountUp, toast } from '../../components/app/motion';

type Failed = Extract<DrawCheckDto, { ok: false }>;

function Stats({ eventId, drawn }: { eventId: string; drawn: boolean }) {
  const stats = useQuery({ queryKey: keys.stats(eventId), queryFn: () => call(api.organizerStats(eventId)), refetchInterval: POLL_MS });
  if (stats.isLoading) return <Loading rows={2} />;
  if (stats.error) return <ErrorState error={stats.error} onRetry={() => stats.refetch()} />;
  const st = stats.data!;
  const items = drawn
    ? [
        ['Not ordered', st.notOrdered],
        ['Ordered', st.placed],
        ['Shipped', st.shipped],
        ['Delivered', st.delivered],
      ]
    : [
        ['Joined', st.joined],
        ['Profiles done', st.profilesDone],
      ];
  return (
    <div className={s.stats}>
      {items.map(([label, n]) => (
        <div key={label} className={s.stat}>
          <strong>
            <CountUp value={Number(n)} />
          </strong>
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}

/** The organizer's full picture after the draw: who gives to whom, the gift, its price and where it is. */
function Matches({ eventId }: { eventId: string }) {
  const q = useQuery({ queryKey: keys.orgMatches(eventId), queryFn: () => call(api.organizerMatches(eventId)), refetchInterval: POLL_MS });
  if (q.isLoading) return <Loading rows={3} />;
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data!;
  const total = d.matches.reduce((n, m) => n + (m.order?.product.priceInr ?? 0), 0);
  return (
    <div className={s.matchRows}>
      <p className={s.muted}>
        {d.matches.filter((m) => m.order).length} of {d.matches.length} gifts chosen · {inr(total)} in total · gift day {formatDay(d.giftDay)}
      </p>
      {d.matches.map((m) => (
        <div key={m.giverName + m.receiverName} className={s.matchRow}>
          <div className={s.matchPair}>
            <strong>{m.giverName}</strong> <ArrowRight size={14} aria-hidden /> <strong>{m.receiverName}</strong>
          </div>
          {m.order ? (
            <>
              <div className={s.matchGift}>
                <img src={productPhoto(m.order.product)} alt="" loading="lazy" />
                <div>
                  <strong>{m.order.product.title}</strong>
                  <span>{m.order.product.category} · {inr(m.order.product.priceInr)}</span>
                  {m.order.deliveredOn && <span>Delivered {formatDay(m.order.deliveredOn)}</span>}
                </div>
              </div>
              <OrderTracker steps={m.order.tracker} />
              {m.order.amazonUrl && (
                <a className={s.amazonLink} href={m.order.amazonUrl} target="_blank" rel="noopener noreferrer nofollow">
                  <ExternalLink size={14} /> Amazon link
                </a>
              )}
              {m.order.reaction && <span className={s.muted}>{m.order.reaction.emoji} {m.order.reaction.label}</span>}
              {m.order.review && <ReviewView review={m.order.review} />}
            </>
          ) : (
            <span className={s.muted}>Hasn’t picked a gift yet</span>
          )}
        </div>
      ))}
    </div>
  );
}

/** Screen 6: why the draw can't work, in plain words, with one-tap fixes. */
function DrawExplainer({ result, onFix, fixing }: { result: Failed; onFix: (ruleId: string) => void; fixing: string | null }) {
  const { blockingGroup: g } = result;
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <Card className={s.explainer}>
        <CardTitle icon={<AlertTriangle size={18} />}>The rules make a draw impossible</CardTitle>
        <p>{result.message}</p>
        <div className={s.blocking}>
          <div>
            <span className={s.blockLabel}>Stuck</span>
            <div className={s.nameChips}>{g.stuckMembers.map((n) => <span key={n}>{n}</span>)}</div>
          </div>
          <ArrowLeftRight size={18} className={s.blockArrow} />
          <div>
            <span className={s.blockLabel}>Can only give to</span>
            <div className={s.nameChips}>{g.canOnlyGiveTo.length ? g.canOnlyGiveTo.map((n) => <span key={n}>{n}</span>) : <span>no one</span>}</div>
          </div>
        </div>
        {result.fixes.length > 0 && (
          <>
            <span className={s.blockLabel}>Remove one rule to fix it</span>
            <ul className={s.fixes}>
              {result.fixes.map((f) => (
                <li key={f.ruleId}>
                  <button className={s.fixBtn} onClick={() => onFix(f.ruleId)} disabled={!!fixing}>
                    <Wand2 size={16} />
                    <span>
                      {f.description}
                      <small>{f.makesFeasible ? <Badge tone="ok">Fixes the draw</Badge> : `Helps ${f.touches} stuck ${f.touches === 1 ? 'person' : 'people'}`}</small>
                    </span>
                    {fixing === f.ruleId && <span className={s.spinner} aria-label="Removing" />}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </motion.div>
  );
}

/** Screen 5: the organiser's dashboard. Real names and counts only: never nicknames, addresses or who drew whom. */
export default function OrganizerPage() {
  const { event, isOrganizer } = useEventCtx();
  const id = event.eventId;
  const open = event.status === 'OPEN';
  const code = useSession((st) => st.inviteCodes[id]);
  const members = useQuery({ queryKey: keys.members(id), queryFn: () => call(api.organizerMembers(id)), refetchInterval: POLL_MS, enabled: isOrganizer });
  const rules = useQuery({ queryKey: keys.rules(id), queryFn: () => call(api.listRules(id)), enabled: isOrganizer });

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [twoWay, setTwoWay] = useState(true);
  const [check, setCheck] = useState<DrawCheckDto | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [fixing, setFixing] = useState<string | null>(null);
  const [burst, setBurst] = useState(0);

  const refreshRules = () => queryClient.invalidateQueries({ queryKey: keys.rules(id) });

  const addRule = useMutation({
    mutationFn: () => call(api.addRule(id, { fromMemberId: from, toMemberId: to, twoWay })),
    onSuccess: () => {
      setFrom('');
      setTo('');
      setCheck(null);
      refreshRules();
      toast('Rule added');
    },
  });
  const delRule = useMutation({
    mutationFn: (ruleId: string) => call(api.deleteRule(id, ruleId)),
    onSuccess: () => {
      setCheck(null);
      refreshRules();
      toast('Rule removed', 'info');
    },
  });
  const runCheck = useMutation({
    mutationFn: () => call(api.drawCheck(id)),
    onSuccess: (r) => {
      setCheck(r);
      if (r.ok) setConfirm(true);
    },
  });
  const draw = useMutation({
    mutationFn: () => call(api.draw(id)),
    onSuccess: () => {
      setConfirm(false);
      setBurst((b) => b + 1);
      toast('Names drawn! Everyone has been told.');
      queryClient.invalidateQueries({ queryKey: ['event', id] });
      queryClient.invalidateQueries({ queryKey: keys.myEvents });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'DRAW_IMPOSSIBLE') {
        setConfirm(false);
        setCheck({ ok: false, ...(err.details as Omit<Failed, 'ok'>) });
      }
    },
  });

  const fix = async (ruleId: string) => {
    setFixing(ruleId);
    try {
      await call(api.deleteRule(id, ruleId));
      await refreshRules();
      toast('Rule removed. Checking again…', 'info');
      const r = await call(api.drawCheck(id));
      setCheck(r);
      if (r.ok) setConfirm(true);
    } catch (e) {
      runCheck.reset();
      setCheck(null);
      alert(e instanceof Error ? e.message : 'Could not remove that rule.');
    } finally {
      setFixing(null);
    }
  };

  if (!isOrganizer) return <Navigate to=".." replace />;

  const list = members.data?.members ?? [];
  const active = list.filter((m) => m.status === 'ACTIVE');
  const named = active.filter((m) => m.realName);
  const notReady = active.filter((m) => !m.profileDone).length;
  const addErr = addRule.error;
  const checkErr = runCheck.error ?? (draw.error instanceof ApiError && draw.error.code === 'DRAW_IMPOSSIBLE' ? null : draw.error);

  const submitRule = (e: FormEvent) => {
    e.preventDefault();
    if (from && to && from !== to) addRule.mutate();
  };

  return (
    <>
    <Confetti fire={burst} origin={[0.5, 0.4]} count={90} />
    <Page eyebrow="Organiser" title={open ? 'Run the draw' : 'How it’s going'} lead={open ? 'Add any “don’t pair these two” rules, then draw. You’ll never see who got whom.' : `Names were drawn. Gifts should be ordered by ${event.orderBy ? formatDay(event.orderBy) : 'the order-by day'}.`}>
      <Card>
        <CardTitle icon={<Users size={18} />}>{open ? 'Who’s in' : 'Progress'}</CardTitle>
        <Stats eventId={id} drawn={!open} />
        {!open && <p className={s.fine}>Only counts are shown, so the surprise stays a surprise, even for you.</p>}
      </Card>

      {open && (
        <Card>
          <CardTitle icon={<Users size={18} />} aside={`${active.length} people`}>Members</CardTitle>
          {members.isLoading ? (
            <Loading />
          ) : members.error ? (
            <ErrorState error={members.error} onRetry={() => members.refetch()} />
          ) : list.length <= 1 ? (
            <Empty title="Only you so far">
              {code ? 'Share the invite link below.' : 'Share the invite link you got when you created the event.'}
            </Empty>
          ) : (
            <ul className={s.members}>
              {list.map((m) => (
                <li key={m.memberId} className={m.status === 'LEFT' ? s.left : undefined}>
                  <span className={s.avatar}>{(m.realName ?? '?').slice(0, 1)}</span>
                  <span className={s.memberName}>{m.realName ?? 'New member'}</span>
                  {m.status === 'LEFT' ? <Badge tone="muted">Left</Badge> : m.profileDone ? <Badge tone="ok">Ready</Badge> : <Badge tone="warn">Profile pending</Badge>}
                </li>
              ))}
            </ul>
          )}
          {code && <SharePanel code={code} eventName={event.name} budgetInr={event.budgetInr} giftDay={event.giftDay} />}
        </Card>
      )}

      {open && (
        <Card>
          <CardTitle icon={<Ban size={18} />}>Pairing rules</CardTitle>
          <p className={s.muted}>For couples or flatmates who shouldn’t draw each other. Only people with a finished profile can be picked.</p>
          {rules.isLoading ? (
            <Loading rows={2} />
          ) : rules.error ? (
            <ErrorState error={rules.error} onRetry={() => rules.refetch()} />
          ) : (
            <ul className={s.rules}>
              <AnimatePresence initial={false}>
                {(rules.data?.rules ?? []).map((r) => (
                  <motion.li key={r.ruleId} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
                    <span>
                      <span className={s.ruleNames}><strong>{r.fromName}</strong> {r.twoWay ? '⇄' : '→'} <strong>{r.toName}</strong></span>
                      <small>{r.twoWay ? 'won’t draw each other' : `won’t gift ${r.toName}`}</small>
                    </span>
                    <button className={s.iconBtn} aria-label={`Remove rule ${r.fromName} and ${r.toName}`} onClick={() => delRule.mutate(r.ruleId)} disabled={delRule.isPending}>
                      <Trash2 size={16} />
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
              {!rules.data?.rules.length && <li className={s.muted}>No rules. Anyone can draw anyone.</li>}
            </ul>
          )}
          {named.length >= 2 && (
            <form className={s.ruleForm} onSubmit={submitRule}>
              <Select aria-label="Person" value={from} onChange={(e) => setFrom(e.target.value)}>
                <option value="">Person…</option>
                {named.map((m) => <option key={m.memberId} value={m.memberId}>{m.realName}</option>)}
              </Select>
              <span className={s.ruleMid}>shouldn’t gift</span>
              <Select aria-label="Other person" value={to} onChange={(e) => setTo(e.target.value)}>
                <option value="">Person…</option>
                {named.filter((m) => m.memberId !== from).map((m) => <option key={m.memberId} value={m.memberId}>{m.realName}</option>)}
              </Select>
              <label className={s.toggle}>
                <input type="checkbox" checked={twoWay} onChange={(e) => setTwoWay(e.target.checked)} /> Both ways
              </label>
              <Button type="submit" variant="ghost" disabled={!from || !to || addRule.isPending}>Add rule</Button>
            </form>
          )}
          <InlineError error={addErr ?? delRule.error} />
        </Card>
      )}

      {open && check && !check.ok && <DrawExplainer result={check} onFix={fix} fixing={fixing} />}

      {open && (
        <Card tone="gold">
          <CardTitle icon={<Dices size={18} />}>Draw names</CardTitle>
          <p className={s.muted}>
            {active.length < 3
              ? 'You need at least 3 people.'
              : notReady > 0
                ? `${notReady} ${notReady === 1 ? 'person hasn’t' : 'people haven’t'} finished their profile yet.`
                : 'Everyone’s ready. We’ll check the rules first, then draw.'}
          </p>
          <InlineError error={checkErr} />
          <Button variant="gold" size="lg" icon={<ShieldCheck size={18} />} onClick={() => runCheck.mutate()} loading={runCheck.isPending} disabled={runCheck.isPending || !!fixing}>
            {runCheck.isPending ? 'Checking…' : 'Check and draw'}
          </Button>
        </Card>
      )}

      {!open && (
        <Card>
          <CardTitle icon={<Gift size={18} />}>All matches</CardTitle>
          <Matches eventId={id} />
        </Card>
      )}

      {!open && draw.data && (
        <Card tone="gold">
          <CardTitle icon={<CheckCircle2 size={18} />}>Names drawn for {draw.data.memberCount} people</CardTitle>
          <p className={s.muted}>Everyone has been told who to gift. {draw.data.tight ? 'Your rules left only a few possible pairings, so this was a tight draw.' : ''}</p>
        </Card>
      )}

      {!open && (
        <p className={s.lockNote}>
          <Link2Off size={14} /> Rules are locked after the draw. If someone leaves, the circle repairs itself.
        </p>
      )}

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Ready to draw?"
        actions={
          <>
            <Button variant="ghost" onClick={() => setConfirm(false)}>Not yet</Button>
            <Button variant="gold" icon={<Dices size={16} />} onClick={() => draw.mutate()} loading={draw.isPending} disabled={draw.isPending}>
              {draw.isPending ? 'Drawing…' : 'Draw names'}
            </Button>
          </>
        }
      >
        <p>The rules work. Once names are drawn nobody can join, and profiles and rules are locked.</p>
        <InlineError error={draw.error instanceof ApiError && draw.error.code === 'DRAW_IMPOSSIBLE' ? null : draw.error} />
      </Modal>
    </Page>
    </>
  );
}
