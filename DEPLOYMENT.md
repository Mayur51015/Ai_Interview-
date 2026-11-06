# MaVi AI Interview Platform — Production Deployment & Operations Guide

**Version**: 2.0  
**Target Environment**: Production Linux VPS / Cloud (AWS, GCP, DigitalOcean, Hetzner, Render, Railway)  
**Architecture**: Hybrid Multi-Model Database (MySQL + MongoDB + Supabase Auth & Storage) + Node.js Express + React SPA  

---

## 1. System Architecture Overview

The MaVi AI Interview Platform utilizes a high-performance hybrid architecture designed for scalability, data integrity, and low-latency real-time collaboration:

```
                      ┌────────────────────────────────────────┐
                      │              Web Clients               │
                      │   (Desktop, Tablet, Mobile Browsers)   │
                      └───────────────────┬────────────────────┘
                                          │ HTTPS / WSS
                                          ▼
                      ┌────────────────────────────────────────┐
                      │          Nginx Reverse Proxy           │
                      │  - SSL/TLS 1.3 Termination             │
                      │  - Static Asset Delivery (Vite SPA)    │
                      │  - WebSocket Upgrade Gateway           │
                      └───────────────┬──────────────┬─────────┘
                                      │              │
                       /api/v1/* HTTP │              │ /socket.io/* WSS
                                      ▼              ▼
                      ┌────────────────────────────────────────┐
                      │        Node.js Express Backend         │
                      │  - 3-Role RBAC Middleware              │
                      │  - On-Demand Matching Engine           │
                      │  - WebRTC Room Signaling Gateway       │
                      │  - Prompt Injection Defense Guard      │
                      │  - Token Verification Cache            │
                      └───────┬──────────┬──────────┬──────────┘
                              │          │          │
         ┌────────────────────┘          │          └────────────────────┐
         ▼                               ▼                               ▼
┌──────────────────┐           ┌──────────────────┐           ┌──────────────────┐
│     MySQL 8      │           │    MongoDB 7     │           │  Supabase Cloud  │
│  Relational Core │           │  Document Store  │           │  Auth & Storage  │
├──────────────────┤           ├──────────────────┤           ├──────────────────┤
│ - Users & Roles  │           │ - Interviews     │           │ - Supabase Auth  │
│ - Recruiter Meta │           │ - Transcripts    │           │ - S3 Buckets:    │
│ - Live Connect   │           │ - Code Snippets  │           │   resumes        │
│ - Evaluations    │           │ - STAR Feedback  │           │   recordings     │
│ - Notifications  │           │ - Analytics      │           │   avatars        │
│ - Audit Logs     │           │ - Forum Posts    │           │   community      │
└──────────────────┘           └──────────────────┘           └──────────────────┘
```

---

## 2. Infrastructure & Sizing Requirements

### 2.1 Minimal Specification (Private Beta / <500 MAU)
- **CPU**: 2 vCPU (x86_64 or ARM64)
- **RAM**: 4 GB
- **Disk**: 40 GB SSD (NVMe preferred)
- **OS**: Ubuntu 22.04 LTS / Debian 12 / AlmaLinux 9
- **Network**: 100 Mbps, static public IP, open ports `80`, `443`, `3478` (TURN if self-hosted)

### 2.2 Recommended Production Specification (SaaS / >5,000 MAU)
- **CPU**: 4–8 vCPU
- **RAM**: 8–16 GB
- **Disk**: 100+ GB NVMe SSD with automated snapshot backups
- **Database**: Managed MySQL (e.g. AWS RDS / Google Cloud SQL) + Managed MongoDB (MongoDB Atlas)
- **Object Storage**: Supabase Pro / Enterprise Storage (AWS S3-backed)

---

## 3. Environment Configuration Dictionary

All server instances require the following environment variables defined in `.env`:

| Variable | Required | Default / Format | Description |
|---|---|---|---|
| `PORT` | Yes | `5000` | Port on which the Express HTTP server listens |
| `NODE_ENV` | Yes | `production` | Enables production security optimizations, disables stack traces |
| `CLIENT_URL` | Yes | `https://mavi.yourdomain.com` | Allowed origin for CORS and credentials headers |
| `MYSQL_HOST` | Yes | `localhost` or `mysql` | MySQL server hostname or Docker service name |
| `MYSQL_PORT` | Yes | `3306` | MySQL port |
| `MYSQL_DATABASE` | Yes | `mavi_interview_db` | Relational database name |
| `MYSQL_USER` | Yes | `mavi_user` | MySQL user account |
| `MYSQL_PASSWORD` | Yes | `[SECURE_PASSWORD]` | Strong password for MySQL user |
| `MYSQL_CONNECTION_LIMIT`| No | `15` | Size of the MySQL connection pool |
| `MONGODB_URI` | Yes | `mongodb://...` | MongoDB connection URI with credentials and replica set |
| `SUPABASE_URL` | Yes | `https://<id>.supabase.co`| Project URL from Supabase Settings -> API |
| `SUPABASE_ANON_KEY` | Yes | `eyJ...` | Supabase Public Anonymous API Key |
| `SUPABASE_SERVICE_ROLE_KEY`| Yes | `eyJ...` | Supabase Secret Service-Role Key (Server-Only) |
| `SUPABASE_JWT_SECRET` | No | `[OPTIONAL_SECRET]` | Supabase JWT Secret (optional if using JWKS remote verification) |
| `GEMINI_API_KEY` | Yes | `AIza...` | Google Gemini API Key for Resume Intelligence and HR Simulator |
| `JWT_SECRET` | Yes | `[RANDOM_32_CHARS]` | Fallback JWT signing key |
| `JWT_REFRESH_SECRET` | Yes | `[RANDOM_32_CHARS]` | Fallback JWT refresh key |
| `TURN_SERVER_URL` | No | `turn:turn.domain.com:3478` | Custom WebRTC TURN relay server for symmetric NATs |
| `TURN_USERNAME` | No | `turn_user` | TURN authentication username |
| `TURN_CREDENTIAL` | No | `[TURN_SECRET]` | TURN authentication password/token |

Frontend build arguments (`frontend/.env`):
- `VITE_API_URL`: Backend API base URL (`https://mavi.yourdomain.com` or empty string if reverse proxied at `/api/v1`).
- `VITE_SUPABASE_URL`: Supabase project URL.
- `VITE_SUPABASE_ANON_KEY`: Supabase anon public key.

---

## 4. Deployment Methods

### Method A: Docker Compose Deployment (Recommended)

Docker Compose provides a fully containerized, reproducible stack with isolated networks, volume persistence, and automatic container health monitoring.

#### Step 1: Clone Repository & Create `.env`
```bash
git clone https://github.com/your-org/mavi-ai-interview.git
cd mavi-ai-interview

cp .env.example .env
# Edit .env with your real production secrets, Supabase keys, and Gemini API key
nano .env
```

#### Step 2: Build & Start Containers
```bash
# Build images and start all 4 services in detached mode
docker compose up -d --build

# Verify container health
docker compose ps
```

#### Step 3: Run Database Migrations
```bash
# Execute migrations inside the backend container
docker compose exec backend node migrations/migrate.js

# Verify environment and service connectivity
docker compose exec backend node scripts/verify_production_env.js
```

#### Step 4: Access Application
- Web UI: `http://<your-server-ip>`
- Backend API Health: `http://<your-server-ip>:5000/api/v1/health`

---

### Method B: Dedicated Linux Host / VPS (PM2 + System Nginx)

For bare-metal servers or standalone cloud instances running Ubuntu 22.04 LTS:

#### Step 1: Install System Prerequisites
```bash
# Update packages
sudo apt update && sudo apt upgrade -y

# Install Node.js 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs nginx certbot python3-certbot-nginx git

# Install PM2 Process Manager globally
sudo npm install -g pm2
```

#### Step 2: Install Dependencies & Build Frontend
```bash
cd /var/www/mavi-ai-interview

# Install backend dependencies
cd backend
npm ci --only=production

# Run database migrations
npm run db:migrate

# Install frontend dependencies and build production SPA
cd ../frontend
npm ci
npm run build
```

#### Step 3: Configure PM2 for Backend Daemon
Create `backend/ecosystem.config.cjs`:
```javascript
module.exports = {
  apps: [
    {
      name: 'mavi-backend',
      script: 'server.js',
      instances: 'max',
      exec_mode: 'cluster',
      autorestart: true,
      watch: false,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
        PORT: 5000
      }
    }
  ]
};
```

Start the service with PM2:
```bash
cd /var/www/mavi-ai-interview/backend
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

#### Step 4: Configure Nginx & SSL
Create `/etc/nginx/sites-available/mavi.conf`:
```nginx
server {
    server_name interview.maviai.com;
    root /var/www/mavi-ai-interview/frontend/dist;
    index index.html;

    # Gzip Compression
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml image/svg+xml;

    # Security Headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    # Static Asset Caching
    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # SPA Routing
    location / {
        try_files $uri $uri/ /index.html;
    }

    # API Proxy
    location /api/v1/ {
        proxy_pass http://127.0.0.1:5000/api/v1/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # WebSocket Proxy for Live Connect & WebRTC Signaling
    location /socket.io/ {
        proxy_pass http://127.0.0.1:5000/socket.io/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 86400s;
    }
}
```

Enable site and provision SSL certificate via Let's Encrypt:
```bash
sudo ln -s /etc/nginx/sites-available/mavi.conf /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx

# Issue free SSL certificate
sudo certbot --nginx -d interview.maviai.com
```

---

## 5. Supabase Storage Buckets Setup

To ensure secure, isolated asset handling, verify that the following 4 storage buckets are created in your Supabase project dashboard:

| Bucket Name | Public Access | Allowed MIME Types | Max File Size | Purpose |
|---|---|---|---|---|
| `avatars` | **Public** | `image/jpeg`, `image/png`, `image/webp` | 5 MB | User profile avatars |
| `resumes` | **Private** | `application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `text/plain` | 10 MB | Candidate resume files |
| `interview-recordings` | **Private** | `video/webm`, `video/mp4`, `audio/webm` | 100 MB | Recorded interview streams |
| `community-media` | **Public** | `image/jpeg`, `image/png`, `image/webp`, `image/gif` | 10 MB | Forum attachments |

> [!IMPORTANT]
> The backend generates short-lived signed URLs (15-minute expiration) for accessing files in the private `resumes` and `interview-recordings` buckets. Direct public URLs to these private buckets are blocked by default.

---

## 6. Pre-Flight Verification & Health Probes

Before opening traffic to users, execute the built-in diagnostic suite:

```bash
# Run the automated environment verification
npm run verify:env
```

Expected output:
```
==============================================================
   MAVI AI INTERVIEW — PRODUCTION ENVIRONMENT VERIFICATION     
==============================================================
  ✔ [PASS] Server PORT configured: 5000
  ✔ [PASS] MySQL connection established
  ✔ [PASS] All 10 critical relational tables exist and are verified
  ✔ [PASS] MongoDB connection established
  ✔ [PASS] Supabase Admin Auth client successfully authenticated
  ✔ [PASS] GEMINI_API_KEY configured
  ✔ [PASS] JWT secrets configured
✅ Environment and services are healthy and production-ready!
```

### Healthcheck HTTP Endpoint
- **URL**: `GET https://your-domain.com/api/v1/health`
- **Response**:
```json
{
  "status": "healthy",
  "version": "2.0.0",
  "databases": {
    "mysql": "connected",
    "mongodb": "connected"
  },
  "uptime": 86420,
  "timestamp": "2026-11-04T12:00:00.000Z"
}
```

---

## 7. Backup, Disaster Recovery & Maintenance

### 7.1 Database Backup Automation
Set up daily cron jobs (`crontab -e`):

```bash
# Daily MySQL Backup at 02:00 AM UTC
0 2 * * * mysqldump -u mavi_user -p"$MYSQL_PASSWORD" mavi_interview_db | gzip > /backups/mysql/mavi_mysql_$(date +\%F).sql.gz

# Daily MongoDB Backup at 02:30 AM UTC
30 2 * * * mongodump --uri="$MONGODB_URI" --archive=/backups/mongodb/mavi_mongo_$(date +\%F).archive.gz --gzip

# Retain only last 14 days of backups
0 3 * * * find /backups -type f -mtime +14 -delete
```

### 7.2 Zero-Downtime Rollout Strategy
When pulling code updates:

```bash
# 1. Pull latest verified release tag
git fetch --tags
git checkout v2.0.0

# 2. Run new migrations (idempotent)
npm run db:migrate

# 3. Reload backend cluster with zero downtime
pm2 reload mavi-backend --update-env

# 4. Rebuild frontend static assets
cd frontend && npm ci && npm run build
```

---

## 8. Incident Response Runbook

| Symptom | Probable Cause | Action |
|---|---|---|
| `502 Bad Gateway` | Node.js backend crashed or not listening | Inspect logs with `pm2 logs mavi-backend` or `docker compose logs backend`. Check memory exhaustion. |
| `403 Forbidden` on recruiter `ONLINE` | Recruiter profile is pending or rejected | Check Admin Control Center (`/admin`) and approve recruiter verification credentials. |
| WebRTC video fails to connect on mobile networks | Symmetric NAT / firewall blocking peer-to-peer UDP | Configure a TURN relay server in `.env` (`TURN_SERVER_URL`) to relay streams through port 3478. |
| AI analysis times out | Gemini API rate limit or key quota exceeded | Check Google Cloud Console quotas for Gemini Flash 1.5; rotate `GEMINI_API_KEY`. |
| Excessive memory usage | Zombie Chrome or large PDF buffers | Verify `pdf-parse` memory recycling and monitor Node heap with `pm2 monit`. |

