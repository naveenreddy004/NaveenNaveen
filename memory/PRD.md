# CertifyPro v3 — Bug Fix PRD

## Original problem statement
> Submit button is not working in the registration form and the student
> portal — when clicked, it just keeps spinning (loading) and never shows
> a success message. After refreshing the page, the data is found to be
> saved. Everything also feels slow. Fix the issues and return a working
> zip. Keep the same UI.

## Tech stack (kept as-is)
- Node.js 18+ / Express 4
- MongoDB (Atlas)
- Vanilla HTML/CSS/JS frontend (no React)
- nodemailer (Gmail), Bull/Redis (optional), PDFKit, multer

## Root cause
Every "submit" endpoint did `await queueEmail(...)` **before** sending the
HTTP response. Bull tried Redis (not running) → fell back to **synchronous
Gmail SMTP** → request hung for 10-30 s. Data was saved before the email
attempt, so a manual refresh always showed it.

## Fixes implemented (2026-01)
- `utils/emailQueue.js` — Bull/Redis now optional. Without `REDIS_URL`, emails
  are dispatched in the background via `setImmediate`. Errors are logged, never
  rethrown.
- `routes/auth.js` — `register`, `send-otp` no longer await emails.
- `routes/student.js` — `submit-payment` now responds first; PDF + emails run in
  background.
- `routes/admin.js` — `verify-payment`, `send-certificate`, bulk certificate
  send: fire-and-forget emails.
- `routes/payment.js` — `activatePayment()` no longer awaits PDF/email.
- `server.js` — Per-endpoint rate limits (`/register`, `/login`, `/send-otp`)
  instead of a global one. Deprecated mongoose options removed.

## Verification
- Registration POST `/api/auth/register` — was 10-30 s → **27 ms**
- OTP send POST `/api/auth/send-otp` — was 10-30 s → **10 ms**
- Login POST `/api/auth/login` — fast
- Browser end-to-end: submit → success screen in **0.10 s**
- UI unchanged (verified via screenshots)

## Deliverable
- `/app/Project-C-main-fixed.zip` (105 KB, source only, no node_modules)
- Bundled `FIXES.md` explains what changed and how to run / deploy

## Next action items
- Run `npm install` after extracting (the zip excludes node_modules)
- Update `.env` MONGODB_URI with your Atlas connection string
- For internet deployment: Render.com or Railway.app (see FIXES.md)

## Future / backlog
- Replace `setTimeout(2 min)` portal-invite with a persistent job (Bull) so it
  survives server restarts
- Move uploads to S3/Cloudinary for production
- Add password-strength validation on the portal page
