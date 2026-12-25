'use client';
import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { db } from '@/lib/db';
const site = process.env.NEXT_PUBLIC_SITE_URL || '';

export default function Admin() {
  const [auth, setAuth] = useState(false);
  const [q, setQ] = useState<any[]>([]);
  const [err, setErr] = useState('');
  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((_e, s) => setAuth(!!s));
    return () => data.subscription.unsubscribe();
  }, []);
  const load = useCallback(async () => {
    const { data, error } = await db.rpc('admin_queue');
    if (error) setErr(error.message); else setQ(data);
  }, []);
  useEffect(() => { if (!auth) return; load(); const i = setInterval(load, 4000); return () => clearInterval(i); }, [auth, load]);
  async function act(a: string, id?: string) {
    if ((a === 'skip' || a === 'cancel') && !confirm(`Do you want to ${a} this token?`)) return;
    const { error } = await db.rpc('admin_act', { p_action: a, p_id: id });
    setErr(error?.message || ''); load();
  }
  async function download(type: 'png' | 'svg') {
    if (!site.startsWith('https://') || site.includes('localhost')) return setErr('Set NEXT_PUBLIC_SITE_URL to your live https address, then redeploy.');
    const href = type === 'png' ? await QRCode.toDataURL(site, { width: 2400, margin: 4 })
      : 'data:image/svg+xml,' + encodeURIComponent(await QRCode.toString(site, { type: 'svg', margin: 4 }));
    Object.assign(document.createElement('a'), { href, download: `shop-qr.${type}` }).click();
  }
  if (!auth) return <main><h1>Barber login</h1>
    <form onSubmit={async e => { e.preventDefault(); const f = new FormData(e.currentTarget); const { error } = await db.auth.signInWithPassword({ email: String(f.get('email')), password: String(f.get('password')) }); setErr(error?.message || ''); }}>
      <input name="email" type="email" placeholder="Email" required /><input name="password" type="password" placeholder="Password" required /><button>Log in</button>
    </form><p className="err">{err}</p></main>;

  const cur = q.find(t => t.status === 'called' || t.status === 'serving');
  const waiting = q.filter(t => t.status === 'waiting');
  const count = (s: string) => q.filter(t => t.status === s).length;
  return <main><h1>Today’s queue</h1>
    {err && <p className="err" role="alert">{err}</p>}
    <div className="ticket">{cur ? `${cur.name}, ${cur.service} (${cur.status})` : 'Chair is free'}<div className="big">{cur?.no ?? '–'}</div>Next: {waiting[0] ? `#${waiting[0].no}` : 'none'}</div>
    <button disabled={!!cur || !waiting.length} onClick={() => act('next')}>Next customer</button>
    {cur && <div className="btns">
      {cur.status === 'called' ? <><button onClick={() => act('start', cur.id)}>Start service</button><button className="alt" onClick={() => act('recall', cur.id)}>Recall</button><button className="alt" onClick={() => act('skip', cur.id)}>Skip</button></>
        : <button onClick={() => act('complete', cur.id)}>Complete service</button>}
      <button className="alt" onClick={() => act('cancel', cur.id)}>Cancel</button></div>}
    <p>Waiting {waiting.length}, completed {count('done')}, cancelled {count('cancelled')}. About {waiting.reduce((n, t) => n + t.minutes, 0)} minutes of work waiting.</p>
    {waiting.map(t => <div className="row" key={t.id}>#{t.no} {t.name}, {t.service}, <a href={`tel:${t.phone}`} style={{ color: 'inherit' }}>{t.phone}</a>
      <div className="btns"><button className="alt" onClick={() => act('skip', t.id)}>Skip</button><button className="alt" onClick={() => act('cancel', t.id)}>Cancel</button></div></div>)}
    <h2>Shop QR code</h2><p>{site || 'Website address not set'}</p>
    <div className="btns"><button onClick={() => download('png')}>Download PNG</button><button onClick={() => download('svg')}>Download SVG</button></div>
    <button className="alt" onClick={() => db.auth.signOut()}>Log out</button>
  </main>;
}
