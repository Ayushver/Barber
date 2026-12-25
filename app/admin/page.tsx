'use client';

import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { db, dbConfigured } from '@/lib/db';

const site = (process.env.NEXT_PUBLIC_SITE_URL || 'https://barber-peach-five.vercel.app').trim().replace(/\/+$/, '');

export default function Admin() {
  const [auth, setAuth] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const [q, setQ] = useState<any[]>([]);
  const [err, setErr] = useState('');
  const [qrImage, setQrImage] = useState('');

  useEffect(() => {
    if (!dbConfigured) {
      setErr('Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in Vercel, then redeploy.');
      setSessionReady(true);
      return;
    }
    let alive = true;
    db.auth.getSession()
      .then(({ data, error }) => {
        if (!alive) return;
        if (error) setErr(error.message);
        setAuth(!!data.session);
        setSessionReady(true);
      })
      .catch((e) => {
        if (!alive) return;
        setErr(e instanceof Error ? e.message : 'Could not check the login session.');
        setSessionReady(true);
      });
    const { data } = db.auth.onAuthStateChange((_event, session) => {
      if (alive) setAuth(!!session);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const load = useCallback(async () => {
    if (!dbConfigured || !auth) return;
    try {
      const { data, error } = await db.rpc('admin_queue');
      if (error) setErr(error.message);
      else {
        setErr('');
        setQ(data || []);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not load the admin queue.');
    }
  }, [auth]);

  useEffect(() => {
    if (!auth) return;
    load();
    const timer = window.setInterval(load, 4000);
    return () => window.clearInterval(timer);
  }, [auth, load]);

  async function act(action: string, id?: string) {
    if ((action === 'skip' || action === 'cancel') && !confirm(`Do you want to ${action} this token?`)) return;
    try {
      const { error } = await db.rpc('admin_act', { p_action: action, p_id: id });
      if (error) setErr(error.message);
      else setErr('');
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'The queue action failed.');
    }
  }

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(site, { width: 700, margin: 3, errorCorrectionLevel: 'H' })
      .then((url) => { if (alive) setQrImage(url); })
      .catch((e) => { if (alive) setErr(e instanceof Error ? e.message : 'Could not create the QR preview.'); });
    return () => { alive = false; };
  }, []);

  async function download(type: 'png' | 'svg') {
    try {
      const href = type === 'png'
        ? await QRCode.toDataURL(site, { width: 2400, margin: 4, errorCorrectionLevel: 'H' })
        : 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(await QRCode.toString(site, { type: 'svg', margin: 4, errorCorrectionLevel: 'H' }));
      const link = document.createElement('a');
      link.href = href;
      link.download = `shop-qr.${type}`;
      link.click();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not generate the QR code.');
    }
  }

  if (!sessionReady) return <main><p>Checking admin session…</p></main>;
  if (!auth) return <main><h1>Barber login</h1>
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (!dbConfigured) return;
      const form = new FormData(e.currentTarget);
      try {
        const { error } = await db.auth.signInWithPassword({
          email: String(form.get('email')),
          password: String(form.get('password')),
        });
        setErr(error?.message || '');
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'Login failed. Please try again.');
      }
    }}>
      <input name="email" type="email" placeholder="Email" autoComplete="username" required />
      <input name="password" type="password" placeholder="Password" autoComplete="current-password" required />
      <button>Log in</button>
    </form>
    {err && <p className="err" role="alert">{err}</p>}
  </main>;

  const cur = q.find(t => t.status === 'called' || t.status === 'serving');
  const waiting = q.filter(t => t.status === 'waiting');
  const count = (status: string) => q.filter(t => t.status === status).length;

  return <main><h1>Today’s queue</h1>
    {err && <p className="err" role="alert">{err}</p>}
    <div className="ticket">{cur ? `${cur.name}, ${cur.service} (${cur.status})` : 'Chair is free'}
      <div className="big">{cur?.no ?? '–'}</div>
      Next: {waiting[0] ? `#${waiting[0].no}` : 'none'}
    </div>
    <button disabled={!!cur || !waiting.length} onClick={() => act('next')}>Next customer</button>
    {cur && <div className="btns">
      {cur.status === 'called' ? <>
        <button onClick={() => act('start', cur.id)}>Start service</button>
        <button className="alt" onClick={() => act('recall', cur.id)}>Recall</button>
        <button className="alt" onClick={() => act('skip', cur.id)}>Skip</button>
      </> : <button onClick={() => act('complete', cur.id)}>Complete service</button>}
      <button className="alt" onClick={() => act('cancel', cur.id)}>Cancel</button>
    </div>}
    <p>Waiting {waiting.length}, completed {count('done')}, cancelled {count('cancelled')}. About {waiting.reduce((n, t) => n + t.minutes, 0)} minutes of work waiting.</p>
    {waiting.map(t => <div className="row" key={t.id}>#{t.no} {t.name}, {t.service}, <a href={`tel:${t.phone}`} style={{ color: 'inherit' }}>{t.phone}</a>
      <div className="btns">
        <button className="alt" onClick={() => act('skip', t.id)}>Skip</button>
        <button className="alt" onClick={() => act('cancel', t.id)}>Cancel</button>
      </div>
    </div>)}
    <h2>Shop QR code</h2><p>Scan to open: <a href={site} target="_blank" rel="noreferrer">{site}</a></p>
    {qrImage ? <img src={qrImage} alt="QR code to open the Barber Queue website" width={280} height={280} style={{ display: 'block', width: 'min(280px, 100%)', height: 'auto', background: '#fff', padding: 12, borderRadius: 8, margin: '12px 0' }} /> : <p>Generating QR code…</p>}
    <div className="btns">
      <button onClick={() => download('png')}>Download PNG</button>
      <button onClick={() => download('svg')}>Download SVG</button>
    </div>
    <button className="alt" onClick={() => db.auth.signOut()}>Log out</button>
  </main>;
}
