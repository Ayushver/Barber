'use client';

import { useCallback, useEffect, useState } from 'react';
import { addToken, cancelToken, DEMO_SERVICES, readQueue, type DemoToken } from '@/lib/demo';

export default function Page() {
  const [id, setId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [queue, setQueue] = useState<DemoToken[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(() => {
    setQueue(readQueue());
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('barber-demo-token');
      setId(new URLSearchParams(window.location.search).get('t') || saved);
    } catch {
      setId(new URLSearchParams(window.location.search).get('t'));
    }
    setQueue(readQueue());
    setReady(true);
    const timer = window.setInterval(load, 1500);
    const onStorage = () => load();
    window.addEventListener('storage', onStorage);
    return () => { window.clearInterval(timer); window.removeEventListener('storage', onStorage); };
  }, [load]);

  function open(next: string | null) {
    try {
      if (next) localStorage.setItem('barber-demo-token', next);
      else localStorage.removeItem('barber-demo-token');
    } catch {}
    window.history.replaceState(null, '', next ? `/?t=${encodeURIComponent(next)}` : '/');
    setId(next);
    setErr('');
    load();
  }

  async function book(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const form = new FormData(e.currentTarget);
    try {
      const name = String(form.get('name') || '').trim();
      const phone = String(form.get('phone') || '').trim();
      if (name.length < 2 || phone.length < 7) throw new Error('Please enter a valid name and mobile number.');
      const token = addToken(name, phone, String(form.get('service') || 'haircut'));
      open(token.id);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Could not create a practice token.');
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return <main><p>Loading the practice queue…</p></main>;

  const token = queue.find(t => t.id === id);
  const current = queue.find(t => t.status === 'called' || t.status === 'serving');
  const waiting = queue.filter(t => t.status === 'waiting');
  const aheadTokens = token ? waiting.filter(t => t.no < token.no) : [];
  const live = token && ['waiting', 'called', 'serving'].includes(token.status);
  const statusText: Record<string, string> = {
    waiting: 'You are in the queue', called: 'It’s your turn. Please come to the chair.',
    serving: 'Your service is in progress', done: 'Service complete. Thank you!',
    skipped: 'Your token was skipped. Ask at the counter.', cancelled: 'Token cancelled',
  };

  return <main>
    <p style={{ display: 'inline-block', padding: '5px 10px', borderRadius: 20, background: '#fff3cd', color: '#765500', fontSize: 12, fontWeight: 700 }}>PRACTICE MODE · Browser storage only</p>
    <h1>Barber Queue</h1>
    <p>Demo Barber Shop<br />Practice booking and queue management</p>
    <p>Now serving: <b>{current ? `#${current.no}` : 'No one yet'}</b></p>
    {err && <p className="err" role="alert">{err}</p>}
    {token ? <>
      <div className="ticket" aria-live="polite">
        Your token<div className="big">#{token.no}</div><b>{statusText[token.status] || token.status}</b>
        {token.status === 'waiting' && <p>{aheadTokens.length} ahead of you, about {aheadTokens.reduce((sum, t) => sum + t.minutes, 0)} minutes</p>}
      </div>
      {live && <p>Keep this link to check your practice token.</p>}
      {['waiting', 'called'].includes(token.status) && <button className="alt" onClick={() => {
        if (!confirm('Cancel this practice token?')) return;
        cancelToken(token.id); load();
      }}>Cancel token</button>}
      {!live && <button onClick={() => open(null)}>Get a new token</button>}
    </> : <form onSubmit={book}>
      <input name="name" placeholder="Your name" autoComplete="name" minLength={2} required />
      <input name="phone" placeholder="Mobile number" inputMode="tel" autoComplete="tel" required />
      <select name="service" required>
        {DEMO_SERVICES.map(service => <option key={service.id} value={service.id}>{service.name} ({service.minutes} min)</option>)}
      </select>
      <button disabled={busy}>{busy ? 'Creating…' : 'Get your token'}</button>
    </form>}
    <p style={{ marginTop: 24, fontSize: 12, opacity: .7 }}>Practice data is saved only in this browser. It is not a live customer booking system.</p>
  </main>;
}
