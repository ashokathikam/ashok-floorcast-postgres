import { PrismaClient, PredictionType, PredictionStatus } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  console.log('Seeding FloorCast...')

  // Categories
  const categories = await Promise.all([
    prisma.category.upsert({ where: { name: 'Engineering' }, update: {}, create: { name: 'Engineering' } }),
    prisma.category.upsert({ where: { name: 'Projects' }, update: {}, create: { name: 'Projects' } }),
    prisma.category.upsert({ where: { name: 'Team' }, update: {}, create: { name: 'Team' } }),
    prisma.category.upsert({ where: { name: 'Tools' }, update: {}, create: { name: 'Tools' } }),
  ])
  const [eng, projects, team, tools] = categories
  console.log('Categories created.')

  // Admin user
  const admin = await prisma.user.upsert({
    where: { email: 'admin@floorcast.internal' },
    update: {},
    create: {
      name: 'Admin',
      email: 'admin@floorcast.internal',
      passwordHash: await bcrypt.hash('admin1234', 12),
      role: 'ADMIN',
      scorePoints: 0,
      participationPoints: 100,
    },
  })

  // Sample users
  const alice = await prisma.user.upsert({
    where: { email: 'alice@floorcast.internal' },
    update: {},
    create: { name: 'Alice Rivera', email: 'alice@floorcast.internal', passwordHash: await bcrypt.hash('password123', 12), scorePoints: 340, participationPoints: 85 },
  })
  const bob = await prisma.user.upsert({
    where: { email: 'bob@floorcast.internal' },
    update: {},
    create: { name: 'Bob Kim', email: 'bob@floorcast.internal', passwordHash: await bcrypt.hash('password123', 12), scorePoints: 280, participationPoints: 100 },
  })
  console.log('Users created.')

  const deadline7 = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  const deadline14 = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
  const deadline3 = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)

  // 1. YES_NO — open
  const p1 = await prisma.prediction.upsert({
    where: { id: 'seed-p1' },
    update: {},
    create: {
      id: 'seed-p1',
      title: 'Will the new CI pipeline ship before end of Q2?',
      description: 'The infra team has been rebuilding the CI/CD pipeline. Will it be live for all repos before Q2 closes?',
      type: PredictionType.YES_NO,
      options: ['Yes', 'No'],
      scoringRule: { type: 'exact', correctMultiplier: 2 },
      deadline: deadline7,
      status: PredictionStatus.OPEN,
      categoryId: eng.id,
      createdById: admin.id,
    },
  })

  // 2. MULTIPLE_CHOICE — open
  const p2 = await prisma.prediction.upsert({
    where: { id: 'seed-p2' },
    update: {},
    create: {
      id: 'seed-p2',
      title: 'Which team will resolve the most TR findings this sprint?',
      description: 'Pick the team you expect to close the highest number of TR items by end of sprint.',
      type: PredictionType.MULTIPLE_CHOICE,
      options: ['Team Alpha', 'Team Beta', 'Team Gamma', 'Team Delta'],
      scoringRule: { type: 'exact', correctMultiplier: 2 },
      deadline: deadline14,
      status: PredictionStatus.OPEN,
      categoryId: projects.id,
      createdById: admin.id,
    },
  })

  // 3. NUMERIC — open
  const p3 = await prisma.prediction.upsert({
    where: { id: 'seed-p3' },
    update: {},
    create: {
      id: 'seed-p3',
      title: 'How many critical bugs will be found in the next release candidate?',
      description: 'Forecast the number of P0/P1 bugs identified during RC testing for the upcoming release.',
      type: PredictionType.NUMERIC,
      options: [],
      numericConfig: { unit: 'bugs', min: 0, max: 100 },
      scoringRule: { type: 'tolerance', band: 3, correctMultiplier: 2 },
      deadline: deadline3,
      status: PredictionStatus.OPEN,
      categoryId: eng.id,
      createdById: admin.id,
    },
  })

  // 4. RANKING — open
  const p4 = await prisma.prediction.upsert({
    where: { id: 'seed-p4' },
    update: {},
    create: {
      id: 'seed-p4',
      title: 'Rank the teams most likely to commit the most MRs for Release Y',
      description: 'Arrange teams from most to fewest expected merge requests for the upcoming release.',
      type: PredictionType.RANKING,
      options: ['Team Alpha', 'Team Beta', 'Team Gamma', 'Team Delta'],
      scoringRule: { type: 'pairwise', maxScore: 3 },
      deadline: deadline14,
      status: PredictionStatus.OPEN,
      categoryId: projects.id,
      createdById: admin.id,
    },
  })

  // 5. RESOLVED — for testing resolved view
  const p5 = await prisma.prediction.upsert({
    where: { id: 'seed-p5' },
    update: {},
    create: {
      id: 'seed-p5',
      title: 'Will the Monday stand-up move to async by end of last sprint?',
      description: 'The team has been discussing async-first communication. Did it happen?',
      type: PredictionType.YES_NO,
      options: ['Yes', 'No'],
      scoringRule: { type: 'exact', correctMultiplier: 2 },
      deadline: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
      status: PredictionStatus.RESOLVED,
      outcome: 'Yes',
      resolvedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
      categoryId: team.id,
      createdById: admin.id,
    },
  })

  // Sample entries on p1 (YES_NO open)
  await prisma.entry.upsert({
    where: { userId_predictionId: { userId: alice.id, predictionId: p1.id } },
    update: {},
    create: { userId: alice.id, predictionId: p1.id, answer: 'Yes', stake: 15 },
  })
  await prisma.entry.upsert({
    where: { userId_predictionId: { userId: bob.id, predictionId: p1.id } },
    update: {},
    create: { userId: bob.id, predictionId: p1.id, answer: 'No', stake: 10 },
  })

  // Resolved entries on p5
  await prisma.entry.upsert({
    where: { userId_predictionId: { userId: alice.id, predictionId: p5.id } },
    update: {},
    create: { userId: alice.id, predictionId: p5.id, answer: 'Yes', stake: 20, scoreAwarded: 40 },
  })
  await prisma.entry.upsert({
    where: { userId_predictionId: { userId: bob.id, predictionId: p5.id } },
    update: {},
    create: { userId: bob.id, predictionId: p5.id, answer: 'No', stake: 15, scoreAwarded: 0 },
  })

  // Update prediction totalStaked
  await prisma.prediction.update({ where: { id: p1.id }, data: { totalStaked: 25 } })
  await prisma.prediction.update({ where: { id: p5.id }, data: { totalStaked: 35 } })

  console.log('Seed complete.')
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
