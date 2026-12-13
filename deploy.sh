#!/usr/bin/env bash
# Run on the EC2 server from the repo root:  ./deploy.sh
# Pulls the latest code, rebuilds the API and the frontend, restarts the API, publishes the frontend.
set -euo pipefail

WEB_ROOT=/var/www/ticketly
APP_NAME=ticketly-api

echo "==> Pulling latest code"
git pull --ff-only

echo "==> Backend: install, build, (re)start"
cd backend
npm ci
npm run compile   # not "build": Vercel would run that and break (see docs/DEPLOY.md)
if pm2 describe "$APP_NAME" >/dev/null 2>&1; then
  pm2 restart "$APP_NAME" --update-env
else
  pm2 start dist/index.js --name "$APP_NAME"
fi
pm2 save
cd ..

echo "==> Frontend: install, build, publish to $WEB_ROOT"
cd frontend
npm ci
npm run build
sudo mkdir -p "$WEB_ROOT"
sudo rsync -a --delete dist/ "$WEB_ROOT/"
cd ..

echo "==> Health check"
sleep 2
curl -fsS http://127.0.0.1:4000/beat && echo " (API OK)"
echo "Done."
