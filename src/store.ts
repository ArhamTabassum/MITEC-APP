import { createClient } from '@supabase/supabase-js';

export type Status = 'quoted' | 'confirmed' | 'production' | 'ready' | 'dispatched' | 'delivered';
export type Item = { name: string; qty: number; rate: number };
export type Data = { company: string; city: string; phone: string; items: Item[]; taxPct: number; delivery: number; notes: string; advancePct?: number; deliveryTime?: string };
export type Version = { date: string; valid_until: string; data: Data };
export type Quote = { history?: Version[]; id: number; date: string; valid_until: string; status: Status; data: Data };

const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const db = url && key ? createClient(url, key) : null;

// Demo mode (no Supabase): data stays in this browser only. Not secure storage.
const local = (): Quote[] => JSON.parse(localStorage.getItem('quotes') || '[]');

export async function list(): Promise<Quote[]> {
  if (!db) return local();
  const { data, error } = await db.from('quotes').select('*').order('id', { ascending: false });
  if (error) throw error;
  return data as Quote[];
}
export async function save(q: Pick<Quote, 'date' | 'valid_until' | 'data'>): Promise<Quote> {
  if (!db) {
    const all = local();
    const row: Quote = { ...q, id: (all[0]?.id ?? 1009) + 1, status: 'quoted' };
    localStorage.setItem('quotes', JSON.stringify([row, ...all]));
    return row;
  }
  const { data, error } = await db.from('quotes').insert(q).select().single();
  if (error) throw error;
  return data as Quote;
}
export async function setStatus(id: number, status: Status) {
  if (!db) {
    localStorage.setItem('quotes', JSON.stringify(local().map(q => q.id === id ? { ...q, status } : q)));
    return;
  }
  const { error } = await db.from('quotes').update({ status }).eq('id', id);
  if (error) throw error;
}
export async function remove(id: number) {
  if (!db) {
    localStorage.setItem('quotes', JSON.stringify(local().filter(q => q.id !== id)));
    return;
  }
  const { data, error } = await db.from('quotes').delete().eq('id', id).select('id');
  if (error) throw error;
  if (!data.length) throw new Error('Order was not deleted.');
}
export async function update(id: number, next: Version): Promise<Quote> {
  if (!db) {
    const all = local().map(q => q.id !== id ? q : { ...q, ...next, history: [...(q.history ?? []), { date: q.date, valid_until: q.valid_until, data: q.data }] });
    localStorage.setItem('quotes', JSON.stringify(all));
    return all.find(q => q.id === id)!;
  }
  // The database trigger stores the previous version in history.
  const { data, error } = await db.from('quotes').update(next).eq('id', id).select().single();
  if (error) throw error;
  return data as Quote;
}

// Bills (invoices). Every label on a bill is stored with it, so each bill can be customised.
export type Line = { label: string; value: string };
export type Adj = { label: string; amount: number; sign: 1 | -1 };
export type BillData = {
  company: string; address: string; title: string; number: string; dateLabel: string; meta: Line[];
  billToTitle: string; lines: Line[]; forTitle: string; forText: string;
  cols: string[]; items: Item[]; subLabel: string; adj: Adj[]; totalLabel: string; notes: string; foot: string[];
};
export type Bill = { id: number; date: string; data: BillData };

const localBills = (): Bill[] => JSON.parse(localStorage.getItem('bills') || '[]');

export async function listBills(): Promise<Bill[]> {
  if (!db) return localBills();
  const { data, error } = await db.from('bills').select('id,date,data').order('id', { ascending: false });
  if (error) throw error;
  return data as Bill[];
}
// id = null creates a new bill, otherwise the existing one is replaced.
export async function saveBill(id: number | null, b: Pick<Bill, 'date' | 'data'>): Promise<Bill> {
  if (!db) {
    const all = localBills();
    const row: Bill = { ...b, id: id ?? Math.max(5098, ...all.map(x => x.id)) + 1 };
    localStorage.setItem('bills', JSON.stringify(id == null ? [row, ...all] : all.map(x => x.id === id ? row : x)));
    return row;
  }
  const q = id == null ? db.from('bills').insert(b) : db.from('bills').update(b).eq('id', id);
  const { data, error } = await q.select('id,date,data').single();
  if (error) throw error;
  return data as Bill;
}
export async function removeBill(id: number) {
  if (!db) { localStorage.setItem('bills', JSON.stringify(localBills().filter(b => b.id !== id))); return; }
  const { data, error } = await db.from('bills').delete().eq('id', id).select('id');
  if (error) throw error;
  if (!data.length) throw new Error('Bill was not deleted.');
}
