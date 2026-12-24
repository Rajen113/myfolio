# MyFolio Production Deployment Guide

This document covers the end-to-end production deployment process for the **MyFolio** SaaS application.

---

## 1. Architecture Overview

```text
                     Internet
                        │
                        ▼
                 DNS / HTTPS (Nginx)
                        │
                        ▼
               Next.js App Server (:3000)
              ┌─────────┴─────────┐
              ▼                   ▼
      PostgreSQL (:5432)   Prisma Cache Tag Layer
```

* **Frontend & Server**: Next.js App Router (Standalone Node.js server)
* **Database**: PostgreSQL 16
* **Reverse Proxy**: Nginx 1.25 (handles SSL termination and custom domain routing)
* **Containerization**: Docker & Docker Compose

---

## 2. Environment Configuration

### Required Environment Variables

| Variable Name | Required | Default / Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `AUTH_SECRET` | Yes | At least 32 random characters for Auth.js JWT signing |
| `NEXTAUTH_URL` | Yes | Base canonical site URL (e.g. `https://myfolio.com`) |
| `NEXT_PUBLIC_ROOT_DOMAIN` | No | `myfolio.com` (Canonical root domain) |
| `MYFOLIO_DOMAIN_TARGET` | No | `cname.myfolio.com` (Target CNAME record for user custom domains) |
| `NODE_ENV` | Yes | `production` |

---

## 3. Production Deployment Options

### Option A: Docker Compose Deployment (Recommended)

1. **Clone repository & prepare environment**:
   ```bash
   cp .env.example .env
   # Set strong credentials and use postgres:5432 as the database hostname.
   # DATABASE_URL=postgresql://USER:PASSWORD@postgres:5432/myfolio?schema=public
   ```

2. **Build and start services**:
   ```bash
   docker compose up -d --build
   ```

   The `migrator` service applies all pending Prisma migrations before the app
   service is allowed to start.

3. **Verify container health**:
   ```bash
   curl http://localhost/api/health
   curl http://localhost/api/ready
   ```

---

### Option B: Bare-Metal Node.js Deployment

1. **Install production dependencies**:
   ```bash
   npm ci --production=false
   ```

2. **Run Prisma migrations**:
   ```bash
   npx prisma migrate deploy
   ```

3. **Build production bundle**:
   ```bash
   npm run build
   ```

4. **Start standalone server**:
   ```bash
   npm run start
   ```

---

## 4. Reverse Proxy & DNS Setup

### Root Domain DNS Configuration
Configure the root domain to point to the application or reverse proxy:

* `A` -> `@` -> `YOUR_SERVER_IP`

### Custom Domain CNAME Target
Instruct users connecting custom domains to configure a CNAME record:

* `CNAME` -> `@` or `www` -> `cname.myfolio.com`

---

## 5. Health Checks & Monitoring

MyFolio exposes lightweight health check endpoints for load balancers and orchestrators:

* **Liveness Probe**: `GET /api/health`
  * Status 200: App process is responsive.
* **Readiness Probe**: `GET /api/ready`
  * Status 200: App process is responsive AND PostgreSQL database connection is healthy.
  * Status 503: Database disconnected.

---

## 6. Database Backup & Disaster Recovery

### Automated Daily PostgreSQL Backup Script
To set up automated PostgreSQL backups, add the following cron job (`crontab -e`):

```bash
0 2 * * * pg_dump -U postgres -h localhost -d myfolio -F c -b -v -f "/var/backups/myfolio/myfolio_$(date +\%Y\%m\%d_\%H\%M\%S).dump"
```

### Database Restoration Procedure
To restore PostgreSQL from a backup `.dump` file:

```bash
pg_restore -U postgres -h localhost -d myfolio -v "/var/backups/myfolio/myfolio_TIMESTAMP.dump"
```

---

## 7. Rollback Strategy

If a deployment fails:

1. Roll back Git commit: `git checkout <previous_stable_commit>`
2. Re-build Next.js app: `npm run build`
3. Restart process / container: `docker-compose restart app`
4. If database schema rollback is required, execute compatible down migration via Prisma.

---

## 8. Automated CI/CD Pipeline

Continuous Integration is powered by GitHub Actions (`.github/workflows/ci.yml`). Every push or pull request triggers:

1. Code checkout & dependency caching (`npm ci`).
2. Prisma Client generation (`npx prisma generate`).
3. ESLint static analysis (`npm run lint`).
4. TypeScript compile check (`npm run typecheck`).
5. Security, analytics, contact, resume, and smoke unit test suites (`npm test`).
6. Next.js production build validation (`npm run build`).

Continuous Deployment is powered by `.github/workflows/deploy-ec2.yml`. After the CI
workflow succeeds for `main`, it connects to the production EC2 instance over SSH,
pulls the merged commit, rebuilds the Docker services, runs pending Prisma migrations,
and verifies `GET /api/ready`.

Configure these GitHub repository secrets before enabling deployment:

| Secret | Value |
| --- | --- |
| `EC2_HOST` | Current EC2 public IP or DNS name |
| `EC2_USER` | `ubuntu` |
| `EC2_SSH_KEY` | Contents of the deployment private key |
| `EC2_KNOWN_HOSTS` | Output of `ssh-keyscan -H <EC2_HOST>` |
| `EC2_APP_DIR` | `/opt/myfolio` |

The EC2 server must already contain the production `.env` file. It is intentionally
not stored in GitHub or the repository.
