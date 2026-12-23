# MediPulse Queue — Standalone Government Clinic Queue OS

> **Built by Team Ctrl + Alt + Defeat**

An offline-capable, multilingual (16 Indian languages) Progressive Web App (PWA) for government hospital smart queue management and patient monitoring. Designed for Vercel + Supabase (PostgreSQL + Realtime), with an automatic local demo mode (`localStorage` + `BroadcastChannel`) so every screen works live out of the box even before configuring Supabase keys.

## Key Features
- **Sequential & Emergency Tokens**: `T-001`, `T-002` for standard/follow-up visits; `E-001` for Position 0 emergency triage jumps.
- **Zero-Refresh Realtime Sync**: Powered by Supabase Realtime (`visits` and `clinic_state` tables) with automatic cross-tab `BroadcastChannel` fallback.
- **16 Indian Languages (`lib/i18n.ts`)**: English, Tamil, Hindi, Telugu, Kannada, Malayalam, Bengali, Marathi, Gujarati, Punjabi, Odia, Assamese, Urdu (RTL), Konkani, Manipuri / Meitei, and Sanskrit.
- **Voice Announcements**: Native Web Speech API (`window.speechSynthesis`) on `/tv` announces each called token and emergency jump aloud.
- **Offline-First PWA**: `public/manifest.json`, `public/sw.js`, and IndexedDB + localStorage fallback queue (`lib/offline-queue.ts`) that auto-syncs when online.
- **Automated Visit Summary PDF Email**: `POST /api/send-visit-pdf` generates an A4 PDF in memory with `jspdf` and emails it via `nodemailer` (with graceful mock fallback when SMTP keys are unset).
- **Optional Rust Compute Endpoint**: Standalone Vercel Rust serverless handler at `api/eta.rs` (`Cargo.toml`) using `vercel_runtime` 2.x, paired with a pure TypeScript fallback (`lib/eta.ts` & `/api/eta`).

## Pages & Demo PINs
| Route | Purpose | PIN |
| --- | --- | --- |
| `/` | Landing & Patient Live Tracker (token lookup, accessibility badges, 3-away browser notification) | Open |
| `/checkin` | Mobile-first self check-in (auto-fills returning patients by phone; try `9876543210`) | Open |
| `/tv` | High-contrast Corridor TV Display (Now Serving, Next 4, Flashing Emergency Banner, Voice) | Open |
| `/doctor` | Doctor Control Portal (patient history, clinical notes/Rx, giant `CALL NEXT` / `COMPLETE & SEND PDF + NEXT`) | `1234` |
| `/admin` | Admin / Triage Portal (permanent check-in QR, `+ EMERGENCY JUMP`, walk-in booking, 80mm thermal slip print) | `9999` |

## Quick Start
```bash
npm install
cp .env.example .env.local
npm run dev
```

## Supabase Setup
1. Create a Supabase project.
2. Open the **SQL Editor** and run [`supabase/schema.sql`](./supabase/schema.sql).
3. Copy your project URL and anon key into `.env.local` (or Vercel Environment Variables):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`

## Vercel Deployment
1. Push this repository to GitHub and import it into Vercel.
2. Configure environment variables from `.env.example`.
3. Deploy — Next.js App Router, PWA headers, `/api/send-visit-pdf`, and optional Rust `/api/eta.rs` are pre-configured.
