# Cafe System Backend — Migration Guide

## Current Architecture

- **ORM:** Prisma v5.22.0
- **Database:** PostgreSQL
- **Migration System:** Prisma Migrate (versioned, production-safe)
- **Schema:** `prisma/schema.prisma`
- **Migrations folder:** `prisma/migrations/`

---

## Root Cause of Previous Failures

The project was using `prisma db push` which:
- Does NOT create migration files
- Bypasses the migration history system
- Cannot be used with `prisma migrate deploy` on production servers
- `prisma/migrations/` was incorrectly listed in `.gitignore`

**Both issues are now fixed.**

---

## Local Development Workflow

### First-time setup
```bash
npm install
cp .env.example .env          # fill in your DATABASE_URL etc.
npm run prisma:migrate:dev    # creates DB tables + migration history
npm run prisma:seed           # seed default data
npm run dev                   # start server
```

### Making schema changes
```bash
# 1. Edit prisma/schema.prisma

# 2. Create + apply migration with a descriptive name
npm run prisma:migrate:dev -- --name add_customer_email

# 3. Prisma will:
#    - Generate SQL diff
#    - Create prisma/migrations/<timestamp>_add_customer_email/migration.sql
#    - Apply it to local DB
#    - Regenerate Prisma Client

# 4. Commit BOTH schema.prisma AND migrations/ folder
git add prisma/
git commit -m "feat: add customer email to orders"
```

### Other useful commands
```bash
npm run prisma:migrate:status  # see which migrations are applied
npm run prisma:studio          # visual DB browser at localhost:5555
npm run prisma:validate        # validate schema without running anything
npm run prisma:generate        # regenerate client after pulling changes
```

---

## Production Deployment

### Automatic (recommended)
The `scripts/deploy.js` script handles everything:
```bash
# Runs: generate → migrate deploy → seed if empty → server
node scripts/deploy.js && node server.js

# Or use the npm script:
npm run deploy
```

### Manual steps (if needed)
```bash
# 1. Generate client (always needed after npm install)
npm run prisma:generate

# 2. Apply pending migrations (SAFE — never drops data)
npm run prisma:migrate:deploy

# 3. Start server
npm start
```

### What `migrate deploy` does vs `migrate dev`
| Command | Use case | Creates migration? | Safe for prod? |
|---------|----------|-------------------|----------------|
| `migrate dev` | Local development | ✅ Yes | ❌ No (may reset) |
| `migrate deploy` | Production | ❌ No (reads existing) | ✅ Yes |
| `db push` | Quick prototyping | ❌ No | ❌ No |

---

## Platform-Specific Configuration

### Railway
```
Build Command: npm install && npm run build
Start Command: node scripts/deploy.js && node server.js
```
Environment variables to set: `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `NODE_ENV=production`

### Render
Use the included `render.yaml` file. Set env vars in Render dashboard.

### Heroku
`Procfile` is included:
```
release: node_modules/.bin/prisma migrate deploy
web: node server.js
```
The `release` phase runs before the web dyno starts — migrations happen automatically.

### Docker / Docker Compose
```bash
docker build -t cafe-backend .
docker run -p 5000:5000 \
  -e DATABASE_URL=postgresql://... \
  -e JWT_ACCESS_SECRET=... \
  cafe-backend
```

### VPS / AWS EC2
```bash
# After SSH into server
git pull origin main
npm install
npm run db:setup    # generate + migrate + seed (if empty)
pm2 restart cafe-backend
# or: npm start
```

### Docker Compose (full stack)
```yaml
version: '3.8'
services:
  db:
    image: postgres:15-alpine
    environment:
      POSTGRES_DB: Cafe_Management
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: password
    volumes:
      - pgdata:/var/lib/postgresql/data

  backend:
    build: .
    ports:
      - "5000:5000"
    depends_on:
      - db
    environment:
      DATABASE_URL: postgresql://postgres:password@db:5432/Cafe_Management
      NODE_ENV: production
      JWT_ACCESS_SECRET: your_secret_here
      JWT_REFRESH_SECRET: your_refresh_secret_here

volumes:
  pgdata:
```

---

## Adding Future Migrations

### Example: Add a field to orders
```bash
# 1. Edit schema.prisma — add field
# model Order {
#   ...
#   customerPhone String?   ← add this
# }

# 2. Create migration
npm run prisma:migrate:dev -- --name add_customer_phone_to_orders

# 3. Commit
git add prisma/schema.prisma prisma/migrations/
git commit -m "feat: add customer phone field to orders"

# 4. On production — deploy script handles it automatically
#    OR manually: npm run prisma:migrate:deploy
```

---

## Troubleshooting

### "P3006: Migration failed to apply"
The migration SQL has an error. Check the migration file and fix it, then:
```bash
# Mark as rolled back and retry
npm run prisma:migrate:dev -- --name fix_migration_issue
```

### "Drift detected" warning
Your DB doesn't match migration history. This happens when using `db push` manually.
```bash
# See what's different
npm run prisma:migrate:status

# Option A: If local dev, reset everything (DELETES DATA)
npm run db:reset

# Option B: If production with data, create a baseline
# (Already done for this project — migration 20240601000000_initial_schema)
```

### "P1001: Can't reach database server"
Check `DATABASE_URL` in `.env`. Format: `postgresql://USER:PASSWORD@HOST:PORT/DB`

### Schema out of sync after `git pull`
```bash
npm run prisma:generate         # always after pulling
npm run prisma:migrate:deploy   # apply any new migrations
```
