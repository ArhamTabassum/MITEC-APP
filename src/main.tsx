import { FormEvent, StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Data, Item, Quote, Status, db, list, remove, save, setStatus, update } from './store';
import { products, image } from './products';
import { fixedPrices } from './prices';
import { Bills, blankBill } from './bills';
import { printDoc } from './pdf';
import type { BillData } from './store';
import './style.css';

const day = (add = 0) => { const d = new Date(); d.setDate(d.getDate() + add); return d.toLocaleDateString('en-CA'); };
const rs = (n: number) => 'Rs ' + Math.round(n).toLocaleString('en-PK');
const blank = (): Data => ({ company: '', city: '', phone: '', items: [{ name: '', qty: 1, rate: 0 }], taxPct: 0, delivery: 0,
  notes: '', advancePct: 70, deliveryTime: '2 weeks' });

const flow: Status[] = ['quoted', 'confirmed', 'production', 'ready', 'dispatched', 'delivered'];
const labels: Record<Status, string> = { quoted: 'Quoted', confirmed: 'Confirmed', production: 'In Production', ready: 'Ready', dispatched: 'Dispatched', delivered: 'Delivered' };

const terms = (d: Data) => d.advancePct == null ? d.notes :
  `${d.advancePct}% payment after the confirmation of order${d.advancePct < 100 ? ', remaining before the complete delivery' : ''}. Delivery time approx. ${d.deliveryTime}. All products will be guaranteed.`;
const LIMIT = 10 * 60 * 1000;

function QuoteDoc({ q, onEdit, onCopy, onNew, onBill }: { q: Quote; onEdit: () => void; onCopy: () => void; onNew: () => void; onBill: (d: Data) => void }) {
  const history = q.history ?? [];
  const [ver, setVer] = useState(history.length);
  const view = history[ver] ?? q;
  const d = view.data;
  const revName = (n: number) => n ? `Revision ${n}` : 'Original';
  const sub = d.items.reduce((s, i) => s + Math.round(i.qty * i.rate), 0);
  const tax = Math.round(sub * d.taxPct / 100);
  useEffect(() => {
    const items = d.items.slice(0, 3).map(i => `${i.name} x${i.qty}`).join(', ') + (d.items.length > 3 ? ` and ${d.items.length - 3} more` : '');
    document.title = `${d.company} - ${items}${ver ? ` - Rev ${ver}` : ''}`.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 150);
    return () => { document.title = 'MITEC Quotation'; };
  }, [q, ver]);
  return <>
    <div className="noprint actions">
      <button className="on" onClick={() => printDoc('.doc')}>Download PDF / Print</button>
      {ver === history.length && <button onClick={onEdit}>Edit quotation</button>}<button onClick={onCopy}>Copy as new</button><button onClick={onNew}>New quotation</button><button onClick={() => onBill(d)}>Create bill</button>
    </div>
    <article className="doc">
      <img className="doc-logo" src="/icon-512.png" alt="MITEC Engineering" />
      <div className="doc-head">
        <div><h1>MITEC ENGINEERING</h1><i>Designing The Future Today</i><p>Plot #71A, Shaan Chowrangi, Karachi<br /><b>Phone:</b> 0336-1080070</p></div>
        <div><h2>QUOTATION</h2><dl><dt>Quotation #:</dt><dd>{q.id}{ver ? ` (Rev ${ver})` : ''}</dd><dt>Date:</dt><dd>{view.date}</dd><dt>Valid until:</dt><dd>{view.valid_until}</dd><dt>Prepared by:</dt><dd>Noman Ayaz</dd></dl></div>
      </div>
      <div className="bill"><h3>BILL TO</h3><div><b>Company Name:</b> {d.company}</div>{d.city && <div><b>City:</b> {d.city}</div>}{d.phone && <div><b>Phone:</b> {d.phone}</div>}</div>
      <table><thead><tr><th>#</th><th>DESCRIPTION</th><th>QTY</th><th>RATE</th><th>AMOUNT</th></tr></thead>
        <tbody>{d.items.map((i, n) => <tr key={n}><td>{n + 1}</td><td>{image(i.name) && <img src={image(i.name)} alt="" />}{i.name}</td><td>{i.qty}</td><td>{rs(i.rate)}</td><td>{rs(i.qty * i.rate)}</td></tr>)}</tbody></table>
      <div className="sums"><span>Subtotal</span><span>{rs(sub)}</span>
        {tax > 0 && <><span>Sales tax ({d.taxPct}%)</span><span>{rs(tax)}</span></>}
        {d.delivery > 0 && <><span>Delivery</span><span>{rs(d.delivery)}</span></>}
        <b>TOTAL</b><b>{rs(sub + tax + d.delivery)}</b></div>
      <div className="terms"><h3>TERMS AND CONDITIONS</h3><p>{terms(d)}</p></div>
      <footer>If you have any questions concerning this quotation, contact Noman Ayaz, 0336-1080070.<br /><b>THANK YOU FOR YOUR BUSINESS!</b></footer>
    </article>
    {history.length > 0 && <div className="noprint scroll"><h3>Version history</h3><table>
      <thead><tr><th>Version</th><th>Date</th><th>Total</th><th>Action</th></tr></thead>
      <tbody>{[...history, q].map((v, n) => {
        const s = v.data.items.reduce((t, i) => t + Math.round(i.qty * i.rate), 0);
        return <tr key={n}><td>{revName(n)}{n === history.length ? ' (current)' : ''}</td><td>{v.date}</td>
          <td>{rs(s + Math.round(s * v.data.taxPct / 100) + v.data.delivery)}</td>
          <td><button className={n === ver ? 'on' : ''} onClick={() => { setVer(n); window.scrollTo(0, 0); }}>View</button></td></tr>;
      }).reverse()}</tbody></table></div>}
  </>;
}

function App({ logout }: { logout: () => void }) {
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') ?? 'light');
  useEffect(() => { document.documentElement.dataset.theme = theme; localStorage.setItem('theme', theme); }, [theme]);
  const [form, setForm] = useState<Data>(blank);
  const [saved, setSaved] = useState<Quote | null>(null);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await fn(); setQuotes(await list()); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  useEffect(() => { run(async () => {}); }, []);

  const d = saved?.data ?? form, locked = !!saved;
  const sub = d.items.reduce((s, i) => s + Math.round(i.qty * i.rate), 0);
  const tax = Math.round(sub * d.taxPct / 100);
  const set = (p: Partial<Data>) => setForm({ ...form, ...p });
  const setItem = (n: number, p: object) => set({ items: form.items.map((it, i) => i === n ? { ...it, ...p } : it) });
  const priceOf = (name: string) => fixedPrices[name] ?? quotes.flatMap(q => q.data.items).find(i => i.name === name)?.rate ?? 0;
  const [tab, setTab] = useState<'home' | 'new' | 'orders' | 'bills'>('home');
  const [billSeed, setBillSeed] = useState<BillData | null>(null);
  // A bill prefilled from a quotation: customer, items, tax and delivery. The advance is left for the user to enter.
  const toBill = (q: Data) => {
    const s = q.items.reduce((t, i) => t + Math.round(i.qty * i.rate), 0), b = blankBill();
    setBillSeed({ ...b, lines: b.lines.map((l, n) => ({ ...l, value: [q.company, q.city, q.phone][n] ?? '' })), items: q.items.map(i => ({ ...i })),
      adj: [...(q.taxPct > 0 ? [{ label: `Sales tax (${q.taxPct}%)`, amount: Math.round(s * q.taxPct / 100), sign: 1 as const }] : []),
        ...(q.delivery > 0 ? [{ label: 'Delivery', amount: q.delivery, sign: 1 as const }] : []), ...b.adj] });
    setTab('bills');
  };
  const [step, setStep] = useState<'pick' | 'details'>('pick');
  const [editing, setEditing] = useState<Quote | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Status | 'all'>('all');
  const [custom, setCustom] = useState({ type: 'Rack', size: '', detail: '', rate: '' });
  const add = (item: Item) => {
    if (locked) return;
    const items = form.items.filter(i => i.name);
    const found = items.findIndex(i => i.name === item.name && i.rate === item.rate);
    set({ items: found < 0 ? [...items, item] : items.map((i, n) => n === found ? { ...i, qty: i.qty + 1 } : i) });
  };
  const addCustom = () => {
    if (!custom.size.trim() || !(Number(custom.rate) > 0)) { setError('Enter a size and price for the custom item.'); return; }
    add({ name: `Custom ${custom.type} (${custom.size})${custom.detail ? ' - ' + custom.detail : ''}`, qty: 1, rate: Number(custom.rate) });
    setCustom({ ...custom, size: '', detail: '', rate: '' }); setError('');
  };
  const amount = (q: Quote) => {
    const s = q.data.items.reduce((t, i) => t + Math.round(i.qty * i.rate), 0);
    return s + Math.round(s * q.data.taxPct / 100) + q.data.delivery;
  };
  const open = (q: Quote) => { setEditing(null); setSaved(q); setTab('new'); };
  const fresh = () => { setEditing(null); setSaved(null); setForm(blank()); setStep('pick'); setError(''); setTab('new'); window.scrollTo(0, 0); };
  const orderList = (rows: Quote[]) => rows.length === 0 ? <p>No records yet.</p> : <div className="scroll"><table>
    <thead><tr><th>#</th><th>Customer</th><th>Date</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead>
    <tbody>{rows.map(q => <tr key={q.id}>
      <td><button onClick={() => open(q)}>#{q.id}{q.history?.length ? ` · Rev ${q.history.length}` : ''}</button></td><td>{q.data.company}</td><td>{q.date}</td><td>{rs(amount(q))}</td>
      <td><span className={'badge ' + q.status}>{labels[q.status]}</span></td>
      <td><select value={q.status} disabled={busy} aria-label={`Change status of #${q.id}`} onChange={e => {
        const next = e.target.value as Status;
        if (window.confirm(`Change #${q.id} from ${labels[q.status]} to ${labels[next]}?`)) run(() => setStatus(q.id, next));
      }}>{flow.map(st => <option key={st} value={st}>{labels[st]}</option>)}</select>
      <button type="button" className="danger" disabled={busy} onClick={() => {
        if (window.confirm(`Delete #${q.id} (${q.data.company}) permanently? This cannot be undone.`)) run(async () => { await remove(q.id); if (saved?.id === q.id) setSaved(null); });
      }}>Delete</button></td>
    </tr>)}</tbody></table></div>;
  const submit = (e: FormEvent) => { e.preventDefault(); if (editing && editing.status !== 'quoted' && !window.confirm('This order is already confirmed or further. Save the changes anyway?')) return;
    run(async () => {
      const next = { date: day(), valid_until: day(10), data: form };
      setSaved(editing ? await update(editing.id, next) : await save(next));
      setEditing(null); window.scrollTo(0, 0);
    });
  };
  const text = (k: 'company' | 'city' | 'phone', label: string) =>
    <label>{label}<input required={k === 'company'} disabled={locked} value={d[k]} onChange={e => set({ [k]: e.target.value })} /></label>;
  const num = (value: number, on: (n: number) => void, min = 0, step = 'any') =>
    <input type="number" required min={min} step={step} disabled={locked} value={value || (min ? '' : 0)} onFocus={e => e.target.select()} onChange={e => on(Number(e.target.value))} />;

  return <main>
    <nav className="noprint"><b>MITEC</b>
      <button className={tab === 'home' ? 'on' : ''} onClick={() => setTab('home')}>Dashboard</button>
      <button className={tab === 'new' ? 'on' : ''} onClick={fresh}>+ New quotation</button>
      <button className={tab === 'orders' ? 'on' : ''} onClick={() => setTab('orders')}>Orders</button>
      <button className={tab === 'bills' ? 'on' : ''} onClick={() => setTab('bills')}>Bills</button>
      <span className="space" />
      <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? '🌙 Dark' : '☀️ Light'}</button>
      <button onClick={logout}>Log out</button>
    </nav>
    {!db && <p className="warn noprint">Demo mode: data is saved only in this browser.</p>}
    {error && <p className="warn noprint">{error}</p>}
    {tab === 'home' && <>
      <div className="hero"><div>
        <small>{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</small>
        <h1>MITEC Dashboard</h1><p>Quotations, production and delivery at a glance.</p>
        <div className="hero-actions"><button onClick={fresh}>+ New quotation</button><button onClick={() => { setFilter('all'); setSearch(''); setTab('orders'); }}>Search orders</button></div>
      </div><img src="/img/42u.jpg" alt="Server rack" /></div>
      <div className="kpis">{([['Active orders', ['confirmed', 'production', 'ready', 'dispatched']], ['Awaiting confirmation', ['quoted']], ['Delivered', ['delivered']]] as [string, Status[]][]).map(([name, sts]) => {
        const rows = quotes.filter(q => sts.includes(q.status));
        return <div key={name}><span>{name}</span><b>{rs(rows.reduce((t, q) => t + amount(q), 0))}</b><small>{rows.length} order(s)</small></div>;
      })}</div>
      <h3>Order pipeline</h3>
      <div className="cards">{flow.map(st => {
        const rows = quotes.filter(q => q.status === st);
        return <button key={st} className={'card ' + st} onClick={() => { setFilter(st); setTab('orders'); }}>
          <i aria-hidden="true">{{ quoted: '📝', confirmed: '✅', production: '🏭', ready: '📦', dispatched: '🚚', delivered: '🎉' }[st]}</i>
          <strong>{rows.length}</strong><span>{labels[st]}</span><small>{rs(rows.reduce((t, q) => t + amount(q), 0))}</small></button>;
      })}</div>
      <h3>Recent quotations</h3>{orderList(quotes.slice(0, 5))}
      <h3>Recently quoted prices</h3>
      <div className="scroll"><table><thead><tr><th>Item</th><th>Rate</th><th>Customer</th><th>Date</th></tr></thead>
        <tbody>{quotes.flatMap(q => q.data.items.map((i, n) => <tr key={q.id + '-' + n}><td>{i.name}</td><td>{rs(i.rate)}</td><td>{q.data.company}</td><td>{q.date}</td></tr>)).slice(0, 10)}</tbody></table></div>
    </>}
    {tab === 'orders' && <>
      <div>{(['all', ...flow] as const).map(f => <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>{f === 'all' ? 'All' : labels[f]}</button>)}
        <input placeholder="Search name, phone or #" value={search} onChange={e => setSearch(e.target.value)} /></div>
      {orderList(quotes.filter(q => (filter === 'all' || q.status === filter) && `${q.id} ${q.data.company} ${q.data.phone}`.toLowerCase().includes(search.toLowerCase())))}
    </>}
    {tab === 'new' && <>
    {!locked && step === 'pick' && <section className="noprint"><div className="full">
      <h3>1. Click a product to add it</h3>
      <div className="grid">{products.map(p => <button type="button" key={p} className="product" onClick={() => add({ name: p, qty: 1, rate: priceOf(p) })}>
        {image(p) && <img src={image(p)} alt="" />}<span>{p}</span><small>{priceOf(p) ? rs(priceOf(p)) : 'Enter price'}</small></button>)}</div>
      <h3>Custom order</h3>
      <div>
        <select value={custom.type} onChange={e => setCustom({ ...custom, type: e.target.value })}>{['Rack', 'Battery Casing', 'Inverter Casing', 'MPPT Casing', 'DB / Panel', 'Cable Tray', 'Other'].map(t => <option key={t}>{t}</option>)}</select>
        <input placeholder="Size (22U, 600x900)" value={custom.size} onChange={e => setCustom({ ...custom, size: e.target.value })} />
        <input placeholder="Detail: gauge, colour, door" value={custom.detail} onChange={e => setCustom({ ...custom, detail: e.target.value })} />
        <input type="number" min="1" placeholder="Price (Rs)" value={custom.rate} onChange={e => setCustom({ ...custom, rate: e.target.value })} />
        <button type="button" onClick={addCustom}>Add custom</button>
      </div>
      <div className="sticky">
        <b>{form.items.filter(i => i.name).length} item(s) selected</b>
        {form.items.map((it, n) => it.name && <div className="picked" key={n}>
          <span>{it.name}</span>
          <button type="button" aria-label="Decrease" onClick={() => setItem(n, { qty: Math.max(1, it.qty - 1) })}>−</button><b>{it.qty}</b>
          <button type="button" aria-label="Increase" onClick={() => setItem(n, { qty: it.qty + 1 })}>+</button>
          <button type="button" onClick={() => { const rest = form.items.filter((_, i) => i !== n); set({ items: rest.length ? rest : blank().items }); }}>Remove</button>
        </div>)}
        <button type="button" className="on" disabled={!form.items.some(i => i.name)} onClick={() => { setStep('details'); window.scrollTo(0, 0); }}>Continue to quotation →</button></div>
    </div></section>}
    {saved && <QuoteDoc key={`${saved.id}-${saved.history?.length ?? 0}`} q={saved} onNew={fresh} onBill={toBill}
      onEdit={() => { setForm({ ...saved.data, advancePct: saved.data.advancePct ?? 70, deliveryTime: saved.data.deliveryTime ?? '2 weeks' }); setEditing(saved); setSaved(null); setStep('details'); setError(''); }} onCopy={() => { setForm({ ...saved.data, advancePct: saved.data.advancePct ?? 70, deliveryTime: saved.data.deliveryTime ?? '2 weeks' }); setEditing(null); setSaved(null); setStep('details'); }} />}
    {!locked && step === 'details' && <form onSubmit={submit}>
      <button type="button" onClick={() => setStep('pick')}>← Add more products</button>
      {editing && <><p className="warn">Editing quotation #{editing.id}. The current version will be kept in history.</p>
        <button type="button" onClick={() => { setSaved(editing); setEditing(null); setForm(blank()); }}>Cancel edit</button></>}
      <header>
        <div><h1>MITEC ENGINEERING</h1><p>Designing The Future Today<br />Plot #71A, Shaan Chowrangi, Karachi<br />0336-1080070</p></div>
        <div><h2>Quotation</h2><p>Date: {day()}<br />Quotation #: {editing?.id ?? 'assigned on save'}<br />Valid until: {day(10)}<br />Prepared by: Noman Ayaz</p></div>
      </header>
      <section>{text('company', 'Bill to (company)')}{text('city', 'City')}{text('phone', 'Phone')}</section>
      <table><thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Amount</th><th className="noprint" /></tr></thead>
        <tbody>{d.items.map((it, n) => <tr key={n}>
          <td className="desc">{image(it.name) && <img src={image(it.name)} alt="" />}<input required list="products" disabled={locked} value={it.name} placeholder="Choose or type a product" onChange={e => setItem(n, { name: e.target.value, rate: priceOf(e.target.value) || it.rate })} /></td>
          <td>{num(it.qty, qty => setItem(n, { qty }), 1, '1')}</td>
          <td>{num(it.rate, rate => setItem(n, { rate }), 1)}</td>
          <td>{rs(it.qty * it.rate)}</td>
          <td className="noprint">{!locked && d.items.length > 1 && <button type="button" onClick={() => set({ items: d.items.filter((_, i) => i !== n) })}>✕</button>}</td>
        </tr>)}</tbody>
      </table>
      <datalist id="products">{products.map(p => <option key={p} value={p} />)}</datalist>
      {!locked && <button type="button" className="noprint" onClick={() => set({ items: [...d.items, { name: '', qty: 1, rate: 0 }] })}>+ Item</button>}
      <section><label>Sales tax %{num(d.taxPct, taxPct => set({ taxPct }))}</label><label>Delivery (Rs){num(d.delivery, delivery => set({ delivery }))}</label></section>
      <p className="total">Subtotal: {rs(sub)}<br />Tax: {rs(tax)}<br />Delivery: {rs(d.delivery)}<br /><b>TOTAL: {rs(sub + tax + d.delivery)}</b></p>
      <section><label>Advance payment %<input type="number" required min="0" max="100" value={form.advancePct ?? ''} onChange={e => set({ advancePct: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>
        <label>Delivery time<input required maxLength={40} placeholder="e.g. 2 weeks, 10 days" value={form.deliveryTime ?? ''} onChange={e => set({ deliveryTime: e.target.value })} /></label></section>
      <p>{terms(form)}</p>
      <p>Questions: Noman Ayaz, 0336-1080070. <b>Thank you for your business!</b></p>
      <div className="noprint">
        {!locked ? <button className="on" disabled={busy}>{editing ? 'Save changes' : 'Save quotation'}</button> : <>
          <button type="button" onClick={() => window.print()}>Print / PDF</button>
          <button type="button" onClick={() => { fresh(); }}>New quotation</button></>}
      </div>
    </form>}
    </>}
    <Bills active={tab === 'bills'} seed={billSeed} onSeed={() => setBillSeed(null)} />
  </main>;
}

function Root() {
  const [ok, setOk] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => { document.documentElement.dataset.theme = localStorage.getItem('theme') ?? 'light'; }, []);
  useEffect(() => db?.auth.onAuthStateChange((_, s) => setOk(!!s)).data.subscription.unsubscribe, []);
  const logout = () => { localStorage.removeItem('loginAt'); if (db) db.auth.signOut({ scope: 'local' }); else setOk(false); };
  useEffect(() => {
    if (!ok) return;
    const check = () => { if (Date.now() - Number(localStorage.getItem('loginAt') ?? 0) >= LIMIT) { setMsg('Session expired. Please sign in again.'); logout(); } };
    check();
    const timer = setInterval(check, 5000);
    return () => clearInterval(timer);
  }, [ok]);
  if (ok) return <App logout={logout} />;
  return <div className="login"><form onSubmit={async e => {
    e.preventDefault();
    if (!db) return;
    const f = new FormData(e.currentTarget);
    localStorage.setItem('loginAt', String(Date.now()));
    const { error } = await db.auth.signInWithPassword({ email: String(f.get('email')), password: String(f.get('password')) });
    setMsg(error ? 'Login failed. Check your email and password.' : '');
  }}><h1>MITEC Engineering</h1><p>Sign in to your workspace</p>
    <input name="email" type="email" placeholder="Email" autoComplete="username" required disabled={!db} />
    <input name="password" type="password" placeholder="Password" autoComplete="current-password" required disabled={!db} />
    {db ? <button className="on">Sign in</button> : <><p>Database not connected. Demo mode has no password protection.</p><button type="button" className="on" onClick={() => { localStorage.setItem('loginAt', String(Date.now())); setOk(true); }}>Enter demo</button></>}
    <p role="alert">{msg}</p></form></div>;
}
createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>);
