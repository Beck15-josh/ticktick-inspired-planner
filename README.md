# Tempo — a calm personal planner

Tempo is a polished, offline-first personal productivity PWA: tasks, custom lists,
tags, a three-scale calendar, habit tracking, and a Pomodoro focus timer in one
clean iPhone-first interface. It is built as a complete v1 foundation — every
control works, and the data model is ready for a Cloudflare backend later.

## Highlights

- **One task system, five views.** List (default), Board, Calendar, Timeline, and
  Grid all read the same task array. Switching views never duplicates a task.
- **Full task editing.** Notes, due date and time, reminder, priority, list, tags,
  subtasks, repeat rules, status, duplicate, move, complete, and delete.
- **Recurring tasks** advance to their next due date on completion and keep a
  completion log.
- **Inbox, Today, Upcoming, Calendar, Lists, tags, Habits, Focus, and Settings** —
  every navigation item opens a real, working page.
- **Calendar** with month, week, and day layouts; click a day to see its agenda and
  add a task directly to that date.
- **Habits** with per-day check-ins, streaks, weekly progress, and a daily summary.
- **Focus timer** with focus/short break/long break modes, configurable lengths,
  a linked task, session history, and a running countdown in the tab title.
- **Light, dark, and system themes**, ten accent presets plus a custom color
  picker, comfortable/compact grid density, Monday/Sunday week start, and a
  completed-task visibility toggle.
- **PWA**: manifest, maskable icons, install prompt, and an offline app shell.
- **Portable data**: export the whole planner as JSON, import it back, restore the
  sample planner, or clear everything.
- **iPhone-first navigation** with Today, Calendar, Lists, Habits, and More in a
  compact bottom tab bar; a sidebar replaces it on wide screens.
- Clipboard-clean typography uses the device sans-serif, with neutral surfaces,
  hairline separators, compact task rows, and small consistent corner radii.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck  # TypeScript, no emit
npm run build      # typecheck + production build into dist/
npm run preview    # serve the production build locally
```

No API keys, accounts, or paid services are needed. All data is stored locally in
the browser.

## Stack

- React 19, TypeScript, Vite 6
- React Router (hash routing, so static hosting needs no rewrites)
- Hand-written CSS design system with custom properties — no UI framework
- LocalStorage persistence behind a small repository interface

## Project map

```
src/
  App.tsx                 routes + providers
  main.tsx                entry, service worker registration (production only)
  types.ts                tasks, lists, habits, settings, view metadata
  data/
    seed.ts               first-run content, defaults, factory helpers
    repository.ts         AppRepository interface + LocalStorage implementation
  state/
    reducer.ts            all state transitions and initial loading
    AppContext.tsx        store, persistence, theme application
    selectors.ts          derived task/habit views and sorting
  pages/                  one component per route
  components/
    Shell.tsx             sidebar, mobile top bar, drawer, bottom nav, search
    TaskDialog.tsx        create/edit task sheet
    QuickAdd.tsx          inline capture
    ListDialog.tsx        create/edit list
    task/                 the five views, rows, cards, menus, metadata
    Icon.tsx              inline SVG icon set
  hooks/                  Pomodoro, reminders, install prompt, media query
  lib/                    date helpers, recurrence, utilities
  styles/                 tokens + base styles + iOS layer + screen styles
public/
  manifest.webmanifest    PWA manifest
  sw.js                   offline app-shell service worker
  icons/                  generated PNG icons
cloudflare/
  schema.sql              D1 schema mirroring the app model
  README.md               planned Pages + Workers + D1 path
```

## Data and sync

The whole document is saved under `tempo.state.v1` in LocalStorage, debounced
after changes. `AppRepository` in `src/data/repository.ts` is the only place that
touches storage, so an API-backed repository can replace it without changing the
UI. Dates are local `YYYY-MM-DD` keys; times are `HH:mm` strings.

`cloudflare/README.md` describes the intended Pages deployment and the Worker/D1
sync design; `cloudflare/schema.sql` already matches the domain model.

## iPhone notes

- `viewport-fit=cover` plus safe-area insets on the top bar, bottom nav, drawer,
  and modal footer.
- Inputs use 16px text on small screens so Safari does not zoom on focus.
- The install prompt shows only when the browser fires `beforeinstallprompt`
  (Safari uses Share → Add to Home Screen instead).
- Open the app in Safari, add it to the Home Screen, and it launches standalone.
  The service worker caches the shell on the first production visit.

## A note on the starting data

On first launch Tempo seeds a small sample planner so the views are easy to
explore. Settings → Data can restore that sample or clear everything at any time.
