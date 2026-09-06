import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';

const connectionString = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/my_company_db?schema=public';
const adapter = new PrismaPg({ connectionString });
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
  await prisma.bankAccount.createMany({
    data: [
      { name: 'Cash in Hand', type: 'Cash', openingBalance: 0, currentBalance: 0 },
      { name: 'Main Bank Account', type: 'Bank', bankName: 'Your Bank', openingBalance: 0, currentBalance: 0 },
    ],
    skipDuplicates: true,
  });
  console.log('Bank accounts created');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
