import { PrismaClient } from '@prisma/client';
import { PrismaLibSql } from '@prisma/adapter-libsql';
import 'dotenv/config';

const adapter = new PrismaLibSql({ url: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  const tables = [
    'payslip',
    'salary',
    'advancePayment',
    'employeeLoan',
    'attendance',
    'depreciationEntry',
    'fixedAsset',
    'loanRepayment',
    'loan',
    'journalLine',
    'journalEntry',
    'creditNoteItem',
    'creditNote',
    'debitNoteItem',
    'debitNote',
    'deliveryNoteItem',
    'deliveryNoteOrder',
    'deliveryNote',
    'salesInvoiceItem',
    'salesInvoice',
    'purchaseInvoiceItem',
    'purchaseInvoice',
    'salesOrderItem',
    'salesOrder',
    'salesQuoteItem',
    'salesQuote',
    'receipt',
    'payment',
    'expense',
    'interAccountTransfer',
    'cheque',
    'productionOrderOutput',
    'productionOrderInput',
    'productionOrder',
    'inventoryTransferItem',
    'inventoryTransfer',
  ];
  for (const t of tables) {
    try {
      const r = await prisma[t].deleteMany({});
      console.log(`${t}: deleted ${r.count}`);
    } catch (e) {
      console.log(`${t}: ERROR ${e.message}`);
    }
  }
  await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });
