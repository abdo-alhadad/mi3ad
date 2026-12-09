// ميعاد — API + واجهة على Cloudflare Worker، والبيانات في D1

const SLOTS = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30', '17:00', '17:30', '18:00', '18:30', '19:00', '19:30'];

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type',
      'access-control-allow-methods': 'GET,POST,DELETE,OPTIONS'
    }
  });

const clean = (v, max) => String(v == null ? '' : v).trim().slice(0, max);

async function api(request, env, url) {
  const path = url.pathname.replace(/\/+$/, '');
  const db = env.DB;

  if (request.method === 'OPTIONS') return json({ ok: true });

  if (path === '/api/day' && request.method === 'GET') {
    const day = clean(url.searchParams.get('date'), 10) || new Date().toISOString().slice(0, 10);
    const { results } = await db
      .prepare('SELECT id, day, slot, name, phone, created_at FROM appointments WHERE day = ? ORDER BY slot')
      .bind(day)
      .all();
    const bySlot = {};
    results.forEach((r) => { bySlot[r.slot] = r; });
    const slots = SLOTS.map((time) => ({ time, appt: bySlot[time] || null }));
    return json({ date: day, slots, booked: results.length, total: SLOTS.length });
  }

  if (path === '/api/appointments' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const day = clean(body.date, 10);
    const slot = clean(body.slot, 5);
    const name = clean(body.name, 60);
    const phone = clean(body.phone, 20);

    if (!day || !SLOTS.includes(slot)) return json({ error: 'invalid_slot' }, 400);
    if (name.length < 3) return json({ error: 'name_required' }, 400);

    try {
      const info = await db
        .prepare('INSERT INTO appointments (day, slot, name, phone) VALUES (?, ?, ?, ?)')
        .bind(day, slot, name, phone)
        .run();
      const appt = await db
        .prepare('SELECT id, day, slot, name, phone, created_at FROM appointments WHERE id = ?')
        .bind(info.meta.last_row_id)
        .first();
      return json(appt, 201);
    } catch (err) {
      if (String(err).includes('UNIQUE')) return json({ error: 'slot_taken' }, 409);
      throw err;
    }
  }

  if (path.startsWith('/api/appointments/') && request.method === 'DELETE') {
    const id = Number(path.split('/').pop());
    if (!id) return json({ error: 'bad_id' }, 400);
    await db.prepare('DELETE FROM appointments WHERE id = ?').bind(id).run();
    return json({ ok: true, id });
  }

  if (path === '/api/recent' && request.method === 'GET') {
    const { results } = await db
      .prepare('SELECT id, day, slot, name, created_at FROM appointments ORDER BY id DESC LIMIT 6')
      .all();
    const total = await db.prepare('SELECT COUNT(*) AS c FROM appointments').first();
    return json({ recent: results, total: total.c });
  }

  return json({ error: 'not_found' }, 404);
}

const PAGE = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%230f766e'/%3E%3Cpath d='M18 33l9 9 19-19' stroke='%23fff' stroke-width='7' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E">
<title>ميعاد — حجز مواعيد العيادة</title>
<style>
  :root{
    --bg:#f4f6fb; --card:#fff; --ink:#0e1729; --muted:#6b7a90; --line:#e6e9f2;
    --brand:#0f766e; --brand-soft:#e6f4f1; --amber:#b45309; --amber-soft:#fdf1e0;
    --red:#b91c1c; --red-soft:#fdecec; --shadow:0 10px 30px rgba(16,24,40,.06);
  }
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--ink);
    font-family:"Segoe UI","Noto Sans Arabic",Tahoma,Arial,sans-serif;font-size:15px}
  .wrap{max-width:1060px;margin:0 auto;padding:26px 22px 40px}
  header{display:flex;align-items:center;justify-content:space-between;gap:18px;margin-bottom:18px;flex-wrap:wrap}
  .brand{display:flex;align-items:center;gap:12px}
  .logo{width:46px;height:46px;border-radius:14px;display:grid;place-items:center;font-size:22px;font-weight:700;color:#fff;
    background:linear-gradient(135deg,#0f766e,#14b8a6);box-shadow:0 10px 24px rgba(15,118,110,.28)}
  h1{margin:0;font-size:22px;letter-spacing:-.2px}
  .sub{margin:3px 0 0;color:var(--muted);font-size:13px}
  .datebox{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid var(--line);
    border-radius:12px;padding:9px 14px;box-shadow:var(--shadow)}
  .datebox input{border:0;font-family:inherit;font-size:14px;color:var(--ink);background:transparent;outline:none}
  .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:16px}
  .stat{background:#fff;border:1px solid #eef1f8;border-radius:15px;padding:14px 16px;box-shadow:var(--shadow)}
  .stat b{display:block;font-size:24px;letter-spacing:-.5px;margin-top:4px}
  .stat span{color:var(--muted);font-size:12.5px}
  .cols{display:grid;grid-template-columns:1.5fr 1fr;gap:14px;align-items:start}
  .card{background:#fff;border:1px solid #eef1f8;border-radius:16px;padding:18px;box-shadow:var(--shadow)}
  .card h2{margin:0 0 14px;font-size:15.5px}
  .slots{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
  .slot{border:1px solid var(--line);background:#fbfcff;border-radius:13px;padding:12px 10px;text-align:center;
    cursor:pointer;transition:transform .12s,border-color .2s,background .2s;font-family:inherit}
  .slot:hover{transform:translateY(-2px);border-color:#bfe6e0}
  .slot .t{font-weight:700;font-size:15px}
  .slot .s{font-size:11.5px;color:var(--muted);margin-top:4px}
  .slot.free .s{color:var(--brand)}
  .slot.taken{background:var(--amber-soft);border-color:#f3d7ac;cursor:pointer}
  .slot.taken .s{color:var(--amber);font-weight:600}
  .slot.mine{background:var(--brand-soft);border-color:#b8e3db}
  .slot.mine .s{color:var(--brand);font-weight:600}
  .recent{display:flex;flex-direction:column;gap:9px}
  .row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;
    border:1px solid var(--line);border-radius:12px;background:#fbfcff;font-size:13.5px}
  .row small{color:var(--muted);font-size:12px}
  .pill{font-size:11.5px;padding:4px 10px;border-radius:999px;background:var(--brand-soft);color:var(--brand)}
  .empty{color:var(--muted);font-size:13px;text-align:center;padding:18px 0}
  .overlay{position:fixed;inset:0;background:rgba(13,21,38,.45);display:grid;place-items:center;z-index:40}
  .modal{width:400px;background:#fff;border-radius:18px;padding:20px;box-shadow:0 24px 60px rgba(13,21,38,.3)}
  .modal h3{margin:0 0 4px;font-size:17px}
  .modal p{margin:0 0 16px;color:var(--muted);font-size:13px}
  .field{display:flex;flex-direction:column;gap:6px;margin-bottom:12px}
  .field span{font-size:12.5px;color:var(--muted)}
  .field input{border:1px solid var(--line);background:#f8f9fd;border-radius:11px;padding:10px 12px;
    font-size:14px;font-family:inherit;color:var(--ink);width:100%}
  .actions{display:flex;gap:10px;justify-content:flex-start;margin-top:6px}
  button{font-family:inherit;cursor:pointer;border:0;border-radius:11px;padding:10px 18px;font-size:14px}
  .primary{background:var(--brand);color:#fff;box-shadow:0 8px 18px rgba(15,118,110,.25)}
  .ghost{background:#f1f3f9;color:#42506b}
  .danger{background:var(--red-soft);color:var(--red)}
  .err{background:var(--red-soft);color:var(--red);font-size:13px;padding:10px 12px;border-radius:10px;margin-bottom:12px}
  .toast{position:fixed;inset-inline-start:50%;bottom:26px;transform:translate(50%,20px);background:#0d1526;color:#fff;
    padding:12px 20px;border-radius:12px;font-size:13.5px;opacity:0;transition:.25s;pointer-events:none;z-index:60}
  .toast.on{opacity:1;transform:translate(50%,0)}
  footer{margin-top:16px;color:var(--muted);font-size:12.5px;text-align:center}
  .hint{font-size:13px;color:var(--muted)}
  .total-line{margin-top:14px;color:var(--muted);font-size:12.5px}
  .strong{color:var(--ink)}
  @media (max-width:900px){.cols{grid-template-columns:1fr}.slots{grid-template-columns:repeat(3,1fr)}}
</style>
</head>
<body>
<div id="root"></div>
<script type="module">
import React, { useState, useEffect, useCallback } from 'https://esm.sh/react@18.2.0';
import { createRoot } from 'https://esm.sh/react-dom@18.2.0/client';
import htm from 'https://esm.sh/htm@3.1.1';

const html = htm.bind(React.createElement);

function todayISO() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

function App() {
  const [date, setDate] = useState(todayISO());
  const [day, setDay] = useState(null);
  const [recent, setRecent] = useState({ recent: [], total: 0 });
  const [picked, setPicked] = useState(null);
  const [form, setForm] = useState({ name: '', phone: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [loaded, setLoaded] = useState(false);

  const flash = (msg) => {
    setToast(msg);
    window.clearTimeout(flash.t);
    flash.t = window.setTimeout(() => setToast(''), 2400);
  };

  const load = useCallback(async (d) => {
    const res = await fetch('/api/day?date=' + encodeURIComponent(d));
    const data = await res.json();
    setDay(data);
    const r = await fetch('/api/recent');
    setRecent(await r.json());
    setLoaded(true);
  }, []);

  useEffect(() => { load(date); }, [date, load]);

  const openSlot = (slot) => {
    if (slot.appt) {
      setPicked({ mode: 'view', slot });
      return;
    }
    setForm({ name: '', phone: '' });
    setError('');
    setPicked({ mode: 'book', slot });
  };

  const book = async () => {
    if (form.name.trim().length < 3) { setError('اكتب اسم المريض (3 حروف على الأقل)'); return; }
    setBusy(true);
    setError('');
    const res = await fetch('/api/appointments', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ date, slot: picked.slot.time, name: form.name, phone: form.phone })
    });
    setBusy(false);
    if (res.status === 409) { setError('الميعاد ده اتحجز من حد تاني، اختار ميعاد غيره'); await load(date); return; }
    if (!res.ok) { setError('حصلت مشكلة، جرب تاني'); return; }
    setPicked(null);
    await load(date);
    flash('تم حجز الميعاد ' + picked.slot.time);
  };

  const cancel = async () => {
    setBusy(true);
    await fetch('/api/appointments/' + picked.slot.appt.id, { method: 'DELETE' });
    setBusy(false);
    setPicked(null);
    await load(date);
    flash('تم إلغاء الحجز');
  };

  const slots = day ? day.slots : [];
  const booked = day ? day.booked : 0;
  const total = day ? day.total : 0;
  const free = total - booked;
  const rate = total ? Math.round((booked / total) * 100) : 0;

  return html\`
    <div className="wrap">
      <header>
        <div className="brand">
          <div className="logo">م</div>
          <div>
            <h1>ميعاد</h1>
            <p className="sub">حجز مواعيد عيادة النور · البيانات محفوظة على السيرفر</p>
          </div>
        </div>
        <div className="datebox">
          <span className="hint">اليوم</span>
          <input type="date" value=\${date} onChange=\${(e) => setDate(e.target.value)} />
        </div>
      </header>

      <div className="stats">
        <div className="stat"><span>إجمالي المواعيد</span><b>\${total}</b></div>
        <div className="stat"><span>محجوز</span><b>\${booked}</b></div>
        <div className="stat"><span>متاح</span><b>\${free}</b></div>
      </div>

      <div className="cols">
        <div className="card">
          <h2>مواعيد \${date}</h2>
          \${!loaded ? html\`<div className="empty">جاري التحميل…</div>\` : html\`
            <div className="slots">
              \${slots.map((slot) => html\`
                <div
                  key=\${slot.time}
                  className=\${'slot ' + (slot.appt ? 'taken' : 'free')}
                  onClick=\${() => openSlot(slot)}
                  title=\${slot.appt ? slot.appt.name : 'اضغط للحجز'}
                >
                  <div className="t">\${slot.time}</div>
                  <div className="s">\${slot.appt ? slot.appt.name : 'متاح'}</div>
                </div>
              \`)}
            </div>
          \`}
        </div>

        <div className="card">
          <h2>آخر الحجوزات على السيرفر</h2>
          <div className="recent">
            \${recent.recent.length === 0
              ? html\`<div className="empty">مفيش حجوزات لسه</div>\`
              : recent.recent.map((r) => html\`
                  <div className="row" key=\${r.id}>
                    <div>
                      <div>\${r.name}</div>
                      <small>\${r.day} · \${r.slot}</small>
                    </div>
                    <span className="pill">\${r.id}</span>
                  </div>
                \`)}
          </div>
          <div className="total-line">
            إجمالي الحجوزات في الداتابيز: <b className="strong">\${recent.total}</b>
          </div>
        </div>
      </div>

      <footer>React + Cloudflare Worker + D1 · اضغط على ميعاد فاضي تحجزه، واعمل refresh، هتلاقيه لسه محجوز</footer>

      \${picked && html\`
        <div className="overlay" onClick=\${(e) => { if (e.target.classList.contains('overlay')) setPicked(null); }}>
          <div className="modal">
            \${picked.mode === 'book' ? html\`
              <h3>حجز ميعاد \${picked.slot.time}</h3>
              <p>الميعاد بيتحفظ على السيرفر، وأي حد يفتح الصفحة هيشوفه محجوز.</p>
              \${error && html\`<div className="err">\${error}</div>\`}
              <label className="field">
                <span>اسم المريض</span>
                <input value=\${form.name} autoFocus
                  onInput=\${(e) => setForm({ ...form, name: e.target.value })} placeholder="مثال: محمد حسن" />
              </label>
              <label className="field">
                <span>الموبايل</span>
                <input value=\${form.phone}
                  onInput=\${(e) => setForm({ ...form, phone: e.target.value })} placeholder="01xxxxxxxxx" />
              </label>
              <div className="actions">
                <button className="primary" onClick=\${book} disabled=\${busy}>\${busy ? 'بيحجز…' : 'تأكيد الحجز'}</button>
                <button className="ghost" onClick=\${() => setPicked(null)}>إلغاء</button>
              </div>
            \` : html\`
              <h3>ميعاد محجوز · \${picked.slot.time}</h3>
              <p>محجوز باسم \${picked.slot.appt.name}\${picked.slot.appt.phone ? ' · ' + picked.slot.appt.phone : ''}</p>
              <div className="actions">
                <button className="danger" onClick=\${cancel} disabled=\${busy}>إلغاء الحجز</button>
                <button className="ghost" onClick=\${() => setPicked(null)}>إغلاق</button>
              </div>
            \`}
          </div>
        </div>
      \`}

      <div className=\${'toast' + (toast ? ' on' : '')}>\${toast}</div>
    </div>
  \`;
}

createRoot(document.getElementById('root')).render(html\`<\${App} />\`);
</script>
</body>
</html>`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/api/')) return await api(request, env, url);
      if (url.pathname === '/' || url.pathname === '/index.html') {
        return new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8' } });
      }
      return new Response('Not found', { status: 404 });
    } catch (err) {
      return json({ error: String(err) }, 500);
    }
  }
};
