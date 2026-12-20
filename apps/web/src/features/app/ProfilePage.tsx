import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { WISHLIST_MAX } from '@sss/shared';
import { Heart, Lock, MapPin, Save, ThumbsDown, ThumbsUp } from 'lucide-react';
import type { ProfileDto } from '@sss/shared';
import { api, call, ApiError, keys, queryClient, useConstants } from '../../services/api';
import type { ProfileInput } from '../../services/apiClient';
import { Badge, Button, Card, CardTitle, ChipPicker, ErrorState, Field, InlineError, Loading, Page, Select, TextArea, TextInput } from '../../components/app/ui';
import { useEventCtx } from './EventLayout';
import { CategoryTabs, ProductCard } from './ProductCard';
import s from './screens.module.css';
import { toast } from '../../components/app/motion';

const EMPTY: ProfileInput = { realName: '', city: '', state: '', address: '', pincode: '', phone: '', likes: [], dislikes: [], interestTags: [] };

function fromDto(p: ProfileDto): ProfileInput {
  return {
    realName: p.realName ?? '',
    city: p.city ?? '',
    state: p.state ?? '',
    address: p.address ?? '',
    pincode: p.pincode ?? '',
    phone: p.phone ?? '',
    likes: p.likes ?? [],
    dislikes: p.dislikes ?? [],
    interestTags: p.interestTags ?? [],
  };
}

/** Screen 4: my details, tastes and wishlist. Only I (and, for shipping, the elves) ever see the details. */
export default function ProfilePage() {
  const { event } = useEventCtx();
  const id = event.eventId;
  const drawn = event.status !== 'OPEN';
  const constants = useConstants();
  const profile = useQuery({ queryKey: keys.profile(id), queryFn: () => call(api.getProfile(id)) });
  const catalog = useQuery({ queryKey: keys.catalog, queryFn: () => call(api.catalog()), staleTime: Infinity });

  const [form, setForm] = useState<ProfileInput>(EMPTY);
  const [wish, setWish] = useState<string[]>([]);
  const [cat, setCat] = useState('All');
  const [saved, setSaved] = useState(false);
  const [baseline, setBaseline] = useState('');

  useEffect(() => {
    if (profile.data) {
      const f = fromDto(profile.data);
      const w = profile.data.wishlist.slice(0, WISHLIST_MAX);
      setForm(f);
      setWish(w);
      setBaseline(JSON.stringify([f, w]));
    }
  }, [profile.data]);

  const set = <K extends keyof ProfileInput>(k: K, v: ProfileInput[K]) => {
    setSaved(false);
    setForm((f) => ({ ...f, [k]: v }));
  };
  /** A category can't be both loved and avoided: picking it on one list takes it off the other. */
  const setTastes = (likes: string[], dislikes: string[]) => {
    setSaved(false);
    setForm((f) => ({ ...f, likes, dislikes }));
  };

  const save = useMutation({
    mutationFn: async () => {
      const body: Partial<ProfileInput> = drawn
        ? { address: form.address, pincode: form.pincode, phone: form.phone }
        : { ...form, state: form.city === constants.data?.otherCity ? form.state : undefined };
      const p = await call(api.putProfile(id, body));
      await call(api.putWishlist(id, wish));
      return p;
    },
    onSuccess: (p) => {
      queryClient.setQueryData(keys.profile(id), { ...p, wishlist: wish });
      queryClient.invalidateQueries({ queryKey: keys.event(id) });
      setSaved(true);
      setBaseline(JSON.stringify([form, wish]));
      toast(p.profileDone ? 'Profile saved. Your Santa will love it.' : 'Saved');
    },
    onError: (e) => toast(e instanceof Error ? e.message : 'Could not save', 'error'),
  });

  const products = catalog.data?.products ?? [];
  const activeCat = cat === 'All' || !cat ? (constants.data?.categories[0] ?? '') : cat;
  const shown = useMemo(() => products.filter((p) => p.category === activeCat), [products, activeCat]);

  if (profile.isLoading || constants.isLoading) return <Page><Loading rows={6} /></Page>;
  if (profile.error || constants.error) return <Page><ErrorState error={profile.error ?? constants.error} onRetry={() => { profile.refetch(); constants.refetch(); }} /></Page>;

  const c = constants.data!;
  const fields = save.error instanceof ApiError ? save.error.fields : {};
  const isOther = form.city === c.otherCity;
  const alreadySaved = !!profile.data?.profileDone;
  const dirty = JSON.stringify([form, wish]) !== baseline;
  const tastesReady = form.likes.length === 3 && form.dislikes.length === 3;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };

  return (
    <Page eyebrow="My profile" title={profile.data?.profileDone ? 'Your details' : 'Tell your Santa about you'} lead="Your Santa only sees your nickname and your tastes. Your name and address go straight to the delivery elves.">
      <form className={s.stack} onSubmit={submit}>
        <Card>
          <CardTitle icon={<MapPin size={18} />} aside={<Badge tone="muted">Private</Badge>}>Where should gifts go?</CardTitle>
          <Field label="Your real name" error={fields.realName}>
            {(fid) => <TextInput id={fid} autoComplete="name" value={form.realName} onChange={(e) => set('realName', e.target.value)} disabled={drawn} required />}
          </Field>
          <div className={s.grid2}>
            <Field label="City" error={fields.city}>
              {(fid) => (
                <Select id={fid} value={form.city} onChange={(e) => set('city', e.target.value)} disabled={drawn} required>
                  <option value="" disabled>Choose…</option>
                  {c.cities.map((ct) => (
                    <option key={ct.name} value={ct.name}>{ct.name}</option>
                  ))}
                  <option value={c.otherCity}>Other</option>
                </Select>
              )}
            </Field>
            {isOther && (
              <Field label="State" error={fields.state}>
                {(fid) => (
                  <Select id={fid} value={form.state ?? ''} onChange={(e) => set('state', e.target.value)} disabled={drawn} required>
                    <option value="" disabled>Choose…</option>
                    {c.states.map((st) => <option key={st}>{st}</option>)}
                  </Select>
                )}
              </Field>
            )}
          </div>
          <Field label="Address" error={fields.address}>
            {(fid) => <TextArea id={fid} autoComplete="street-address" rows={3} value={form.address} onChange={(e) => set('address', e.target.value)} required />}
          </Field>
          <div className={s.grid2}>
            <Field label="Pincode" error={fields.pincode}>
              {(fid) => <TextInput id={fid} inputMode="numeric" autoComplete="postal-code" maxLength={6} value={form.pincode} onChange={(e) => set('pincode', e.target.value.replace(/\D/g, ''))} required />}
            </Field>
            <Field label="Phone" error={fields.phone} hint="For the courier only.">
              {(fid) => <TextInput id={fid} type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} required />}
            </Field>
          </div>
          {drawn && (
            <p className={s.lockNote}>
              <Lock size={14} /> Names are drawn, so your name, city and tastes are locked. You can still fix your address and phone until your gift ships.
            </p>
          )}
        </Card>

        <Card>
          <CardTitle icon={<ThumbsUp size={18} />} aside={`${form.likes.length}/3`}>Pick 3 things you love</CardTitle>
          {!drawn && <p className={s.muted}>Change them any time before names are drawn. Tap a new one to swap out your oldest pick.</p>}
          <ChipPicker label="Likes" options={c.categories} value={form.likes} onChange={(v) => setTastes(v, form.dislikes.filter((x) => !v.includes(x)))} max={3} readOnly={drawn} swap />
          {fields.likes && <InlineError error={fields.likes} />}
          <CardTitle icon={<ThumbsDown size={18} />} aside={`${form.dislikes.length}/3`}>And 3 to avoid</CardTitle>
          <ChipPicker label="Dislikes" options={c.categories} value={form.dislikes} onChange={(v) => setTastes(form.likes.filter((x) => !v.includes(x)), v)} max={3} readOnly={drawn} swap />
          {fields.dislikes && <InlineError error={fields.dislikes} />}
        </Card>

        <Card>
          <CardTitle icon={<Heart size={18} />} aside={`${wish.length}/${WISHLIST_MAX}`}>Wishlist</CardTitle>
          <p className={s.muted}>Optional. Pick up to 3 things from the gift shop. Your Santa sees them.</p>
          {catalog.isLoading ? (
            <Loading rows={2} />
          ) : catalog.error ? (
            <ErrorState error={catalog.error} onRetry={() => catalog.refetch()} />
          ) : (
            <>
              <CategoryTabs categories={c.categories} value={activeCat} onChange={setCat} all={false} />
              <div className={s.productGridCompact}>
                {shown.map((p) => {
                  const on = wish.includes(p.productId);
                  return (
                    <ProductCard
                      key={p.productId}
                      product={p}
                      selected={on}
                      disabled={!on && wish.length >= WISHLIST_MAX}
                      onSelect={() => {
                        setSaved(false);
                        setWish((w) => (on ? w.filter((x) => x !== p.productId) : [...w, p.productId]));
                      }}
                    />
                  );
                })}
              </div>
            </>
          )}
        </Card>

        <div className={s.saveBar}>
          {!Object.keys(fields).length && <InlineError error={save.error} />}
          <span className={s.saveHint}>
            {saved && !save.isPending ? 'Saved ✓' : alreadySaved && !dirty ? 'Everything is saved' : !drawn && !tastesReady ? 'Pick 3 likes and 3 dislikes' : alreadySaved ? 'You have changes' : ''}
          </span>
          <Button type="submit" variant="gold" size="md" icon={<Save size={16} />} loading={save.isPending} disabled={save.isPending || (!drawn && !tastesReady) || (alreadySaved && !dirty)}>
            {save.isPending ? 'Saving…' : alreadySaved ? 'Update profile' : 'Save profile'}
          </Button>
        </div>
      </form>
    </Page>
  );
}
