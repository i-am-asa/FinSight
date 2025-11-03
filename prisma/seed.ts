import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Create demo user
  const demoUser = await prisma.user.upsert({
    where: { email: 'demo@finsight.app' },
    update: {},
    create: {
      email: 'demo@finsight.app',
      name: 'Demo User',
      riskProfile: 'moderate',
      goalType: 'balanced',
      timeHorizon: 'long_term',
      cashBalance: {
        create: {
          amount: 1000.0,
        },
      },
    },
  });

  console.log('Demo user created:', demoUser);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });



