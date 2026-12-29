#!/bin/bash
# ============================================================
# deploy.sh — Safe deploy: build locally, rsync current files
# ============================================================
# This script NEVER overwrites server files with old heredoc
# copies. It builds the ACTUAL current code locally and ships
# only the fresh build output (backend/dist + frontend/build).
#
# Usage (run from repo root on your machine):
#   bash deploy.sh
# ============================================================

set -e

# ============================================================
# 📝 Your server details (edit before running)
# ============================================================
SERVER_IP="CHANGE_ME"                 # Hostinger VPS IP
SERVER_USER="root"                    # SSH user
DEPLOY_PATH="/var/www/my-accounting"  # Where the app lives on the VPS
PM2_NAME="my-accounting-backend"      # pm2 process name

if [ "$SERVER_IP" = "CHANGE_ME" ]; then
    echo "ERROR: Set SERVER_IP in deploy.sh before running."
    exit 1
fi

APP_ROOT="$(cd "$(dirname "$0")" && pwd)"

echo "=== Safe deploy to ${SERVER_IP} ==="
echo "  deploy path: ${DEPLOY_PATH}"

echo "[1/4] Building backend..."
cd "${APP_ROOT}/backend"
npm run build
cd "${APP_ROOT}"

echo "[2/4] Building frontend (API base = /api for subdomain)..."
cd "${APP_ROOT}/frontend"
REACT_APP_API_URL=/api npm run build
cd "${APP_ROOT}"

echo "[3/4] Uploading build + source to server..."
# tar + scp (Windows-এ rsync থাকে না)
tar -czf backend-transfer.tar.gz --exclude='backend/node_modules' --exclude='backend/.env' backend/
scp backend-transfer.tar.gz "${SERVER_USER}@${SERVER_IP}:${DEPLOY_PATH}/"
ssh "${SERVER_USER}@${SERVER_IP}" "cd ${DEPLOY_PATH} && tar -xzf backend-transfer.tar.gz && rm backend-transfer.tar.gz"
rm -f backend-transfer.tar.gz

tar -czf frontend-build.tar.gz -C frontend build/
scp frontend-build.tar.gz "${SERVER_USER}@${SERVER_IP}:${DEPLOY_PATH}/frontend/"
ssh "${SERVER_USER}@${SERVER_IP}" "cd ${DEPLOY_PATH}/frontend && rm -rf build && tar -xzf frontend-build.tar.gz && rm frontend-build.tar.gz"
rm -f frontend-build.tar.gz

echo "[4/4] Running migrations + restarting pm2..."
ssh "${SERVER_USER}@${SERVER_IP}" << EOF
set -e
cd ${DEPLOY_PATH}/backend
npm install --omit=dev
npx prisma migrate deploy
npx prisma generate
pm2 restart ${PM2_NAME} || pm2 start dist/index.js --name ${PM2_NAME}
pm2 save
EOF

echo "=============================================="
echo " Deploy complete!"
echo " Check: http://${SERVER_IP} or your subdomain"
echo "=============================================="
