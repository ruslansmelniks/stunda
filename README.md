# Stunda

Desktop-first client time tracking for consultancy work, direct clients, and personal projects.

## What is included

- Tauri + React + TypeScript desktop app scaffold
- Live timer with pause, resume, stop, and recovery from persisted timestamps
- Client, engagement, and work-item management
- Manual entry flow for backfilling work
- Timesheet list and month calendar summary
- Invoice-ready report filtering with CSV and PDF export
- Optional Supabase auth wiring for email/password and Google sign-in
- Supabase SQL migration with row-level security for future sync

## Local development

```bash
npm install
npm run dev
```

## Desktop development

Tauri requires Rust. Install it with `rustup` first, then run:

```bash
npm run tauri:dev
```

## Supabase setup

1. Copy `.env.example` to `.env`.
2. Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
3. Apply the SQL in `supabase/migrations/20260416_init.sql` to your Supabase project.
4. Enable Google provider in Supabase if you want OAuth sign-in.

Without Supabase keys, the app still works in local desktop mode using persisted browser storage.
