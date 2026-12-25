export type DemoStatus = 'waiting' | 'called' | 'serving' | 'done' | 'skipped' | 'cancelled';
export type DemoToken = {
  id: string; no: number; name: string; phone: string; service: string;
  serviceIds?: string[]; minutes: number; status: DemoStatus; createdAt: string;
};
const KEY = 'barber-demo-queue-v1';
const SERVICE_KEY = 'barber-demo-service-times-v1';
export const DEMO_SERVICES = [
  { id: 'haircut', name: 'Haircut', minutes: 20 },
  { id: 'beard', name: 'Beard', minutes: 10 },
  { id: 'detailing', name: 'Detailing', minutes: 15 },
];
export function readServiceTimes(): Record<string, number> {
  try {
    const saved = JSON.parse(localStorage.getItem(SERVICE_KEY) || '{}') as Record<string, number>;
    return Object.fromEntries(DEMO_SERVICES.map(s => [s.id, Number.isFinite(saved[s.id]) && saved[s.id] > 0 ? saved[s.id] : s.minutes]));
  } catch { return Object.fromEntries(DEMO_SERVICES.map(s => [s.id, s.minutes])); }
}
export function saveServiceTime(id: string, minutes: number) {
  if (!DEMO_SERVICES.some(s => s.id === id) || !Number.isInteger(minutes) || minutes < 1 || minutes > 240) return;
  localStorage.setItem(SERVICE_KEY, JSON.stringify({ ...readServiceTimes(), [id]: minutes }));
}
export function readQueue(): DemoToken[] {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]') as DemoToken[]; }
  catch { return []; }
}
function writeQueue(queue: DemoToken[]) { localStorage.setItem(KEY, JSON.stringify(queue)); }
export function addToken(name: string, phone: string, serviceIds: string[]): DemoToken {
  const selected = DEMO_SERVICES.filter(s => serviceIds.includes(s.id));
  if (!selected.length) throw new Error('कम से कम एक सर्विस चुनें।');
  const times = readServiceTimes();
  const queue = readQueue();
  const token: DemoToken = {
    id: typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now()),
    no: queue.reduce((max, item) => Math.max(max, item.no), 0) + 1,
    name, phone, service: selected.map(s => s.name).join(' + '),
    serviceIds: selected.map(s => s.id),
    minutes: selected.reduce((sum, s) => sum + (times[s.id] || s.minutes), 0),
    status: 'waiting', createdAt: new Date().toISOString(),
  };
  writeQueue([...queue, token]);
  return token;
}
export function updateToken(id: string, action: string) {
  let queue = readQueue();
  const current = queue.find(t => t.status === 'called' || t.status === 'serving');
  if (action === 'next') {
    if (!current) {
      const next = queue.find(t => t.status === 'waiting');
      if (next) queue = queue.map(t => t.id === next.id ? { ...t, status: 'called' as DemoStatus } : t);
    }
  } else {
    queue = queue.map(t => {
      if (t.id !== id) return t;
      if (action === 'start' && t.status === 'called') return { ...t, status: 'serving' as DemoStatus };
      if (action === 'complete' && t.status === 'serving') return { ...t, status: 'done' as DemoStatus };
      if (action === 'recall' && t.status === 'called') return { ...t, status: 'called' };
      if (action === 'skip' && ['waiting', 'called'].includes(t.status)) return { ...t, status: 'skipped' as DemoStatus };
      if (action === 'cancel' && ['waiting', 'called'].includes(t.status)) return { ...t, status: 'cancelled' as DemoStatus };
      return t;
    });
  }
  writeQueue(queue);
}
export function cancelToken(id: string) { updateToken(id, 'cancel'); }
