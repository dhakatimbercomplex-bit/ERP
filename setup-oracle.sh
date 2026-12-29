#!/bin/bash
# ============================================================
# setup-oracle.sh  —  Oracle Cloud Always Free VPS সেটআপ
# ============================================================
# এটা তুমি চালাবে তোমার কম্পিউটারে (Git Bash),
# আর এটা তোমার Oracle Cloud VPS-এ সব সেটআপ করে দিবে।
#
# ⚠️ আগে নিচে SERVER_IP বদলাও:
#    Oracle Console -> My Instances -> তোমার instance-এর Public IP
# ============================================================

set -e

# ============================================================
# 📝 তোমার তথ্য এখানে দাও
# ============================================================
SERVER_IP="CHANGE_ME"               # Oracle Cloud VPS এর Public IP
SERVER_USER="ubuntu"                # Ubuntu image থাকলে user = ubuntu
SUBDOMAIN="erp.yourdomain.com"      # তোমার সাবডোমেইন (যেমন: erp.dhakatimber.com)
DB_NAME="my_company_db"
DB_USER="my_company_user"
DB_PASSWORD="my_company_secret_123"
JWT_SECRET="my_own_secret_2025_xyz"

echo -e "\033[1;33m=== Oracle Cloud সেটআপ শুরু ===\033[0m"

if [ "$SERVER_IP" = "CHANGE_ME" ]; then
    echo -e "\033[0;31mERROR: আগে setup-oracle.sh ফাইলের ভেতর SERVER_IP বদলাও!\033[0m"
    exit 1
fi

# ============================================================
# Oracle-এ SSH সাধারণত key দিয়ে হয়, password না।
# চেক করো কীভাবে ঢুকতে পারবে:
# ============================================================
echo -e "\033[0;32m[0/6] SSH সংযোগ চেক হচ্ছে...\033[0m"
ssh -o ConnectTimeout=10 ${SERVER_USER}@${SERVER_IP} "echo connected" 2>/dev/null || {
    echo -e "\033[0;31mSSH কাজ করছে না। Oracle Console -> Instance -> SSH key দিলে\033[0m"
    echo -e "\033[0;31mSSH key ঠিক আছে কিনা দেখো: cat ~/.ssh/id_rsa.pub\033[0m"
    exit 1
}

echo -e "\033[0;32m[1/6] সার্ভারে সফটওয়্যার ইনস্টল হচ্ছে...\033[0m"

# Oracle-এর free instance-এ root access লাগে, ubuntu user-এ sudo আছে
ssh ${SERVER_USER}@${SERVER_IP} << 'EOF'
    set -e
    sudo apt update -y
    sudo apt upgrade -y

    # Node.js 22 (Prisma 7-র জন্য 20+ লাগে)
    curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
    sudo apt install -y nodejs

    # PM2
    npm install -g pm2

    # Nginx
    sudo apt install -y nginx

    # PostgreSQL
    sudo apt install -y postgresql postgresql-contrib

    # ফোল্ডার
    sudo mkdir -p /var/www/my-accounting/backend
    sudo mkdir -p /var/www/my-accounting/frontend
    sudo chown -R $USER /var/www/my-accounting

    echo "সফটওয়্যার ইনস্টল সম্পন্ন!"
EOF

echo -e "\033[0;32m[2/6] ডাটাবেস তৈরি হচ্ছে...\033[0m"

ssh ${SERVER_USER}@${SERVER_IP} "sudo -u postgres psql << 'SQL'
    CREATE DATABASE ${DB_NAME};
    CREATE USER ${DB_USER} WITH PASSWORD '${DB_PASSWORD}';
    GRANT ALL PRIVILEGES ON DATABASE ${DB_NAME} TO ${DB_USER};
    ALTER USER ${DB_USER} WITH SUPERUSER;
SQL"

echo -e "\033[0;32m[3/6] Nginx সেটআপ...\033[0m"

cat > /tmp/my-nginx.conf << NGINXCONF
server {
    listen 80;
    server_name ${SUBDOMAIN};

    root /var/www/my-accounting/frontend/build;
    index index.html;

    location / {
        try_files \$uri \$uri/ /index.html;
    }

    location /api/ {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_cache_bypass \$http_upgrade;
        client_max_body_size 15m;
    }

    location /uploads/ {
        alias /var/www/my-accounting/backend/uploads/;
    }
}
NGINXCONF

scp /tmp/my-nginx.conf ${SERVER_USER}@${SERVER_IP}:/tmp/my-nginx.conf
ssh ${SERVER_USER}@${SERVER_IP} "sudo cp /tmp/my-nginx.conf /etc/nginx/sites-available/my-accounting && \
    sudo ln -sf /etc/nginx/sites-available/my-accounting /etc/nginx/sites-enabled/ && \
    sudo rm -f /etc/nginx/sites-enabled/default && \
    sudo nginx -t && sudo systemctl reload nginx"

echo -e "\033[0;32m[4/6] ফাইল আপলোড হচ্ছে...\033[0m"

tar -czf backend-transfer.tar.gz --exclude='backend/node_modules' --exclude='backend/dist' --exclude='backend/.env' backend/
scp backend-transfer.tar.gz ${SERVER_USER}@${SERVER_IP}:/var/www/my-accounting/
ssh ${SERVER_USER}@${SERVER_IP} "tar -xzf /var/www/my-accounting/backend-transfer.tar.gz -C /var/www/my-accounting/ && rm /var/www/my-accounting/backend-transfer.tar.gz"

tar -czf frontend-transfer.tar.gz --exclude='frontend/node_modules' --exclude='frontend/build' --exclude='frontend/.env.local' frontend/
scp frontend-transfer.tar.gz ${SERVER_USER}@${SERVER_IP}:/var/www/my-accounting/
ssh ${SERVER_USER}@${SERVER_IP} "tar -xzf /var/www/my-accounting/frontend-transfer.tar.gz -C /var/www/my-accounting/ && rm /var/www/my-accounting/frontend-transfer.tar.gz"
rm -f backend-transfer.tar.gz frontend-transfer.tar.gz

echo -e "\033[0;32m[5/6] .env তৈরি হচ্ছে...\033[0m"

ssh ${SERVER_USER}@${SERVER_IP} "cat > /var/www/my-accounting/backend/.env << ENV
DATABASE_URL=postgresql://${DB_USER}:${DB_PASSWORD}@localhost:5432/${DB_NAME}
JWT_SECRET=${JWT_SECRET}
PORT=5000
NODE_ENV=production
ENV"

echo -e "\033[0;32m[6/6] বিল্ড ও সার্ভিস চালু হচ্ছে...\033[0m"

ssh ${SERVER_USER}@${SERVER_IP} << 'EOF'
    set -e
    cd /var/www/my-accounting/backend
    npm install
    npx prisma migrate deploy
    npx prisma generate
    npm run build
    pm2 start dist/index.js --name my-accounting-backend
    pm2 save

    cd /var/www/my-accounting/frontend
    npm install
    REACT_APP_API_URL=/api npm run build
EOF

echo -e "\033[1;32m==============================================\033[0m"
echo -e "\033[1;32m সম্পন্ন! তোমার Oracle Cloud সফটওয়্যার চালু!\033[0m"
echo -e "\033[1;32m URL: http://${SERVER_IP}\033[0m"
echo -e "\033[1;32m (সাবডোমেইন চাইলে DNS-এ A Record বসাও: ${SUBDOMAIN} -> ${SERVER_IP})\033[0m"
echo -e "\033[1;32m==============================================\033[0m"
