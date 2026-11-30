# Freelancy — Productivity, Project & Visit Workspace

Freelancy is a full-stack productivity web application for managing **Full-time** and **Freelance** work by project. It combines task planning & deadlines, calendar synchronization (Google Calendar & Microsoft Outlook), customer visit scheduling with automatic IDR travel expense tracking, project budget monitoring, daily work logs, filtered reports, automated alerts, and local username/password access control.

---

## Core Features

- **Projects & Tasks:** Organize Full-time and Freelance projects with custom **Project Codes**, statuses (`active`, `on_hold`, `completed`, `archived` with archive visibility toggle), task priorities, planned work dates, and deadline dates.
- **Calendar Timeline:** Interactive monthly timeline displaying planned do-dates, task deadlines, scheduled customer visits, and live events synced from Google Calendar and/or Microsoft Outlook.
- **Customer Visits & Auto-Synced Travel Costs (IDR):** Schedule customer visits (date, time, location, purpose) and select transport mode (**Car** or **Motorcycle**) with gas/oil and toll costs in Indonesian Rupiah (`Rp`). Visit travel expenses automatically sync to the linked project's budget and appear on the calendar, with weekly and monthly (past & upcoming) travel spend summaries.
- **Budgets & Expenses:** Track spending against project budget caps across categories (`software`, `hardware`, `contractor`, `travel`, `marketing`, `operations`, `other`) with automated budget warning alerts.
- **Daily Work Log & Reports:** Quick **Daily Entry** capture from the top bar, progress tracking (`doing` / `done`), and filtered reporting by **Work Track** (Full-time / Freelance), **Project**, and date range with **CSV**, **JSON**, **ICS calendar**, and **Print/PDF** exports.
- **Settings & Calendar Integrations:** Dedicated **Settings** menu for signing in to **Google Calendar** and **Microsoft Outlook**, toggling auto-sync defaults, configuring deadline/budget alert rules, and changing your account password.
- **Local Authentication & Access Management:** Username/password sign-in gate with a one-time first-run administrator setup and an **Access & Users** management console to create users, reset passwords, disable accounts, and authorize specific roles (`Admin`, `Member`, `Viewer`) and workspace menus.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Backend & Database:** Express (`server.ts`) + **SQLite** (`better-sqlite3` in `server/db.ts`) storing projects, tasks, customer visits, expenses, work logs, settings, user accounts, and sessions
- **Google Calendar:** Firebase Authentication + Google Calendar API (`calendar.events` scope)

---

## Prerequisites

- **Node.js** `v22.18+` recommended (for native `node server.ts` execution in production), or **Node.js `v20+`** using `tsx`
- **npm** (or **bun**)
- *(Optional, for containerized deployment)* **Docker** & **Docker Compose v2**

---

## Step-by-Step Local Deployment Guide

### 1. Install Dependencies

From the project root directory:

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Edit `.env` for local usage:

```env
# Port for the Express + Vite server (default: 3000)
PORT=3000

# Base URL where the app runs locally (used for Outlook OAuth callback)
APP_URL="http://localhost:3000"

# Optional: Set a fixed administrator account via environment variables.
# Leave blank to use the interactive First-Run Admin Setup screen instead.
LOCAL_ADMIN_USERNAME=""
LOCAL_ADMIN_PASSWORD=""

# Optional: Required only if enabling Microsoft Outlook email & calendar sync
OUTLOOK_CLIENT_ID=""
OUTLOOK_CLIENT_SECRET=""
OUTLOOK_TENANT_ID="common"

# Optional: Custom path for the SQLite database file (defaults to .data/freelancy.db)
SQLITE_DB_PATH=".data/freelancy.db"
```

> **Note:** Never commit `.env` or `.data/` to version control (both are already listed in `.gitignore`).

### 3. Initialize & Verify the SQLite Database (Optional)

The server automatically creates and migrates `.data/freelancy.db` (or `SQLITE_DB_PATH`) on startup. If you want to initialize or verify the SQLite database and apply pending schema migrations before launching the server, run:

```bash
npm run db:check
```

### 4. Run Locally in Development Mode

Start the Express backend with Vite middleware attached on port `3000`:

```bash
npm run dev
```

Open your browser to:

```text
http://localhost:3000
```

### 5. Build & Run Locally in Production Mode

To verify TypeScript types, build the optimized frontend bundle into `dist/`, and serve it from the Express server:

1. **Run type checking:**
   ```bash
   npm run lint
   ```

2. **Initialize/verify the SQLite database:**
   ```bash
   npm run db:check
   ```

3. **Build the production frontend assets:**
   ```bash
   npm run build
   ```

4. **Start the production server:**
   - **macOS / Linux (Node.js v22.18+):**
     ```bash
     NODE_ENV=production npm start
     ```
   - **Windows PowerShell (Node.js v22.18+):**
     ```powershell
     $env:NODE_ENV="production"; npm start
     ```
   - **Windows Command Prompt (CMD, Node.js v22.18+):**
     ```cmd
     set NODE_ENV=production && npm start
     ```
   - **Node.js v20 – v22.17** (if native `.ts` execution is unavailable in your Node version):
     - macOS / Linux: `NODE_ENV=production npx tsx server.ts`
     - Windows PowerShell: `$env:NODE_ENV="production"; npx tsx server.ts`

5. Open `http://localhost:3000` in your browser.

---

## Docker Deployment Guide

Freelancy includes a multi-stage `Dockerfile`, `.dockerignore`, and `docker-compose.yml` running a non-root Node.js 22 container with persistent SQLite storage (`/app/.data/freelancy.db`) and a built-in `/api/health` check.

### Option A: Deploy with Docker Compose (Recommended)

1. *(Optional)* Copy `.env.example` to `.env` if you want to customize `PORT` (both the published host port and container port follow `PORT`, defaulting to `3000`), set `APP_URL`, configure Outlook OAuth, or preset `LOCAL_ADMIN_USERNAME` / `LOCAL_ADMIN_PASSWORD`:
   ```bash
   cp .env.example .env
   ```
   > On Windows PowerShell: `Copy-Item .env.example .env`

2. Build and start the container in detached mode:
   ```bash
   docker compose up -d --build
   ```

3. Verify the container is running and healthy:
   ```bash
   docker compose ps
   docker compose logs -f freelancy
   ```

4. Open your browser to `http://localhost:3000` (or `http://localhost:<PORT>` / `APP_URL` if customized in `.env`).

5. Common Docker Compose maintenance commands:
   - **Stop container (keeps SQLite data volume):** `docker compose down`
   - **Rebuild after pulling code updates:** `docker compose up -d --build`
   - **Back up the SQLite database from the Docker volume:**
     ```bash
     docker cp freelancy:/app/.data/freelancy.db ./freelancy-backup.db
     ```

### Option B: Deploy with Standalone Docker CLI

1. **Build the production Docker image:**
   ```bash
   docker build -t freelancy:latest .
   ```

2. **Run the container with a persistent volume for SQLite** (adjust `3000` / `PORT` if you want a custom port):
   - **macOS / Linux:**
     ```bash
     docker run -d \
       --name freelancy \
       --restart unless-stopped \
       -p 3000:3000 \
       -e PORT=3000 \
       -v freelancy_data:/app/.data \
       freelancy:latest
     ```
   - **Windows PowerShell:**
     ```powershell
     docker run -d `
       --name freelancy `
       --restart unless-stopped `
       -p 3000:3000 `
       -e PORT=3000 `
       -v freelancy_data:/app/.data `
       freelancy:latest
     ```
   - *(Optional)* Pass an `.env` file instead of individual `-e` flags by adding `--env-file .env` and matching `-p <PORT>:<PORT>` to the `PORT` in `.env` (keep `SQLITE_DB_PATH=/app/.data/freelancy.db` so data stays inside the mounted volume).

3. Verify health status:
   ```bash
   docker ps
   curl http://localhost:3000/api/health
   ```

> **Reverse Proxy / Production Domain Notes:** If hosting behind Nginx, Caddy, or Traefik over HTTPS, set `APP_URL="https://your-domain.com"` in `.env` so Outlook OAuth callbacks resolve properly, and forward `X-Forwarded-Proto` (`server.ts` has `trust proxy` enabled and automatically marks session cookies `Secure` when `https` is detected).

---

## Initial Login & User Access Setup

1. On your first visit to `http://localhost:3000` (when `LOCAL_ADMIN_PASSWORD` is left empty), you will see the **Create Administrator Account** setup form.
2. Enter a **Display Name**, **Username** (`3–32` characters: letters, numbers, `.`, `_`, `-`), and **Password** (minimum `6` characters).
3. Submitting creates the primary `admin` account and signs you into the workspace.
4. Open **Access & Users** in the left sidebar at any time to:
   - Create additional local user accounts
   - Assign roles:
     - **Admin:** Full access to all workspace views and user management
     - **Member:** Standard read/write access with customizable menu permissions
     - **Viewer:** Read-only access (create, edit, and delete actions are disabled)
   - Authorize or restrict specific sidebar menus per user
   - Reset passwords or disable/re-enable accounts

---

## Optional: Local Setup for Google & Outlook Calendars

All **Sign in with Google** and **Sign in with Outlook** buttons are located inside **Settings** in the sidebar.

### Microsoft Outlook Email & Calendar (Local)
1. Open the [Microsoft Entra admin center](https://entra.microsoft.com/) -> **App registrations** -> **New registration**.
2. Add a **Web** redirect URI for local deployment:
   ```text
   http://localhost:3000/auth/outlook/callback
   ```
3. Under **API permissions**, add Microsoft Graph delegated permissions:
   - `User.Read`
   - `Calendars.ReadWrite`
   - `openid`, `profile`, `email`, `offline_access`
4. Create a client secret under **Certificates & secrets** and set `OUTLOOK_CLIENT_ID` and `OUTLOOK_CLIENT_SECRET` in your `.env` file.
5. Restart the server and sign in from **Settings -> Calendar & Email Connections**.

### Google Calendar (Local)
- Google Calendar sign-in uses the Firebase client config in `firebase-applet-config.json`.
- If running on a custom local hostname/port, ensure `localhost` is listed under **Firebase Console -> Authentication -> Settings -> Authorized domains** and that Google Calendar API (`https://www.googleapis.com/auth/calendar.events`) is enabled in the linked Google Cloud project.

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts `server.ts` via `tsx` with Vite dev middleware on port `3000` |
| `npm run build` | Builds frontend production assets to `dist/` |
| `npm start` | Starts `server.ts` with `node` (set `NODE_ENV=production` to serve `dist/`) |
| `npm run lint` | Runs TypeScript compiler check (`tsc --noEmit`) |
| `npm run db:check` | Initializes/verifies `.data/freelancy.db` and applies pending schema migrations |
| `npm run clean` | Removes `dist/` and compiled build artifacts |

---

## Data Storage & Security Notes

- **SQLite Database (`.data/freelancy.db`):** All projects, tasks, customer visits, expenses, daily work logs, notification settings, local user accounts, and active sessions are stored server-side in SQLite (`WAL` mode enabled, foreign keys enforced). You can back up the entire app state by copying this single database file (or configure a custom location via `SQLITE_DB_PATH`).
- **Automatic Database Creation & Schema Updates:** On every server boot (`npm run dev` / `npm start`) or `npm run db:check`, `server/db.ts` automatically creates `.data/` and `freelancy.db` if they do not exist, runs `PRAGMA quick_check` on existing databases, creates any newly added tables (`CREATE TABLE IF NOT EXISTS`), applies pending versioned migrations tracked in `schema_migrations`, and reconciles missing columns via `ALTER TABLE ADD COLUMN`.
- **Password & Session Security:** User passwords are stored exclusively as per-user salted `scrypt` hashes—never plaintext. Sessions use `HttpOnly` cookies backed by the `local_sessions` SQLite table.
- **Exports:** Reports and schedules can still be exported anytime via **Work Log & Reports** (`CSV`, `JSON`) or **Calendar Timeline** (`.ICS`).
