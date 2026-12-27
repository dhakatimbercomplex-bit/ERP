import { PrismaLibSql } from '@prisma/adapter-libsql';
import { PrismaClient } from '@prisma/client';

const adapter = new PrismaLibSql({ url: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  const branches = await prisma.branch.findMany();
  console.log('BRANCHES:', JSON.stringify(branches, null, 2));
  const emps = await prisma.employee.findMany();
  console.log('EXISTING EMPLOYEES:', emps.length);
  await prisma.$disconnect();
}

main();
