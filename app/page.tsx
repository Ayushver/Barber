'use client';

import { useCallback, useEffect, useState } from 'react';
import { addToken, readQueue, DEMO_SERVICES, type DemoToken } from '@/lib/demo';

export default function Page() {
  const [id, setId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [queue, setQueue] = useState<DemoToken[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [services, setServices] = useState<string[]>([]);

  const load = useCallback(() => setQueue(readQueue()), []);
  useEffect(() => {
    try {
      setId(new URLSearchParams(window.location.search).get('t') || localStorage.getItem('barber-demo-token'));
    } catch {
      setId(new URLSearchParams(window.location.search).get('t'));
    }
    setQueue(readQueue());
    setReady(true);
    const timer = window.setInterval(load, 1500);
    const onStorage = () => load();
    window.addEventListener('storage', onStorage);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('storage', onStorage);
    };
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
      const phone = String(form.get('phone') || '').replace(/\D/g, '');
      if (!/^[6-9]\d{9}$/.test(phone)) {
        throw new Error('कृपया सही 10 अंकों का मोबाइल नंबर डालें।');
      }
      const token = addToken('Customer', phone, services);
      open(token.id);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'टोकन नहीं बन पाया।');
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return <main className="customer-shell"><p>लोड हो रहा है…</p></main>;

  const token = queue.find(t => t.id === id);
  const waiting = queue.filter(t => t.status === 'waiting');
  const ahead = token ? waiting.filter(t => t.no < token.no) : [];
  const waitMinutes = ahead.reduce((sum, t) => sum + t.minutes, 0);
  const statusText: Record<string, string> = {
    waiting: 'आपकी बुकिंग कन्फर्म है',
    called: 'आपकी बारी आ गई है! कृपया दुकान पर आएँ',
    serving: 'आपकी सर्विस चल रही है',
    done: 'धन्यवाद! आपकी सर्विस पूरी हुई',
    skipped: 'आपका टोकन स्किप हुआ है। कृपया काउंटर पर बात करें',
    cancelled: 'टोकन रद्द कर दिया गया है',
  };
  const active = token && ['waiting', 'called', 'serving'].includes(token.status);

  return (
    <main className="customer-shell">
      <header className="brand">
        <div className="brand-mark" aria-hidden="true">✂</div>
        <div><h1>BARBER SHOP</h1><p>YOUR PLACE. YOUR STYLE.</p></div>
        <span className="open-pill"><i /> OPEN</span>
      </header>
      <section className="intro">
        <span className="eyebrow">WELCOME</span>
        <h2>अपना टोकन बुक करें</h2>
        <p>मोबाइल नंबर और अपनी सर्विस चुनें।</p>
      </section>
      {err && <p className="err" role="alert">{err}</p>}
      {token ? (
        <section className="ticket" aria-live="polite">
          <span className="ticket-label">YOUR TOKEN NUMBER</span>
          <div className="big">{String(token.no).padStart(3, '0')}</div>
          <div className="ticket-status">{statusText[token.status] || token.status}</div>
          <div className="ticket-divider" />
          <span className="ticket-label">YOUR SERVICES</span>
          <p>{token.service}</p>
          <span className="ticket-label">ESTIMATED WAITING TIME</span>
          <div className="wait-time">
            {token.status === 'waiting' ? (waitMinutes === 0 ? 'अब आपकी बारी के करीब' : `${waitMinutes} मिनट`) : token.status === 'called' ? 'अभी आपकी बारी है' : '—'}
          </div>
          {token.status === 'waiting' && <p className="ahead">आपसे पहले <strong>{ahead.length}</strong> ग्राहक हैं</p>}
          {token.status === 'waiting' && <div className="whatsapp-note"><span className="whatsapp-icon">✓</span><p>आपकी बुकिंग दर्ज है। आपकी बारी आने पर आपको WhatsApp पर मैसेज भेजा जाएगा।</p></div>}
          {active && <p className="small-note">अपना टोकन देखने के लिए इस पेज को खुला या सेव रखें।</p>}
          {!active && <button className="book-button" onClick={() => open(null)}>नया टोकन लें</button>}
        </section>
      ) : (
        <>
          <form className="booking-card" onSubmit={book}>
            <label htmlFor="phone">मोबाइल नंबर</label>
            <div className="phone-field"><span>+91</span><input id="phone" name="phone" placeholder="10 अंकों का नंबर" inputMode="numeric" autoComplete="tel-national" maxLength={10} pattern="[6-9][0-9]{9}" required /></div>
            <p className="field-help">इसी नंबर पर WhatsApp बुकिंग अपडेट भेजा जाएगा।</p>
            <fieldset style={{ border: '1px solid #b9954b', borderRadius: 10, padding: 14, margin: '18px 0' }}>
              <legend style={{ padding: '0 8px', color: '#d8b568', fontWeight: 700 }}>कौन-कौन सी सर्विस चाहिए?</legend>
              <p className="field-help">एक या एक से ज्यादा सर्विस चुन सकते हैं।</p>
              {DEMO_SERVICES.map(service => (
                <label key={service.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 2px', cursor: 'pointer' }}>
                  <input type="checkbox" checked={services.includes(service.id)} onChange={e => setServices(current => e.target.checked ? [...current, service.id] : current.filter(id => id !== service.id))} />
                  <span>{service.name}</span><span style={{ marginLeft: 'auto', color: '#d8b568' }}>{service.minutes} मिनट</span>
                </label>
              ))}
              <p className="field-help">चुनी हुई सर्विस का कुल समय: <strong>{DEMO_SERVICES.filter(s => services.includes(s.id)).reduce((sum, s) => sum + s.minutes, 0)} मिनट</strong></p>
            </fieldset>
            <button className="book-button" disabled={busy || services.length === 0}>{busy ? 'टोकन बन रहा है…' : 'BOOK MY TIME  →'}</button>
          </form>
          <p className="promise">बुकिंग के बाद आपका टोकन नंबर और अनुमानित इंतज़ार तुरंत दिखेगा।</p>
        </>
      )}
      <footer>THANK YOU FOR VISITING</footer>
      <p className="demo-note">डेमो मोड · अभी बुकिंग इसी ब्राउज़र में सेव होती है। WhatsApp ऑटोमैटिक मैसेज के लिए Business API कनेक्शन बाकी है।</p>
    </main>
  );
}
