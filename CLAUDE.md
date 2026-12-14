# Sanctuary

Shared website for Paul, Mark and Megan to get Mum's house (3 Sanctuary Place, The Peak, Hillvue NSW 2340) ready to sell or rent (undecided; the prep is the same either way): tasks, a Gantt chart with the critical path, trips to Tamworth, rooms and places, photos, costs for tax, contacts and decisions. Modelled on Tripper (posul/tripper): same stack, pipeline and Claude connector. The approved plan is a Claude Doc (link in SETUP.md).

- **Production:** `sanctuary.<account>.workers.dev` once SETUP.md is done. **Dev:** `sanctuary-dev.<account>.workers.dev` (DEV badge).
- Mac first, iPhone second: every screen must work at 375px wide, but the desk layout (≥900px, `desk:` variant) is the main one.

## Stack and layout

Cloudflare Worker (Hono) serving the API plus a React 19 + Vite + Tailwind v4 + Zustand SPA, built together by `@cloudflare/vite-plugin`. D1 (data), R2 (photos, private, served only through `/api/photos/:id/raw`), KV (sessions, rate limits, OAuth).

- `src/shared/` — types and helpers for both sides. `types.ts` holds categories, labels and the `*_FIELDS` lists; `schedule.ts` is the Gantt/critical-path maths (tested in `tests/`); `dates.ts` whole-day ISO maths.
- `src/worker/` — `index.ts` wires middleware and routes and wraps everything in `OAuthProvider`. `routes/*` call `db/*`. Every write is checked by `db/validate.ts` (`clean(table, input)`), shared with Claude's write tools. Simple tables use `routes/crud.ts`; tasks have their own (`db/tasks.ts`) because of owners, dependencies and contacts.
- `src/react-app/` — `App.tsx` (sidebar on desk, bottom bar + More on phone, path routing via `store/app.ts`), `screens/*`, `components/*`. All data comes from one `GET /api/bootstrap`; every change calls `save()` then reloads.

## Security (more than Tripper, on purpose)

- Username (an email address or a short name, `isUsername` in shared/types.ts) + password per person. PBKDF2-SHA256, 100k iterations (`lib/password.ts`, same format in `scripts/user.ts`). Minimum 12 characters.
- Sessions in KV, cookie `sanctuary_session` (HttpOnly, Secure, SameSite=Strict, 30 days). `session_epoch` on the person ends every session on password reset or switch-off.
- Lockout: 5 failures per username or 10 per IP in 15 minutes (`tooManyFails`).
- Every non-GET `/api` request needs the `X-Sanctuary: 1` header (CSRF). `lib/api.ts` adds it.
- Cloudflare Access in front of the site (SETUP.md). When `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` are set, `/api` also verifies the Access JWT. `/mcp`, `/oauth/*`, `/.well-known/*` must bypass Access (Claude's servers can't sign in to it); they have their own OAuth.
- No legal or sensitive documents in the app: Decisions → Documents holds links to private iCloud folders only.

## Claude connector (MCP)

Same design as Tripper: `/mcp` needs an OAuth token; `/authorize` (`routes/mcpAuth.ts`) asks for the person's own Sanctuary username and password, plus "Allow changes". Read tools and write tools are in `mcp/tools.ts`. **Everything Claude adds is a draft** (task or decision) for people to review (a decision is Agreed only when the person says so); `update_task` needs the version. Every write is one D1 batch with an `mcp_writes` audit row; Admin → Claude lists connections, the change log and Undo. Claude edits as person id 0, a hidden inactive row; `loadPeople` skips it. `MCP_WRITES=on` in wrangler vars enables write tools.

## Commands

```bash
npm run dev              # local app + local D1/R2/KV at http://localhost:5173
npm run db:migrate       # apply migrations to the local D1
npm run user -- --username you@example.com --name Paul [--target local|dev|prod]   # create first admin / reset a password (username: email or short name)
npx tsc -b && npm run lint && npm test   # before committing
npm run deploy:dev / npm run deploy      # manual deploys (CI normally does this)
```

## Deploying

`.github/workflows/deploy.yml`: checks on every push and PR; **`dev` → dev site**, **`main` → production**, migrations first. Deploy steps skip themselves until wrangler.jsonc has real ids. `backup.yml` dumps production D1 nightly to the `db-backups` branch; the Worker cron also writes a JSON copy to R2.

## Rules

- **Never commit secrets** (`.dev.vars` is gitignored). Production data is real: data only flows prod → dev.
- **Schema changes = a new numbered migration.** Never edit an applied migration. A data migration that changes rows stamps `last_edited_by = 0` (shown as "Claude (import)"). Never show "someone": names come from `lib/editors.ts` (`Claude (via Paul)` from `mcp_writes`, `A removed person` for a blank stamp).
- **One date field**: `components/DateInput.tsx`. A To date takes `after={from}`, and setting a From moves an empty or earlier To with `followOn` (shared/dates.ts) (Paul: on all dates).
- **No native dialogs**: `confirmDialog()` from `lib/confirm.ts`.
- **One way to add photos**: `components/Photos.tsx` (`Photos`, `AddPhotosButton`, `PhotoGrid`, the viewer). Every photo has a note and can link to a room/place, a task, a cost (receipts) and/or a decision (evidence, migration 0008). Don't add other upload UIs (Paul found Tripper's inconsistent).
- **One way to edit a record**: `components/Edit.tsx` `EditPanel` + `lib/form.ts`, or `TaskPanel` for tasks. Panels slide in from the right on desk, full screen on the phone. Deletes always confirm.
- **Zustand selectors must return stable values**: select `s.data` pieces and derive with `.filter` outside the selector; use `NONE` for empty lists. A selector that builds a new array loops forever.
- Links open in a new tab (`target="_blank" rel="noopener noreferrer"`).

## Design decisions (settled with Paul — don't undo without asking)

- **Sale or rent agnostic (Paul, 13 Dec 2026).** `project.outcome` is undecided / sale / rent (Settings); it only changes labels (`OUTCOME_LABEL`, `TARGET_LABEL`). Rent-only drafts say "(if renting)". "Decide: sell or rent" is a draft task that the appraisals and aged care advice feed into. Don't add rent-only or sale-only features without asking.
- **No countdown and no dates back-calculated from the target date.** The target date (`project.target_date`, "ready by": listing or lease start) is only a reference line on the Gantt and a warning when the plan runs past it.
- **Tasks start as drafts** and count only once accepted (Tasks → To review; Accept/Reject). The old tracker sheet's 26 tasks and 5 NSW minimum-standards checks were imported as drafts (`migrations/0002_seed.sql`, generated by `scripts/gen-seed.ts`). The 100-task NSW sale list (3 levels, with dependencies) came in as Claude drafts in `0006_sale_tasks.sql` (`scripts/gen-sale-import.mjs`); it rejected the 24 tracker/checklist drafts it covers if they were still drafts.
- **Subtasks (Paul, 13 Dec 2026)**: `tasks.parent_id`, at most 3 levels, rules in `shared/tree.ts` (checked by the Worker). A task with subtasks is a summary: on the Gantt a bracket spanning them that folds; only leaf tasks are scheduled (`scheduleTree`), dependencies on a summary mean its leaves and a summary's dependencies pass down. Deleting a task moves its subtasks up a level.
- **People photos (Paul, 13 Dec 2026)**: anyone sets their own in Settings → Your photo (the sidebar name opens Settings), an admin anyone's in Admin → Edit; `components/AvatarPicker.tsx` with `AvatarCropper` (drag, zoom slider, wheel or pinch behind the round mask; 256px square JPEG), R2 `avatars/`, `people.avatar_at` busts the cache; `Avatar` shows it wherever initials appeared. This is the one upload outside `Photos.tsx`.
- **Deleting people** (Admin): refused for yourself, for the last admin who can sign in, and for anyone who paid a cost (switch them off instead).
- **Tasks can have several owners**; owners are the people Admin adds. **Repairs are tasks** in the Repairs category (with contacts and costs), not a separate table.
- **Gantt** shows trips and tasks, dependencies (finish-to-start), the critical path in red, today and target lines; tasks are added and edited from the Gantt as well as Tasks, Home, House and Trips. Drag a bar to move it, its right edge to resize, the dot after it onto another bar to link (click an arrow to unlink). Simple progress shading from status; milestones (`tasks.milestone`, migration 0005) are diamonds; filters by person and room. No saved baseline and no PDF/print (Paul: "not now").
- **Tasks page is an outline (Paul, 13 Dec 2026)**: click a title to rename in place; row buttons add a task below or under (Enter keeps adding, Escape stops), indent/outdent, open details; Collapse all / Expand all in the toolbar (one fold state shared by the page's lists); drag a task above or below another to reorder it, or onto its middle to nest (subtasks travel with it; `POST /tasks/:id/move`, `tasks.sort_order` from migration 0017, not versioned); "In my order" is the default view and the only one that reorders, "By due date" etc. just sort. "Add a task" at the bottom. Tasks added in To review are drafts. The side panel is for details only (`components/TaskRow.tsx`).
- **Theme**: Light / Dark / System in Settings (`lib/theme.ts`, `[data-theme='dark']` tokens in index.css).
- **Updates and version** as in Tripper: `components/UpdatePrompt.tsx` (prompt to refresh, `BuildTag`) and `lib/appUpdate.ts`; Settings has Version and Check for updates.
- **Decisions (Paul, 13 Dec 2026)**: status Draft / Proposed / Agreed / Rejected (migration 0009) with a filter at the top; agreement happens by phone or text, so no per-person agree ticks (`decision_agreements` dropped in 0007). `decided_on` is the date agreed or rejected. Evidence is photos/PDFs via `Photos decisionId`. Claude's `add_decision` defaults to draft.
- **Task status** includes Blocked (migration 0010 rebuilt `tasks` for the CHECK, saving and restoring the rows that point at it: copy that pattern for any future rebuild). **Levels are shaded** with `lib/levels.ts` in the Tasks outline and the Gantt.
- **Contacts are companies with their people (Paul, 13 Dec 2026)**: `contacts.kind` company/person and `company_id` (migration 0013). One card per company with its shared phone/website and its people inside; people with no company stand alone. Rules in `db/contacts.ts` (via `crudRoutes` rules and `add_contact`): a company never has a company, `organisation` is a copy of the company name, deleting a company keeps its people. Tasks and costs (`costs.contact_id`, "Paid to") link to either; pickers use `lib/contacts.ts`.
- **Trips are added by people**; Claude may only suggest them.
- **Rooms include places** (garden, garage, utilities). Clear-out is broad brush: one decision line per room, not an item inventory. Little selling. **Special items (Paul, 13 Dec 2026)**: only things that need attention, per room (`items`, migration 0014): Not decided / Keep / Sell / Donate / Dump / Family takes (who), a dealt-with tick, notes and photos (`photos.item_id`). Typed inline (`components/Items.tsx`); House lists everything still to deal with, filtered by outcome.
- **Drafts are Accepted or Deleted (Paul, 13 Dec 2026)**: no Reject. The Rejected tab only shows while old rejected tasks exist.
- **Costs**: anyone can pay; paid back from Mum's estate, held against the rent or sale proceeds (`future_rent` key), or shared. Tracked by Australian financial year with tax categories (a first guess, to check with the accountant: tax treatment differs between a sale and a rental). CSV export.
- **Look**: calm sage palette, Fraunces headings, Source Sans 3 body, semantic colour tokens only (`bg-surface`, `text-muted`, `text-accent`…), drawn icons only (`components/Icon.tsx`), dates always `en-AU`.
- After-sale or landlord log: decide in June 2027.

## Backlog

`Backlog.md` is the single list of outstanding work.
