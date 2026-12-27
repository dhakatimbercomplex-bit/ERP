#!/bin/bash
# ============================================================
# setup-my-own.sh  —  তোমার নিজস্ব সার্ভার সেটআপ
# ============================================================
# এটা তুমি চালাবে তোমার নিজের নতুন সার্ভারে (VPS).
# অরিজিনাল ডেভেলপারদের সার্ভারের সাথে কোনো লিংক নেই!
#
# ⚠️ আগে এই জিনিসগুলো নিচে বদলাও:
#    SERVER_IP    -> তোমার নতুন সার্ভারের IP
#    SERVER_USER  -> সার্ভারের user (সাধারণত root)
#    DOMAIN       -> তোমার ডোমেইন (ঐচ্ছিক)
# ============================================================

set -e

# ============================================================
# 📝 তোমার তথ্য এখানে দাও
# ============================================================
SERVER_IP="CHANGE_ME"               # Hostinger VPS এর IP (hostinger.com dashboard থেকে দেখো)
SERVER_USER="root"                  # সার্ভার user
SUBDOMAIN="erp.yourdomain.com"      # তোমার সাবডোমেইন (যেমন: erp.dhakatimber.com)
DB_NAME="my_company_db"             # তোমার নিজের ডাটাবেসের নাম
DB_USER="my_company_user"           # তোমার নিজের ডাটাবেস user
DB_PASSWORD="my_company_secret_123" # তোমার নিজের ডাটাবেস পাসওয়ার্ড
JWT_SECRET="my_own_secret_2025_xyz" # তোমার নিজের JWT সিক্রেট

echo -e "\033[1;33m=== তোমার নিজস্ব সার্ভার সেটআপ শুরু ===\033[0m"

# চেক করো IP দেওয়া আছে কিনা
if [ "$SERVER_IP" = "CHANGE_ME" ]; then
    echo -e "\033[0;31mERROR: আগে setup-my-own.sh ফাইলের ভেতর SERVER_IP বদলাও! \033[0m"
    exit 1
fi

echo -e "\033[0;32m[1/6] সার্ভারে সফটওয়্যার ইনস্টল হচ্ছে...\033[0m"

# সার্ভারে ঢুকে সব ইনস্টল করো
ssh ${SERVER_USER}@${SERVER_IP} << 'EOF'
    set -e

    # আপডেট
    apt update -y && apt upgrade -y

    # Node.js 18 ইনস্টল
    curl -fsSL https://deb.nodesource.com/setup_18.x | bash -
    apt install -y nodejs build-essential

    # PM2 ইনস্টল
    npm install -g pm2

    # Nginx ইনস্টল
    apt install -y nginx

    # PostgreSQL ইনস্টল
    apt install -y postgresql postgresql-contrib

    # ফোল্ডার তৈরি
    mkdir -p /var/www/my-accounting/backend
    mkdir -p /var/www/my-accounting/frontend

    echo "সফটওয়্যার ইনস্টল সম্পন্ন!"
EOF

echo -e "\033[0;32m[2/6] তোমার নিজের ডাটাবেস তৈরি হচ্ছে...\033[0m"

ssh ${SERVER_USER}@${SERVER_IP} "sudo -u postgres psql << 'SQL'
    CREATE DATABASE ${DB_NAME};
    CREATE USER ${DB_USER} WITH PASSWORD '${DB_PASSWORD}';
    GRANT ALL PRIVILEGES ON DATABASE ${DB_NAME} TO ${DB_USER};
    ALTER USER ${DB_USER} WITH SUPERUSER;
SQL"

echo -e "\033[0;32m[3/6] নেটওয়ার্ক সেটআপ (Nginx)...\033[0m"

# Nginx config — subdomain version
cat > /tmp/my-nginx.conf << NGINXCONF
server {
    listen 80;
    server_name ${SUBDOMAIN};

    # Frontend (React build)
    root /var/www/my-accounting/frontend/build;
    index index.html;

    location / {
        try_files \$uri \$uri/ /index.html;
    }

    # Backend API — includes /api/uploads/ (served by express.static)
    location /api/ {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_cache_bypass \$http_upgrade;
        # large file upload support (10 MB attachment limit)
        client_max_body_size 15m;
    }

    # Direct /uploads/ alias (fallback, also works without the /api/ prefix)
    location /uploads/ {
        alias /var/www/my-accounting/backend/uploads/;
    }
}
NGINXCONF

scp /tmp/my-nginx.conf ${SERVER_USER}@${SERVER_IP}:/etc/nginx/sites-available/my-accounting
ssh ${SERVER_USER}@${SERVER_IP} "ln -sf /etc/nginx/sites-available/my-accounting /etc/nginx/sites-enabled/ && rm -f /etc/nginx/sites-enabled/default && nginx -t && systemctl reload nginx"

echo -e "\033[0;32m[4/6] ফাইল আপলোড হচ্ছে...\033[0m"

# backend ফাইল (node_modules, dist, .env বাদে) পাঠাও — rsync ছাড়া, tar দিয়ে
tar -czf backend-transfer.tar.gz --exclude='backend/node_modules' --exclude='backend/dist' --exclude='backend/.env' backend/
scp backend-transfer.tar.gz ${SERVER_USER}@${SERVER_IP}:/var/www/my-accounting/
ssh ${SERVER_USER}@${SERVER_IP} "tar -xzf /var/www/my-accounting/backend-transfer.tar.gz -C /var/www/my-accounting/ && rm /var/www/my-accounting/backend-transfer.tar.gz"

# frontend ফাইল পাঠাও
tar -czf frontend-transfer.tar.gz --exclude='frontend/node_modules' --exclude='frontend/build' --exclude='frontend/.env.local' frontend/
scp frontend-transfer.tar.gz ${SERVER_USER}@${SERVER_IP}:/var/www/my-accounting/
ssh ${SERVER_USER}@${SERVER_IP} "tar -xzf /var/www/my-accounting/frontend-transfer.tar.gz -C /var/www/my-accounting/ && rm /var/www/my-accounting/frontend-transfer.tar.gz"
rm -f backend-transfer.tar.gz frontend-transfer.tar.gz

echo -e "\033[0;32m[5/6] তোমার নিজের .env বানানো হচ্ছে...\033[0m"

ssh ${SERVER_USER}@${SERVER_IP} "cat > /var/www/my-accounting/backend/.env << ENV
DATABASE_URL=\"postgresql://${DB_USER}:${DB_PASSWORD}@localhost:5432/${DB_NAME}\"
JWT_SECRET=\"${JWT_SECRET}\"
PORT=5000
NODE_ENV=production
ENV"

echo -e "\033[0;32m[6/6] বিল্ড, মাইগ্রেশন ও সার্ভিস চালু হচ্ছে...\033[0m"

ssh ${SERVER_USER}@${SERVER_IP} << 'EOF'
    set -e
    cd /var/www/my-accounting/backend
    npm install
    npx prisma migrate deploy
    npx prisma generate
    npm run build
    pm2 start dist/index.js --name my-accounting-backend
    pm2 save
    pm2 startup

    cd /var/www/my-accounting/frontend
    npm install
    REACT_APP_API_URL=/api npm run build
EOF

echo -e "\033[1;32m==============================================\033[0m"
echo -e "\033[1;32m সম্পন্ন! তোমার নিজস্ব সফটওয়্যার এখন চালু! \033[0m"
echo -e "\033[1;32m URL: http://${SERVER_IP}\033[0m"
echo -e "\033[1;32m ডাটাবেস: ${DB_NAME} (সম্পূর্ণ আলাদা) \033[0m"
echo -e "\033[1;32m==============================================\033[0m"
