'use client';
import { useCallback, useEffect, useState } from 'react';
import { db } from '@/lib/db';

export default function Page() {
  const [id, setId] = useState<string | null>(null);
  const [d, setD] = useState<any>();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem('token'); } catch {}
    setId(new URLSearchParams(location.search).get('t') || saved);
  }, []);
  const load = useCallback(async () => {
    const { data, error } = await db.rpc('status', { p_id: id });
    if (error) return setErr('Could not load the queue. Check your connection.');
    setErr(''); setD(data);
  }, [id]);
  useEffect(() => { load(); const i = setInterval(load, 4000); return () => clearInterval(i); }, [load]);

  function open(next: string | null) {
    try { next ? localStorage.setItem('token', next) : localStorage.removeItem('token'); } catch {}
    history.replaceState(null, '', next ? `/?t=${next}` : '/');
    setId(next);
  }
  async function book(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true);
    const f = new FormData(e.currentTarget);
    const { data, error } = await db.rpc('book', { p_name: f.get('name'), p_phone: f.get('phone'), p_service: Number(f.get('service')) });
    setBusy(false);
    if (error) return setErr(error.message);
    open(data);
  }
  if (!d) return <main><p>{err || 'Loading the queue…'}</p></main>;
  const t = d.token;
  const live = t && ['waiting', 'called', 'serving'].includes(t.status);
  const text: Record<string, string> = { waiting: 'You are in the queue', called: 'It’s your turn. Please come to the chair.', serving: 'Your service is in progress', done: 'Service complete. Thank you!', skipped: 'Your token was skipped. Ask at the counter.', cancelled: 'Token cancelled', expired: 'This token is from an earlier day' };
  return <main>
    <h1>{d.shop.name}</h1>
    <p>{d.shop.address}<br />Open {d.shop.opens.slice(0, 5)} to {d.shop.closes.slice(0, 5)}</p>
    <p>Now serving: <b>{d.serving ? `#${d.serving}` : 'no one yet'}</b></p>
    {err && <p className="err" role="alert">{err}</p>}
    {t ? <>
      <div className="ticket" aria-live="polite">Your token<div className="big">{t.no}</div><b>{text[t.status]}</b>
        {t.status === 'waiting' && <p>{t.ahead} ahead of you, about {t.wait} minutes</p>}</div>
      {live && <p>Save this page’s link to check your place later.</p>}
      {['waiting', 'called'].includes(t.status) && <button className="alt" onClick={async () => { if (confirm('Cancel your token?')) { await db.rpc('cancel', { p_id: id }); load(); } }}>Cancel token</button>}
      {!live && <button onClick={() => open(null)}>Get a new token</button>}
    </> : <form onSubmit={book}>
      <input name="name" placeholder="Your name" autoComplete="name" required />
      <input name="phone" placeholder="Mobile number" inputMode="tel" autoComplete="tel" required />
      <select name="service">{d.services?.map((s: any) => <option key={s.id} value={s.id}>{s.name} ({s.minutes} min)</option>)}</select>
      <button disabled={busy}>Get your token</button>
    </form>}
  </main>;
}
