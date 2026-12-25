'use client';

import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { readQueue, updateToken, DEMO_SERVICES, readServiceTimes, saveServiceTime, type DemoToken } from '@/lib/demo';

const site = (process.env.NEXT_PUBLIC_SITE_URL || 'https://barber-peach-five.vercel.app').trim().replace(/\/+$/, '');
const DEMO_PIN = '1234';

export default function Admin() {
  const [auth, setAuth] = useState(false);
  const [pin, setPin] = useState('');
  const [q, setQ] = useState<DemoToken[]>([]);
  const [err, setErr] = useState('');
  const [qrImage, setQrImage] = useState('');
  const [times, setTimes] = useState<Record<string, number>>({});

  const load = useCallback(() => setQ(readQueue()), []);
  useEffect(() => {
    try { setAuth(sessionStorage.getItem('barber-demo-admin') === 'yes'); } catch {}
    load();
    setTimes(readServiceTimes());
    const timer = window.setInterval(load, 1500);
    const onStorage = () => { load(); setTimes(readServiceTimes()); };
    window.addEventListener('storage', onStorage);
    return () => { window.clearInterval(timer); window.removeEventListener('storage', onStorage); };
  }, [load]);

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(site, { width: 700, margin: 3, errorCorrectionLevel: 'H' })
      .then(url => { if (alive) setQrImage(url); })
      .catch(() => { if (alive) setErr('Could not create the QR preview.'); });
    return () => { alive = false; };
  }, []);

  function login(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pin !== DEMO_PIN) { setErr('Incorrect practice PIN. Try 1234.'); return; }
    sessionStorage.setItem('barber-demo-admin', 'yes');
    setAuth(true);
    setErr('');
  }
  async function download(type: 'png' | 'svg') {
    try {
      const href = type === 'png'
        ? await QRCode.toDataURL(site, { width: 2400, margin: 4, errorCorrectionLevel: 'H' })
        : 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(await QRCode.toString(site, { type: 'svg', margin: 4, errorCorrectionLevel: 'H' }));
      const link = document.createElement('a'); link.href = href; link.download = `barber-practice-qr.${type}`; link.click();
    } catch { setErr('Could not download the QR code.'); }
  }
  function act(action: string, id = '') {
    if (['skip', 'cancel'].includes(action) && !confirm(`Do you want to ${action} this practice token?`)) return;
    updateToken(id, action); load(); setErr('');
  }
  function changeTime(id: string, value: string) {
    const minutes = Number(value);
    setTimes(current => ({ ...current, [id]: minutes }));
    if (Number.isInteger(minutes) && minutes >= 1 && minutes <= 240) saveServiceTime(id, minutes);
  }
  const cur = q.find(t => t.status === 'called' || t.status === 'serving');
  const waiting = q.filter(t => t.status === 'waiting');
  const count = (status: string) => q.filter(t => t.status === status).length;

  return <main>
    <p style={{ display: 'inline-block', padding: '5px 10px', borderRadius: 20, background: '#fff3cd', color: '#765500', fontSize: 12, fontWeight: 700 }}>PRACTICE MODE · NOT FOR REAL CUSTOMERS</p>
    <h1>Barber Admin</h1>
    {!auth ? <>
      <p>Enter the practice PIN to manage the demo queue.</p>
      <form onSubmit={login}><input value={pin} onChange={e => setPin(e.target.value)} type="password" inputMode="numeric" placeholder="Practice PIN" required /><button>Open admin panel</button></form>
      <p style={{ fontSize: 13 }}>Practice PIN: <b>1234</b></p>
    </> : <>
      <h2>Today’s practice queue</h2>
      <div className="ticket">{cur ? `${cur.name}, ${cur.service} (${cur.status})` : 'Chair is free'}<div className="big">{cur?.no ? `#${cur.no}` : '–'}</div>Next: {waiting[0] ? `#${waiting[0].no}` : 'none'}</div>
      <button disabled={!!cur || !waiting.length} onClick={() => act('next')}>Next customer</button>
      {cur && <div className="btns">{cur.status === 'called' ? <><button onClick={() => act('start', cur.id)}>Start service</button><button className="alt" onClick={() => act('recall', cur.id)}>Recall</button><button className="alt" onClick={() => act('skip', cur.id)}>Skip</button></> : <button onClick={() => act('complete', cur.id)}>Complete service</button>}<button className="alt" onClick={() => act('cancel', cur.id)}>Cancel</button></div>}
      <p>Waiting {waiting.length}, completed {count('done')}, cancelled {count('cancelled')}. About {waiting.reduce((n, t) => n + t.minutes, 0)} minutes waiting.</p>
      {waiting.map(t => <div className="row" key={t.id}>#{t.no} {t.name}, {t.service}, <a href={`tel:${t.phone}`} style={{ color: 'inherit' }}>{t.phone}</a><div className="btns"><button className="alt" onClick={() => act('skip', t.id)}>Skip</button><button className="alt" onClick={() => act('cancel', t.id)}>Cancel</button></div></div>)}
      <section style={{ marginTop: 24, padding: 16, border: '1px solid #b9954b', borderRadius: 10 }}>
        <h2>Service time settings</h2>
        <p>हर सर्विस में लगने वाला समय मिनट में सेट करें। ग्राहक का अनुमानित समय इसी के आधार पर निकलेगा।</p>
        {DEMO_SERVICES.map(service => <label key={service.id} style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '12px 0' }}>{service.name}<input aria-label={`${service.name} minutes`} type="number" min="1" max="240" value={times[service.id] ?? service.minutes} onChange={e => changeTime(service.id, e.target.value)} style={{ width: 90 }} /><span>मिनट</span></label>)}
        <small>ये सेटिंग इसी ब्राउज़र में सेव होती हैं (डेमो मोड)।</small>
      </section>
      <div className="btns">
        <button className="alt" onClick={() => { if (confirm('Clear all practice bookings from this browser?')) { localStorage.removeItem('barber-demo-queue-v1'); load(); } }}>Clear practice data</button>
        <button className="alt" onClick={() => { sessionStorage.removeItem('barber-demo-admin'); setAuth(false); setPin(''); }}>Log out</button>
      </div>
    </>}
    <h2>Shop QR code</h2><p>Scan to open the booking website: <a href={site} target="_blank" rel="noreferrer">{site}</a></p>
    {qrImage ? <img src={qrImage} alt="QR code to open the Barber Queue website" width={280} height={280} style={{ display: 'block', width: 'min(280px, 100%)', height: 'auto', background: '#fff', padding: 12, borderRadius: 8, margin: '12px 0' }} /> : <p>Generating QR code…</p>}
    <div className="btns"><button onClick={() => download('png')}>Download PNG</button><button onClick={() => download('svg')}>Download SVG</button></div>
    {err && <p className="err" role="alert">{err}</p>}
  </main>;
}
