# Oikos

![CI](https://github.com/DaPillah/oikos-app/actions/workflows/ci.yml/badge.svg)

Oikos is a relationship-first outreach and discipleship-pipeline platform for a multi-campus college ministry (Columbia, NYU, CCNY, Pace).

> **About this repository**
> This is a **sanitized public showcase** of a private production application. Real member data, personal contact details, credentials, and internal operations documents have been removed, and the sample data is synthetic. It exists to demonstrate the engineering — not to run the live ministry.

---

## Screenshots

The student-facing capture surfaces (mobile-first, install-nothing). The leader/admin app sits behind auth.

<table>
  <tr>
    <td align="center">Cold landing (<code>/welcome</code>)</td>
    <td align="center">Ways to say hi (<code>/hi</code>)</td>
  </tr>
  <tr>
    <td align="center"><img src="public/screenshots/welcome.png?v=2" alt="Cold landing page" width="320"></td>
    <td align="center"><img src="public/screenshots/hi.png?v=2" alt="Ways to connect" width="320"></td>
  </tr>
  <tr>
    <td align="center">Leader home (<code>Today</code>)</td>
    <td align="center">Leader sign-in (<code>/login</code>)</td>
  </tr>
  <tr>
    <td align="center"><img src="public/screenshots/today.png?v=2" alt="Today home" width="320"></td>
    <td align="center"><img src="public/screenshots/login.png?v=2" alt="Sign in" width="320"></td>
  </tr>
</table>

## What it is

Three products in one codebase:

1. **A follow-up / touchpoint engine** — two-way SMS, a shared inbox, guardrailed admin broadcasts, optional automated "journeys," and consent compliance baked in.
2. **A discipleship pipeline** — a five-stage funnel (Campus → Crowd → Community → Committed → Core) where *placement into a small group* is the leading metric, not raw contact counts.
3. **A leader operating system** — each leader gets a daily "Today" queue of who to reach out to, with a pre-drafted message they send from their own phone in one tap.

## In use

Oikos runs a real campus ministry. Its first full semester (fall 2026, September to December), from the production app's own records:

| | |
|---:|:---|
| **748** | people on the roster at its peak (late November) |
| **270** | of them opted in to texts |
| **1,222** | event sign-ins across **36** events |
| **15** | Saturday R20 Nights, averaging **~30** sign-ins each |
| **66** | sign-ins at Friendsgiving, the semester high: more than double a typical Night |
| **602** | texts sent in **5** broadcasts |
| **46** | guests from other schools put on Columbia's gate list for events on campus |
| **14** | team members with their own logins |

```mermaid
xychart-beta
    title "Sign-ins at each Saturday R20 Night, fall 2026"
    x-axis ["9/12", "9/19", "9/26", "10/3", "10/10", "10/17", "10/24", "10/31", "11/7", "11/14", "11/21", "11/28", "12/5", "12/12", "12/19"]
    y-axis "Sign-ins" 0 --> 70
    bar [36, 27, 31, 35, 30, 27, 40, 35, 30, 29, 66, 4, 23, 18, 15]
```

11/21 was Friendsgiving, promoted with one broadcast and an RSVP link. 11/28 was Thanksgiving weekend, and December runs into finals.

## How it works

A student is captured once (a QR at an event, a link, or a sign-in). From there the system tracks them through the funnel and puts the *next relationship* in front of the right leader every day — never a mass blast.

```mermaid
flowchart TD
    A["Student capture: QR, link, or event sign-in"] --> B["Person created at 'Campus' stage"]
    B --> C["5C pipeline: Campus, Crowd, Community, Committed, Core"]
    C --> D["Daily 'Today' queue per leader (who's due)"]
    D --> E["Leader sends a pre-drafted text from their own phone"]
    E --> G["Two-way SMS (Twilio)"]
    C -.->|"only once the team switches a journey on"| F["Journey engine (scheduled sweep) sends follow-ups signed with the leader's name"]
    F --> G
    G --> I["Guardrails: consent trail, STOP, quiet hours, links on own domain"]
    H["Event sign-ins + Hangout attendance"] --> J["Attendance rule suggests stage moves"]
    J -->|"a leader taps, or a pastor turns on automatic"| C
```

The **"who's due today" logic**, the **send-window / quiet-hours math**, the **attendance-based stage rules**, and **SMS segment counting** are the heart of the system and live as pure, unit-tested functions in `src/lib` — independent of the database and framework.

## Stack

- **Next.js** (App Router, PWA) + **React 19** + **Tailwind**
- **Postgres** (hosted on Supabase), queried directly with `pg`: parameterized SQL in an isolated schema
- **Custom auth**: bcrypt-hashed passwords and signed JWT sessions (`jose`), with every permission checked in server actions
- **Vercel Cron** for the scheduled sweep that runs journeys and nightly upkeep, with idempotent sends so a retry never double-texts
- **Twilio** (SMS)
- **Anthropic SDK** for an opt-in, safety-gated counseling-assist feature
- **Vercel** for hosting
- TypeScript end to end (~17k lines)

## Architecture highlights

- **`src/lib/`** — the domain core, framework-free and unit-tested: the funnel model, the "who's due today" queue logic, the attendance-based stage rules, event/invite routing, SMS composition and segment counting, de-identification, and the journey engine.
- **`src/app/`** — Next.js routes and server actions; server actions enforce authorization server-side (the UI is never trusted).
- **`supabase/migrations/`** — the full Postgres data model as incremental migrations, with synthetic seed data for local development.
- **`tests/`** — unit tests for the pure core: the "who's due" queue logic, send-window/quiet-hours math, the stage rules, SMS segment counting and broadcast merge tags, event/invite routing, and phone + formatting helpers.

### Design decisions worth calling out

- **Relationship-first, not mass automation.** The unit of the system is *one leader ↔ one friend*: everyday outreach is drafted for a person and sent by a human. Broadcasts exist for logistics people would genuinely miss, but they are admin-only, picked by segment, capped, and show the consent math before a two-step confirm. Each text can be signed by the recipient's own leader (`[LEADER_NAME]`).
- **Reliability without a robotic feel.** The app owns the leader's *memory and composition*: it drafts a warm follow-up and the leader one-taps send from their own number. Automated journeys can backstop from the org number, signed with the leader's name, but each one stays off until the team switches it on, and a leader's own text or logged touch silences it.
- **Stages follow attendance, not guesswork.** Community means 2 of the last 4 Nights; Committed means 2 of the last 4 weeks that had a Hangout or midweek event. Moving someone back takes two whole windows below the line, RSVPs don't count, and anyone moved by hand or put on hold is left alone. The rule core is `src/lib/stageRules.ts`; in production it feeds an Overview panel where every move is a suggestion until a pastor turns on automatic moves for that rule.
- **Texts counted the way carriers bill them.** The broadcast composer counts GSM-7 vs Unicode segments, so one curly apostrophe or emoji is flagged before it doubles or triples the cost of a send.
- **Compliance built in, not bolted on.** Pause-on-reply, recipient-local quiet hours, a consent audit trail, STOP handling everywhere, and links restricted to the ministry's own domain.
- **Responsible AI.** The counseling-assist feature coaches the *leader*, never diagnoses the member. Member-identifying content is de-identified before any model call, a deterministic crisis check always surfaces a referral regardless of model output, and the whole feature stays dark behind a flag until legal/pastoral gates clear.

## Local development

You need Node 22 (20.6 or later works) and Docker, which runs a throwaway Postgres. No Supabase or Twilio account is needed.

```bash
git clone https://github.com/DaPillah/oikos-app.git && cd oikos-app
npm install
cp .env.example .env.local
echo "AUTH_SECRET=$(openssl rand -hex 32)" >> .env.local
docker run -d --name oikos-db -e POSTGRES_PASSWORD=localdev -p 127.0.0.1:5432:5432 postgres:16-alpine
npm run db:setup
npm run db:password -- alex@example.com choose-a-password
npm run dev
```

Then open http://localhost:3000 and sign in as `alex@example.com` with the password you chose.

- `db:setup` applies every migration in `supabase/migrations/` in order, including synthetic demo data: 5 team members and 11 made-up people, so the Today queue is full on first sign-in. It's safe to re-run.
- Alex and Dana are admins; Chris, Maria and Priya are leaders (all `@example.com`). Give any of them a password with `db:password` to see the app from their side.
- Nothing is ever texted: unless `SMS_PROVIDER=twilio` is set, every send is a dry run.
- Already running Postgres on port 5432? Use `-p 127.0.0.1:5433:5432` and change the port in `.env.local`.
- To use a hosted Postgres such as Supabase, put its connection string in `SUPABASE_DB_URL` (without `?sslmode=disable`) and run `ALLOW_REMOTE_DB_SETUP=1 npm run db:setup` against an empty database.
- When you're done: `docker rm -f oikos-db`.

```bash
npm test          # run the unit tests
npm run build     # production build
```

## Authors

A collaboration between **[Ekow Bentsi-Enchill](https://github.com/ekowbe)** and **[Justin Oketunmbi](https://github.com/DaPillah)**.

## License

Source-available for **viewing and evaluation only** — all rights reserved. No reuse
without written permission. See [LICENSE](./LICENSE).
