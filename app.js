(() => {
  const $ = s => document.querySelector(s);
  const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v); } n.append(...kids.filter(k => k != null && k !== false)); return n; };
  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const d = s => new Date(s + 'T00:00:00Z');
  const today = () => new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);
  const safe = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : '#'; } catch { return '#'; } };
  let events = [], posts = [], filter = 'All', online = true;

  const store = { get: () => { try { return JSON.parse(localStorage.getItem('tagalong') || '[]'); } catch { return []; } }, set: v => { try { localStorage.setItem('tagalong', JSON.stringify(v)); } catch {} } };
  async function send(body) {
    try { const r = await fetch(API, { method: 'POST', body: JSON.stringify(body) }); return await r.json(); }
    catch { return { ok: false, error: 'Could not reach the server. Check your connection and try again.' }; }
  }
  const FILTERS = { All: () => true, Hackathons: e => e.type === 'Hackathon', Meetups: e => e.type === 'Meetup' || e.type === 'Workshop', Conferences: e => e.type === 'Conference', Pitches: e => e.type === 'Pitch' || e.type === 'Competition', Free: e => e.price === 'Free', 'French community': e => e.french };

  function drawFilters() { $('#filters').replaceChildren(...Object.keys(FILTERS).map(f => el('button', { type: 'button', 'aria-pressed': String(f === filter), onclick: () => { filter = f; drawFilters(); drawEvents(); } }, f))); }
  function range(e) { const a = d(e.start), b = e.end && d(e.end); if (!b) return DAYS[a.getUTCDay()]; return 'to ' + b.getUTCDate() + (b.getUTCMonth() !== a.getUTCMonth() ? ' ' + MONTHS[b.getUTCMonth()].slice(0, 3) : ''); }

  function drawEvents() {
    const shown = events.filter(FILTERS[filter]).filter(e => !e.start || (e.end || e.start) >= today()).sort((a, b) => (a.start || '9999').localeCompare(b.start || '9999'));
    if (!shown.length) return $('#list').replaceChildren(el('p', { class: 'quiet' }, 'Nothing here right now. Know one? Suggest it.'));
    const out = []; let month = '', box;
    for (const e of shown) {
      const s = e.start ? d(e.start) : null, m = s ? MONTHS[s.getUTCMonth()] + ' ' + s.getUTCFullYear() : 'Date to be confirmed';
      if (m !== month) { box = el('section', { class: 'panel' }, el('h2', { class: 'month' }, m)); out.push(box); month = m; }
      const n = posts.filter(p => p.event === e.id).length;
      box.append(el('article', { class: 'ev' },
        el('div', { class: 'day' }, s ? String(s.getUTCDate()) : '?', el('small', {}, s ? range(e) : '')),
        el('div', {}, el('h3', {}, el('a', { href: safe(e.url), target: '_blank', rel: 'noopener' }, e.title)),
          el('p', { class: 'meta' }, [e.time, e.place].filter(Boolean).join(', ')),
          e.text && el('p', { class: 'txt' }, e.text), e.note && el('p', { class: 'note' }, e.note), el('p', { class: 'more' }, el('a', { href: safe(e.url), target: '_blank', rel: 'noopener' }, 'Official page'))),
        el('div', { class: 'side' }, e.price && el('strong', {}, e.price),
          el('button', { class: 'btn line', type: 'button', onclick: () => postForm(e.id) }, 'Go with someone'),
          n ? el('a', { class: 'count', href: '#people' }, n === 1 ? '1 person looking' : n + ' people looking') : null)));
    }
    $('#list').replaceChildren(...out);
  }

  function drawPosts() {
    const mine = new Set(store.get().map(x => x.id));
    if (!online) return $('#board').replaceChildren(el('div', { class: 'empty' }, el('p', {}, 'The posts could not be loaded. The events above still work.'), el('button', { class: 'btn line', type: 'button', onclick: loadPosts }, 'Try again')));
    if (!posts.length) return $('#board').replaceChildren(el('div', { class: 'empty' }, el('p', {}, 'No one has posted yet. Going to something in January? Be the first and let people join you.'), el('button', { class: 'btn', type: 'button', onclick: () => postForm() }, 'Post that you are going')));
    $('#board').replaceChildren(...posts.map(p => el('article', { class: 'post' },
      el('div', {}, el('h3', {}, p.name + (p.kind === 'team' ? ' is building a team for ' : ' is going to ') + p.eventName),
        el('p', { class: 'meta' }, [p.school, p.looking && 'Looking for: ' + p.looking].filter(Boolean).join('. ')),
        el('p', { class: 'say' }, p.text),
        !mine.has(p.id) && el('button', { class: 'linkbtn report', type: 'button', onclick: async ev => { ev.target.disabled = true; ev.target.textContent = (await send({ action: 'report', id: p.id })).ok ? 'Reported, thank you' : 'Could not report'; } }, 'Report')),
      mine.has(p.id) ? el('a', { class: 'btn line', href: '#mine' }, 'See requests') : el('button', { class: 'btn', type: 'button', onclick: () => joinForm(p) }, p.kind === 'team' ? 'Ask to join the team' : 'Ask to tag along'))));
  }

  async function drawMine() {
    const m = store.get(); $('#mine').hidden = $('#mineNav').hidden = !m.length; if (!m.length) return;
    const rows = await Promise.all(m.map(async x => {
      const r = await send({ action: 'mine', id: x.id, secret: x.secret });
      if (!r.ok) { if (/not valid/.test(r.error || '')) store.set(store.get().filter(y => y.id !== x.id)); return el('p', { class: 'quiet' }, r.error); }
      return el('article', { class: 'post' }, el('div', {}, el('h3', {}, r.post.eventName), el('p', { class: 'say' }, r.post.text),
        ...(r.requests.length ? r.requests.map(q => el('p', { class: 'req' }, el('strong', {}, q.name), ': ' + q.contact + (q.text ? '. "' + q.text + '"' : ''))) : [el('p', { class: 'req' }, 'No requests yet.')])),
        el('div', { class: 'side' }, el('button', { class: 'btn line', type: 'button', onclick: ev => { navigator.clipboard.writeText(link(x)).then(() => ev.target.textContent = 'Copied'); } }, 'Copy private link'),
          el('button', { class: 'linkbtn report', type: 'button', onclick: async () => { if (!confirm('Delete this post and its requests?')) return; const c = await send({ action: 'close', id: x.id, secret: x.secret }); if (c.ok) { store.set(store.get().filter(y => y.id !== x.id)); loadPosts(); drawMine(); } else alert(c.error); } }, 'Delete post')));
    }));
    $('#mineList').replaceChildren(...rows);
  }
  const link = x => location.origin + location.pathname + '#mine=' + x.id + '.' + x.secret;

  const field = (label, name, o = {}, hint) => el('label', {}, label + ' ', hint && el('span', {}, hint), el(o.area ? 'textarea' : 'input', { name, maxlength: o.max || 80, type: o.area ? null : o.type || 'text', autocomplete: o.ac || 'off', placeholder: o.ph }));
  const trap = () => el('div', { class: 'hp', 'aria-hidden': 'true' }, el('input', { name: 'website', tabindex: '-1', autocomplete: 'off' }));
  function open(title, intro, fields, button, onsend) {
    const err = el('p', { class: 'err', role: 'alert', hidden: true }), go = el('button', { class: 'btn', type: 'submit' }, button), f = $('#form');
    f.replaceChildren(el('h2', {}, title), intro && el('p', { class: 'meta' }, intro), ...fields, trap(), err, el('div', { class: 'row' }, go, el('button', { class: 'btn line', type: 'button', onclick: () => $('#dlg').close() }, 'Cancel')));
    f.onsubmit = async ev => { ev.preventDefault(); go.disabled = true; go.textContent = 'Sending…'; err.hidden = true;
      const r = await onsend(Object.fromEntries(new FormData(f)));
      if (r && !r.ok) { err.textContent = r.error || 'Something went wrong.'; err.hidden = false; go.disabled = false; go.textContent = button; } };
    if (!$('#dlg').open) $('#dlg').showModal();
  }
  function done(title, text, extra) { $('#form').onsubmit = ev => ev.preventDefault(); $('#form').replaceChildren(el('h2', {}, title), el('p', {}, text), ...(extra || []), el('div', { class: 'row' }, el('button', { class: 'btn', type: 'button', onclick: () => $('#dlg').close() }, 'Close'))); }

  function postForm(eventId) {
    const list = events.filter(e => !e.start || (e.end || e.start) >= today());
    const sel = el('select', { name: 'event' }, el('option', { value: '' }, 'Choose an event'), ...list.map(e => el('option', { value: e.id, selected: e.id === eventId }, e.title)));
    const kind = (v, t, c) => el('label', { class: 'radio' }, el('input', { type: 'radio', name: 'kind', value: v, checked: c }), t);
    const ev0 = events.find(e => e.id === eventId), team = ev0 && ['Hackathon', 'Competition'].includes(ev0.type);
    open('Find people to go with', 'This is public. Do not put your phone number or email here.', [
      el('label', {}, 'Event', sel),
      el('fieldset', {}, el('legend', {}, 'What are you looking for?'), kind('company', 'Someone to go with', !team), kind('team', 'Teammates', team)),
      field('First name', 'name', { max: 40, ac: 'given-name' }), field('School', 'school', { max: 50, ph: 'ESSEC, NUS, SMU…' }, 'optional'),
      field('Who would you like to meet?', 'looking', { max: 80, ph: 'A designer, someone new to hackathons…' }, 'optional'),
      field('Your message', 'text', { area: true, max: 400, ph: 'What you would like to do there, your level, your idea…' })
    ], 'Post it', async v => {
      const e = events.find(x => x.id === v.event); if (!e) return { ok: false, error: 'Choose an event.' };
      const r = await send({ action: 'post', ...v, eventName: e.title, eventEnd: e.end || e.start || '' });
      if (r.ok && r.id) { store.set([...store.get(), { id: r.id, secret: r.secret }]); done('You are on the board', 'Come back here to see who wants to join. This private link opens your requests from any device, so keep it for yourself:', [el('p', { class: 'copy' }, link(r))]); loadPosts(); drawMine(); }
      return r;
    });
  }
  function joinForm(p) {
    open(p.kind === 'team' ? 'Join ' + p.name + "'s team" : 'Go with ' + p.name, p.eventName + '. Only ' + p.name + ' will see this.', [
      field('First name', 'name', { max: 40, ac: 'given-name' }), field('How can they reach you?', 'contact', { max: 80, ph: 'Telegram, WhatsApp, email or Instagram' }), field('Say hello', 'text', { area: true, max: 200 }, 'optional')
    ], 'Send request', async v => { const r = await send({ action: 'join', id: p.id, ...v }); if (r.ok) done('Request sent', p.name + ' will see your message and can contact you directly.'); return r; });
  }
  function suggestForm() {
    open('Suggest an event', 'We check it before it appears on the page.', [field('Event name', 'title', { max: 100 }), field('Link', 'url', { max: 300, type: 'url', ph: 'https://' }), field('Date', 'start', { type: 'date', max: 10 }, 'optional'), field('Place', 'place', { max: 80 }, 'optional')], 'Send', async v => { const r = await send({ action: 'suggest', ...v }); if (r.ok) done('Thank you', 'We will look at it soon.'); return r; });
  }
  async function loadPosts() {
    try { const r = await (await fetch(API)).json(); online = !!r.ok; posts = r.posts || []; const known = new Set(events.map(e => e.id)); events.push(...(r.events || []).filter(e => !known.has(e.id))); }
    catch { online = false; }
    drawEvents(); drawPosts();
  }
  $('#themeBtn').onclick = () => { const r = document.documentElement, t = r.dataset.theme === 'dark' ? 'light' : 'dark'; r.dataset.theme = t; try { localStorage.setItem('tagalong-theme', t); } catch {} };
  $('#postBtn').onclick = () => postForm(); $('#suggestBtn').onclick = suggestForm;
  $('#dlg').addEventListener('click', e => { if (e.target === $('#dlg')) $('#dlg').close(); });
  const h = location.hash.match(/^#mine=([a-f0-9]+)\.([a-f0-9]+)$/);
  if (h) { if (!store.get().some(x => x.id === h[1])) store.set([...store.get(), { id: h[1], secret: h[2] }]); history.replaceState(null, '', '#mine'); }
  drawFilters();
  fetch('events.json').then(r => r.json()).then(j => { events = j; drawEvents(); loadPosts(); drawMine().then(() => h && $('#mine').scrollIntoView()); }).catch(() => $('#list').replaceChildren(el('p', { class: 'quiet' }, 'The events could not be loaded. Refresh the page.')));
})();
