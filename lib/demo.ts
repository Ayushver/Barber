export type DemoStatus = 'waiting' | 'called' | 'serving' | 'done' | 'skipped' | 'cancelled';
export type DemoToken = {
  id: string; no: number; name: string; phone: string; service: string;
  minutes: number; status: DemoStatus; createdAt: string;
};
const KEY = 'barber-demo-queue-v1';
export const DEMO_SERVICES = [
  { id: 'haircut', name: 'Haircut', minutes: 20 },
  { id: 'shave', name: 'Shave', minutes: 15 },
  { id: 'haircut-beard', name: 'Haircut + Beard', minutes: 30 },
];
export function readQueue(): DemoToken[] {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]') as DemoToken[]; }
  catch { return []; }
}
function writeQueue(queue: DemoToken[]) { localStorage.setItem(KEY, JSON.stringify(queue)); }
export function addToken(name: string, phone: string, serviceId: string): DemoToken {
  const service = DEMO_SERVICES.find(s => s.id === serviceId) || DEMO_SERVICES[0];
  const queue = readQueue();
  const token: DemoToken = {
    id: typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now()),
    no: queue.reduce((max, item) => Math.max(max, item.no), 0) + 1,
    name, phone, service: service.name, minutes: service.minutes, status: 'waiting', createdAt: new Date().toISOString(),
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
