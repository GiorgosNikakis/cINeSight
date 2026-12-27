# cINeSight

A custom-built independent film journal. Homepage, individual article pages, private editor, email-follow preferences and optional email notifications.

## Run locally

1. Install Node.js 20 or newer.
2. Open a terminal in this folder.
3. Run `npm install`.
4. Copy `.env.example` to `.env` and set `ADMIN_PASSWORD` and `SESSION_SECRET`.
5. Run `npm start`.
6. Open http://localhost:3000.

Set environment variables in your hosting provider's dashboard. Do not commit `.env` or share your admin password.

## Publishing

Visit `/admin.html`, sign in, and write directly into the article editor. Add a publicly accessible image URL for the cover. Articles publish immediately and appear on the homepage. Only the authenticated admin can create, edit or delete articles.

## Email subscriptions

The follow form stores email addresses and the notification preference. If notifications are checked, the subscriber is included in new-article notification emails once SMTP is configured. Without SMTP settings, subscriptions are still saved, but email delivery is not active.

Configure SMTP variables in your host. Use a reputable email provider and verify your sender domain. Before collecting real subscriber addresses, add a privacy policy that explains who operates the site, what data is stored, why it is used, how long it is retained, and how people can request deletion. You are responsible for complying with applicable privacy and email rules, including GDPR/ePrivacy requirements.

## Deployment

Deploy this Node app to a host that supports persistent storage (the app writes `data/site.json`). Configure the environment variables from `.env.example`, set `NODE_ENV=production`, and use HTTPS. The default JSON file store is suitable for a small personal publication; for a larger audience, migrate to a managed database and a dedicated email service.

## Important production notes

- Set a strong `ADMIN_PASSWORD` and random `SESSION_SECRET`.
- Use HTTPS and persistent disk/storage.
- Back up `data/site.json`.
- Add a privacy policy and clear contact details before collecting subscribers.
- The demo unsubscribe route turns off notifications for an address when given as a query parameter. For production, replace this with signed, one-click unsubscribe tokens so addresses are not exposed in URLs.
