# Tempo — a calm personal planner

Tempo is a polished, offline-first personal productivity PWA: tasks, custom lists,
one unified calendar for tasks, assignments and important dates, habit tracking,
and a Pomodoro focus timer in one clean iPhone-first interface. Every control
works, and the data model is ready for a Cloudflare backend later.

## Highlights

- **One task system, five views.** List (default), Board, Calendar, Timeline, and
  Grid all read the same task array. Switching views never duplicates a task.
- **Simple filters and sorting.** Show All, Tasks, Assignments, or Overdue, and
  sort by due date, priority, or recently added. Active views never show
  completed tasks.
- **Dedicated Completed section.** Completing a task anywhere moves it out of
  Today, Inbox, Upcoming, lists, and the board. The Completed page keeps its
  title, notes, due date, list, priority, assignment and calendar labels.
  Reopen a task with its check box or swipe, and it returns to its list and date.
  The Calendar day view and selected-day panel also keep finished work in a
  separate Completed box under the active tasks. Completed tasks are saved with
  the rest of the planner on this device.
- **One item per external event.** A Canvas or Google Calendar event that already
  has a Tempo task shows once, as that task, with a small source label. Stable
  calendar, series, and occurrence ids reconnect the task when a provider changes
  an event id. A changed title, description, date, or time updates the linked task
  unless you edited that field in Tempo. Two unrelated tasks are not merged just
  because their names or dates are alike.
- **Fast Quick Add with a date preview.** Type a title and a clear date phrase
  such as “Pay rent tomorrow” or “Dentist Friday at 5pm”. Quick Add shows the
  interpreted date and time before saving, lets you change or clear them, and
  keeps uncertain phrases such as “next Friday” as text instead of guessing.
- **Details edits the same task.** Selecting Details after Quick Add creates
  the task once and opens that exact record. Nothing is entered twice, and
  saving details never makes a second task.
- **Full task editing.** Notes, due date and time, reminder, priority, list,
  subtasks, repeat rules, status, duplicate, move, complete, and delete.
- **Swipe to complete.** Swipe any task, assignment, or habit from right to left;
  swipe a finished one back to reopen it. The checkbox still works.
- **Recurring tasks** advance to their next due date on completion and keep a
  completion log.
- **Inbox, Today, Upcoming, Completed, Calendar, Lists, Habits, Focus, and
  Settings** — every navigation item opens a real, working page.
- **One calendar** with month, week, and day layouts. Pick a day, then add a task,
  an assignment, or an important date without leaving the calendar. Tasks and
  school assignments share the day but keep distinct styles.
- **Important dates** for tests, exams, and appointments: name, date, optional
  time and description, listed in their own section and shown on the calendar.
- **Optional calendar connections.** Google Calendar events can sit beside tasks,
  with per-calendar selection, a Canvas badge, optional one-way task copies, and
  Canvas assignments added to your tasks on their due date.
  Apple Calendar works through .ics import/export and public feed links.
- **A custom line-icon system** for lists, habits, navigation, calendar events, and
  actions. No emoji are rendered in the interface; older saved emoji values still
  map to icons.
- **Calm motion** with one easing system, short page/view transitions, soft modal
  and menu entrances, and full support for reduced motion.
- **Habits** with per-day check-ins and custom schedules: every day, weekdays, selected days, or a weekly target. Streaks skip rest days, weekly progress follows each schedule, and older habits keep working as every-day habits.
- **Focus timer** with focus/short break/long break modes, configurable lengths,
  a linked task, session history, and a running countdown in the tab title.
- **Light, dark, and system themes**, ten accent presets plus a custom color
  picker, comfortable/compact grid density, and Monday/Sunday week start.
- **PWA**: manifest, maskable icons, install prompt, and an offline app shell.
- **Portable data**: export the whole planner as JSON, import it back, restore the
  sample planner, or clear everything.
- **iPhone-first navigation** with Today, Calendar, Lists, Habits, and More in a
  compact bottom tab bar; a sidebar replaces it on wide screens.
- Clean, native typography uses the device sans-serif, with neutral surfaces,
  hairline separators, compact task rows, and small consistent corner radii.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck  # TypeScript, no emit
npm run build      # typecheck + production build into dist/
npm run preview    # serve the production build locally
```

No account system, server, or paid service is needed. Tasks and settings stay in
local browser storage. Google Calendar is optional and uses your own Google
OAuth client ID; see below.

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
    calendar/             event rows, detail sheet, Today/Upcoming sections
    Icon.tsx              inline SVG icon set
  calendar/
    types.ts              external events, links and connection types
    identity.ts           stable event ids, matching and dismissal keys
    google.ts             Google Identity Services + Calendar API client
    ics.ts                .ics parser, recurrence expansion, task exporter
    storage.ts            separate calendar LocalStorage record
    CalendarContext.tsx   connection, sync, import, conversion state
  hooks/                  Pomodoro, reminders, install prompt, media query
  lib/                    date helpers, recurrence, icons, utilities
  styles/                 tokens + base + iOS + screens + calendar/motion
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
after changes. That includes completed tasks, their completion time, and every
detail they had before completion. `AppRepository` in `src/data/repository.ts`
is the only place that touches storage, so an API-backed repository can replace
it without changing the UI. Dates are local `YYYY-MM-DD` keys; times are `HH:mm`
strings.

Calendar connection data is separate under `tempo.calendars.v1`: imported events,
selected calendars, .ics sources, event-to-task links, and remembered dismissals.
Links store stable calendar, series, and occurrence ids plus the last imported
title, date, time, and description. This lets Tempo update the same task after a
refresh without overwriting a field you edited locally.

Deleting an imported Tempo task removes only the task. The original event stays
in Google, Canvas, or the .ics calendar. Tempo remembers that item so a later sync
does not bring it back. The event details sheet also has **Dismiss** for an event
with no task. Neither action changes the original calendar. The calendar record
never contains a Google access token. Tokens live in `sessionStorage` only, expire
in about an hour, and are cleared when the tab or PWA session ends. Disconnecting
removes Google events and task links from Tempo; events already in Google Calendar
stay there.

`cloudflare/README.md` describes the intended Pages deployment, but Tempo does
not use a database or account system. The calendar feature is browser-only.

## Calendar setup

### Google Calendar

1. In Google Cloud Console, create a project and enable the **Google Calendar API**.
2. Create an OAuth client of type **Web application**.
3. Add the exact origin shown on the Calendars screen as an authorized JavaScript
   origin (for example, the deployed site origin). No redirect URI is needed.
4. Paste the public client ID into Tempo and choose **Connect Google**.

Tempo asks Google for read access to calendars and permission to add events. It
only writes when you enable task copies or choose **Add to Google Calendar** on a
task. There is no client secret, no backend, and no refresh token. Because iOS can
block the Google sign-in window inside a Home Screen app, connect in Safari first,
then reopen the Home Screen app.

Google access can expire. Tempo keeps the last imported events visible, marks the
connection as expired, and offers **Reconnect Google**. Auto-refresh runs while
the app is open (about every 15 minutes and when it becomes visible); iOS may pause
this in the background. A completed or reopened imported task keeps one Tempo
record. Tempo never completes or changes the original Google Calendar event.

### Apple Calendar

Browsers cannot read Apple Calendar directly. Tempo supports the practical path:

- Export a calendar from Apple Calendar as `.ics` and import the file. Re-importing
  the same file replaces that source instead of duplicating events.
- Add a public `.ics` feed URL. Tempo refreshes link feeds on its own while it is
  open: about every 30 minutes, and when you return to the app.
- Many feeds (Google, Canvas) block browser reads. On the deployed site, Tempo
  falls back to its own route `GET /api/ics?url=<feed>`, which reads the feed on
  the server. Canvas also needs a browser user agent, so that route sends one.
  `cloudflare/ics-proxy.js` is the same idea as a standalone Worker.
- Private iCloud calendars usually cannot be read by a web app.
- Export dated Tempo tasks as `.ics` and open the file on iPhone to add a one-time
  copy to Apple Calendar.

This is manual or feed-based sync, not full two-way sync. Changes made in Apple
Calendar do not flow back into Tempo.

### Canvas through Google Calendar

Canvas is not connected directly. In Canvas, copy the calendar feed URL and add it
to Google Calendar under **Other calendars → From URL**. In Tempo, connect Google,
find the calendar named **Canvas**, and select it. Canvas events then appear in
Tempo's Calendar, Today, and Upcoming views with a Canvas badge.

Canvas assignments also become normal Tempo tasks on their due date. They keep
the Canvas description, due date, and due time, and show a small Canvas label.
The matching calendar event is then hidden, so the assignment appears only once
in Today, Upcoming, Calendar, and day agendas. Assignments are never marked
complete just because the date passed, a calendar refresh or a new event id never
makes a second copy, and a task you delete in Tempo stays deleted. Deleting the
task never changes the event in Google Calendar or Canvas. Assignments that were
already due before you added the calendar are not imported. Turn the automatic
import off on the Calendars screen.

## Hosting

Tempo is a static PWA. It needs no server of its own, and it does not need your
computer or phone to stay on. Once the built site is published, the host serves it
24/7 from its own network.

This project is published with Freebuff Sites, which runs on Cloudflare Workers.
The preview URL is a real deployment; the production URL stays unpublished until
it is explicitly deployed. Publishing again replaces the files, and saved planner
data stays in each visitor's browser.

A separate Cloudflare account is optional. It gives you your own domain, direct
control of the Worker, and Cloudflare's dashboard and analytics. The trade-off is
more setup: build the site, create a Worker or Pages project, and manage deploys
yourself. Nothing needs to migrate for Tempo to stay online.

## iPhone notes

- `viewport-fit=cover` plus safe-area insets on the top bar, bottom nav, drawer,
  and modal footer.
- Inputs use 16px text on small screens so Safari does not zoom on focus.
- The install prompt shows only when the browser fires `beforeinstallprompt`
  (Safari uses Share → Add to Home Screen instead).
- Open the app in Safari, add it to the Home Screen, and it launches standalone.
  The service worker caches the shell on the first production visit.

## A note on the starting data

A new planner starts clean: one empty Inbox and no sample tasks, lists, habits,
or important dates. Add your own work, or open Settings → Data and choose **Load
sample planner** to explore Tempo with example content. Saved data on this device
is never replaced without a confirmation.
