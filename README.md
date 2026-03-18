# FloorCast

AI-assisted internal forecasting game. Teams stake weekly participation points on work and community predictions.

## Stack

- **Frontend**: React + Vite + TypeScript + Tailwind CSS
- **Backend**: Node.js + Fastify + TypeScript
- **Database**: PostgreSQL + Prisma ORM
- **Auth**: JWT (access + refresh tokens) + bcrypt
- **AI**: Anthropic Claude API
- **Deployment**: Railway

## Quick Start

### 1. Install dependencies

```bash
cd backend && npm install
cd ../frontend && npm install
```

### 2. Configure environment

```bash
cp backend/.env.example backend/.env
# Fill in DATABASE_URL, JWT_SECRET, ANTHROPIC_API_KEY
```

### 3. Set up database

```bash
cd backend
npx prisma migrate dev --name init
npm run db:seed
```

### 4. Start dev servers

```bash
# Terminal 1
cd backend && npm run dev

# Terminal 2
cd frontend && npm run dev
```

Frontend: http://localhost:5173
Backend: http://localhost:3001

### Seed credentials

| Email | Password | Role |
|---|---|---|
| admin@floorcast.internal | admin1234 | ADMIN |
| alice@floorcast.internal | password123 | USER |
| bob@floorcast.internal | password123 | USER |

## Deployment (Railway)

1. Push this repo to GitHub
2. In Railway: New Project → Deploy from GitHub
3. Add 2 services: `backend/` and `frontend/`
4. Add a PostgreSQL plugin → copy `DATABASE_URL` to backend env
5. Set all env vars (see `backend/.env.example`)
6. Railway auto-runs `prisma migrate deploy` on deploy (add to start command if needed)

## Project Structure

```
floorcast/
├── backend/       Fastify API + Prisma
│   ├── src/
│   │   ├── routes/     auth, predictions, admin, users, leaderboard, notifications, ai
│   │   ├── services/   scoring, notifications, audit
│   │   ├── plugins/    prisma, auth (JWT)
│   │   └── jobs/       weeklyReset, closingSoon cron
│   └── prisma/         schema + seed
└── frontend/      React + Vite
    └── src/
        ├── pages/      Feed, PredictionDetail, Leaderboard, Profile, admin/*
        ├── components/ Layout, PredictionCard, EntryForm
        ├── api/        typed fetch client
        └── utils/      time formatting, scoring descriptions
```
