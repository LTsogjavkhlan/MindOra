# MindOra

Mongolian-language website with courses, mentorship and a small cash-on-delivery shop,
plus an admin panel for all of its content.

- **Pages:** static HTML, CSS and JavaScript built with Vite (`*.html`, `src/`, `css/`, `public/`)
- **API:** Express (`server/`), run on Vercel as one function (`api/index.js`)
- **Services:** MongoDB Atlas (data), Cloudinary (uploaded photos), Gmail (emails)

## Start

```
npm install
cp .env.example .env    # then fill it in, see SETUP.md
npm run dev             # http://localhost:5173, admin panel at /admin.html
```

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Site and API on your computer |
| `npm test` | Automated tests, on a temporary database |
| `npm run build` | Builds the pages into `dist/` |
| `npm run seed` | Fills an empty database with sample content |
| `npm run admin:password` | Resets the admin login from `.env` |
| `npm run backup` | Saves the database to a file in `backups/` |
| `npm run restore` | Restores a backup into a new, empty database |

## Where things are

| Path | Contents |
|---|---|
| `server/orders.js` | Placing and cancelling orders, stock |
| `server/notify.js`, `server/mailer.js` | Emails, and retrying the ones that failed |
| `server/routes/`, `server/routes/admin/` | Public and admin API |
| `server/models/` | What is stored in MongoDB |
| `public/js/content-loader.js` | Shows the admin-managed content on the pages |
| `public/js/admin.js` | Admin panel |
| `vercel.json` | Hosting, caching and security headers |

Pushing to `main` publishes the site. [SETUP.md](SETUP.md) covers accounts, deployment,
backups and alerts.
