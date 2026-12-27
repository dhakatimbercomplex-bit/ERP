import { PrismaLibSql } from '@prisma/adapter-libsql';
import { PrismaClient } from '@prisma/client';
import * as xlsx from 'xlsx';

const adapter = new PrismaLibSql({ url: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

const FILE_PATH = 'C:/Users/Mahedi/Desktop/Salary sheet.xlsx';

const sheetToDept: Record<string, string> = {
  'MO Salary': 'MO',
  'Factory Salary': 'Factory',
  'Lacquer': 'Lacquer',
  'Furniture': 'Furniture',
  'Sawmil': 'Sawmill',
  'Office': 'Office',
};

// Column index for Basic Salary in each sheet (0-based)
const basicCol: Record<string, number> = {
  'MO Salary': 1,
  'Factory Salary': 2,
  'Lacquer': 2,
  'Furniture': 2,
  'Sawmil': 2,
  'Office': 2,
};

// Column index for Name in each sheet (0-based)
const nameCol: Record<string, number> = {
  'MO Salary': 0,
  'Factory Salary': 1,
  'Lacquer': 1,
  'Furniture': 1,
  'Sawmil': 1,
  'Office': 1,
};

function isNameRow(row: any[], sheet: string): boolean {
  const name = row[nameCol[sheet]];
  if (!name || typeof name !== 'string') return false;
  const trimmed = name.trim();
  if (trimmed === '' || trimmed === 'Name' || trimmed === 'SL.' || trimmed === 'Total' || trimmed === 'Total-') return false;
  return true;
}

async function main() {
  const wb = xlsx.readFile(FILE_PATH);
  let imported = 0;
  let skipped = 0;

  for (const sheetName of wb.SheetNames) {
    const dept = sheetToDept[sheetName];
    if (!dept) {
      console.log(`Skipping unknown sheet: ${sheetName}`);
      continue;
    }

    const ws = wb.Sheets[sheetName];
    const rows = xlsx.utils.sheet_to_json(ws, { header: 1, raw: true }) as any[][];

    for (const row of rows) {
      if (!isNameRow(row, sheetName)) continue;

      const name = String(row[nameCol[sheetName]]).trim();
      const basic = Number(row[basicCol[sheetName]]) || 0;

      // Skip rows without a valid basic salary and non-numeric
      if (basic === 0 && !row[basicCol[sheetName]]) {
        skipped++;
        continue;
      }

      try {
        const existing = await prisma.employee.findFirst({
          where: { name, department: dept },
        });
        if (existing) {
          console.log(`  EXISTS (skip): ${name} (${dept})`);
          skipped++;
          continue;
        }

        const last = await prisma.employee.findFirst({ orderBy: { id: 'desc' } });
        const num = last ? parseInt(String(last.code).replace('EMP-', '')) + 1 : 1;
        const code = `EMP-${String(num).padStart(4, '0')}`;

        await prisma.employee.create({
          data: {
            code,
            name,
            department: dept,
            basicSalary: basic,
            branchId: 1,
            isActive: true,
          },
        });
        imported++;
        console.log(`  IMPORTED: ${name} | ${dept} | Basic: ${basic} | Code: ${code}`);
      } catch (err: any) {
        console.error(`  ERROR importing ${name}:`, err.message);
        skipped++;
      }
    }
  }

  console.log(`\nDONE. Imported: ${imported}, Skipped: ${skipped}`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
