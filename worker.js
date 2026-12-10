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

// ديمو: مفيش أرقام تليفونات خالص، والاسم بيتحفظ كأحرف أولى بس ("منى سعيد" -> "م. س.")
const maskName = (v) =>
  String(v == null ? '' : v)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((part) => part.charAt(0) + '.')
    .join(' ');

async function api(request, env, url) {
  const path = url.pathname.replace(/\/+$/, '');
  const db = env.DB;

  if (request.method === 'OPTIONS') return json({ ok: true });

  if (path === '/api/day' && request.method === 'GET') {
    const day = clean(url.searchParams.get('date'), 10) || new Date().toISOString().slice(0, 10);
    const { results } = await db
      .prepare('SELECT id, day, slot, name, created_at FROM appointments WHERE day = ? ORDER BY slot')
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
    const name = maskName(clean(body.name, 60));

    if (!day || !SLOTS.includes(slot)) return json({ error: 'invalid_slot' }, 400);
    if (name.length < 2) return json({ error: 'name_required' }, 400);

    try {
      const info = await db
        .prepare('INSERT INTO appointments (day, slot, name) VALUES (?, ?, ?)')
        .bind(day, slot, name)
        .run();
      const appt = await db
        .prepare('SELECT id, day, slot, name, created_at FROM appointments WHERE id = ?')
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
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&display=swap" rel="stylesheet">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%230B4F3F'/%3E%3Ccircle cx='32' cy='32' r='15' fill='none' stroke='%23F5EFE4' stroke-width='4'/%3E%3Cpath d='M32 23v9l7 5' stroke='%23F5EFE4' stroke-width='4' fill='none' stroke-linecap='round'/%3E%3C/svg%3E">
<title>ميعاد — ديمو حجز مواعيد (بيانات وهمية)</title>
<meta name="robots" content="noindex,nofollow">
<meta name="description" content="صفحة تجريبية لعرض فكرة حجز المواعيد. البيانات وهمية، ومفيش أرقام تليفونات.">
<style>
  :root{
    --cream:#F5EFE4; --paper:#FFFCF6; --ink:#182B26; --muted:#7C877F;
    --green:#0B4F3F; --green-2:#12735C; --mint:#E1F2EA;
    --terra:#B85C31; --terra-soft:#FAE9DE;
    --line:#E9DFCE; --shadow:0 12px 28px rgba(24,43,38,.07);
  }
  *{box-sizing:border-box}
  .demo-bar{position:sticky;top:0;z-index:70;background:#7A2E12;color:#FFF3E8;text-align:center;
    font-size:12.5px;font-weight:600;padding:9px 14px;letter-spacing:.1px}
  .demo-bar b{font-weight:800}
  .hint{font-size:11.8px;color:#8A7C6E;line-height:1.6;margin:-2px 0 12px}
  html,body{margin:0}
  body{
    background:
      radial-gradient(900px 420px at 88% -8%, #E7F0E2 0%, rgba(231,240,226,0) 60%),
      radial-gradient(700px 380px at -10% 6%, #F8E8D9 0%, rgba(248,232,217,0) 55%),
      var(--cream);
    color:var(--ink); font-family:"Cairo","Segoe UI",Tahoma,Arial,sans-serif;
    font-size:15px; -webkit-font-smoothing:antialiased; min-height:100vh;
  }
  .wrap{max-width:1080px;margin:0 auto;padding:26px 20px 44px}
  @keyframes rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
  .top{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:16px;flex-wrap:wrap}
  .brand{display:flex;align-items:center;gap:12px}
  .mark{width:46px;height:46px;border-radius:15px;display:grid;place-items:center;background:var(--paper);
    border:1px solid var(--line);box-shadow:var(--shadow)}
  .mark b{font-size:20px;font-weight:900;color:var(--green);line-height:1}
  .brand b{display:block;font-size:17px;font-weight:800;letter-spacing:-.2px}
  .brand small{color:var(--muted);font-size:12.5px}
  .datebox{display:flex;align-items:center;gap:8px;background:var(--paper);border:1px solid var(--line);
    border-radius:14px;padding:6px 8px 6px 6px;box-shadow:var(--shadow)}
  .datebox input{border:0;background:transparent;font-family:inherit;font-size:14px;font-weight:700;
    color:var(--ink);outline:none;padding:6px 4px}
  .datebox .today{background:var(--mint);color:var(--green);border:0;border-radius:10px;padding:7px 12px;
    font-family:inherit;font-size:12.5px;font-weight:700;cursor:pointer}

  .hero{position:relative;overflow:hidden;border-radius:28px;padding:24px 26px;margin-bottom:16px;
    display:grid;grid-template-columns:1fr auto;gap:22px;align-items:center;color:#F7F3E8;
    background:linear-gradient(135deg,#0B4F3F 0%,#0F6450 55%,#0C5747 100%);
    box-shadow:0 20px 44px rgba(11,79,63,.28); animation:rise .5s ease both}
  .hero:before{content:"";position:absolute;inset-inline-start:-70px;top:-90px;width:280px;height:280px;
    border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.16),rgba(255,255,255,0) 70%)}
  .hero:after{content:"";position:absolute;inset-inline-end:26%;bottom:-120px;width:240px;height:240px;
    border-radius:50%;background:radial-gradient(circle,rgba(226,148,96,.22),rgba(226,148,96,0) 70%)}
  .hero .hi{font-size:13px;letter-spacing:.4px;opacity:.78}
  .hero h1{margin:8px 0 6px;font-size:31px;font-weight:900;letter-spacing:-.6px;line-height:1.15}
  .hero .longdate{font-size:13.5px;opacity:.85}
  .hero .chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px;position:relative}
  .chip{display:inline-flex;align-items:center;gap:7px;background:rgba(255,255,255,.12);
    border:1px solid rgba(255,255,255,.2);border-radius:999px;padding:7px 13px;font-size:12.5px}
  .chip i{width:7px;height:7px;border-radius:50%;background:#8FE3C2;display:inline-block}
  .ring{position:relative;display:grid;place-items:center;width:132px;height:132px}
  .ring svg{transform:rotate(-90deg)}
  .ring .num{position:absolute;text-align:center}
  .ring .num b{display:block;font-size:26px;font-weight:900;letter-spacing:-.5px}
  .ring .num span{font-size:11.5px;opacity:.8}

  .grid{display:grid;grid-template-columns:1.4fr .85fr;gap:16px;align-items:start}
  .card{background:var(--paper);border:1px solid var(--line);border-radius:22px;padding:18px 18px 16px;
    box-shadow:var(--shadow);animation:rise .5s ease both}
  .card .head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:14px}
  .card h2{margin:0;font-size:15.5px;font-weight:800;letter-spacing:-.2px}
  .card .head small{color:var(--muted);font-size:12px}

  .slots{display:grid;grid-template-columns:1fr 1fr;gap:9px}
  .slot{display:flex;align-items:center;gap:10px;width:100%;text-align:start;font-family:inherit;
    background:#FCF8F0;border:1px solid var(--line);border-radius:15px;padding:10px 12px;cursor:pointer;
    transition:transform .14s ease,border-color .18s ease,background .18s ease}
  .slot:hover{transform:translateY(-2px);border-color:#BBDCCB;background:#fff}
  .slot .t{font-weight:800;font-size:14.5px;letter-spacing:.2px;min-width:52px}
  .slot .who{font-size:12.5px;color:var(--muted);display:flex;align-items:center;gap:7px;flex:1;min-width:0}
  .slot .who span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .slot.free .who{color:var(--green-2)}
  .slot.taken{background:var(--terra-soft);border-color:#EFCDB9}
  .slot.taken .t{color:#8A4526}
  .slot.taken .who{color:#8A4526}
  .ava{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;font-size:11.5px;
    font-weight:800;background:#fff;color:#8A4526;border:1px solid #EFCDB9;flex:0 0 auto}
  .arrow{color:#A8B3AC;font-size:13px}

  .timeline{position:relative;padding-inline-start:16px;margin:0;list-style:none}
  .timeline:before{content:"";position:absolute;inset-inline-start:4px;top:6px;bottom:6px;width:2px;
    background:linear-gradient(#DCE9E1,#EFE2D4)}
  .timeline li{position:relative;padding:0 0 14px}
  .timeline li:last-child{padding-bottom:0}
  .timeline li:before{content:"";position:absolute;inset-inline-start:-16px;top:6px;width:9px;height:9px;
    border-radius:50%;background:var(--green-2);box-shadow:0 0 0 3px var(--paper)}
  .timeline b{display:block;font-size:13.5px;font-weight:700}
  .timeline small{color:var(--muted);font-size:11.5px}
  .empty{color:var(--muted);font-size:13px;text-align:center;padding:20px 0}
  .total{margin-top:14px;padding-top:12px;border-top:1px dashed var(--line);color:var(--muted);font-size:12.5px;
    display:flex;justify-content:space-between}
  .total b{color:var(--ink);font-size:14px}

  footer{margin-top:18px;color:#93A09A;font-size:12px;text-align:center}

  .overlay{position:fixed;inset:0;background:rgba(20,32,28,.45);display:grid;place-items:center;z-index:40;
    backdrop-filter:blur(2px);padding:18px}
  .modal{width:420px;max-width:100%;background:var(--paper);border-radius:24px;padding:22px;
    box-shadow:0 26px 60px rgba(20,32,28,.32);animation:rise .22s ease both}
  .modal .when{display:inline-flex;align-items:center;gap:8px;background:var(--mint);color:var(--green);
    border-radius:999px;padding:6px 12px;font-size:12.5px;font-weight:700;margin-bottom:12px}
  .modal h3{margin:0 0 6px;font-size:18px;font-weight:800;letter-spacing:-.3px}
  .modal p{margin:0 0 16px;color:var(--muted);font-size:13px;line-height:1.6}
  .field{display:flex;flex-direction:column;gap:6px;margin-bottom:12px}
  .field span{font-size:12.5px;color:var(--muted);font-weight:600}
  .field input{border:1px solid var(--line);background:#FCF8F0;border-radius:13px;padding:11px 13px;
    font-size:14px;font-family:inherit;color:var(--ink);width:100%;outline:none}
  .field input:focus{border-color:#BBDCCB;background:#fff}
  .actions{display:flex;gap:9px;margin-top:8px}
  .actions button{font-family:inherit;cursor:pointer;border:0;border-radius:13px;padding:11px 18px;
    font-size:14px;font-weight:700}
  .primary{background:var(--green);color:#fff;box-shadow:0 10px 22px rgba(11,79,63,.26)}
  .ghost{background:#F1EBDF;color:#5B6A63}
  .danger{background:var(--terra-soft);color:#8A4526}
  .err{background:var(--terra-soft);color:#8A4526;font-size:12.5px;padding:10px 12px;border-radius:12px;
    margin-bottom:12px}
  .toast{position:fixed;inset-inline-start:50%;bottom:26px;transform:translate(50%,20px);background:#123A31;
    color:#F7F3E8;padding:12px 20px;border-radius:14px;font-size:13.5px;opacity:0;transition:.25s;
    pointer-events:none;z-index:60}
  .toast.on{opacity:1;transform:translate(50%,0)}
  @media (max-width:880px){
    .grid{grid-template-columns:1fr}
    .slots{grid-template-columns:1fr}
    .hero{grid-template-columns:1fr}
    .hero h1{font-size:26px}
  }
</style>
</head>
<body>
<div class="demo-bar"><b>نسخة تجريبية</b> — بيانات وهمية للعرض بس · مفيش أرقام تليفونات</div>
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

function longDate(iso) {
  try {
    const [y, m, d] = iso.split('-').map(Number);
    return new Intl.DateTimeFormat('ar-EG', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    }).format(new Date(y, m - 1, d));
  } catch (e) {
    return iso;
  }
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'صباح الخير';
  if (h < 18) return 'مساء الخير';
  return 'مساء الخير';
}

function Ring({ booked, total }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const rate = total ? booked / total : 0;
  return html\`
    <div className="ring">
      <svg width="132" height="132" viewBox="0 0 132 132">
        <circle cx="66" cy="66" r=\${r} fill="none" stroke="rgba(255,255,255,.18)" stroke-width="10" />
        <circle cx="66" cy="66" r=\${r} fill="none" stroke="#8FE3C2" stroke-width="10" stroke-linecap="round"
          stroke-dasharray=\${c} stroke-dashoffset=\${c * (1 - rate)} />
      </svg>
      <div className="num"><b>\${booked}/\${total}</b><span>مواعيد محجوزة</span></div>
    </div>
  \`;
}

function App() {
  const [date, setDate] = useState(todayISO());
  const [day, setDay] = useState(null);
  const [recent, setRecent] = useState({ recent: [], total: 0 });
  const [picked, setPicked] = useState(null);
  const [form, setForm] = useState({ name: '' });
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
    setForm({ name: '' });
    setError('');
    setPicked({ mode: 'book', slot });
  };

  const book = async () => {
    if (form.name.trim().length < 2) { setError('اكتب اسم للعرض (حرفين على الأقل)'); return; }
    setBusy(true);
    setError('');
    const res = await fetch('/api/appointments', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ date, slot: picked.slot.time, name: form.name })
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
  const isToday = date === todayISO();

  return html\`
    <div className="wrap">
      <div className="top">
        <div className="brand">
          <div className="mark"><b>م</b></div>
          <div>
            <b>ميعاد</b>
            <small>ديمو · الحجز بيتم على السيرفر ببيانات وهمية</small>
          </div>
        </div>
        <div className="datebox">
          <input type="date" value=\${date} onChange=\${(e) => setDate(e.target.value)} />
          \${!isToday && html\`<button className="today" onClick=\${() => setDate(todayISO())}>النهاردة</button>\`}
        </div>
      </div>

      <div className="hero">
        <div>
          <div className="hi">\${greeting()} · أهلاً بيك</div>
          <h1>مواعيد عيادة النور</h1>
          <div className="longdate">\${longDate(date)}</div>
          <div className="chips">
            <span className="chip"><i></i> \${free} ميعاد متاح</span>
            <span className="chip">\${booked} محجوز</span>
            <span className="chip">الدوام على فترتين</span>
          </div>
        </div>
        <\${Ring} booked=\${booked} total=\${total} />
      </div>

      <div className="grid">
        <div className="card">
          <div className="head">
            <h2>جدول اليوم</h2>
            <small>اضغط على أي ميعاد فاضي تحجزه</small>
          </div>
          \${!loaded ? html\`<div className="empty">جاري التحميل…</div>\` : html\`
            <div className="slots">
              \${slots.map((slot) => html\`
                <button
                  type="button"
                  key=\${slot.time}
                  className=\${'slot ' + (slot.appt ? 'taken' : 'free')}
                  onClick=\${() => openSlot(slot)}
                >
                  <span className="t">\${slot.time}</span>
                  <span className="who">
                    \${slot.appt ? html\`<span className="ava">\${slot.appt.name.trim().charAt(0)}</span>\` : null}
                    <span>\${slot.appt ? slot.appt.name : 'متاح'}</span>
                  </span>
                  <span className="arrow">\${slot.appt ? '›' : '+'}</span>
                </button>
              \`)}
            </div>
          \`}
        </div>

        <div className="card">
          <div className="head">
            <h2>آخر الحجوزات</h2>
            <small>مباشرة من الداتابيز</small>
          </div>
          \${recent.recent.length === 0
            ? html\`<div className="empty">مفيش حجوزات لسه</div>\`
            : html\`
              <ul className="timeline">
                \${recent.recent.map((r) => html\`
                  <li key=\${r.id}>
                    <b>\${r.name}</b>
                    <small>\${r.day} · الساعة \${r.slot}</small>
                  </li>
                \`)}
              </ul>
            \`}
          <div className="total">
            <span>إجمالي الحجوزات</span>
            <b>\${recent.total}</b>
          </div>
        </div>
      </div>

      <footer>نسخة تجريبية · React + Cloudflare Worker + D1 · اعمل refresh بعد الحجز، هتلاقي الميعاد لسه محجوز</footer>

      \${picked && html\`
        <div className="overlay" onClick=\${(e) => { if (e.target.classList.contains('overlay')) setPicked(null); }}>
          <div className="modal">
            <div className="when">\${longDate(date)} · \${picked.slot.time}</div>
            \${picked.mode === 'book' ? html\`
              <h3>احجز الميعاد ده</h3>
              <p>الحجز بيتسجل في الداتابيز على السيرفر، وأي حد يفتح الصفحة هيشوف الميعاد محجوز.</p>
              \${error && html\`<div className="err">\${error}</div>\`}
              <label className="field">
                <span>اسم للعرض</span>
                <input value=\${form.name} autoFocus
                  onInput=\${(e) => setForm({ ...form, name: e.target.value })} placeholder="مثال: منى سعيد" />
              </label>
              <div className="hint">
                مش بناخد أرقام تليفونات، والاسم بيتحفظ كأحرف أولى بس — «منى سعيد» بتتخزن «م. س.».
              </div>
              <div className="actions">
                <button className="primary" onClick=\${book} disabled=\${busy}>\${busy ? 'بيحجز…' : 'تأكيد الحجز'}</button>
                <button className="ghost" onClick=\${() => setPicked(null)}>إلغاء</button>
              </div>
            \` : html\`
              <h3>الميعاد محجوز</h3>
              <p>محجوز باسم \${picked.slot.appt.name} · الأسماء بتتعرض كأحرف أولى للحفاظ على الخصوصية</p>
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
