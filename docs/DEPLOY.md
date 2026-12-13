# Deploying

Two supported options:
- **A. Vercel (quickest):** one Vercel project runs both the React app and the Express API. You get a free HTTPS `*.vercel.app` URL, no server to manage, and an automatic deploy on every push.
- **B. One EC2 server:** nginx, pm2 and Let's Encrypt on a free DuckDNS subdomain. Full control, always warm, and Atlas can be locked to one IP. See [Option B](#option-b-everything-on-one-ec2-server) below.

---

## Option A: Vercel (frontend + API in one project)

The root [`vercel.json`](../vercel.json) defines two **Services** in one project:

```
Browser ──HTTPS──► your-project.vercel.app
                     ├── /api/*  → backend service (Express as a Vercel Function, entry src/app.ts) ──► Atlas
                     └── /*      → frontend service (Vite build; unknown paths serve index.html)
```

The API keeps its `/api/...` paths, and both services share one domain, so the httpOnly refresh cookie works.

### Steps
1. **Atlas → Network Access:** Vercel has no fixed IP, so allow `0.0.0.0/0`. Because of that, **use a strong, new database password**; the old one appears in the AI chat log.
2. **Vercel → Add New → Project →** import `anshdietcoke20/kata`.
   - **Root Directory:** leave it at `./` (the repo root, where `vercel.json` is).
   - **Application Preset:** `Services` (detected from `vercel.json`).
3. **Environment Variables** (project-level, shared by both services):

   | Name | Value |
   |---|---|
   | `MONGODB_URI` | Atlas connection string with the new password |
   | `JWT_ACCESS_SECRET` | new random value |
   | `JWT_REFRESH_SECRET` | another new random value |
   | `COOKIE_SECURE` | `true` |
   | `TRUST_PROXY` | `1` |

   Generate each secret with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.
   **Don't set `NODE_ENV`** here. It would also apply to the frontend build and skip the dev dependencies Vite needs (Vercel already runs functions in production mode).
4. **Deploy.**
5. **Demo data (optional):** from your PC, with `MONGODB_URI` in `backend/.env` pointing at the same Atlas database, run `npm run seed` or `npm run make-admin -- you@example.com`.

### Verify
- `https://your-project.vercel.app/beat` prints `API is running`.
- Log in, then **reload**. You should still be logged in (refresh cookie).
- Open `https://your-project.vercel.app/bookings` directly. It should load the app, not a 404.

### Why the backend script is called `compile`, not `build`
If the backend has a `build` script, Vercel runs it and then uses `dist/` as the function root. That folder has no `package.json` declaring `"type": "module"`, so the function crashes with *Cannot use import statement outside a module* (Vercel bug [vercel/vercel#17651](https://github.com/vercel/vercel/issues/17651)). With no `build` script, Vercel compiles `src/app.ts` itself, with its dependencies. On EC2, `deploy.sh` runs `npm run compile`.

### Limits of the serverless setup
- **Cold starts:** the first request after the API has been idle takes 1–2 s while it starts and connects to MongoDB. Later requests reuse the connection.
- **Rate limiting** counts per function instance, so it slows down guessing but isn't a hard global limit.
- **Atlas** must allow all IPs (step 1).

---

## Option B: Everything on one EC2 server

```
Browser ──HTTPS──► ticketly.duckdns.org (nginx on EC2)
                     ├── /        → React app (static files in /var/www/ticketly)
                     └── /api/*   → Node API on 127.0.0.1:4000 (pm2) ──► MongoDB Atlas
```

The frontend and the API share one domain, so the `SameSite=Strict` httpOnly refresh cookie works and no CORS setup is needed.

Total cost: free-tier EC2 plus a free DuckDNS subdomain plus a free Let's Encrypt certificate.

---

### 1. EC2 instance

1. **Launch an instance:** Ubuntu 24.04, `t2.micro` or `t3.micro` (free tier). Create or download a key pair (`.pem`).
2. **Security group (inbound rules):**

   | Port | Source | Why |
   |---|---|---|
   | 22 | **My IP** | SSH |
   | 80 | Anywhere | HTTP (certificate challenge, then redirect to HTTPS) |
   | 443 | Anywhere | HTTPS |

   Don't open port 4000. Only nginx should reach the API.
3. **Elastic IP:** go to EC2 → Elastic IPs → **Allocate**, then **Associate** it with the instance. A normal public IP changes every time you stop the instance; an Elastic IP doesn't.

### 2. Free domain (DuckDNS)

1. Sign in at <https://www.duckdns.org>.
2. Add a subdomain, for example `ticketly`.
3. Set its **current ip** to your Elastic IP and click **update ip**.

You now have **`ticketly.duckdns.org`**. Check from your PC with `ping ticketly.duckdns.org`; it should show the Elastic IP.

### 3. MongoDB Atlas

1. **Network Access:** add your Elastic IP, then **delete `0.0.0.0/0`**.
2. **Database Access:** **change the `admin` user's password.** The old one appears in the AI chat log in `prompts/`. Use the new password in the `.env` below.

### 4. Server setup (one time)

```bash
ssh -i your-key.pem ubuntu@ticketly.duckdns.org
```

```bash
# Node 22, git, nginx, rsync
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs git nginx rsync
sudo npm i -g pm2

# 1 GB swap: small instances can run out of memory while building
sudo fallocate -l 1G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# code
git clone https://github.com/anshdietcoke20/kata.git
cd kata
cp backend/.env.example backend/.env
nano backend/.env
```

**`backend/.env` on the server:**
```ini
PORT=4000
NODE_ENV=production
MONGODB_URI=<Atlas connection string with the NEW password>
CLIENT_ORIGIN=https://ticketly.duckdns.org
TRUST_PROXY=1
JWT_ACCESS_SECRET=<new random value>
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_SECRET=<another new random value>
JWT_REFRESH_EXPIRES_IN=7d
```
- Generate each secret on the server with:
  ```bash
  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
  ```
- `TRUST_PROXY=1` tells the API that nginx sits in front of it, so rate limiting uses each visitor's real IP.
- Leave `COOKIE_SECURE` unset. In production cookies are secure automatically.

**Build and start everything:**
```bash
./deploy.sh
pm2 startup        # prints a command: copy and run it, so the API starts again after a reboot
pm2 save
```

Optional:
- `cd backend && npm run seed` loads the demo accounts and 9 sample events.
- `npm run make-admin -- you@example.com` promotes your own account to admin.

### 5. nginx

```bash
sudo nano /etc/nginx/sites-available/ticketly
```
```nginx
server {
    listen 80;
    server_name ticketly.duckdns.org;

    root /var/www/ticketly;
    index index.html;

    # API -> Node
    location /api/ {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location = /beat {
        proxy_pass http://127.0.0.1:4000;
    }

    # hashed build files never change: cache them for a year
    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        try_files $uri =404;
    }

    # React Router: unknown paths (e.g. /bookings) serve index.html
    location / {
        try_files $uri /index.html;
    }
}
```
```bash
sudo ln -s /etc/nginx/sites-available/ticketly /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

Check: open `http://ticketly.duckdns.org`. The app should load. Login won't survive a reload yet, because the cookie needs HTTPS. That's the next step.

### 6. HTTPS (Let's Encrypt, free, renews automatically)

```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d ticketly.duckdns.org --redirect -m you@example.com --agree-tos -n
```

Certbot adds the certificate to the nginx config and redirects HTTP to HTTPS.

### 7. Verify

- `curl https://ticketly.duckdns.org/beat` prints `API is running`.
- Open **https://ticketly.duckdns.org**, log in, then **reload the page**. You should still be logged in, which proves the refresh cookie works.
- Open `https://ticketly.duckdns.org/bookings` directly. It should load (React Router fallback), not show an nginx 404.

---

### Updating after a code change

Push to GitHub from your PC, then on the server:
```bash
cd ~/kata && ./deploy.sh
```

### No domain yet? (temporary demo only)

You can run on plain `http://<elastic-ip>` before setting up DuckDNS:
- Use `server_name _;` in nginx and skip step 6.
- Add `COOKIE_SECURE=false` to `backend/.env`, then run `pm2 restart ticketly-api --update-env`. Without it, browsers drop the secure cookie over HTTP and every reload logs you out.

Remember that without HTTPS, passwords and tokens travel unencrypted. Switch to DuckDNS and certbot, then remove `COOKIE_SECURE=false`, as soon as possible.

### Troubleshooting

| Symptom | Likely cause |
|---|---|
| Logged out on every reload | Not on HTTPS yet (finish step 6), or you're mixing `http://` and `https://` |
| `502 Bad Gateway` | API not running: `pm2 logs ticketly-api` |
| API exits with `MongoServerSelectionError` | Elastic IP missing from Atlas Network Access |
| API exits with `Invalid environment variables` | A required value in `backend/.env` is missing (usually a JWT secret) |
| Refreshing `/bookings` gives nginx 404 | `try_files $uri /index.html;` missing from `location /` |
| Everyone gets `429 Too many attempts` together | `TRUST_PROXY=1` missing |
| `npm run compile` or `npm run build` killed on the server | Out of memory: add the swap file (step 4) |
| certbot fails | DuckDNS isn't pointing at the Elastic IP, or port 80 is closed in the security group |
