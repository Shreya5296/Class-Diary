# 11 — Deployment and Operations

## 1. Document Control

- **Product:** Class Diary
- **Document ID:** 11
- **Status:** Authoritative Deployment & Operations Runbook
- **Version:** 5.1.0 (Current Production State — Core Four-Table + Operational Tabs & External Calendar)
- **Last Verified Date:** 2026-12-27
- **Audience:** DevOps, site reliability engineers, AI coding agents

---

## 2. Infrastructure Topology

```text
┌─────────────────────────────────┐
│     User Browser (Admin)        │
└───────────────┬─────────────────┘
                │
                ├─────────────────────────────────────────┐
                ▼ HTTPS GET (Static Assets)               ▼ HTTPS POST (API Calls)
┌─────────────────────────────────┐       ┌──────────────────────────────────────────┐
│      Vercel Hosting (SPA)       │       │    Google Apps Script Web App Endpoint   │
│  - React 18 / Vite static build │       │  - Execute as: Owner                     │
│  - vercel.json SPA rewrites     │       │  - Who has access: Anyone                │
│  - Security HTTP headers        │       │  - HMAC-SHA256 Session Verification      │
└─────────────────────────────────┘       └───────────────────┬──────────────────────┘
                                                              │ Apps Script Services
                                                              ▼
                                          ┌──────────────────────────────────────────┐
                                          │     Canonical Google Spreadsheet         │
                                          │  - ID: 1cVQknq_Ix-T6igp7c-DwwuY...       │
                                          │  - Strictly 4 physical canonical tables  │
                                          └──────────────────────────────────────────┘
```

---

## 3. Frontend Build & Vercel Deployment

### 3.1 Build Output
- Build command: `npm run build` (`tsc && vite build`).
- Output directory: `dist/`.
- Target environment: Modern evergreen browsers (ES2022).

### 3.2 SPA Routing Configuration (`vercel.json`)
```json
{
  "rewrites": [
    {
      "source": "/(.*)",
      "destination": "/index.html"
    }
  ],
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        { "key": "X-Frame-Options", "value": "DENY" },
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" }
      ]
    }
  ]
}
```

### 3.3 Frontend Environment Variables
Configure in Vercel project settings or `.env.local`:
```bash
# Production Apps Script Web App exec URL
VITE_APPS_SCRIPT_URL="https://script.google.com/macros/s/AKfycbx4d_VG4CsZIEAomX_OjNMuej06ktTYmKLME5ennLsI7mx3Fn5b-YBu9CRqe7NwrUVH3w/exec"

# Application Title in Header
VITE_APP_TITLE="Student Management Dashboard"

# Local testing flag (leave unset or false in production)
VITE_USE_MOCK_DATA="false"
```

---

## 4. Google Apps Script Backend Deployment

### 4.1 Clasp Configuration (`.clasp.json`)
```json
{
  "scriptId": "1CC_ZjGrLBD8BnrAm6CP9oDUJmUPqFy4MCc-MkBiBvCNkMA616uF_pCPL",
  "rootDir": "02-backend/apps-script"
}
```

### 4.2 Web App Execution Settings
In the Google Apps Script project settings:
- **Execute as:** Must be **`Me (the spreadsheet owner)`**.
  *(Allows the Web App to read and write the private spreadsheet using the owner's Google permissions without prompting the user for Google OAuth consent.)*
- **Who has access:** **`Anyone`**.
  *(Required so cross-origin POST requests from Vercel can reach the script. Security and authorization are handled inside `IdentityVerifier.gs` via HMAC-SHA256 session tokens and the admin allowlist).*

### 4.3 Script Properties Configuration
Configure in Apps Script Project Settings $\rightarrow$ Script Properties:
| Property | Value Description |
|---|---|
| `ADMIN_AUTH_KEY` | Cryptographic secret key used to sign and verify HMAC-SHA256 session tokens |
| `ADMIN_EMAILS` | Comma-separated admin allowlist (`ashreya0502@gmail.com`) |
| `DEFAULT_TIMEZONE` | `Asia/Kolkata` |
| `DEFAULT_CURRENCY` | `INR` |
| `SCHEMA_VERSION` | `2.0.0` |
| `LIBRARY_SPREADSHEET_ID` | Spreadsheet ID for the read-only Class Diary Library Master workbook. Required for the Library page; has no in-code fallback. |

### 4.4 Deployment Version Distinction & Current Production State
The documentation strictly distinguishes five layers of project state:
1. **GitHub Source Code:** Authoritative `main` branch in `Shreya5296/Class-Diary` (synced with `origin/main`).
2. **Apps Script Project Files:** Code pushed via `clasp push --force` from `02-backend/apps-script`.
3. **Active Production Deployment Version:** The active production deployment ID `AKfycbx4d_VG4CsZIEAomX_OjNMuej06ktTYmKLME5ennLsI7mx3Fn5b-YBu9CRqe7NwrUVH3w` is deployed in place at version **`@173`** (from commit `66a5eb8`; the historical `@52` freeze is lifted).
4. **Shipped Capabilities:** Student statuses include `ACTIVE`, `HOLD`, `PAUSED`, `INACTIVE`, and `ARCHIVED`; durable operational tabs (`IdempotencyMarkers`, `PendingMakeups`) are active alongside the four core business tables; read-only external calendar overlay (ICS sync) shipped 2026-12-23.
5. **Local Verification:** Verified locally with 1597 passing tests across 245 test files, 0 type errors, clean build, strict line limits (`<= 149` lines across 395 files), and zero hardcoded CSS color literals outside `src/styles/tokens.css`.

> [!NOTE]
> **In-Place Production Deployment:**
> Always deploy backend updates in place using `clasp deploy -i AKfycbx4d_VG4CsZIEAomX_OjNMuej06ktTYmKLME5ennLsI7mx3Fn5b-YBu9CRqe7NwrUVH3w` so the Web App URL remains unchanged. Never mutate live production data during automated tests.

---

## 5. Backup, Recovery & Rollback Runbook

### 5.1 Spreadsheet Backup Procedure
1. Create a point-in-time copy of the master Google Spreadsheet (`File -> Make a copy`).
2. Label with ISO timestamp (e.g. `Master Backup (Pre-Launch 2026-10-21T12-13-40-537Z)`).
3. The system retains historical migration backups inside the spreadsheet (e.g. `StudentId_Migration_Backup`, `_Backup_PreFourTable_*`).

### 5.2 Rollback Procedures
- **Frontend Rollback:** In the Vercel dashboard, promote the previous successful deployment to production with one click.
- **Backend Rollback:** In Apps Script, open **Deploy -> Manage deployments**, edit the active deployment, and revert the version dropdown to the previous stable version number.
- **Data Rollback:** If accidental row mutation occurs, restore the specific table from the point-in-time spreadsheet backup or revision history.
