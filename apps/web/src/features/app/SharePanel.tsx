import { useState } from 'react';
import { Check, Copy, MessageCircle, Share2 } from 'lucide-react';
import { Button } from '../../components/app/ui';
import s from './screens.module.css';
import { toast } from '../../components/app/motion';

/** The link people open to join. Built from this site's own address so it works on any host. */
export const inviteLink = (code: string) => `${window.location.origin}${import.meta.env.VITE_ROUTER === 'hash' ? '/#' : ''}/?invite=${code}`;

export function SharePanel({ code, eventName }: { code: string; eventName: string }) {
  const [copied, setCopied] = useState(false);
  const link = inviteLink(code);
  const text = `Join our Secret Santa "${eventName}" 🎅 ${link}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = link;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    toast('Invite link copied');
    window.setTimeout(() => setCopied(false), 2000);
  };

  const share = async () => {
    try {
      await navigator.share({ title: eventName, text, url: link });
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
        <Button variant="ghost" icon={<MessageCircle size={16} />} onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')}>
          WhatsApp
        </Button>
        {typeof navigator !== 'undefined' && 'share' in navigator && (
          <Button variant="ghost" icon={<Share2 size={16} />} onClick={share}>
            Share
          </Button>
        )}
      </div>
    </div>
  );
}
