(() => {
  const $ = s => document.querySelector(s);
  const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v); } n.append(...kids.filter(k => k != null && k !== false)); return n; };
  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const d = s => new Date(s + 'T00:00:00Z');
  const today = () => new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);
  const safe = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : '#'; } catch { return '#'; } };
  let events = [], posts = [], filter = 'All', online = null, only = '', focus = '';

  const store = { get: () => { try { return JSON.parse(localStorage.getItem('tagalong') || '[]'); } catch { return []; } }, set: v => { try { localStorage.setItem('tagalong', JSON.stringify(v)); } catch {} } };
  async function send(body) {
    try { const r = await fetch(API, { method: 'POST', body: JSON.stringify(body) }); return await r.json(); }
    catch { return { ok: false, error: 'Could not reach the server. Check your connection and try again.' }; }
  }
  // What each visitor has already asked for, and a few details to avoid retyping them
  const note = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem('tagalong-' + k) || 'null'); localStorage.setItem('tagalong-' + k, JSON.stringify(v)); } catch { return null; } };
  const short = s => { const x = d(s); return DAYS[x.getUTCDay()] + ' ' + x.getUTCDate() + ' ' + MONTHS[x.getUTCMonth()].slice(0, 3); };
  const daysTo = s => Math.round((d(s) - d(today())) / 864e5);
  const live = e => !e.start || (e.end || e.start) >= today();
  const byDate = (x, y) => (x.start || '9999').localeCompare(y.start || '9999');
  const teamEvent = e => ['Hackathon', 'Competition'].includes(e.type);
  const eventLink = e => location.origin + location.pathname + '#e=' + e.id;
  async function copy(text, btn) {
    const was = btn.dataset.label || (btn.dataset.label = btn.textContent);
    try { await navigator.clipboard.writeText(text); btn.textContent = 'Link copied'; setTimeout(() => { btn.textContent = was; }, 2500); }
    catch { prompt('Copy this link', text); }
  }
  async function share(e, btn) {
    if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ title: e.title, text: e.title + ', ' + (e.start ? short(e.start) : 'date to be confirmed'), url: eventLink(e) }); return; } catch (x) { if (x.name === 'AbortError') return; } }
    copy(eventLink(e), btn);
  }
  function calendar(e) {
    const day = s => s.replace(/-/g, ''), t = (e.time || '').match(/^(\d\d):(\d\d) to (\d\d):(\d\d)$/);
    const next = new Date(d(e.end || e.start).getTime() + 864e5).toISOString().slice(0, 10);
    const dates = t && !e.end ? day(e.start) + 'T' + t[1] + t[2] + '00/' + day(e.start) + 'T' + t[3] + t[4] + '00' : day(e.start) + '/' + day(next);
    return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates, ctz: 'Asia/Singapore', location: e.place || '', details: safe(e.url) });
  }
  // Where registration stands: shown next to the event so nobody plans an evening they cannot attend
  function signup(e) {
    if (e.status === 'closed' || (e.deadline && e.deadline < today())) return { text: 'Registration closed', shut: true };
    if (e.status === 'waitlist') return { text: 'Full, waitlist open' };
    if (e.opens && e.opens > today()) return { text: 'Sign-ups open ' + short(e.opens) + (e.deadline ? ' and close ' + short(e.deadline) : '') };
    if (e.deadline) return { text: 'Sign up by ' + short(e.deadline) };
    return null;
  }
  const FILTERS = { All: () => true, Hackathons: e => e.type === 'Hackathon', Meetups: e => e.type === 'Meetup' || e.type === 'Workshop', Conferences: e => e.type === 'Conference', Pitches: e => e.type === 'Pitch' || e.type === 'Competition', Free: e => e.price === 'Free', 'No coding needed': e => e.nocode, 'French community': e => e.french };

  // Text for a group chat: what is on in the next two weeks and which sign-ups end soon
  function digest() {
    const soon = events.filter(live).filter(e => e.start).sort(byDate), near = soon.filter(e => daysTo(e.start) <= 14), list = (near.length > 3 ? near : soon.filter(e => !(signup(e) || {}).shut).slice(0, 6)).filter(e => !(signup(e) || {}).shut);
    const line = e => { const t = (e.time || '').match(/^\d\d:\d\d/); return short(e.start) + (e.end ? ' to ' + short(e.end) : '') + (t ? ', ' + t[0] : '') + ': ' + e.title + (e.price ? ' (' + e.price.replace('Free', 'free') + ')' : '') + (e.status === 'waitlist' ? ', waitlist only' : '') + '\n' + safe(e.url); };
    const ends = soon.filter(e => e.deadline && !signup(e).shut && !(e.opens > today()) && daysTo(e.deadline) <= 14).sort((x, y) => x.deadline.localeCompare(y.deadline));
    return ['Startup events coming up in Singapore', ...list.map(line), ends.length && 'Sign-ups ending soon: ' + ends.map(e => e.title + ' (' + short(e.deadline) + ')').join(', '), 'All events, and people to go with: ' + location.origin + location.pathname].filter(Boolean).join('\n\n');
  }
  const panel = (...kids) => { $('#form').onsubmit = ev => ev.preventDefault(); $('#form').replaceChildren(...kids); if (!$('#dlg').open) $('#dlg').showModal(); };
  const closeBtn = () => el('button', { class: 'btn line', type: 'button', onclick: () => $('#dlg').close() }, 'Close');
  function digestForm() {
    const box = el('textarea', { rows: 14, 'aria-label': 'Message to copy', class: 'digest' }); box.value = digest();
    panel(el('h2', {}, 'Send the list to a group'), el('p', { class: 'meta' }, 'The next events, ready to paste in WhatsApp or Telegram. Edit it if you like.'), box,
      el('div', { class: 'row' }, el('button', { class: 'btn', type: 'button', onclick: async x => { const b = x.currentTarget; try { await navigator.clipboard.writeText(box.value); b.textContent = 'Copied'; } catch { box.select(); b.textContent = 'Selected, now copy it'; } } }, 'Copy the message'),
        el('a', { class: 'btn line', target: '_blank', rel: 'noopener', href: 'https://wa.me/', onclick: x => { x.currentTarget.href = 'https://wa.me/?text=' + encodeURIComponent(box.value); } }, 'Open WhatsApp'), closeBtn()));
    box.setSelectionRange(0, 0); box.scrollTop = 0;
  }
  function calendarForm() {
    const feed = location.origin + location.pathname.replace(/[^/]*$/, '') + 'events.ics', web = feed.replace(/^https?:/, 'webcal:');
    panel(el('h2', {}, 'Every event in your calendar'), el('p', { class: 'meta' }, 'Subscribe once. New events and sign-up deadlines then appear on their own, usually within a day.'),
      el('p', { class: 'subs' }, el('a', { class: 'btn', target: '_blank', rel: 'noopener', href: 'https://calendar.google.com/calendar/r?cid=' + encodeURIComponent(web) }, 'Google Calendar'), el('a', { class: 'btn line', href: web }, 'Apple or Outlook'), el('button', { class: 'btn line', type: 'button', onclick: x => copy(feed, x.currentTarget) }, 'Copy the link')),
      el('div', { class: 'row' }, closeBtn()));
  }

  function drawFilters() { $('#filters').replaceChildren(...Object.keys(FILTERS).map(f => el('button', { type: 'button', 'aria-pressed': String(f === filter), onclick: () => { filter = f; drawFilters(); drawEvents(); } }, f))); }
  function range(e) { const a = d(e.start), b = e.end && d(e.end); if (!b) return DAYS[a.getUTCDay()]; return 'to ' + b.getUTCDate() + (b.getUTCMonth() !== a.getUTCMonth() ? ' ' + MONTHS[b.getUTCMonth()].slice(0, 3) : ''); }

  function closingSoon() {
    const soon = events.filter(e => e.deadline && e.start && live(e) && !signup(e).shut && !(e.opens > today()) && daysTo(e.deadline) <= 14).sort((x, y) => x.deadline.localeCompare(y.deadline));
    if (filter !== 'All' || !soon.length) return null;
    return el('section', { class: 'panel soon' }, el('h2', {}, 'Sign-ups closing soon'), el('ul', {}, ...soon.map(e => { const n = daysTo(e.deadline);
      return el('li', {}, el('a', { href: '#e=' + e.id }, e.title), el('span', {}, short(e.deadline) + ', ' + (n === 0 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + n + ' days'))); })));
  }

  function drawEvents() {
    const shown = events.filter(FILTERS[filter]).filter(live).sort(byDate);
    if (!shown.length) return $('#list').replaceChildren(el('div', { class: 'panel' }, el('p', { class: 'gap' }, 'Nothing here right now. Know one?'), el('button', { class: 'btn line', type: 'button', onclick: suggestForm }, 'Suggest an event')));
    const out = [closingSoon()].filter(Boolean); let month = '', box;
    for (const e of shown) {
      const s = e.start ? d(e.start) : null, m = s ? MONTHS[s.getUTCMonth()] + ' ' + s.getUTCFullYear() : 'Date to be confirmed';
      if (m !== month) { box = el('section', { class: 'panel' }, el('h2', { class: 'month' }, m)); out.push(box); month = m; }
      const n = posts.filter(p => p.event === e.id).length, reg = signup(e), alone = teamEvent(e) ? 'Find teammates' : 'Go with someone';
      box.append(el('article', { class: 'ev' + (e.id === focus ? ' target' : ''), id: 'ev-' + e.id },
        el('div', { class: 'day' }, s ? String(s.getUTCDate()) : '?', el('small', {}, s ? range(e) : '')),
        el('div', {}, el('h3', {}, el('a', { href: safe(e.url), target: '_blank', rel: 'noopener' }, e.title)),
          el('p', { class: 'meta' }, [e.type, e.time, e.place].filter(Boolean).join(', ')),
          e.text && el('p', { class: 'txt' }, e.text), e.note && el('p', { class: 'note' }, e.note),
          el('p', { class: 'more' }, el('a', { href: safe(e.url), target: '_blank', rel: 'noopener' }, 'Official page'),
            el('button', { class: 'linkbtn', type: 'button', onclick: ev => share(e, ev.currentTarget) }, 'Share'),
            s && el('a', { href: calendar(e), target: '_blank', rel: 'noopener' }, 'Google Calendar'))),
        el('div', { class: 'side' }, e.price && el('strong', {}, e.price), reg && el('span', { class: reg.shut ? 'count' : 'reg' }, reg.text),
          n ? el('button', { class: 'btn', type: 'button', onclick: () => { only = e.id; go('people'); } }, n === 1 ? 'See who is going' : n + ' people going') : null,
          el('button', { class: n ? 'linkbtn also' : 'btn line', type: 'button', onclick: () => postForm(e.id) }, n ? 'I am going too' : alone))));
    }
    $('#list').replaceChildren(...out);
  }

  function drawPosts() {
    if (online === null) return;
    const mine = new Set(store.get().map(x => x.id)), asked = new Set(note('asked') || []);
    if (!online) return $('#board').replaceChildren(el('div', { class: 'empty' }, el('p', {}, 'The posts could not be loaded. The events still work.'), el('button', { class: 'btn line', type: 'button', onclick: loadPosts }, 'Try again')));
    const ev = events.find(e => e.id === only), shown = ev ? posts.filter(p => p.event === only) : posts;
    const head = ev ? [el('p', { class: 'showing' }, 'For ' + ev.title + '. ', el('button', { class: 'linkbtn', type: 'button', onclick: () => { only = ''; drawPosts(); } }, 'Show everyone'))] : [];
    if (!shown.length) return $('#board').replaceChildren(...head, el('div', { class: 'empty' }, el('p', {}, 'No one has posted yet. Going to something soon? Be the first and let people join you.'), el('button', { class: 'btn', type: 'button', onclick: () => postForm(only) }, 'Post that you are going')));
    $('#board').replaceChildren(...head, ...shown.map(p => { const e = events.find(x => x.id === p.event);
      return el('article', { class: 'post' },
      el('div', {}, el('h3', {}, p.name + (p.kind === 'team' ? ' is building a team for ' : ' is going to '), e ? el('a', { href: '#e=' + e.id }, p.eventName) : p.eventName),
        el('p', { class: 'meta' }, [e && e.start && short(e.start), p.school, p.looking && 'Looking for: ' + p.looking].filter(Boolean).join('. ')),
        el('p', { class: 'say' }, p.text),
        !mine.has(p.id) && el('button', { class: 'linkbtn report', type: 'button', onclick: async x => { const b = x.currentTarget; if (!confirm('Report this post as inappropriate?')) return; b.disabled = true; const r = await send({ action: 'report', id: p.id }); b.textContent = r.ok ? 'Reported, thank you' : 'Could not report, try again'; b.disabled = r.ok; } }, 'Report')),
      mine.has(p.id) ? el('a', { class: 'btn line', href: '#mine' }, 'See requests') : asked.has(p.id) ? el('span', { class: 'count' }, 'Request sent') : el('button', { class: 'btn', type: 'button', onclick: () => joinForm(p) }, p.kind === 'team' ? 'Ask to join the team' : 'Ask to tag along')); }));
  }

  async function drawMine() {
    const m = store.get(); $('#mineNav').hidden = !m.length; if (!m.length) { if (view === 'mine') go('people'); return; }
    const seen = note('seen') || {}; let fresh = 0;
    const rows = await Promise.all(m.map(async x => {
      const r = await send({ action: 'mine', id: x.id, secret: x.secret });
      if (!r.ok) { if (/not valid/.test(r.error || '')) store.set(store.get().filter(y => y.id !== x.id)); return el('p', { class: 'quiet' }, r.error); }
      fresh += Math.max(0, r.requests.length - (seen[x.id] || 0)); counts[x.id] = r.requests.length;
      return el('article', { class: 'post' }, el('div', {}, el('h3', {}, r.post.eventName), el('p', { class: 'say' }, r.post.text),
        ...(r.requests.length ? r.requests.map(q => el('p', { class: 'req' }, el('strong', {}, q.name), ': ' + q.contact + (q.text ? '. "' + q.text + '"' : ''))) : [el('p', { class: 'req' }, 'No requests yet.')])),
        el('div', { class: 'side' }, el('button', { class: 'btn line', type: 'button', onclick: ev => copy(link(x), ev.currentTarget) }, 'Copy private link'),
          el('button', { class: 'linkbtn report', type: 'button', onclick: async () => { if (!confirm('Delete this post and its requests?')) return; const c = await send({ action: 'close', id: x.id, secret: x.secret }); if (c.ok) { store.set(store.get().filter(y => y.id !== x.id)); loadPosts(); drawMine(); } else alert(c.error); } }, 'Delete post')));
    }));
    $('#mineList').replaceChildren(...rows); badge(view === 'mine' ? 0 : fresh); if (view === 'mine') note('seen', { ...seen, ...counts });
  }
  const counts = {};
  const badge = n => { $('#mineCount').textContent = n ? String(n) : ''; $('#mineNav').setAttribute('aria-label', n ? 'Your posts, ' + n + ' new' : 'Your posts'); };
  const link = x => location.origin + location.pathname + '#mine=' + x.id + '.' + x.secret;

  const field = (label, name, o = {}, hint) => el('label', {}, label + ' ', hint && el('span', {}, hint), el(o.area ? 'textarea' : 'input', { name, maxlength: o.max || 80, type: o.area ? null : o.type || 'text', autocomplete: o.ac || 'off', placeholder: o.ph, value: o.area ? null : o.value }));
  const trap = () => el('div', { class: 'hp', 'aria-hidden': 'true' }, el('input', { name: 'website', tabindex: '-1', autocomplete: 'off' }));
  function open(title, intro, fields, button, onsend) {
    const err = el('p', { class: 'err', role: 'alert', hidden: true }), go = el('button', { class: 'btn', type: 'submit' }, button), f = $('#form');
    f.replaceChildren(el('h2', {}, title), intro && el('p', { class: 'meta' }, intro), ...fields, trap(), el('div', { class: 'row' }, err, go, el('button', { class: 'btn line', type: 'button', onclick: () => $('#dlg').close() }, 'Cancel')));
    f.onsubmit = async ev => { ev.preventDefault(); go.disabled = true; go.textContent = 'Sending…'; err.hidden = true;
      let r; try { r = await onsend(Object.fromEntries(new FormData(f))); } catch { r = { ok: false }; }
      if (r && !r.ok) { err.textContent = r.error || 'Something went wrong. Try again.'; err.hidden = false; go.disabled = false; go.textContent = button; } };
    if (!$('#dlg').open) $('#dlg').showModal();
  }
  function done(title, text, extra) { $('#form').onsubmit = ev => ev.preventDefault(); $('#form').replaceChildren(el('h2', {}, title), el('p', {}, text), ...(extra || []), el('div', { class: 'row' }, el('button', { class: 'btn', type: 'button', onclick: () => $('#dlg').close() }, 'Close'))); }

  function postForm(eventId) {
    const list = events.filter(live).sort(byDate), me = note('me') || {};
    const sel = el('select', { name: 'event' }, el('option', { value: '' }, 'Choose an event'), ...list.map(e => el('option', { value: e.id, selected: e.id === eventId }, e.title + (e.start ? ', ' + short(e.start) : ''))));
    const kind = (v, t, c) => el('label', { class: 'radio' }, el('input', { type: 'radio', name: 'kind', value: v, checked: c }), t);
    const ev0 = events.find(e => e.id === eventId), team = !!ev0 && teamEvent(ev0);
    open('Find people to go with', 'This is public. Do not put your phone number or email here.', [
      el('label', {}, 'Event', sel),
      el('fieldset', {}, el('legend', {}, 'What are you looking for?'), kind('company', 'Someone to go with', !team), kind('team', 'Teammates', team)),
      field('First name', 'name', { max: 40, ac: 'given-name', value: me.name }), field('School', 'school', { max: 50, value: me.school, ph: 'ESSEC, NUS, SMU…' }, 'optional'),
      field('Who would you like to meet?', 'looking', { max: 80, ph: 'A designer, someone new to hackathons…' }, 'optional'),
      field('Your message', 'text', { area: true, max: 400, ph: 'What you would like to do there, your level, your idea…' })
    ], 'Post it', async v => {
      const e = events.find(x => x.id === v.event); if (!e) return { ok: false, error: 'Choose an event.' };
      if (!v.name.trim() || !v.text.trim()) return { ok: false, error: 'Add your first name and a short message.' };
      if (/\S+@\S+\.\w|\+?\d(?:[ .-]?\d){7,}/.test([v.name, v.school, v.looking, v.text].join(' | '))) return { ok: false, error: 'Take out the email or phone number: this post is public. People who ask to join leave their contact with you privately.' };
      note('me', { ...me, name: v.name.trim(), school: v.school.trim() });
      const r = await send({ action: 'post', ...v, eventName: e.title, eventEnd: e.end || e.start || '' });
      if (r.ok && r.id) { store.set([...store.get(), { id: r.id, secret: r.secret }]); done('You are on the board', 'Nobody gets an email, so come back in a day or two and open Your posts. This private link opens your requests from any device, so keep it for yourself:', [el('p', { class: 'copy' }, link(r)), el('p', {}, el('button', { class: 'btn line', type: 'button', onclick: x => copy(link(r), x.currentTarget) }, 'Copy private link'))]); loadPosts(); drawMine(); }
      return r;
    });
  }
  function joinForm(p) {
    const me = note('me') || {};
    open(p.kind === 'team' ? 'Join ' + p.name + "'s team" : 'Go with ' + p.name, p.eventName + '. Only ' + p.name + ' will see this.', [
      field('First name', 'name', { max: 40, ac: 'given-name', value: me.name }), field('How can they reach you?', 'contact', { max: 80, value: me.contact, ph: 'Telegram, WhatsApp, email or Instagram' }), field('Say hello', 'text', { area: true, max: 200 }, 'optional')
    ], 'Send request', async v => { if (!v.name.trim() || !v.contact.trim()) return { ok: false, error: 'Add your first name and a way to reach you.' }; const r = await send({ action: 'join', id: p.id, ...v }); if (r.ok) { note('me', { ...me, name: v.name.trim(), contact: v.contact.trim() }); note('asked', [...(note('asked') || []), p.id]); drawPosts(); } if (r.ok) done('Request sent', p.name + ' will see your message and can contact you directly.'); return r; });
  }
  function suggestForm() {
    open('Suggest an event', 'We check it before it appears on the page.', [field('Event name', 'title', { max: 100 }), field('Link', 'url', { max: 300, type: 'url', ph: 'https://' }), field('Date', 'start', { type: 'date', max: 10 }, 'optional'), field('Place', 'place', { max: 80 }, 'optional')], 'Send', async v => { if (/^[\w-]+(\.[\w-]+)+/.test(v.url.trim())) v.url = 'https://' + v.url.trim(); const r = await send({ action: 'suggest', ...v }); if (r.ok) done('Thank you', 'We will look at it soon.'); return r; });
  }
  async function loadPosts() {
    try { const r = await (await fetch(API)).json(); online = !!r.ok; posts = r.posts || []; const known = new Set(events.map(e => e.id)); events.push(...(r.events || []).filter(e => !known.has(e.id)).map(e => ({ ...e, start: /^\d{4}-\d\d-\d\d$/.test(e.start) ? e.start : '' }))); }
    catch { online = false; }
    drawEvents(); drawPosts();
  }
  $('#themeBtn').onclick = () => { const r = document.documentElement, t = r.dataset.theme === 'dark' ? 'light' : 'dark'; r.dataset.theme = t; try { localStorage.setItem('tagalong-look', t); } catch {} };
  document.querySelectorAll('.newpost').forEach(b => { b.onclick = () => postForm(only); }); $('#suggestBtn').onclick = suggestForm; $('#digestBtn').onclick = digestForm; $('#calBtn').onclick = calendarForm;
  // A tap outside closes the window only when nothing would be lost
  let down = null; $('#dlg').addEventListener('pointerdown', e => { down = e.target; });
  $('#dlg').addEventListener('click', e => { if (e.target === $('#dlg') && down === $('#dlg') && ![...$('#form').querySelectorAll('textarea:not(.digest),input:not([type=radio])')].some(i => i.value !== i.defaultValue)) $('#dlg').close(); });

  // One screen at a time: #events, #people, #mine, or #e=ID for a shared event
  let view = '';
  const go = v => { if (location.hash === '#' + v) route(); else location.hash = v; };
  function route() {
    const h = location.hash.slice(1), priv = h.match(/^mine=([a-f0-9]+)\.([a-f0-9]+)$/), shared = h.match(/^e=([\w-]+)$/), before = view;
    if (priv) { if (!store.get().some(x => x.id === priv[1])) store.set([...store.get(), { id: priv[1], secret: priv[2] }]); history.replaceState(null, '', '#mine'); }
    view = priv || h === 'mine' ? 'mine' : h === 'people' ? 'people' : 'events';
    if (view === 'mine' && !store.get().length) view = 'people';
    for (const v of ['events', 'people', 'mine']) { $('#v-' + v).hidden = v !== view; const a = $('nav a[href="#' + v + '"]'); v === view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); }
    if (view !== 'people') only = '';
    focus = shared ? shared[1] : '';
    if (!events.length) return;
    if (focus) { filter = 'All'; drawFilters(); }
    drawEvents(); drawPosts();
    const t = focus && document.getElementById('ev-' + focus);
    if (t) t.scrollIntoView({ block: 'center' }); else if (before && before !== view) scrollTo(0, 0);
    if (view === 'mine' || priv) drawMine();
  }
  addEventListener('hashchange', route);
  drawFilters(); route();
  fetch('events.json', { cache: 'no-cache' }).then(r => r.json()).then(j => { events = j; route(); loadPosts(); if (view !== 'mine') drawMine(); }).catch(() => $('#list').replaceChildren(el('p', { class: 'quiet' }, 'The events could not be loaded. Refresh the page.')));
})();
