import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { api, type ApiErrorBody } from '../../lib/api';
import styles from '../chapters/ChapterPage.module.css';
import lobby from './LobbyPage.module.css';

interface Constants {
  categories: string[];
  interestTags: string[];
  cities: Array<{ name: string; state: string }>;
}

/** Pick `count` items (or up to `max` when count is a range) from a list, shown as chips. */
function Chips({ options, value, onChange, max }: { options: string[]; value: string[]; onChange: (v: string[]) => void; max: number }) {
  const toggle = (item: string) => {
    if (value.includes(item)) onChange(value.filter((v) => v !== item));
    else if (value.length < max) onChange([...value, item]);
  };
  return (
    <div className={lobby.chips}>
      {options.map((o) => (
        <button type="button" key={o} className={value.includes(o) ? lobby.chipOn : lobby.chip} onClick={() => toggle(o)}>
          {o}
        </button>
      ))}
    </div>
  );
}

/** My real details and tastes. Only my Santa's gift picks use them; the organizer never sees the tastes. */
export default function ProfileForm({ eventId, onSaved }: { eventId: string; onSaved: () => void }) {
  const [constants, setConstants] = useState<Constants | null>(null);
  const [form, setForm] = useState({ realName: '', city: '', address: '', pincode: '', phone: '' });
  const [likes, setLikes] = useState<string[]>([]);
  const [dislikes, setDislikes] = useState<string[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void api.constants().then((r) => r.ok && setConstants(r.body as unknown as Constants));
    void api.profile(eventId).then((r) => {
      if (!r.ok) return;
      const p = r.body;
      setForm({ realName: p.realName ?? '', city: p.city ?? '', address: p.address ?? '', pincode: p.pincode ?? '', phone: p.phone ?? '' });
      setLikes(p.likes ?? []);
      setDislikes(p.dislikes ?? []);
      setTags(p.interestTags ?? []);
    });
  }, [eventId]);

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value });

  const save = async () => {
    setBusy(true);
    setMessage('');
    const r = await api.saveProfile(eventId, { ...form, likes, dislikes, interestTags: tags });
    setBusy(false);
    if (r.ok) {
      setMessage('Profile saved.');
      onSaved();
      return;
    }
    const err = (r.body as ApiErrorBody & { error?: { details?: { fields?: Record<string, string> } } }).error;
    const fields = err?.details?.fields;
    setMessage(fields ? Object.values(fields).join(' ') : (err?.message ?? 'Could not save your profile.'));
  };

  return (
    <div className={lobby.section}>
      <h2>Your profile</h2>
      <p className={lobby.hint}>Your Santa only sees your nickname and tastes. Your address is used just for delivery.</p>
      <div className={styles.form}>
        <label>Real name<input value={form.realName} onChange={set('realName')} /></label>
        <label>
          City
          <select value={form.city} onChange={set('city')} className={lobby.select}>
            <option value="">Pick a city</option>
            {constants?.cities.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
            <option value="Other">Other</option>
          </select>
        </label>
        <label>Delivery address<input value={form.address} onChange={set('address')} /></label>
        <label>Pincode<input value={form.pincode} onChange={set('pincode')} inputMode="numeric" maxLength={6} /></label>
        <label>Mobile number<input value={form.phone} onChange={set('phone')} inputMode="tel" /></label>
      </div>
      <h3 className={lobby.sub}>Categories I like (pick 3) · {likes.length}/3</h3>
      {constants && <Chips options={constants.categories.filter((c) => !dislikes.includes(c))} value={likes} onChange={setLikes} max={3} />}
      <h3 className={lobby.sub}>Categories I dislike (pick 3) · {dislikes.length}/3</h3>
      {constants && <Chips options={constants.categories.filter((c) => !likes.includes(c))} value={dislikes} onChange={setDislikes} max={3} />}
      <h3 className={lobby.sub}>My interests (up to 10) · {tags.length}/10</h3>
      {constants && <Chips options={constants.interestTags} value={tags} onChange={setTags} max={10} />}
      <Button type="button" variant="gold" icon={<Save />} disabled={busy} onClick={save}>Save profile</Button>
      {message && <p className={styles.formMessage}>{message}</p>}
    </div>
  );
}
