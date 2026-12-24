# SquadSplit REST API Reference

Base URL (local development): `http://localhost:4000/api`

## Conventions

- **Content Type:** `application/json` (1 MB body limit).
- **Authentication:** Dual-transport opaque sessions resolved by `attachSession` middleware:
  - Browser cookie: `squadsplit_session` (`HttpOnly`, `SameSite=Lax`, send with `credentials: 'include'`)
  - Mobile / API header: `Authorization: Bearer <token>`
- **Money Format:** All amounts are integers in the smallest currency unit (e.g., `15000` = ₹150.00 in `INR`).
- **Validation:** Request bodies are validated with Zod (`backend/src/schemas/`). Invalid payloads return `400`.
- **Errors:** Consistent JSON error envelopes rendered by `ErrorView` (e.g., `400`, `401`, `403`, `404`, `409`, `500`).

---

## Health

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server health and status check |

---

## Authentication (`/api/auth`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/auth/me` | Optional | Return the currently authenticated session user (or unauthenticated state) |
| `POST` | `/api/auth/guest` | Public | Create a quick guest user and issue a session cookie + Bearer token |
| `POST` | `/api/auth/register` | Public / Guest | Register with email & password (upgrades existing guest session in-place if present) |
| `POST` | `/api/auth/login` | Public | Sign in with email & password; returns session cookie + Bearer token |
| `POST` | `/api/auth/logout` | Session | Revoke current session in `user_sessions` and clear cookie |
| `GET` | `/api/auth/google` | Public / Guest | Start Google OAuth 2.0 + PKCE flow (`GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` required) |
| `GET` | `/api/auth/google/callback` | Public | Handle Google OAuth callback and redirect to `FRONTEND_URL` |

---

## Invites & Joining (`/api/join`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/join/:code` | Public (session-aware) | Preview outing details, active squad members, unclaimed placeholders, and existing membership for `:code` |
| `POST` | `/api/join/:code` | Public / Session | Join an outing by invite code or claim an unclaimed member placeholder (auto-provisions guest session if needed) |

---

## Outings (`/api/outings`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/outings` | Required | List outings the current user belongs to |
| `POST` | `/api/outings` | Required | Create a new outing (creator becomes `organizer`) |
| `GET` | `/api/outings/:id` | Required | Fetch full outing details, members, polls, expenses, and settlements |
| `PATCH` | `/api/outings/:id` | Required | Update outing details, dates, invite settings, or lifecycle status (`planning` → `active` → `settling` → `completed`) |
| `DELETE` | `/api/outings/:id` | Required | Delete an outing (active outings support multi-member deletion approvals) |

### Outing Members

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/outings/:id/members` | Required | Add a manual/unclaimed member placeholder to the outing |
| `PATCH` | `/api/outings/:id/members/:memberId` | Required | Update member RSVP, UPI ID, join approval/rejection, or display details |

### Outing Polls

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/outings/:id/polls` | Required | Create a poll (`rsvp`, `venue`, `date`, or `custom`) with options |
| `POST` | `/api/polls/:pollId/vote` | Required | Cast or toggle a vote on a poll option |
| `PATCH` | `/api/polls/:pollId` | Required | Update poll state (e.g., close or reopen poll) |

### Outing Expenses

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/outings/:id/expenses` | Required | List expenses with payers and splits for an outing |
| `POST` | `/api/outings/:id/expenses` | Required | Record an expense (`equal`, `exact`, `percentage`, or `shares` split; single or multi-payer). Returns `403` if a `planning` outing is expired until rescheduled |
| `DELETE` | `/api/outings/:id/expenses/:expenseId` | Required | Delete an expense |

### Balances & Settlements

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/outings/:id/balances` | Required | Compute per-member net balances and Min-Cash-Flow simplified transfer suggestions |
| `POST` | `/api/outings/:id/settlements` | Required | Record a debt settlement between two members (`upi`, `cash`, `bank`, `other`) |
| `PATCH` | `/api/outings/:id/settlements/:settlementId` | Required | Confirm or reject a pending settlement |

---

## Friends (`/api/friends`)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/friends` | Required | List frequent/starred friends across outings (supports `?toggleStar=<friendKey>`) |
