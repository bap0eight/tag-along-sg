# Tag Along

Startup events in Singapore, and people to go with. Static page on GitHub Pages, with a small Google Apps Script backend for posts and requests.

- `events.json`: the event list. Dates are checked on the organiser's page before an event is added.
- `backend.gs`: the backend. Requests and contact details are only returned to the author of a post, through a private link. The admin key is not in this repository.
- `config.js`: address of the deployed backend.
- `build-calendar.js`: writes `events.ics`, the calendar people subscribe to. Run `node build-calendar.js` after every change to `events.json`.
