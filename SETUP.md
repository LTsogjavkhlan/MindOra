# Backend setup

The site is backed by an Express API with MongoDB (Atlas) for all data — content,
contact-form submissions, and the admin login — plus Cloudinary for image hosting and
Nodemailer/Gmail for contact-form email notifications.

## 1. Install dependencies

```
npm install
```

## 2. Create a free MongoDB Atlas cluster

1. Sign up at https://www.mongodb.com/cloud/atlas/register (free tier, no card required).
2. Create a new free (M0) cluster — any cloud provider/region is fine.
3. Under **Database Access**, create a database user (username + password).
4. Under **Network Access**, add an IP entry allowing `0.0.0.0/0` (allow from anywhere) —
   fine for a small personal project; tighten later if you deploy somewhere with a fixed IP.
5. Click **Connect** on your cluster → **Drivers** → copy the connection string. It looks like:
   `mongodb+srv://<username>:<password>@cluster0.xxxxx.mongodb.net/?retryWrites=true&w=majority`
6. Paste it into `.env` as `MONGODB_URI`, replacing `<username>`/`<password>` with the
   database user you created, and add a database name before the `?`, e.g.:
   `mongodb+srv://myuser:mypass@cluster0.xxxxx.mongodb.net/stepup?retryWrites=true&w=majority`

## 3. Create a free Cloudinary account

1. Sign up at https://cloudinary.com/users/register/free (free tier).
2. Your **Dashboard** shows a "Cloud name", "API Key", and "API Secret" right at the top.
3. Copy those three into `.env` as `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`,
   `CLOUDINARY_API_SECRET`.

## 4. Get a Gmail App Password (for contact-form emails)

Nodemailer needs an **App Password**, not your normal Gmail login password:

1. Turn on 2-Step Verification on the Google account you want to send from:
   https://myaccount.google.com/security
2. Go to https://myaccount.google.com/apppasswords and create an app password
   (any name works, e.g. "MindOra Contact Form").
3. Copy the 16-character password it gives you into `.env` as `GMAIL_APP_PASSWORD`.

## 5. Set your admin login

Edit `ADMIN_USERNAME` and `ADMIN_PASSWORD` in `.env` to whatever you want to log into
the `/admin` panel with. The seed script below uses them to create your admin account.
Changing them in `.env` later does **not** change your login by itself. To change the
password (or create the account without re-seeding), update `.env` and run:

```
npm run admin:password
```

This makes the username in `.env` the only admin account (any other is removed) and signs
out every device that was logged in.

## 6. Check `.env`

By the end of steps 2-5, `.env` should have real values (not placeholders) for:
`MONGODB_URI`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`,
`GMAIL_USER`, `GMAIL_APP_PASSWORD`, `CONTACT_TO_EMAIL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`.
`SESSION_SECRET` is already filled in for you. `.env` is gitignored, so none of this gets
committed. `.env.example` documents the same variables without real values.

If MongoDB fails to connect on Windows with an SRV/DNS lookup error, add
`DNS_SERVERS=8.8.8.8,1.1.1.1` to `.env`.

## 7. Seed the database (one time)

This copies the site's current content into MongoDB and creates your admin login:

```
npm run seed
```

Safe to re-run later — it won't touch your admin account if one already exists, but it
**will** reset all page content back to these defaults, so only re-run it if you actually
want that (e.g. to start over).

## 8. Run it

```
npm run dev
```

This starts the Vite dev server (frontend) and the Express API together. The frontend
calls the API under `/api/*`, which Vite proxies to `http://localhost:3001` in dev.

- Public content API: `GET /api/content/:page` (`home`, `td`, `surgalt`, `zuwluguu`)
- Admin panel: http://localhost:5173/admin.html — log in with `ADMIN_USERNAME`/`ADMIN_PASSWORD`
- Contact form submissions land in the `contactsubmissions` MongoDB collection and show up in
  the admin panel's **Мессеж** tab, even if the notification email fails.
- Shop orders (TD page cart → `POST /api/orders`) land in the `orders` collection and show up
  in the admin panel's **Захиалга** tab. Each order emails you (`CONTACT_TO_EMAIL`) and sends
  the customer a confirmation. Payment is cash on delivery.
- Product stock is reserved when an order is placed and returned if you cancel the order.
  Set each product's price and stock in the admin **TD** tab.
- On the Surgalt page, "Дэлгэрэнгүй үзэх" opens a course details popup with an enrollment
  form (`POST /api/enrollments`). Requests show up in the admin **Бүртгэл** tab and email
  you and the student. Fill in each course's popup details (duration, schedule, start date,
  level, format, instructor, what you'll learn, requirements) in the admin **Surgalt** tab.

Static files that are served as-is (images, fonts, the page scripts in `js/`) live in
`public/` and are referenced with root paths like `/assets/images/hero1.jpg`.

## 9. Production

```
npm run build
npm start
```

Before building, set `SITE_URL` in `.env` to the site's public address (e.g.
`https://your-domain.mn`). The build uses it to write `sitemap.xml` and `robots.txt`; without
it, both are skipped with a warning.

`npm run build` writes the site to `dist/`, and `npm start` runs the Express server, which
serves both `dist/` and the `/api` routes from one origin (http://localhost:3001 by default).
On a host, also set `NODE_ENV=production` (HTTPS-only session cookies) and, if the host puts
a proxy in front of the app (most do), `TRUST_PROXY=1`.

## 10. Deploy to Vercel

`vercel.json` sets everything up: Vercel serves the built pages, and `api/index.js` runs the
Express app for every `/api/*` request. Each push to `main` deploys automatically.

1. In MongoDB Atlas, **Network Access** must allow `0.0.0.0/0`.
2. In the Vercel project, open **Settings > Environment Variables** and add these from your
   `.env`: `MONGODB_URI`, `SESSION_SECRET`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`,
   `CONTACT_TO_EMAIL`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
   `ADMIN_USERNAME`/`ADMIN_PASSWORD` are not needed (the account is already in the database),
   nor are `PORT`, `TRUST_PROXY`, `NODE_ENV` or `DNS_SERVERS`.
3. Set `SITE_URL` too if you use your own domain; otherwise the Vercel address is used.
4. Redeploy: changed variables only apply to new deployments.

## 11. Backups

MongoDB's free tier keeps no backups, so make your own, for example once a week:

```
npm run backup
```

It only reads from the database, and saves everything to one file in `backups/`. That file
contains customer names, phones and addresses: git ignores the folder, and you should not
share it. Photos uploaded in the admin panel stay on Cloudinary and are not in the file.

To check that a backup works, or to recover, restore it into a **new, empty** database:

```
npm run restore -- backups/<file> --to mindora-restored
```

It refuses to touch a database that already holds data. To switch the site to the restored
copy, change the database name at the end of `MONGODB_URI` (in Vercel too, then redeploy).

## 12. Checks and alerts

- `npm test` runs the automated tests on a temporary database. Your real data and Gmail are
  never touched. GitHub runs them for every push and pull request ("Tests").
- GitHub also opens the live site and its database every 30 minutes ("Uptime") and emails you
  when that fails. It checks `https://m1ndora.vercel.app`; after moving to your own domain,
  add a repository variable `SITE_URL` (**Settings > Secrets and variables > Actions >
  Variables**). GitHub pauses scheduled checks after 60 days without any commits.
- When an order, enrollment or message email could not be sent, the admin panel marks it
  "Имэйл илгээгдээгүй" and offers a button to send it again.
