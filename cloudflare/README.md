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
