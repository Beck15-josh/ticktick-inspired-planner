# Cloudflare foundation

Tempo v1 runs fully on the device. There is no account and no network request for
task data, so it works offline and installs on iPhone from Safari.

The code is arranged so a Worker + D1 backend can be added later without a rewrite.

## What is ready today

- `src/data/repository.ts` — a single `AppRepository` interface with a LocalStorage
  implementation. UI code never touches `localStorage` directly.
- `cloudflare/schema.sql` — a D1 schema that mirrors the app model (tasks, lists,
  subtasks, tags, habits, focus sessions, completions, settings).
- Hash routing (`/#/today`) — static hosting needs no server rewrites.
- Relative asset paths and a service worker in `public/sw.js`, ready for Pages.

## Calendar feed proxy (optional, free)

Google Calendar's secret `.ics` link does not send a CORS header, so the browser
cannot read it. `cloudflare/ics-proxy.js` is a small Worker that fetches the feed
and returns it with the header Tempo needs. It is read-only: it never writes to a
calendar, stores nothing, and caches the file for 5 minutes.

1. Log in once (opens a browser):
   ```sh
   npx wrangler login
   ```
2. Save the secret feed link as a secret, so it does not sit in the code:
   ```sh
   npx wrangler secret put ICS_URL --config cloudflare/wrangler.toml
   ```
3. Deploy:
   ```sh
   npx wrangler deploy --config cloudflare/wrangler.toml
   ```
4. Copy the printed `https://tempo-ics-proxy.<name>.workers.dev` address, add
   `/calendar.ics`, and paste it into Tempo → Calendars → **Add link**.

To proxy a different calendar, change the `ICS_URL` secret, or pass the link in
the request: `/calendar.ics?url=<encoded .ics link>`. Only Google, Outlook,
Canvas, and public iCloud feed hosts are allowed.

### Apple / iCloud public calendar

1. On iCloud.com, open Calendar and click the share symbol beside a calendar.
2. Turn on **Public Calendar** and copy the link. It starts with `webcal://`.
3. Change `webcal://` to `https://` and use that as `ICS_URL`.
4. Paste the Worker address into Tempo as above.

Only public iCloud calendars work this way. A private iCloud calendar has no
public link; export it as an `.ics` file instead.

The free Workers plan allows 100,000 requests a day and needs no card. The secret
`.ics` link works like a password; use Google's Reset option if it leaks.

This path is read-only and needs no sign-in. A live Google connection (OAuth) is
still needed to copy Tempo tasks into Google Calendar.

## Planned deployment

1. Create a Pages project from this repository.
   - Build command: `npm run build`
   - Output directory: `dist`
2. Create the D1 database and apply the schema:
   ```sh
   npx wrangler d1 create tempo
   npx wrangler d1 execute tempo --file=cloudflare/schema.sql --remote
   ```
3. Add a Worker API with endpoints such as:
   - `GET /api/state` — lists, tasks, habits, settings for the signed-in user
   - `PATCH /api/tasks/:id`, `POST /api/tasks`, `DELETE /api/tasks/:id`
   - `POST /api/habits/:id/check`
4. Add an `ApiRepository implements AppRepository` in `src/data/` and choose it in
   `repository.ts` when a session exists. The store, views and dialogs stay the same.
5. For multi-device sync, add a small queue in the repository: save locally first,
   then push changes to the Worker, and pull on launch. LocalStorage remains the
   offline cache.

## Notes

- Auth can use Cloudflare Access or a free email-code flow. No paid API is needed.
- Keep all dates as local `YYYY-MM-DD` keys. Times are `HH:mm` strings.
- The five views all read from one task array in the store, so sync only needs to
  update that array.
