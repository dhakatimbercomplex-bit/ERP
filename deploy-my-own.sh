#!/bin/bash
# ============================================================
# deploy-my-own.sh — তোমার নিজস্ব সার্ভারে নিয়মিত ডিপ্লয়
# ============================================================
# এটা তোমার নিজের সার্ভারে চলে। অরিজিনাল ডেভেলপারদের সাথে
# কোনো সম্পর্ক নেই। প্রতিবার ডিপ্লয়ের আগে নিজের ব্যাকআপ নেয়।
# ============================================================

set -e

# ============================================================
# 📝 তোমার সার্ভারের তথ্য (নিচে বদলাও)
# ============================================================
SERVER_IP="CHANGE_ME"                    # Hostinger VPS IP
SERVER_USER="root"
SUBDOMAIN="erp.yourdomain.com"           # তোমার সাবডোমেইন
DEPLOY_PATH="/var/www/my-accounting"
BACKUP_DIR="/var/backups/my-accounting"
DB_NAME="my_company_db"
DB_USER="my_company_user"

DATE=$(date +%Y%m%d_%H%M%S)

if [ "$SERVER_IP" = "CHANGE_ME" ]; then
    echo "ERROR: আগে deploy-my-own.sh এর ভেতর SERVER_IP বদলাও!"
    exit 1
fi

echo -e "\033[1;33m=== তোমার সার্ভারে ডিপ্লয় শুরু ===\033[0m"

echo -e "\033[0;32m[1/4] লোকালে বিল্ড হচ্ছে...\033[0m"
cd backend
npm run build
cd ..
cd frontend
REACT_APP_API_URL=/api npm run build
cd ..

echo -e "\033[0;32m[2/4] সার্ভারে ব্যাকআপ নিচ্ছি...\033[0m"
ssh ${SERVER_USER}@${SERVER_IP} << EOF
    mkdir -p $BACKUP_DIR/$DATE
    pg_dump -U $DB_USER $DB_NAME > $BACKUP_DIR/$DATE/database.sql
    tar -czf $BACKUP_DIR/$DATE/files.tar.gz $DEPLOY_PATH
    echo "ব্যাকআপ: $BACKUP_DIR/$DATE"
EOF

echo -e "\033[0;32m[3/4] নতুন ফাইল পাঠাচ্ছি...\033[0m"
# tar + scp দিয়ে (Windows-এ rsync থাকে না)
tar -czf frontend-build.tar.gz -C frontend build/
scp frontend-build.tar.gz ${SERVER_USER}@${SERVER_IP}:$DEPLOY_PATH/frontend/
ssh ${SERVER_USER}@${SERVER_IP} "cd $DEPLOY_PATH/frontend && rm -rf build && tar -xzf frontend-build.tar.gz && rm frontend-build.tar.gz"
rm -f frontend-build.tar.gz

tar -czf backend-dist.tar.gz -C backend dist/
scp backend-dist.tar.gz ${SERVER_USER}@${SERVER_IP}:$DEPLOY_PATH/backend/
ssh ${SERVER_USER}@${SERVER_IP} "cd $DEPLOY_PATH/backend && rm -rf dist && tar -xzf backend-dist.tar.gz && rm backend-dist.tar.gz"
rm -f backend-dist.tar.gz

echo -e "\033[0;32m[4/4] মাইগ্রেশন ও রিস্টার্ট...\033[0m"
ssh ${SERVER_USER}@${SERVER_IP} << EOF
    cd $DEPLOY_PATH/backend
    npx prisma migrate deploy
    npx prisma generate
    pm2 restart my-accounting-backend || pm2 start dist/index.js --name my-accounting-backend
EOF

echo -e "\033[1;32m========================================\033[0m"
echo -e "\033[1;32m ডিপ্লয় সম্পন্ন! http://${SUBDOMAIN} \033[0m"
echo -e "\033[1;32m ব্যাকআপ: $BACKUP_DIR/$DATE \033[0m"
echo -e "\033[1;32m========================================\033[0m"
