# Log from Shortcuts and NFC

One token logs one activity. It cannot read, edit or delete anything, and private activities are refused (also if an activity becomes private later).

## Before you start

- The iPhone must reach Rhythm over its HTTPS address: keep Tailscale connected, or be on a network that reaches your proxy. There is no offline queue here; use the app when offline.
- In Rhythm: **Settings → Shortcuts and NFC → Create token**. Copy it once, straight into the Shortcut.
- Keep the token only in the request header. Never put it in a URL or on an NFC tag, and never share or AirDrop a Shortcut that contains it. If that happens, **Revoke** and create a new one.

## The request

```http
POST https://YOUR-RHYTHM-HOST/api/shortcuts/log
Authorization: Bearer rhythm_YOUR_TOKEN
Content-Type: application/json

{"requestId": "20261230-214501-483920", "source": "NFC"}
```

| Field | Meaning |
|---|---|
| `requestId` | Required, 8–100 characters. **New for every tap, the same on a retry.** |
| `source` | `SHORTCUT` (default) or `NFC` |
| `value` | Counter or rating. Omit to use the activity's default |
| `durationSeconds` | Durations. Omit to use the default |
| `occurredAt` | ISO 8601 with offset. Omit for "now" |

Replies: `201 {"status":"logged"}`, or `200 {"status":"already logged"}` for a repeated `requestId` (still one entry). Errors: 400/422 bad input (or no default value), 401 wrong or revoked token, 403 not HTTPS, 404 activity is private, archived or gone, 429 too many requests (30 a minute per token).

## Build the Shortcut

1. **Format Date**: Current Date, custom format `yyyyMMdd-HHmmss`.
2. **Random Number**: 100000 to 999999.
3. **Text**: `[Formatted Date]-[Random Number]`.
4. **Get Contents of URL**: the address above. Method `POST`, header `Authorization` = `Bearer ` followed by the token, request body JSON with `requestId` = the Text from step 3 and `source` = `SHORTCUT`.
5. **Get Dictionary Value** `status` from the result, then **Show Notification** with it. An error reply has no `status`; show its `error` instead.

## Safe retry

A retry is safe only with the same `requestId`. Shortcuts stops when the connection fails, so keep the unsent request in a file:

1. **Get File** `rhythm-pending-walk.txt` from the Shortcuts folder, with *Error If Not Found* off. Use one file per activity.
2. **If** it has a value: read its two lines as `requestId` and `occurredAt`, and set a variable `Retry`.
   **Otherwise:** make a new `requestId` (steps 1–3), take Current Date as ISO 8601 with time for `occurredAt`, and **Save File** both lines under that name (overwrite on).
3. Send the request with both fields.
4. **If** the reply has a `status`: **Delete File** (no confirmation). If `Retry` was set, say "Sent the earlier entry. Run again to log now."

If a token was revoked while something was pending, delete the file by hand.

## NFC, Action Button and other launchers

- **NFC**: Shortcuts → **Automation** → **+** → **NFC** → Scan the tag, name it, choose **Run Immediately**, then **Run Shortcut**. Use `"source": "NFC"` (a copy of the Shortcut if you also run it by hand). The tag holds nothing; it only triggers the automation on your phone.
- **Action Button** (supported models): Settings → Action Button → Shortcut.
- **Home Screen**: the Shortcut's share menu → Add to Home Screen.
- **Control Center** (iOS 18 or later): edit Control Center → Add a Control → Shortcuts.

The phone may ask once to allow the Shortcut to contact your host; choose **Always Allow**.
