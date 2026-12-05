# Freelancy Open API Documentation

This guide explains how external applications, scripts, calendar clients, and automation tools (such as n8n, Zapier, BI dashboards, Google Calendar, Apple Calendar, or Outlook) can authenticate and retrieve **Work Log** JSON data or subscribe to live **iCalendar (`.ics`)** feeds.

---

## 1. Generating an API Key

1. Sign in to the application as an Administrator (or a user with **Access & Users** permissions).
2. Open **Access & Users** from the navigation menu.
3. Scroll to the **Open API Keys & External Integrations** section and click **Generate API Key**.
4. Enter a descriptive **Integration / Key Name** (for example, `ERP Daily Sync`) and select the **Linked Local Account**.
5. *(Optional for HTTP / Localhost apps)* Check **Allow HTTP & Localhost Requests** if your external app runs on `http://localhost:*`, `http://127.0.0.1:*`, `http://[::1]:*`, or sends plain `http://` requests. You can also list specific allowed browser origins (for example `http://localhost:5173, https://erp.example.com`) under **Additional Allowed Origins**—and update these settings anytime via the **HTTP / Origins** button on an active key.
6. Copy the generated secret key (format: `flc_live_...`).

> **Security Notes:**
> - The full API key is displayed **only once** at creation time and is stored on the server as a cryptographic SHA-256 hash.
> - Do not commit API keys to source control or pass them in URL query strings.
> - By default, newly generated keys only allow HTTPS / same-origin calls. Enable **Allow HTTP & Localhost Requests** only on the specific API key(s) used by local development or trusted HTTP integrations.
> - You can revoke or delete an API key anytime from **Access & Users**. If the linked local user account is disabled or deleted, its API keys immediately stop working.

---

## 2. Work Log Endpoint Overview

| Property | Value |
| :--- | :--- |
| **Base URL** | `http://localhost:3000` *(local development)* or your deployed app origin (`https://your-app-domain`) |
| **Endpoint Path** | `/api/v1/work-logs` |
| **Full Example URL** | `https://your-app-domain/api/v1/work-logs?from_date=2026-12-01&to_date=2026-12-02&work_track=fulltime_maintenance` |
| **HTTP Method** | `GET` |
| **Response Format** | `application/json` |

---

## 3. Request Headers

Pass your API key in **one** of the two supported authentication headers:

| Header | Required | Value Format | Description |
| :--- | :--- | :--- | :--- |
| `Authorization` | Yes *(or use `X-API-Key`)* | `Bearer flc_live_<48-hex-chars>` | Standard Bearer token authentication |
| `X-API-Key` | Yes *(or use `Authorization`)* | `flc_live_<48-hex-chars>` | Alternative API key header |
| `Accept` | Optional | `application/json` | Requests JSON response |

---

## 4. Query Parameters

| Parameter | Type | Required | Default | Description & Accepted Values |
| :--- | :--- | :--- | :--- | :--- |
| `from_date` | `string` (`YYYY-MM-DD`) | Optional* | Today (`YYYY-MM-DD`) if both dates are omitted; or `to_date` if only `to_date` is provided | Inclusive start calendar date. Aliases `from` and `fromDate` are also accepted. |
| `to_date` | `string` (`YYYY-MM-DD`) | Optional* | Today (`YYYY-MM-DD`) if both dates are omitted (or if `from_date <= today`, defaults to today; otherwise `from_date`) | Inclusive end calendar date. Must be `>= from_date`. Aliases `to` and `toDate` are also accepted. |
| `work_track` | `string` | Optional | `fulltime_maintenance` | Filters work logs by track. Alias `workTrack` is also accepted. See supported values below. |

### Supported `work_track` Values

| Value | Label | Included Work Logs |
| :--- | :--- | :--- |
| `fulltime_maintenance` *(default when omitted or empty)* | **Full-time & Maintenance** | Work logs assigned to **Full-time** projects and **Maintenance** projects (excludes Freelance and standalone custom entries) |
| `all` | **All Track** | All work logs (Full-time, Maintenance, Freelance, and standalone custom entries) |
| `fulltime` | **Full-time Only** | Only work logs assigned to **Full-time** projects |
| `maintenance` | **Maintenance Only** | Only work logs assigned to **Maintenance** projects |
| `freelance` | **Freelance Only** | Only work logs assigned to **Freelance** projects |

---

## 5. JSON Response Format

### Success Response (`200 OK`)

```json
{
  "filters": {
    "from_date": "2026-12-01",
    "to_date": "2026-12-02",
    "work_track": "fulltime_maintenance",
    "work_track_label": "Full-time & Maintenance"
  },
  "summary": {
    "total_entries": 2,
    "done_entries": 1,
    "doing_entries": 1,
    "total_duration_minutes": 300,
    "total_duration_hours": 5
  },
  "data": [
    {
      "id": "log_9f8a7b6c5d",
      "date": "2026-12-02",
      "start_time": "09:00",
      "end_time": "12:00",
      "duration_minutes": 180,
      "duration_hours": 3,
      "title": "Implement inventory sync API",
      "status": "done",
      "notes": "Deployed webhook handler and verified staging run",
      "work_track": "fulltime",
      "project_type": "project",
      "project_id": "prj_101",
      "project_code": "FT-001",
      "project_name": "Core ERP Platform",
      "client_or_dept": "Internal Engineering",
      "maintenance_project_id": null,
      "created_at": "2026-12-02T09:05:00.000Z"
    },
    {
      "id": "log_4e3d2c1b0a",
      "date": "2026-12-01",
      "start_time": "13:30",
      "end_time": "15:30",
      "duration_minutes": 120,
      "duration_hours": 2,
      "title": "Monthly database index maintenance",
      "status": "doing",
      "notes": "Completed primary shard check; vacuum scheduled",
      "work_track": "maintenance",
      "project_type": "maintenance",
      "project_id": null,
      "project_code": "MNT-04",
      "project_name": "Warehouse Server Ops",
      "client_or_dept": "Jakarta DC",
      "maintenance_project_id": "mnt_204",
      "created_at": "2026-12-01T13:32:00.000Z"
    }
  ]
}
```

### Field Reference

#### `filters`
- `from_date` (`string`): Resolved start date (`YYYY-MM-DD`).
- `to_date` (`string`): Resolved end date (`YYYY-MM-DD`).
- `work_track` (`string`): Resolved normalized track filter key.
- `work_track_label` (`string`): Human-readable filter label.

#### `summary`
- `total_entries` (`number`): Total matching work log items.
- `done_entries` (`number`): Count of entries with `status === "done"`.
- `doing_entries` (`number`): Count of entries with `status === "doing"`.
- `total_duration_minutes` (`number`): Total logged minutes across returned entries.
- `total_duration_hours` (`number`): Total logged hours rounded to 2 decimal places.

#### `data[]` (sorted by `date` descending, then `start_time` descending)
- `id` (`string`): Unique work log ID.
- `date` (`string`): Log date (`YYYY-MM-DD`).
- `start_time` (`string | null`): Start time in `HH:mm` 24-hour format, or `null` if not set.
- `end_time` (`string | null`): End time in `HH:mm` 24-hour format (calculated from `start_time` + `duration_minutes` when omitted), or `null`.
- `duration_minutes` (`number`): Duration in minutes.
- `duration_hours` (`number`): Duration in hours rounded to 2 decimal places.
- `title` (`string`): Work log task/entry title.
- `status` (`"doing" | "done"`): Work log status.
- `notes` (`string`): Optional notes or remarks.
- `work_track` (`"fulltime" | "freelance" | "maintenance" | "custom"`): Track classification of this entry.
- `project_type` (`"project" | "maintenance" | "custom"`): Source type of the linked project.
- `project_id` (`string | null`): Project ID when linked to a regular project.
- `project_code` (`string | null`): Project or maintenance code.
- `project_name` (`string | null`): Project or maintenance name.
- `client_or_dept` (`string | null`): Client, department, or maintenance site name.
- `maintenance_project_id` (`string | null`): Maintenance project ID when linked to a maintenance project.
- `created_at` (`string`): ISO 8601 creation timestamp.

---

## 6. Error Responses

All error responses return JSON in the format `{ "error": "<message>" }`.

| HTTP Status | Meaning | Common Cause |
| :--- | :--- | :--- |
| `400 Bad Request` | Invalid query parameter | Invalid `YYYY-MM-DD` date, `from_date > to_date`, or unsupported `work_track` value |
| `401 Unauthorized` | Authentication failed | Missing header, malformed key, invalid key, or revoked API key |
| `403 Forbidden` | Access denied | The linked user account is disabled/removed, or HTTP / origin access is not enabled for this API key |
| `500 Internal Server Error` | Unexpected server error | Database read failure |

Example `401` response:
```json
{
  "error": "Invalid or revoked API key."
}
```

Example `400` response:
```json
{
  "error": "from_date must be less than or equal to to_date."
}
```

---

## 7. Integration Examples

### cURL (`Authorization: Bearer`)

```bash
curl -X GET \
  "http://localhost:3000/api/v1/work-logs?from_date=2026-12-01&to_date=2026-12-02" \
  -H "Authorization: Bearer flc_live_your_api_key_here" \
  -H "Accept: application/json"
```

*(Omitting `work_track` defaults to `fulltime_maintenance`.)*

### cURL (`X-API-Key` with `all` track)

```bash
curl -X GET \
  "http://localhost:3000/api/v1/work-logs?from_date=2026-12-01&to_date=2026-12-31&work_track=all" \
  -H "X-API-Key: flc_live_your_api_key_here" \
  -H "Accept: application/json"
```

### JavaScript / Node.js (`fetch`)

```ts
const params = new URLSearchParams({
  from_date: '2026-12-01',
  to_date: '2026-12-02',
  // Optional: defaults to 'fulltime_maintenance' when omitted
  work_track: 'fulltime_maintenance',
});

const response = await fetch(
  `http://localhost:3000/api/v1/work-logs?${params.toString()}`,
  {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${process.env.FREELANCY_API_KEY}`,
      Accept: 'application/json',
    },
  }
);

if (!response.ok) {
  const err = await response.json().catch(() => ({}));
  throw new Error(err.error || `HTTP ${response.status}`);
}

const payload = await response.json();
console.log('Total hours:', payload.summary.total_duration_hours);
console.log('Entries:', payload.data);
```

### Python (`requests`)

```python
import os
import requests

resp = requests.get(
    "http://localhost:3000/api/v1/work-logs",
    params={
        "from_date": "2026-12-01",
        "to_date": "2026-12-02",
        "work_track": "fulltime_maintenance",
    },
    headers={
        "X-API-Key": os.environ["FREELANCY_API_KEY"],
        "Accept": "application/json",
    },
    timeout=15,
)
resp.raise_for_status()
result = resp.json()
print(result["summary"], len(result["data"]))
```

---

## 8. Published Calendar Subscription (`.ics` Feed)

Freelancy can publish read-only **iCalendar (RFC 5545 `.ics`)** subscription feeds so external calendar apps (Google Calendar, Apple Calendar, Microsoft Outlook, Thunderbird, or custom services) automatically poll and stay synced with your Freelancy schedule.

### Creating a Published Calendar Feed

1. Open **Calendar Timeline** in Freelancy.
2. Click **Publish Calendar**.
3. Configure the feed:
   - **Feed Name** (shown as the subscribed calendar title via `X-WR-CALNAME`)
   - **Work Track Scope**: `all`, `fulltime_maintenance`, `fulltime`, `maintenance`, or `freelance`
   - **Project Filter**: All Projects or a specific project / maintenance project
   - **Included Items**: Task Planned Dates, Task Deadlines, Meetings, Customer Visits, and optionally Completed Tasks/Meetings
   - **Allow HTTP & Localhost Requests**: Enable if external tools or local apps fetch the `.ics` feed over plain `http://` or from `http://localhost:*`
4. Click **Publish Calendar & Generate URL** and copy either the `https://` URL or `webcal://` URL.

> **Security Notes:**
> - Because standard calendar apps do not send custom `Authorization` or `X-API-Key` headers when subscribing to a URL, access is authorized by a high-entropy 192-bit capability token (`flc_cal_...`) stored as a SHA-256 hash on the server.
> - The full subscription URL is displayed **only once** at creation or regeneration. You can **Edit** scope filters anytime without changing the URL, **Regenerate URL** to rotate the secret token, or **Revoke / Delete** a feed immediately.
> - If the feed owner's local account is disabled, deleted, or loses `calendar` section access, the subscription feed immediately stops serving events.

### Subscription Endpoint Overview

| Property | Value |
| :--- | :--- |
| **ICS URL** | `https://your-app-domain/api/v1/calendar/subscribe/<feed_token>.ics` |
| **Webcal URL** | `webcal://your-app-domain/api/v1/calendar/subscribe/<feed_token>.ics` |
| **HTTP Method** | `GET` *(with `OPTIONS` CORS preflight support for same-origin and localhost when enabled)* |
| **Response Content-Type** | `text/calendar; charset=utf-8` |
| **Refresh Hint Headers / Properties** | `Cache-Control: no-cache, no-store, must-revalidate`, `REFRESH-INTERVAL;VALUE=DURATION:PT15M`, `X-PUBLISHED-TTL:PT15M` |

### Subscribing in External Calendar Apps

- **Google Calendar**: Left sidebar → **Other calendars (`+`)** → **From URL** → paste the `https://.../api/v1/calendar/subscribe/flc_cal_....ics` URL. *(Requires a publicly reachable HTTPS domain.)*
- **Apple Calendar (macOS / iOS)**: **File** → **New Calendar Subscription...** → paste the `webcal://` or `https://` URL.
- **Microsoft Outlook (Web / New Outlook)**: **Add calendar** → **Subscribe from web** → paste the `https://` URL.

### Error Responses

| HTTP Status | Meaning | Common Cause |
| :--- | :--- | :--- |
| `401 Unauthorized` | Invalid or inactive feed | Malformed token, unknown token, or revoked subscription feed |
| `403 Forbidden` | Access denied | Plain HTTP request when `Allow HTTP & Localhost Requests` is disabled, disallowed Origin, or owner account disabled/unauthorized |

### Example Request (`cURL`)

```bash
curl -X GET \
  "http://localhost:3000/api/v1/calendar/subscribe/flc_cal_your_feed_token_here.ics" \
  -H "Accept: text/calendar"
```

