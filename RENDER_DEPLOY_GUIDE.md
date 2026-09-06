# 🚀 Render.com ফ্রি ডেপ্লয় গাইড
## DHAKA TIMBER COMPLEX — Accounting System

**সময়:** ~15 মিনিট | **খরচ:** ফ্রি (Render + Neon.tech)

---

## 📋 প্রয়োজনীয় জিনিস
- [ ] GitHub account (free)
- [ ] Render.com account (free — GitHub দিয়ে sign up)
- [ ] Neon.tech account (free — GitHub দিয়ে sign up)

---

## ধাপ ১: Neon.tech এ PostgreSQL ডাটাবেস তৈরি (ফ্রি)

1. https://neon.tech যান
2. **Sign up** → GitHub দিয়ে
3. Dashboard-এ **"Create Project"** ক্লিক করুন
4. Project name: `dhaka-timber-db`
5. Region: `US East (AWS)` বা যেটা পছন্দ
6. **Create Project** ক্লিক করুন
7. Connection string কপি করুন — এরকম দেখাবে:
   ```
   postgresql://neondb_owner:xxxx@ep-xxxx.us-east-1.aws.neon.tech/dhaka-timber-db?sslmode=require
   ```
8. ⚠️ **এই connection string সেভ রাখুন — পরে লাগবে!**

---

## ধাপ ২: GitHub-এ কোড আপলোড করুন

আপনার `accounting-app-clean` ফোল্ডার GitHub-এ push করুন:

```bash
cd accounting-app-clean

# Git init করুন (যদি না থাকে)
git init

# সব ফাইল যোগ করুন
git add .

# কমিট করুন
git commit -m "DHAKA TIMBER COMPLEX - initial deploy"

# GitHub-এ নতুন repository তৈরি করুন, তারপর:
git remote add origin https://github.com/YOUR_USERNAME/dhaka-timber-complex.git
git branch -M main
git push -u origin main
```

⚠️ **গুরুত্বপূর্ণ:** `.gitignore` ফাইল আছে কিনা দেখুন! যদি না থাকে, এই `.gitignore` তৈরি করুন:

```gitignore
# .gitignore
node_modules/
.env
.env.local
dist/
build/
*.log
uploads/
```

---

## ধাপ ৩: Neon.tech-এ Database Schema ও Data বানান

**এটা আপনার PC থেকে একবার করতে হবে:**

1. `backend/` ফোল্ডারে যান:
   ```bash
   cd backend
   ```

2. `.env` ফাইল খুলে Neon-এর connection string বসান:
   ```
   DATABASE_URL="postgresql://neondb_owner:xxxx@ep-xxxx.us-east-1.aws.neon.tech/dhaka-timber-db?sslmode=require"
   JWT_SECRET="dhaka_timber_secret_2025"
   PORT=5000
   NODE_ENV=production
   ```

3. Prisma ইনস্টল ও মাইগ্রেট করুন:
   ```bash
   npm install
   npx prisma generate
   npx prisma migrate dev --name init
   ```

4. Seed data বসান:
   ```bash
   npx prisma db seed
   ```

5. ✅ ডাটাবেস তৈরি! `.env` ফাইলের `DATABASE_URL` কপি করে রাখুন (Render-এ লাগবে)।

6. **সেফটি:** `.env` আবার localhost তে ফেরিয়ে দিন (local development এর জন্য):
   ```
   DATABASE_URL="postgresql://postgres:postgres@localhost:5432/my_company_db"
   ```

---

## ধাপ ৪: Render.com এ Deploy করুন

### পদ্ধতি A: Render Blueprint (সবচেয়ে সহজ)

1. https://dashboard.render.com যান
2. **"New +"** ক্লিক করুন
3. **"Blueprint"** সিলেক্ট করুন
4. GitHub repository সিলেক্ট করুন: `dhaka-timber-complex`
5. Render অটো `render.yaml` পড়বে এবং service তৈরি করবে
6. **Environment Variables** সেট করুন (ম্যানুয়ালি):
   - `DATABASE_URL` → Neon connection string (ধাপ ২ থেকে)
   - `JWT_SECRET` → একটা strong string (যেমন: `dhaka_timber_jwt_secret_2025`)
   - `NODE_ENV` → `production`
7. **Deploy** ক্লিক করুন!

### পদ্ধতি B: ম্যানুয়াল (যদি Blueprint না কাজ করে)

1. **"New +"** → **"Web Service"** ক্লিক করুন
2. GitHub repository সিলেক্ট করুন
3. সেটিংস:
   - **Name:** `dhaka-timber-complex`
   - **Runtime:** `Node`
   - **Region:** `Oregon` (বা যেটা কাছাকাছি)
   - **Build Command:**
     ```
     npm install && cd frontend && npm install && npm run build && cd ../backend && npm install && npx prisma generate && npm run build
     ```
   - **Start Command:**
     ```
     cd backend && npm start
     ```
   - **Plan:** `Free`
4. **Environment Variables** (Advanced → Add):
   | Key | Value |
   |---|---|
   | `DATABASE_URL` | `postgresql://neondb_owner:xxxx@ep-xxxx.neon.tech/dhaka-timber-db?sslmode=require` |
   | `JWT_SECRET` | `dhaka_timber_jwt_secret_2025` |
   | `NODE_ENV` | `production` |
   | `PORT` | `10000` |
5. **Create Web Service** ক্লিক করুন!

---

## ধাপ ৫: Deploy পরীক্ষা করুন

1. Render Dashboard-এ **"Logs"** ট্যাবে দেখুন — কোনো error আছে কিনা
2. Build সফল হলে URL দেখাবে — যেমন: `https://dhaka-timber-complex.onrender.com`
3. URL খুলুন — লগইন পেজ দেখা উচিত!
4. **Login:** `admin@company.com` / `admin123`

---

## ⚠️ সমস্যা সমাধান (Troubleshooting)

### "Application failed to respond"
- Logs দেখুন — Prisma generate fail হয়েছে কিনা
- `DATABASE_URL` সঠিক কিনা নিশ্চিত করুন (Neon connection string `sslmode=require` দিতে হবে)

### "P1001: Can't reach database server"
- Neon ডাটাবেস sleep হয়ে গেছে — Neon dashboard যান, project ওপেন করুন, অটো wake হবে
- Connection string `?sslmode=require` আছে কিনা দেখুন

### Frontend লোড হচ্ছে না
- Build command-এ frontend build হয়েছে কিনা logs দেখুন

---

## 🔄 পরিবর্তন করে আবার Deploy

সবকিছু GitHub-এ push করলেই Render অটো deploy করবে:

```bash
git add .
git commit -m "নতুন পরিবর্তন"
git push
```

---

## 💰 খরচ সারসংক্ষেপ

| সার্ভিস | Plan | খরচ |
|---|---|---|
| Render Web Service | Free | **৳0** |
| Neon PostgreSQL | Free (0.5 GB) | **৳0** |
| GitHub | Free | **৳0** |
| **মোট** | | **৳0/মাস** 🎉 |

> ⚠️ **ফ্রি Render:** 15 মিনিট নিষ্ক্রিয় থাকলে sleep হবে। পরেরবার request এলে ~30 সেকেন্ডে wake হবে। এটা ফ্রি প্ল্যানের সীমাবদ্ধতা।
