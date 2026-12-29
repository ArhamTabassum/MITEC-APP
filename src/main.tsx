import { FormEvent, StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Data, Item, Quote, Status, db, list, save, setStatus } from './store';
import { products, image } from './products';
import { fixedPrices } from './prices';
import './style.css';

const day = (add = 0) => { const d = new Date(); d.setDate(d.getDate() + add); return d.toLocaleDateString('en-CA'); };
const rs = (n: number) => 'Rs ' + Math.round(n).toLocaleString('en-PK');
const blank = (): Data => ({ company: '', city: '', phone: '', items: [{ name: '', qty: 1, rate: 0 }], taxPct: 0, delivery: 0,
  notes: '70% payment after the confirmation of order, remaining before the complete delivery. Delivery time approx. 2 weeks. All products will be guaranteed.' });

const flow: Status[] = ['quoted', 'confirmed', 'production', 'ready', 'dispatched', 'delivered'];
const labels: Record<Status, string> = { quoted: 'Quoted', confirmed: 'Confirmed', production: 'In Production', ready: 'Ready', dispatched: 'Dispatched', delivered: 'Delivered' };

function QuoteDoc({ q, onCopy, onNew }: { q: Quote; onCopy: () => void; onNew: () => void }) {
  const d = q.data;
  const sub = d.items.reduce((s, i) => s + Math.round(i.qty * i.rate), 0);
  const tax = Math.round(sub * d.taxPct / 100);
  useEffect(() => {
    const items = d.items.slice(0, 3).map(i => `${i.name} x${i.qty}`).join(', ') + (d.items.length > 3 ? ` and ${d.items.length - 3} more` : '');
    document.title = `${d.company} - ${items}`.replace(/[\\/:*?"<>|]/g, ' ').slice(0, 150);
    return () => { document.title = 'MITEC Quotation'; };
  }, [q]);
  return <>
    <div className="noprint actions">
      <button className="on" onClick={() => window.print()}>Download PDF / Print</button>
      <button onClick={onCopy}>Copy as new</button><button onClick={onNew}>New quotation</button>
    </div>
    <article className="doc">
      <div className="doc-client">{d.company}</div>
      <div className="doc-head">
        <div><h1>MITEC ENGINEERING</h1><i>Designing THE Future Today</i><p>Plot #71A, Shaan Chowrangi, Karachi<br />Phone: 0336-1080070</p></div>
        <div><h2>QUOTATION</h2><dl><dt>Quotation #</dt><dd>{q.id}</dd><dt>Date</dt><dd>{q.date}</dd><dt>Valid until</dt><dd>{q.valid_until}</dd><dt>Prepared by</dt><dd>Noman Ayaz</dd></dl></div>
      </div>
      <div className="bill"><h3>BILL TO</h3><b>{d.company}</b>{d.city && <div>{d.city}</div>}{d.phone && <div>{d.phone}</div>}</div>
      <table><thead><tr><th>#</th><th>DESCRIPTION</th><th>QTY</th><th>RATE</th><th>AMOUNT</th></tr></thead>
        <tbody>{d.items.map((i, n) => <tr key={n}><td>{n + 1}</td><td>{image(i.name) && <img src={image(i.name)} alt="" />}{i.name}</td><td>{i.qty}</td><td>{rs(i.rate)}</td><td>{rs(i.qty * i.rate)}</td></tr>)}</tbody></table>
      <div className="sums"><span>Subtotal</span><span>{rs(sub)}</span>
        {tax > 0 && <><span>Sales tax ({d.taxPct}%)</span><span>{rs(tax)}</span></>}
        {d.delivery > 0 && <><span>Delivery</span><span>{rs(d.delivery)}</span></>}
        <b>TOTAL</b><b>{rs(sub + tax + d.delivery)}</b></div>
      <div className="terms"><h3>TERMS AND CONDITIONS</h3><p>{d.notes}</p></div>
      <footer>If you have any questions concerning this quotation, contact Noman Ayaz, 0336-1080070.<br /><b>THANK YOU FOR YOUR BUSINESS!</b></footer>
    </article>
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
  const [tab, setTab] = useState<'home' | 'new' | 'orders'>('home');
  const [step, setStep] = useState<'pick' | 'details'>('pick');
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
  const open = (q: Quote) => { setSaved(q); setTab('new'); };
  const fresh = () => { setSaved(null); setForm(blank()); setStep('pick'); setError(''); setTab('new'); window.scrollTo(0, 0); };
  const orderList = (rows: Quote[]) => rows.length === 0 ? <p>No records yet.</p> : <div className="scroll"><table>
    <thead><tr><th>#</th><th>Customer</th><th>Date</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead>
    <tbody>{rows.map(q => <tr key={q.id}>
      <td><button onClick={() => open(q)}>#{q.id}</button></td><td>{q.data.company}</td><td>{q.date}</td><td>{rs(amount(q))}</td>
      <td><span className={'badge ' + q.status}>{labels[q.status]}</span></td>
      <td>{q.status !== 'delivered' && <button disabled={busy} onClick={() => {
        const next = flow[flow.indexOf(q.status) + 1];
        if (window.confirm(`Move #${q.id} to ${labels[next]}? This cannot be undone.`)) run(() => setStatus(q.id, next));
      }}>Move to {labels[flow[flow.indexOf(q.status) + 1]]}</button>}</td>
    </tr>)}</tbody></table></div>;
  const submit = (e: FormEvent) => { e.preventDefault(); run(async () => setSaved(await save({ date: day(), valid_until: day(10), data: form }))); };
  const text = (k: 'company' | 'city' | 'phone', label: string) =>
    <label>{label}<input required={k === 'company'} disabled={locked} value={d[k]} onChange={e => set({ [k]: e.target.value })} /></label>;
  const num = (value: number, on: (n: number) => void, min = 0, step = 'any') =>
    <input type="number" required min={min} step={step} disabled={locked} value={value || (min ? '' : 0)} onFocus={e => e.target.select()} onChange={e => on(Number(e.target.value))} />;

  return <main>
    <nav className="noprint"><b>MITEC</b>
      <button className={tab === 'home' ? 'on' : ''} onClick={() => setTab('home')}>Dashboard</button>
      <button className={tab === 'new' ? 'on' : ''} onClick={fresh}>+ New quotation</button>
      <button className={tab === 'orders' ? 'on' : ''} onClick={() => setTab('orders')}>Orders</button>
      <span className="space" />
      <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? '🌙 Dark' : '☀️ Light'}</button>
      <button onClick={logout}>Log out</button>
    </nav>
    {!db && <p className="warn noprint">Demo mode: data is saved only in this browser.</p>}
    {error && <p className="warn noprint">{error}</p>}
    {tab === 'home' && <>
      <div className="hero"><div><h1>Welcome to MITEC</h1><p>Quotations, production and delivery in one place.</p><button onClick={fresh}>Create quotation</button></div><img src="/img/42u.jpg" alt="Server rack" /></div>
      <div className="cards">{flow.map(st => {
        const rows = quotes.filter(q => q.status === st);
        return <button key={st} className={'card ' + st} onClick={() => { setFilter(st); setTab('orders'); }}>
          {labels[st]}<strong>{rows.length}</strong>{rs(rows.reduce((t, q) => t + amount(q), 0))}</button>;
      })}</div>
      <p>Active orders: <b>{quotes.filter(q => q.status !== 'quoted' && q.status !== 'delivered').length}</b> · Total orders: <b>{quotes.filter(q => q.status !== 'quoted').length}</b></p>
      <h3>Recent quotations</h3>{orderList(quotes.slice(0, 5))}
      <h3>Recently quoted prices</h3>
      <div className="scroll"><table><thead><tr><th>Item</th><th>Rate</th><th>Customer</th><th>Date</th></tr></thead>
        <tbody>{quotes.flatMap(q => q.data.items.map((i, n) => <tr key={q.id + '-' + n}><td>{i.name}</td><td>{rs(i.rate)}</td><td>{q.data.company}</td><td>{q.date}</td></tr>)).slice(0, 10)}</tbody></table></div>
    </>}
    {tab === 'orders' && <>
      <div>{(['all', ...flow] as const).map(f => <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>{f === 'all' ? 'All' : labels[f]}</button>)}
        <input placeholder="Search customer or #" value={search} onChange={e => setSearch(e.target.value)} /></div>
      {orderList(quotes.filter(q => (filter === 'all' || q.status === filter) && `${q.id} ${q.data.company}`.toLowerCase().includes(search.toLowerCase())))}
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
      <div className="sticky"><b>{form.items.filter(i => i.name).length} item(s) selected</b>
        <button type="button" className="on" onClick={() => { setStep('details'); window.scrollTo(0, 0); }}>Continue to quotation →</button></div>
    </div></section>}
    {saved && <QuoteDoc q={saved} onNew={fresh} onCopy={() => { setForm(saved.data); setSaved(null); setStep('details'); }} />}
    {!locked && step === 'details' && <form onSubmit={submit}>
      <button type="button" onClick={() => setStep('pick')}>← Add more products</button>
      <header>
        <div><h1>MITEC ENGINEERING</h1><p>Designing THE Future Today<br />Plot #71A, Shaan Chowrangi, Karachi<br />0336-1080070</p></div>
        <div><h2>Quotation</h2><p>Date: {day()}<br />Quotation #: assigned on save<br />Valid until: {day(10)}<br />Prepared by: Noman Ayaz</p></div>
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
      <p>{d.notes}</p>
      <p>Questions: Noman Ayaz, 0336-1080070. <b>Thank you for your business!</b></p>
      <div className="noprint">
        {!locked ? <button disabled={busy}>Save quotation</button> : <>
          <button type="button" onClick={() => window.print()}>Print / PDF</button>
          <button type="button" onClick={() => { fresh(); }}>New quotation</button></>}
      </div>
    </form>}
    </>}
  </main>;
}

function Root() {
  const [ok, setOk] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => { document.documentElement.dataset.theme = localStorage.getItem('theme') ?? 'light'; }, []);
  useEffect(() => db?.auth.onAuthStateChange((_, s) => setOk(!!s)).data.subscription.unsubscribe, []);
  if (ok) return <App logout={() => { if (db) db.auth.signOut(); else setOk(false); }} />;
  return <div className="login"><form onSubmit={async e => {
    e.preventDefault();
    if (!db) return;
    const f = new FormData(e.currentTarget);
    const { error } = await db.auth.signInWithPassword({ email: String(f.get('email')), password: String(f.get('password')) });
    setMsg(error ? 'Login failed. Check your email and password.' : '');
  }}><h1>MITEC Engineering</h1><p>Sign in to your workspace</p>
    <input name="email" type="email" placeholder="Email" autoComplete="username" required disabled={!db} />
    <input name="password" type="password" placeholder="Password" autoComplete="current-password" required disabled={!db} />
    {db ? <button className="on">Sign in</button> : <><p>Database not connected. Demo mode has no password protection.</p><button type="button" className="on" onClick={() => setOk(true)}>Enter demo</button></>}
    <p role="alert">{msg}</p></form></div>;
}
createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>);
