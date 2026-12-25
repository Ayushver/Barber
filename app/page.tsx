'use client';

import { useCallback, useEffect, useState } from 'react';
import { db, dbConfigured } from '@/lib/db';

export default function Page() {
  const [id, setId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('token');
      setId(new URLSearchParams(window.location.search).get('t') || saved);
    } catch {
      setId(new URLSearchParams(window.location.search).get('t'));
    } finally {
      setReady(true);
    }
  }, []);

  const load = useCallback(async () => {
    if (!ready) return;
    if (!dbConfigured) {
      setErr('Website setup is incomplete: add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in Vercel, then redeploy.');
      return;
    }
    try {
      const { data, error } = await db.rpc('status', { p_id: id });
      if (error) {
        setErr(error.message.includes('status')
          ? 'The queue database function is missing. Run supabase/schema.sql in your Supabase SQL Editor.'
          : error.message);
        return;
      }
      if (!data || !data.shop) {
        setErr('The shop information was not returned. Check that supabase/schema.sql ran successfully and the shop table has a row.');
        return;
      }
      setErr('');
      setD(data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not connect to the queue. Check your internet connection and Supabase settings.');
    }
  }, [id, ready]);

  useEffect(() => {
    if (!ready) return;
    load();
    const timer = window.setInterval(load, 4000);
    return () => window.clearInterval(timer);
  }, [load, ready]);

  function open(next: string | null) {
    try {
      if (next) localStorage.setItem('token', next);
      else localStorage.removeItem('token');
    } catch {}
    window.history.replaceState(null, '', next ? `/?t=${encodeURIComponent(next)}` : '/');
    setId(next);
    setD(null);
    setErr('');
  }

  async function book(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dbConfigured) {
      setErr('Supabase is not configured. Add the required environment variables in Vercel.');
      return;
    }
    setBusy(true);
    setErr('');
    const form = new FormData(e.currentTarget);
    try {
      const { data, error } = await db.rpc('book', {
        p_name: String(form.get('name') || '').trim(),
        p_phone: String(form.get('phone') || '').trim(),
        p_service: Number(form.get('service')),
      });
      if (error) {
        setErr(error.message);
        return;
      }
      if (!data) {
        setErr('A token was not returned. Please try again or contact the barber.');
        return;
      }
      open(String(data));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not book your token. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return <main><p>Loading the queue…</p></main>;
  if (!d) return <main>
    <h1>Barber Queue</h1>
    <p role="status">{err || 'Loading the queue…'}</p>
    {err && <button type="button" onClick={load}>Try again</button>}
  </main>;

  const t = d.token;
  const live = t && ['waiting', 'called', 'serving'].includes(t.status);
  const statusText: Record<string, string> = {
    waiting: 'You are in the queue',
    called: 'It’s your turn. Please come to the chair.',
    serving: 'Your service is in progress',
    done: 'Service complete. Thank you!',
    skipped: 'Your token was skipped. Ask at the counter.',
    cancelled: 'Token cancelled',
    expired: 'This token is from an earlier day',
  };

  return <main>
    <h1>{d.shop.name}</h1>
    <p>{d.shop.address}<br />Open {String(d.shop.opens || '').slice(0, 5)} to {String(d.shop.closes || '').slice(0, 5)}</p>
    <p>Now serving: <b>{d.serving ? `#${d.serving}` : 'no one yet'}</b></p>
    {err && <p className="err" role="alert">{err}</p>}
    {t ? <>
      <div className="ticket" aria-live="polite">
        Your token<div className="big">{t.no}</div><b>{statusText[t.status] || t.status}</b>
        {t.status === 'waiting' && <p>{t.ahead} ahead of you, about {t.wait} minutes</p>}
      </div>
      {live && <p>Save this page’s link to check your place later.</p>}
      {['waiting', 'called'].includes(t.status) && <button className="alt" onClick={async () => {
        if (!confirm('Cancel your token?')) return;
        try {
          const { error } = await db.rpc('cancel', { p_id: id });
          if (error) setErr(error.message);
          else await load();
        } catch (e) {
          setErr(e instanceof Error ? e.message : 'Could not cancel the token.');
        }
      }}>Cancel token</button>}
      {!live && <button onClick={() => open(null)}>Get a new token</button>}
    </> : <form onSubmit={book}>
      <input name="name" placeholder="Your name" autoComplete="name" minLength={2} required />
      <input name="phone" placeholder="Mobile number" inputMode="tel" autoComplete="tel" required />
      <select name="service" required>
        {d.services?.map((s: any) => <option key={s.id} value={s.id}>{s.name} ({s.minutes} min)</option>)}
      </select>
      <button disabled={busy}>{busy ? 'Booking…' : 'Get your token'}</button>
    </form>}
  </main>;
}
