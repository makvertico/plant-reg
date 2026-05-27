# Deployment Credentials & Configuration

> **IMPORTANT:** Never commit real credentials to Git.
> Fill in all values marked `CHANGE_THIS` before running on EC2.

---

## 1. Backend — `.env` file

Create this file at `/home/ubuntu/plant-reg/backend/.env` on the EC2:


# ── Upstream URLs (do not change) ────────────────────────────
CDN_BASE_URL=https://cdn.lokos.in
LOKOS_BASE_URL=https://apisetu.gov.in/mord/lokos

# ── State defaults (Assam) ───────────────────────────────────
STATE_ID=04
STATE_SHORT=AS

# ── MySQL Database ───────────────────────────────────────────
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_USER=plantreg
MYSQL_PASSWORD=CHANGE_THIS
MYSQL_DB=plantreg

# ── Redis ────────────────────────────────────────────────────
REDIS_URL=redis://localhost:6379/1

# ── JWT Auth ─────────────────────────────────────────────────
# Generate with: python3 -c "import secrets; print(secrets.token_hex(32))"
JWT_SECRET=CHANGE_THIS
JWT_ALGO=HS256
JWT_EXPIRE_HOURS=12


# ── CORS — replace with your EC2 IP or domain ────────────────
CORS_ORIGINS=["http://YOUR_EC2_IP", "https://YOUR_DOMAIN"]
```

---

## 2. MySQL Setup

Run these commands on the EC2 after installing MySQL:

```sql
-- Connect as root
mysql -u root -p

-- Create database
CREATE DATABASE plantreg CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Create user
CREATE USER 'plantreg'@'localhost' IDENTIFIED BY 'CHANGE_THIS';

-- Grant permissions
GRANT ALL PRIVILEGES ON plantreg.* TO 'plantreg'@'localhost';
FLUSH PRIVILEGES;

EXIT;
```

> The app creates tables automatically on first startup — no manual schema needed.

---

## 3. Redis

Redis runs on default settings. No password needed for localhost.

| Setting   | Value                      |
|-----------|----------------------------|
| Host      | `localhost`                |
| Port      | `6379`                     |
| Database  | `1`                        |
| URL       | `redis://localhost:6379/1` |

Verify Redis is running:
```bash
redis-cli ping   # should return: PONG
```

---

## 4. Generate a JWT Secret

Run this on the EC2 and paste the output into `JWT_SECRET` in `.env`:

```bash
python3 -c "import secrets; print(secrets.token_hex(32))"
```

---

## 5. Summary Checklist

| Item                  | Done |
|-----------------------|------|
| MySQL installed       | ☐    |
| Database `plantreg` created | ☐ |
| MySQL user created    | ☐    |
| Redis installed & running | ☐ |
| `.env` created on EC2 | ☐   |
| `MYSQL_PASSWORD` set  | ☐    |
| `JWT_SECRET` changed  | ☐    |
| `CORS_ORIGINS` updated with EC2 IP | ☐ |
| Backend service started | ☐  |
| Nginx configured      | ☐    |
| Frontend dist uploaded | ☐   |
| Site accessible in browser | ☐ |
