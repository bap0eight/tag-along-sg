// Tag Along SG: small sign-up backend. Stores posts in script properties, needs no Google permission.
const P = PropertiesService.getScriptProperties();
const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
const cut = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);
const id = () => Utilities.getUuid().replace(/-/g, '');
const DAY = 864e5;

function all(prefix) {
  const a = P.getProperties(), r = [];
  Object.keys(a).forEach(k => { if (k.indexOf(prefix) === 0) { try { r.push(JSON.parse(a[k])); } catch (e) {} } });
  return r;
}
const pub = p => ({ id: p.id, kind: p.kind, event: p.event, eventName: p.eventName, name: p.name, school: p.school, looking: p.looking, text: p.text, at: p.at, requests: (p.req || []).length });

function doGet() {
  const now = Date.now();
  return out({ ok: true, posts: all('p_').filter(p => !p.hidden && !p.closed && p.expires > now).sort((a, b) => b.at - a.at).map(pub),
    events: all('e_').filter(e => e.approved).map(e => ({ id: e.id, title: e.title, start: e.start, url: e.url, place: e.place })) });
}

function doPost(e) {
  let b; try { b = JSON.parse(e.postData.contents); } catch (x) { return out({ ok: false, error: 'Bad request' }); }
  if (b.website) return out({ ok: true });
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) return out({ ok: false, error: 'Busy, try again in a few seconds.' });
  try {
    const c = CacheService.getScriptCache(), min = 'm' + Math.floor(Date.now() / 6e4), n = Number(c.get(min) || 0);
    if (n > 30) return out({ ok: false, error: 'Too many requests, try again in a minute.' });
    c.put(min, String(n + 1), 120);
    return out(ACT[b.action] ? ACT[b.action](b) : { ok: false, error: 'Unknown action' });
  } finally { lock.releaseLock(); }
}
const load = i => { const s = P.getProperty('p_' + cut(i, 40)); return s ? JSON.parse(s) : null; };
const save = p => P.setProperty('p_' + p.id, JSON.stringify(p));
const admin = b => { const k = P.getProperty('ADMIN'); return k && b.key === k; };

const ACT = {
  post(b) {
    const name = cut(b.name, 40), text = cut(b.text, 400);
    if (!name || !text || !b.eventName) return { ok: false, error: 'Add your first name, an event and a short message.' };
    clean();
    if (all('p_').length >= 300) return { ok: false, error: 'The board is full for now.' };
    const t = Date.parse(b.eventEnd), end = isNaN(t) ? Date.now() + 45 * DAY : Math.min(t, Date.now() + 400 * DAY);
    const p = { id: id().slice(0, 12), secret: id(), kind: b.kind === 'team' ? 'team' : 'company', event: cut(b.event, 40), eventName: cut(b.eventName, 100), name, school: cut(b.school, 50), looking: cut(b.looking, 80), text, at: Date.now(), expires: end + 3 * DAY, req: [] };
    save(p); return { ok: true, id: p.id, secret: p.secret };
  },
  join(b) {
    const p = load(b.id); if (!p || p.closed || p.hidden) return { ok: false, error: 'This post is no longer open.' };
    const name = cut(b.name, 40), contact = cut(b.contact, 80);
    if (!name || !contact) return { ok: false, error: 'Add your first name and a way to reach you.' };
    if (p.req.length >= 20) return { ok: false, error: 'This post already has a lot of requests.' };
    p.req.push({ name, contact, text: cut(b.text, 200), at: Date.now() }); save(p); return { ok: true };
  },
  mine(b) { const p = load(b.id); return p && p.secret === b.secret ? { ok: true, post: pub(p), closed: !!p.closed, requests: p.req } : { ok: false, error: 'Private link not valid, or the post has expired.' }; },
  close(b) { const p = load(b.id); if (!p || p.secret !== b.secret) return { ok: false, error: 'Private link not valid.' }; P.deleteProperty('p_' + p.id); return { ok: true }; },
  report(b) { const p = load(b.id); if (p) { p.reports = (p.reports || 0) + 1; save(p); } return { ok: true }; },
  suggest(b) {
    const title = cut(b.title, 100), url = cut(b.url, 300);
    if (!title || !/^https?:\/\//.test(url)) return { ok: false, error: 'Add the event name and its link.' };
    if (all('e_').length >= 100) return { ok: false, error: 'Too many suggestions waiting.' };
    const e = { id: 's' + id().slice(0, 10), title, url, start: cut(b.start, 10), place: cut(b.place, 80), at: Date.now(), approved: false };
    P.setProperty('e_' + e.id, JSON.stringify(e)); return { ok: true };
  },
  adminList(b) { return admin(b) ? { ok: true, posts: all('p_').map(p => Object.assign(pub(p), { hidden: !!p.hidden, reports: p.reports || 0 })), events: all('e_') } : { ok: false, error: 'No' }; },
  adminHide(b) { if (!admin(b)) return { ok: false }; const p = load(b.id); if (p) { p.hidden = true; save(p); } return { ok: true }; },
  adminApprove(b) { if (!admin(b)) return { ok: false }; const k = 'e_' + cut(b.id, 20), s = P.getProperty(k); if (s) { const e = JSON.parse(s); e.approved = true; P.setProperty(k, JSON.stringify(e)); } return { ok: true }; },
  adminDrop(b) { if (!admin(b)) return { ok: false }; P.deleteProperty('e_' + cut(b.id, 20)); return { ok: true }; }
};
function clean() { all('p_').forEach(p => { if (p.expires < Date.now()) P.deleteProperty('p_' + p.id); }); }
