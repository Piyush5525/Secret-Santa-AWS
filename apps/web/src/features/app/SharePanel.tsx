import { Fragment, useState, type ReactNode } from 'react';
import { Check, CheckCheck, Copy, Globe, MessageCircle, Monitor, Share2 } from 'lucide-react';
import { Button, Modal, TextInput } from '../../components/app/ui';
import s from './screens.module.css';
import { Confetti, toast } from '../../components/app/motion';
import { INVITE_TONES, NOTE_MAX, isMobileDevice, whatsappInviteText, whatsappUrl, type InviteTone } from './whatsappInvite';

/** The link people open to join. Built from this site's own address so it works on any host. */
export const inviteLink = (code: string) => `${window.location.origin}${import.meta.env.VITE_ROUTER === 'hash' ? '/#' : ''}/?invite=${code}`;

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

/** Renders WhatsApp formatting (*bold*, _italic_) and links the way the chat will show them. */
function WhatsAppFormatted({ text }: { text: string }) {
  const render = (line: string): ReactNode[] =>
    line.split(/(\*[^*\n]+\*|_[^_\n]+_|`[^`\n]+`|https?:\/\/\S+)/g).map((part, i) => {
      if (/^`[^`]+`$/.test(part)) return <code key={i} className={s.waCode}>{part.slice(1, -1)}</code>;
      if (/^\*[^*]+\*$/.test(part)) return <strong key={i}>{part.slice(1, -1)}</strong>;
      if (/^_[^_]+_$/.test(part)) return <em key={i}>{part.slice(1, -1)}</em>;
      if (/^https?:\/\//.test(part)) return <span key={i} className={s.waLink}>{part}</span>;
      return <Fragment key={i}>{part}</Fragment>;
    });
  return (
    <>
      {text.split('\n').map((line, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          {render(line)}
        </Fragment>
      ))}
    </>
  );
}

export function SharePanel({ code, eventName, budgetInr, giftDay }: { code: string; eventName: string; budgetInr?: number; giftDay?: string }) {
  const [copied, setCopied] = useState(false);
  const [waOpen, setWaOpen] = useState(false);
  const [msgCopied, setMsgCopied] = useState(false);
  const [tone, setTone] = useState<InviteTone>('festive');
  const [note, setNote] = useState('');
  const [burst, setBurst] = useState(0);
  const link = inviteLink(code);
  const message = whatsappInviteText({ eventName, link, code, budgetInr, giftDay, note }, tone);
  const mobile = isMobileDevice();
  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const copy = async () => {
    await copyText(link);
    setCopied(true);
    toast('Invite link copied');
    window.setTimeout(() => setCopied(false), 2000);
  };

  const copyMessage = async () => {
    await copyText(message);
    setMsgCopied(true);
    setBurst((b) => b + 1);
    toast('Invite message copied: paste it into any chat');
    window.setTimeout(() => setMsgCopied(false), 2000);
  };

  const send = (target: 'auto' | 'app' | 'web') => {
    setBurst((b) => b + 1);
    const url = whatsappUrl(message, target);
    if (!url.startsWith('whatsapp://')) {
      toast('Opening WhatsApp… pick the chat and hit send 🎁');
      window.open(url, '_blank', 'noopener');
      return;
    }
    // Opening the app hands focus to it. If this page still has focus a moment later, the app
    // didn't open (not installed, or the browser's "Open WhatsApp?" prompt was dismissed).
    toast('Opening the WhatsApp app… if your browser asks, choose "Open WhatsApp" 🎁');
    let left = false;
    const onBlur = () => (left = true);
    window.addEventListener('blur', onBlur, { once: true });
    window.setTimeout(() => {
      window.removeEventListener('blur', onBlur);
      if (!left && document.hasFocus()) toast('WhatsApp app didn’t open? Use “WhatsApp Web” or “Copy message” instead.', 'info');
    }, 2500);
    window.location.href = url;
  };

  const share = async () => {
    try {
      await navigator.share({ title: eventName, text: message });
    } catch {
      /* closed */
    }
  };

  return (
    <div className={s.share}>
      <div className={s.code}>
        <span>Invite code</span>
        <strong>{code}</strong>
      </div>
      <p className={s.link}>{link}</p>
      <div className={s.shareBtns}>
        <Button variant="gold" icon={copied ? <Check size={16} /> : <Copy size={16} />} onClick={copy}>
          {copied ? 'Copied' : 'Copy link'}
        </Button>
        <button type="button" className={s.waBtn} onClick={() => setWaOpen(true)}>
          <MessageCircle size={16} /> Send on WhatsApp
        </button>
        {typeof navigator !== 'undefined' && 'share' in navigator && (
          <Button variant="ghost" icon={<Share2 size={16} />} onClick={share}>
            Share
          </Button>
        )}
      </div>

      <Modal open={waOpen} onClose={() => setWaOpen(false)} title="Invite on WhatsApp">
        <p className={s.waLead}>Pick a mood, add a line of your own, and see exactly how it lands in the chat.</p>

        <div className={s.waTones} role="radiogroup" aria-label="Message mood">
          {INVITE_TONES.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={tone === t.id}
              className={`${s.waTone} ${tone === t.id ? s.waToneOn : ''}`}
              onClick={() => setTone(t.id)}
              title={t.blurb}
            >
              <span aria-hidden>{t.emoji}</span> {t.label}
            </button>
          ))}
        </div>

        <label className={s.waNote}>
          <span>Personal note <em>(optional)</em></span>
          <TextInput value={note} maxLength={NOTE_MAX} placeholder="Hey fam! This year we're doing it properly 👀" onChange={(e) => setNote(e.target.value)} />
        </label>

        <div className={s.waPhone}>
          <div className={s.waHeader}>
            <span className={s.waAvatar} aria-hidden>🎅</span>
            <div>
              <strong>Your friends</strong>
              <span>tap to pick a chat</span>
            </div>
          </div>
          <div className={s.waChat}>
            <div className={s.waBubble} key={tone}>
              <div className={s.waCard} aria-hidden>
                <span className={s.waCardIcon}>🎁</span>
                <div>
                  <strong>{eventName}</strong>
                  <span>Secret Santa, Sorted · join with code {code}</span>
                </div>
              </div>
              <div className={s.waText}>
                <WhatsAppFormatted text={message} />
              </div>
              <span className={s.waMeta}>
                {time} <CheckCheck size={14} />
              </span>
            </div>
          </div>
        </div>

        <div className={s.waActions}>
          <button type="button" className={s.waBtn} onClick={() => send('auto')}>
            {mobile ? <MessageCircle size={16} /> : <Monitor size={16} />} {mobile ? 'Open WhatsApp' : 'Open WhatsApp app'}
          </button>
          {!mobile && (
            <Button variant="ghost" icon={<Globe size={16} />} onClick={() => send('web')}>
              WhatsApp Web
            </Button>
          )}
          <Button variant="ghost" icon={msgCopied ? <Check size={16} /> : <Copy size={16} />} onClick={copyMessage}>
            {msgCopied ? 'Copied' : 'Copy message'}
          </Button>
        </div>
        <p className={s.waFine}>WhatsApp opens with the message ready. Just choose who to send it to.</p>
      </Modal>
      <Confetti fire={burst} origin={[0.5, 0.8]} count={70} />
    </div>
  );
}
