# Contact enquiries and Calendly booking

The owner authorized release on 2026-10-18 after removal of the simulated call.
Configure and verify the hosted MongoDB connection before promoting the release.

## Visitor flow

- Existing Request a demo and discovery-call buttons open
  `https://calendly.com/mohak-mokisystems/30min` in the same tab. Navigation,
  footer, homepage and concierge booking actions share this URL. The demo
  invitation dialog has been replaced by these direct links, with no automatic
  popup, extra booking buttons, embedded calendar or Calendly scripts.
- Visitors choose their appointment and enter their details on Calendly.
  Bookings are handled there; no calendar API or automatic MongoDB sync is used.
- The contact enquiry form still saves through `/api/leads`.
- Visitors can check multiple services in that form. Leaving every option
  unchecked means they would like help finding a starting point. Every chosen
  service is included in the saved `services` array and optional email draft.
- Success is shown only after MongoDB acknowledges the save. A saved enquiry is
  not a booking, an email delivery, or a live call.
- The existing email draft remains available after submission. If saving fails,
  the visitor can retry with their details intact or send the draft themselves.
  Retrying the same submission reuses its ID to prevent duplicate records.

## Server configuration

Use the official MongoDB Node driver. Node 22 is supported. Keep both variables
on the server, without a `VITE_` prefix:

```dotenv
MONGODB_URI=your_atlas_connection_string
MONGODB_DATABASE=moki
```

Local values are in ignored `.env.local`. The shared client reuses a small pool
in warm server processes. The collection is `moki.demo_requests` by default.
Each document contains the enquiry fields, a request ID, an internal content
hash for safe retries, the source/page, creation time, and `status: "new"`. It
does not store the visitor's IP, browser fingerprint, or chat transcript.
New enquiries use a `services` array; existing documents retain their previous
single `service` field. The API still accepts older single-service form requests.

To view entries, open Atlas **Browse Collections → moki → demo_requests**, or use
the leads Google Sheet below. No email delivery is connected.

## Leads Google Sheet

`GET /api/leads-export` returns every saved enquiry (newest first, without the
internal request hash) as JSON. It is closed unless `LEADS_EXPORT_TOKEN` (32+
random characters, server-only) is set on Vercel, and it answers only requests
that send `Authorization: Bearer <token>`; anything else gets 401 and never
touches the database.

`scripts/google-sheet-leads.gs` is the Apps Script for the sheet (pointed at www.mokisystems.us):
add the same token as a Script property, run `installAutoSync` once. The Leads tab
then refreshes every 15 minutes, oldest first, so notes in column K onwards stay
aligned. Rotate the token by changing it on Vercel and in the Script property.

## Discord lead alerts

Each new enquiry is also posted to a Discord channel (for example `#lead-alerts`)
through a channel webhook, right after MongoDB confirms the save. No bot or
extra server is involved; `server/discord.mjs` sends one message per enquiry.

1. In Discord: channel settings → **Integrations → Webhooks → New Webhook**,
   pick the channel, then **Copy Webhook URL**.
2. In Vercel: Project → **Settings → Environment Variables**, add
   `DISCORD_LEADS_WEBHOOK_URL` (server-only, Production) with that URL.
3. Redeploy, then submit a labelled test enquiry on the live site.

Alerts are optional: with the variable unset, nothing is sent. Only the first
save of an enquiry alerts (retries do not), mentions such as `@everyone` in
visitor text never ping, and a Discord failure or slow response (3 s limit)
never blocks or changes the visitor's result. Treat the webhook URL as a secret:
anyone holding it can post to the channel. If it leaks, delete the webhook in
Discord and create a new one.

## Before an approved release

1. Add `MONGODB_URI` and `MONGODB_DATABASE` to the intended Vercel environment.
   These values are deliberately absent from GitHub and the browser bundle.
2. Confirm Atlas Network Access permits that deployment's outbound connection.
   A local successful test does not prove Vercel network access. Keep the
   intended production domain in `PUBLIC_ORIGIN` (or leave it unset for
   same-host preview validation).
3. After the owner approves release, submit a labelled test enquiry on the
   deployed site and read it back in Atlas. Preserve the existing Gemini setup.

The endpoint validates types, lengths, services, origin and request format;
rejects the honeypot; limits request size and per-process submission rates; and
returns sanitized errors. Per-process limits are not a distributed anti-spam
service. Only POST is exposed; there is no public list/export endpoint.

## Validation at this checkpoint

- Sixteen server tests pass using fake stores/providers. They cover input
  rejection, origin/size checks, retries, missing configuration, safe errors,
  rate limits, and waiting for database acknowledgement.
- A labelled popup test was saved and read back in the supplied Atlas database.
  Replaying it twice through the local API still produced one document.
- Responsive UI verification uses the single existing browser tab. Browser
  specs mock lead submissions so normal automated tests do not write to Atlas.
