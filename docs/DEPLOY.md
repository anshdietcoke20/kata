# Deploying everything on one EC2 server

```
Browser ──HTTPS──► ticketly.duckdns.org (nginx on EC2)
                     ├── /        → React app (static files in /var/www/ticketly)
                     └── /api/*   → Node API on 127.0.0.1:4000 (pm2) ──► MongoDB Atlas
```

The frontend and the API share one domain, so the `SameSite=Strict` httpOnly refresh cookie works and no CORS setup is needed.

Total cost: free-tier EC2 plus a free DuckDNS subdomain plus a free Let's Encrypt certificate.

---

## 1. EC2 instance

1. **Launch an instance:** Ubuntu 24.04, `t2.micro` or `t3.micro` (free tier). Create or download a key pair (`.pem`).
2. **Security group (inbound rules):**

   | Port | Source | Why |
   |---|---|---|
   | 22 | **My IP** | SSH |
   | 80 | Anywhere | HTTP (certificate challenge, then redirect to HTTPS) |
   | 443 | Anywhere | HTTPS |

   Don't open port 4000. Only nginx should reach the API.
3. **Elastic IP:** go to EC2 → Elastic IPs → **Allocate**, then **Associate** it with the instance. A normal public IP changes every time you stop the instance; an Elastic IP doesn't.

## 2. Free domain (DuckDNS)

1. Sign in at <https://www.duckdns.org>.
2. Add a subdomain, for example `ticketly`.
3. Set its **current ip** to your Elastic IP and click **update ip**.

You now have **`ticketly.duckdns.org`**. Check from your PC with `ping ticketly.duckdns.org`; it should show the Elastic IP.

## 3. MongoDB Atlas

1. **Network Access:** add your Elastic IP, then **delete `0.0.0.0/0`**.
2. **Database Access:** **change the `admin` user's password.** The old one appears in the AI chat log in `prompts/`. Use the new password in the `.env` below.

## 4. Server setup (one time)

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

## 5. nginx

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

## 6. HTTPS (Let's Encrypt, free, renews automatically)

```bash
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d ticketly.duckdns.org --redirect -m you@example.com --agree-tos -n
```

Certbot adds the certificate to the nginx config and redirects HTTP to HTTPS.

## 7. Verify

- `curl https://ticketly.duckdns.org/beat` prints `API is running`.
- Open **https://ticketly.duckdns.org**, log in, then **reload the page**. You should still be logged in, which proves the refresh cookie works.
- Open `https://ticketly.duckdns.org/bookings` directly. It should load (React Router fallback), not show an nginx 404.

---

## Updating after a code change

Push to GitHub from your PC, then on the server:
```bash
cd ~/kata && ./deploy.sh
```

## No domain yet? (temporary demo only)

You can run on plain `http://<elastic-ip>` before setting up DuckDNS:
- Use `server_name _;` in nginx and skip step 6.
- Add `COOKIE_SECURE=false` to `backend/.env`, then run `pm2 restart ticketly-api --update-env`. Without it, browsers drop the secure cookie over HTTP and every reload logs you out.

Remember that without HTTPS, passwords and tokens travel unencrypted. Switch to DuckDNS and certbot, then remove `COOKIE_SECURE=false`, as soon as possible.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| Logged out on every reload | Not on HTTPS yet (finish step 6), or you're mixing `http://` and `https://` |
| `502 Bad Gateway` | API not running: `pm2 logs ticketly-api` |
| API exits with `MongoServerSelectionError` | Elastic IP missing from Atlas Network Access |
| API exits with `Invalid environment variables` | A required value in `backend/.env` is missing (usually a JWT secret) |
| Refreshing `/bookings` gives nginx 404 | `try_files $uri /index.html;` missing from `location /` |
| Everyone gets `429 Too many attempts` together | `TRUST_PROXY=1` missing |
| `npm run build` killed on the server | Out of memory: add the swap file (step 4) |
| certbot fails | DuckDNS isn't pointing at the Elastic IP, or port 80 is closed in the security group |
