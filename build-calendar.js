// Writes events.ics from events.json. Run it after every change to events.json: node build-calendar.js
const fs = require('fs'), path = require('path');
const dir = __dirname, events = JSON.parse(fs.readFileSync(path.join(dir, 'events.json'), 'utf8'));
const esc = s => String(s || '').replace(/\\/g, '\\\\').replace(/[,;]/g, m => '\\' + m).replace(/\n/g, '\\n');
const fold = l => { const out = []; let b = ''; for (const c of l) { if (Buffer.byteLength(b + c) > 73) { out.push(b); b = ' '; } b += c; } out.push(b); return out.join('\r\n'); };
const day = s => s.replace(/-/g, ''), next = s => new Date(Date.parse(s + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10);
const utc = (d, t) => new Date(Date.parse(d + 'T' + t + ':00+08:00')).toISOString().replace(/[-:]|\.000/g, '');
const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tag Along SG//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Startup events in Singapore', 'X-WR-TIMEZONE:Asia/Singapore', 'REFRESH-INTERVAL;VALUE=DURATION:PT12H', 'X-PUBLISHED-TTL:PT12H'];
const add = (uid, title, when, place, text, url) => out.push('BEGIN:VEVENT', 'UID:' + uid + '@tag-along-sg', 'DTSTAMP:' + stamp, ...when, 'SUMMARY:' + esc(title), ...(place ? ['LOCATION:' + esc(place)] : []), 'DESCRIPTION:' + esc(text), 'URL:' + url, 'TRANSP:TRANSPARENT', 'END:VEVENT');
for (const e of events) {
  const t = (e.time || '').match(/^(\d\d:\d\d) to (\d\d:\d\d)$/), state = e.status === 'closed' ? ' (sign-ups closed)' : e.status === 'waitlist' ? ' (waitlist)' : '';
  add(e.id, e.title + state,
    t && !e.end ? ['DTSTART:' + utc(e.start, t[1]), 'DTEND:' + utc(e.start, t[2])] : ['DTSTART;VALUE=DATE:' + day(e.start), 'DTEND;VALUE=DATE:' + day(next(e.end || e.start))],
    e.place, [e.text, e.note, !t && e.time, e.price && 'Price: ' + e.price, e.url].filter(Boolean).join('\n'), e.url);
  if (e.deadline && e.status !== 'closed') add(e.id + '-deadline', 'Last day to sign up: ' + e.title, ['DTSTART;VALUE=DATE:' + day(e.deadline), 'DTEND;VALUE=DATE:' + day(next(e.deadline))], '', e.url, e.url);
}
out.push('END:VCALENDAR');
fs.writeFileSync(path.join(dir, 'events.ics'), out.map(fold).join('\r\n') + '\r\n');
console.log(events.length + ' events written');
