import 'dotenv/config';
import prisma from '../src/db.js';

for (const name of ['2026', '2027']) {
  const season = await prisma.season.findUnique({ where: { name } });
  const count = await prisma.enrollmentSeason.count({
    where: { seasonId: season.id }
  });
  console.log(`${name}: ${count}`);
}

const statusCounts = await prisma.enrollment.groupBy({
  by: ['status'],
  _count: { _all: true }
});
console.log(JSON.stringify(statusCounts));

await prisma.$disconnect();
