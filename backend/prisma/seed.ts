import { PrismaClient } from '@prisma/client';
import { PrismaLibSql } from '@prisma/adapter-libsql';
import bcrypt from 'bcryptjs';

const connectionString = process.env.DATABASE_URL || 'libsql://localhost:5432/my_company_db';
const adapter = new PrismaLibSql({ url: connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  // Admin user
  const hashedPassword = await bcrypt.hash('admin123', 10);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@company.com' },
    update: {},
    create: {
      name: 'Admin User',
      email: 'admin@company.com',
      password: hashedPassword,
      role: 'ADMIN',
    },
  });
  console.log('Admin user created:', admin.email);

  // Company settings
  const settings = await prisma.companySettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      name: 'DHAKA TIMBER COMPLEX',
      address: 'Dhaka, Bangladesh',
      phone: '+880 1700-000000',
      email: 'info@company.com',
      currency: 'BDT',
      currencySymbol: '৳',
    },
  });
  console.log('Company settings created:', settings.name);

  // Default branch
  const branch = await prisma.branch.upsert({
    where: { code: 'MAIN' },
    update: {},
    create: {
      code: 'MAIN',
      name: 'Main Branch',
      address: 'Dhaka, Bangladesh',
      phone: '+880 1700-000000',
      isActive: true,
    },
  });
  console.log('Branch created:', branch.name);

  // Default bank accounts
  const existingCash = await prisma.bankAccount.findFirst({ where: { name: 'Cash in Hand' } });
  if (!existingCash) {
    await prisma.bankAccount.create({
      data: { name: 'Cash in Hand', type: 'Cash', openingBalance: 0, currentBalance: 0 },
    });
  }
  const existingBank = await prisma.bankAccount.findFirst({ where: { name: 'Main Bank Account' } });
  if (!existingBank) {
    await prisma.bankAccount.create({
      data: { name: 'Main Bank Account', type: 'Bank', bankName: 'Your Bank', openingBalance: 0, currentBalance: 0 },
    });
  }
  console.log('Bank accounts created');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());