import { useEffect, useState } from 'react';
import { Adj, Bill, BillData, Line, listBills, removeBill, saveBill } from './store';
import { products } from './products';
import { printDoc } from './pdf';

const today = () => new Date().toLocaleDateString('en-CA');
const rs = (n: number) => 'Rs ' + Math.round(n).toLocaleString('en-PK');

// Defaults are the text of the original "Mitec Bill" sheet. Every one of them can be changed per bill.
export const blankBill = (): BillData => ({
  company: 'Mitec Engineering', address: 'Plot71 ,Ammar Bukhari Road , korangi karachi.\n0336-1080070 , 0301-1200863',
  title: 'Invoice #', number: '', dateLabel: 'Date:', meta: [],
  billToTitle: 'Bill To', lines: [{ label: 'Name:', value: '' }, { label: 'Address:', value: '' }, { label: 'Phone:', value: '' }],
  forTitle: 'For', forText: 'Networking Racks',
  cols: ['Item Description', 'Rate', 'Quantity', 'Amount'], items: [{ name: '', qty: 1, rate: 0 }],
  subLabel: 'Subtotal', adj: [{ label: 'advance amount', amount: 0, sign: -1 }], totalLabel: 'Total Cost', notes: '',
  foot: ['If you have any questions concerning this invoice, use the following contact information:', 'Noman Ayaz , 0336-1080070.', 'Thank you for your business!'],
});
const subOf = (d: BillData) => d.items.reduce((s, i) => s + Math.round(i.qty * i.rate), 0);
const totalOf = (d: BillData) => subOf(d) + d.adj.reduce((s, a) => s + a.sign * a.amount, 0);
const numberOf = (b: { id?: number; data: BillData }) => b.data.number || (b.id ? String(b.id) : '');

type Draft = { id: number | null; date: string; data: BillData };

// Item name box with its own product list. The browser's built-in list does not open on phones.
function ItemName({ value, label, on }: { value: string; label: string; on: (s: string) => void }) {
  const [open, setOpen] = useState(false);
  const typed = value.trim().toLowerCase();
  const found = typed && !products.some(p => p.toLowerCase() === typed) ? products.filter(p => p.toLowerCase().includes(typed)) : products;
  return <div className="pick">
    <input value={value} aria-label={label} placeholder="Choose or type an item" autoComplete="off" onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 200)}
      onChange={e => { on(e.target.value); setOpen(true); }} />
    {open && found.length > 0 && <div className="pick-list">{found.map(p =>
      <button type="button" key={p} onMouseDown={e => e.preventDefault()} onClick={() => { on(p); setOpen(false); }}>{p}</button>)}</div>}
  </div>;
}

function BillDoc({ b, edit, set }: { b: Draft; edit: boolean; set: (p: Partial<BillData>, date?: string) => void }) {
  const d = b.data;
  const text = (v: string, on: (s: string) => void, label: string, fit = false) => !edit ? <>{v}</> :
    <input className={fit ? 'fit' : ''} value={v} aria-label={label} placeholder={label} size={fit ? Math.max(v.length, 4) : undefined} onChange={e => on(e.target.value)} />;
  const area = (v: string, on: (s: string) => void, label: string) => !edit ? <span className="pre">{v}</span> :
    <textarea value={v} aria-label={label} placeholder={label} rows={Math.max(2, v.split('\n').length)} onChange={e => on(e.target.value)} />;
  const num = (v: number, on: (n: number) => void, label: string) =>
    <input type="number" min="0" step="any" inputMode="decimal" aria-label={label} value={v || ''} placeholder="0" onFocus={e => e.target.select()} onChange={e => on(Math.max(0, Number(e.target.value)))} />;
  const at = <T,>(list: T[], n: number, p: Partial<T>) => list.map((x, i) => i === n ? { ...x, ...p } : x);
  const drop = <T,>(list: T[], n: number) => list.filter((_, i) => i !== n);
  const x = (label: string, on: () => void) => <button type="button" className="x noprint" aria-label={label} title={label} onClick={on}>✕</button>;
  // Label + value rows (Bill To lines and the extra lines under the date).
  const lines = (key: 'meta' | 'lines', what: string) => <>
    {d[key].map((l, n) => (edit || l.value) && <div className="inv-line" key={n}>
      <b>{text(l.label, label => set({ [key]: at<Line>(d[key], n, { label }) }), 'Label', true)}</b>
      <span>{text(l.value, value => set({ [key]: at<Line>(d[key], n, { value }) }), 'Type ' + (l.label.replace(/[\s:|-]+$/, '').toLowerCase() || 'value') + ' here')}</span>
      {edit && x('Remove line', () => set({ [key]: drop(d[key], n) }))}
    </div>)}
    {edit && <button type="button" className="add noprint" onClick={() => set({ [key]: [...d[key], { label: '', value: '' }] })}>+ {what}</button>}
  </>;
  const adjs = edit ? d.adj.map((a, n) => [a, n] as const) : d.adj.map((a, n) => [a, n] as const).filter(([a]) => a.amount > 0);

  return <article className={'inv' + (edit ? ' edit' : '')}>
    <div className="inv-banner"><img src="/img/bill-banner.jpg" alt="" />
      <div className="inv-co">{text(d.company, company => set({ company }), 'Company name')}</div>
      <div className="inv-addr">{area(d.address, address => set({ address }), 'Company address and phone')}</div>
    </div>
    <h2 className="inv-h">{text(d.title, title => set({ title }), 'Title', true)} {edit
      ? <input className="fit" value={d.number} aria-label="Invoice number" placeholder={b.id ? String(b.id) : 'auto'} size={6} onChange={e => set({ number: e.target.value })} />
      : numberOf({ id: b.id ?? undefined, data: d })}</h2>
    <div className="inv-line"><b>{text(d.dateLabel, dateLabel => set({ dateLabel }), 'Date label', true)}</b>
      <span>{edit ? <input type="date" className="fit" required aria-label="Date" value={b.date} onChange={e => set({}, e.target.value)} /> : b.date}</span></div>
    {lines('meta', 'Add line (PO #, NTN, ref...)')}

    <div className="inv-parties">
      <div><h2 className="inv-h">{text(d.billToTitle, billToTitle => set({ billToTitle }), 'Heading')}</h2>{lines('lines', 'Add line')}</div>
      <div><h2 className="inv-h">{text(d.forTitle, forTitle => set({ forTitle }), 'Heading')}</h2>{area(d.forText, forText => set({ forText }), 'What this bill is for')}</div>
    </div>

    <div className="inv-table">
      <div className="inv-row inv-th">{d.cols.map((c, n) => <span key={n}>{text(c, v => set({ cols: d.cols.map((o, i) => i === n ? v : o) }), 'Column heading')}</span>)}{edit && <span />}</div>
      {d.items.map((it, n) => <div className="inv-row" key={n}>
        <span>{edit ? <ItemName value={it.name} label={d.cols[0]} on={name => set({ items: at(d.items, n, { name }) })} /> : it.name}</span>
        <span>{edit ? <><small>{d.cols[1]}</small>{num(it.rate, rate => set({ items: at(d.items, n, { rate }) }), d.cols[1])}</> : rs(it.rate)}</span>
        <span>{edit ? <><small>{d.cols[2]}</small>{num(it.qty, qty => set({ items: at(d.items, n, { qty }) }), d.cols[2])}</> : it.qty}</span>
        <span>{edit && <small>{d.cols[3]}</small>}<b>{rs(it.qty * it.rate)}</b></span>
        {edit && <span>{d.items.length > 1 && x('Remove item', () => set({ items: drop(d.items, n) }))}</span>}
      </div>)}
    </div>
    {edit && <button type="button" className="add noprint" onClick={() => set({ items: [...d.items, { name: '', qty: 1, rate: 0 }] })}>+ Add item</button>}

    <div className="inv-sums">
      <span>{text(d.subLabel, subLabel => set({ subLabel }), 'Subtotal label')}</span><b>{rs(subOf(d))}</b>
      {adjs.map(([a, n]) => [
        <span key={'l' + n}>{text(a.label, label => set({ adj: at<Adj>(d.adj, n, { label }) }), 'Label')}</span>,
        <b key={'v' + n}>{!edit ? rs(a.amount) : <>
          <select aria-label="Add or subtract" value={a.sign} onChange={e => set({ adj: at<Adj>(d.adj, n, { sign: Number(e.target.value) as 1 | -1 }) })}><option value={-1}>− Less</option><option value={1}>+ Add</option></select>
          {num(a.amount, amount => set({ adj: at<Adj>(d.adj, n, { amount }) }), a.label || 'Amount')}{x('Remove row', () => set({ adj: drop(d.adj, n) }))}</>}</b>])}
      <span className="tot">{text(d.totalLabel, totalLabel => set({ totalLabel }), 'Total label')}</span><b className="tot">{rs(totalOf(d))}</b>
    </div>
    {edit && <div className="inv-adds noprint">
      <button type="button" className="add" onClick={() => set({ adj: [...d.adj, { label: '', amount: 0, sign: 1 }] })}>+ Add charge (delivery, tax...)</button>
      <button type="button" className="add" onClick={() => set({ adj: [...d.adj, { label: '', amount: 0, sign: -1 }] })}>+ Add deduction (advance, discount...)</button>
    </div>}

    {(edit || d.notes) && <div className="inv-notes">{area(d.notes, notes => set({ notes }), 'Notes / terms (optional, leave empty to hide)')}</div>}
    <div className="inv-foot">{d.foot.map((f, n) => (edit || f) && <div key={n}>{area(f, v => set({ foot: d.foot.map((o, i) => i === n ? v : o) }), 'Footer line')}</div>)}</div>
  </article>;
}

// `seed` opens the editor with a bill prepared elsewhere (from a quotation).
export function Bills({ active, seed, onSeed }: { active: boolean; seed: BillData | null; onSeed: () => void }) {
  const [bills, setBills] = useState<Bill[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [open, setOpen] = useState<Bill | null>(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await fn(); setBills(await listBills()); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  useEffect(() => { run(async () => {}); }, []);
  useEffect(() => { if (seed) { setOpen(null); setDraft({ id: null, date: today(), data: seed }); setError(''); onSeed(); window.scrollTo(0, 0); } }, [seed]);
  useEffect(() => {
    if (!active || !open) return;
    document.title = `Invoice ${numberOf(open)} - ${open.data.lines[0]?.value ?? ''}`.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 150);
    return () => { document.title = 'MITEC Quotation'; };
  }, [active, open]);
  if (!active) return null;

  const start = (data: BillData, id: number | null = null, date = today()) => { setOpen(null); setDraft({ id, date, data }); setError(''); window.scrollTo(0, 0); };
  const back = () => { setDraft(null); setOpen(null); setError(''); };
  const save = () => {
    if (!draft) return;
    const data = { ...draft.data, items: draft.data.items.filter(i => i.name.trim()) };
    if (!data.items.length) { setError('Add at least one item to the bill.'); return; }
    if (!draft.date) { setError('Choose the bill date.'); return; }
    run(async () => { setOpen(await saveBill(draft.id, { date: draft.date, data })); setDraft(null); window.scrollTo(0, 0); });
  };
  const err = error && <p className="warn noprint">{error}</p>;

  if (draft) return <>
    <div className="noprint actions"><button className="on" disabled={busy} onClick={save}>{draft.id ? 'Save changes' : 'Save bill'}</button>
      <button onClick={() => { if (window.confirm('Leave without saving this bill?')) back(); }}>Cancel</button></div>
    <p className="hint noprint">Tap any text on the bill to change it. Use the + buttons to add lines, items, charges or deductions.</p>
    {err}
    <BillDoc b={draft} edit set={(p, date) => setDraft({ ...draft, date: date ?? draft.date, data: { ...draft.data, ...p } })} />
    <div className="noprint actions"><button className="on" disabled={busy} onClick={save}>{draft.id ? 'Save changes' : 'Save bill'}</button></div>
  </>;

  if (open) return <>
    <div className="noprint actions"><button className="on" onClick={() => printDoc('.inv')}>Download PDF / Print</button>
      <button onClick={() => start(open.data, open.id, open.date)}>Edit bill</button>
      <button onClick={() => start({ ...open.data, number: '' })}>Copy as new</button>
      <button onClick={back}>← All bills</button>
      <button className="danger" disabled={busy} onClick={() => {
        if (window.confirm(`Delete bill #${numberOf(open)} permanently? This cannot be undone.`)) run(async () => { await removeBill(open.id); setOpen(null); });
      }}>Delete</button></div>
    {err}
    <BillDoc b={open} edit={false} set={() => {}} />
  </>;

  const rows = bills.filter(b => `${numberOf(b)} ${b.data.lines.map(l => l.value).join(' ')}`.toLowerCase().includes(search.toLowerCase()));
  return <>
    <div className="bills-head"><h2>Bills</h2><button className="on" onClick={() => start(blankBill())}>+ New bill</button></div>
    {err}
    <input className="bills-search" placeholder="Search name, phone or bill #" value={search} onChange={e => setSearch(e.target.value)} />
    {rows.length === 0 ? <p className="hint">{bills.length ? 'No bill matches the search.' : 'No bills yet. Press "+ New bill" to make the first one.'}</p> :
      <div className="bill-list">{rows.map(b => <button key={b.id} className="bill-card" onClick={() => { setOpen(b); window.scrollTo(0, 0); }}>
        <small>#{numberOf(b)} · {b.date}</small><b>{b.data.lines[0]?.value || 'No name'}</b>
        <span>{b.data.items.length} item(s)</span><strong>{rs(totalOf(b.data))}</strong></button>)}</div>}
  </>;
}
