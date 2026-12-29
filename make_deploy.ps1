
$part1 = @'
#!/bin/bash
set -e
echo "=== Starting Full Deployment ==="
mkdir -p /var/www/accounting-app/backend/src/controllers
mkdir -p /var/www/accounting-app/backend/src/routes
mkdir -p /var/www/accounting-app/backend/prisma/migrations/20260515000001_add_new_features
mkdir -p /var/www/accounting-app/frontend/src/pages/purchases
mkdir -p /var/www/accounting-app/frontend/src/pages/sales
echo "--- Writing backend files ---"
cat > /var/www/accounting-app/backend/src/controllers/purchaseOrderController.ts << 'ENDOFFILE'
import { Request, Response } from 'express';
import prisma from '../lib/prisma';
const getNextNumber = async () => { const last = await prisma.purchaseOrder.findFirst({ orderBy: { id: 'desc' } }); const num = last ? parseInt(last.orderNumber.replace('PO-', '')) + 1 : 1; return `PO-${String(num).padStart(5, '0')}`; };
export const getAll = async (_req: Request, res: Response): Promise<void> => { try { const orders = await prisma.purchaseOrder.findMany({ include: { supplier: { select: { name: true, phone: true } }, items: { include: { item: { select: { name: true, unit: true } } } } }, orderBy: { date: 'desc' } }); res.json(orders); } catch (error) { res.status(500).json({ message: 'Server error', error }); } };
export const getOne = async (req: Request, res: Response): Promise<void> => { try { const order = await prisma.purchaseOrder.findUnique({ where: { id: Number(req.params.id) }, include: { supplier: true, items: { include: { item: { select: { name: true, unit: true, code: true } } } } } }); if (!order) { res.status(404).json({ message: 'Not found' }); return; } res.json(order); } catch (error) { res.status(500).json({ message: 'Server error', error }); } };
export const create = async (req: Request, res: Response): Promise<void> => { try { const { date, expectedDate, supplierId, items, tax, discount, notes, status } = req.body; const orderNumber = await getNextNumber(); const subtotal = items.reduce((sum: number, i: any) => sum + Number(i.total), 0); const total = subtotal + Number(tax || 0) - Number(discount || 0); const order = await prisma.purchaseOrder.create({ data: { orderNumber, date: new Date(date), expectedDate: expectedDate ? new Date(expectedDate) : null, supplierId: Number(supplierId), status: status || 'DRAFT', subtotal, tax: Number(tax || 0), discount: Number(discount || 0), total, notes, items: { create: items.map((i: any) => ({ itemId: Number(i.itemId), description: i.description || '', quantity: Number(i.quantity), unitPrice: Number(i.unitPrice), discount: Number(i.discount || 0), total: Number(i.total) })) } }, include: { items: true } }); res.status(201).json(order); } catch (error) { res.status(500).json({ message: 'Server error', error }); } };
export const update = async (req: Request, res: Response): Promise<void> => { try { const { date, expectedDate, supplierId, items, tax, discount, notes, status } = req.body; const id = Number(req.params.id); const existing = await prisma.purchaseOrder.findUnique({ where: { id } }); if (!existing) { res.status(404).json({ message: 'Not found' }); return; } const subtotal = items.reduce((sum: number, i: any) => sum + Number(i.total), 0); const total = subtotal + Number(tax || 0) - Number(discount || 0); await prisma.purchaseOrderItem.deleteMany({ where: { orderId: id } }); const order = await prisma.purchaseOrder.update({ where: { id }, data: { date: new Date(date), expectedDate: expectedDate ? new Date(expectedDate) : null, supplierId: Number(supplierId), status: status || 'DRAFT', subtotal, tax: Number(tax || 0), discount: Number(discount || 0), total, notes, items: { create: items.map((i: any) => ({ itemId: Number(i.itemId), description: i.description || '', quantity: Number(i.quantity), unitPrice: Number(i.unitPrice), discount: Number(i.discount || 0), total: Number(i.total) })) } }, include: { items: true } }); res.json(order); } catch (error) { res.status(500).json({ message: 'Server error', error }); } };
export const remove = async (req: Request, res: Response): Promise<void> => { try { const id = Number(req.params.id); const order = await prisma.purchaseOrder.findUnique({ where: { id } }); if (!order) { res.status(404).json({ message: 'Not found' }); return; } await prisma.purchaseOrder.delete({ where: { id } }); res.json({ message: 'Deleted' }); } catch (error) { res.status(500).json({ message: 'Server error', error }); } };
ENDOFFILE
cat > /var/www/accounting-app/backend/src/controllers/creditNoteController.ts << 'ENDOFFILE'
import { Request, Response } from 'express';
import prisma from '../lib/prisma';
const getNextNumber = async () => { const last = await prisma.creditNote.findFirst({ orderBy: { id: 'desc' } }); const num = last ? parseInt(last.creditNumber.replace('CN-', '')) + 1 : 1; return `CN-${String(num).padStart(5, '0')}`; };
export const getAll = async (_req: Request, res: Response): Promise<void> => { try { const notes = await prisma.creditNote.findMany({ include: { customer: { select: { name: true, phone: true } }, invoice: { select: { invoiceNumber: true } }, items: { include: { item: { select: { name: true, unit: true } } } } }, orderBy: { date: 'desc' } }); res.json(notes); } catch (error) { res.status(500).json({ message: 'Server error', error }); } };
export const getOne = async (req: Request, res: Response): Promise<void> => { try { const note = await prisma.creditNote.findUnique({ where: { id: Number(req.params.id) }, include: { customer: true, invoice: { select: { invoiceNumber: true } }, items: { include: { item: { select: { name: true, unit: true, code: true } } } } } }); if (!note) { res.status(404).json({ message: 'Not found' }); return; } res.json(note); } catch (error) { res.status(500).json({ message: 'Server error', error }); } };
export const create = async (req: Request, res: Response): Promise<void> => { try { const { date, customerId, invoiceId, items, tax, discount, notes, status, reason } = req.body; const creditNumber = await getNextNumber(); const subtotal = items.reduce((sum: number, i: any) => sum + Number(i.total), 0); const total = subtotal + Number(tax || 0) - Number(discount || 0); const creditNote = await prisma.$transaction(async (tx) => { const cn = await tx.creditNote.create({ data: { creditNumber, date: new Date(date), customerId: Number(customerId), invoiceId: invoiceId ? Number(invoiceId) : null, status: status || 'Draft', reason: reason || '', subtotal, tax: Number(tax || 0), discount: Number(discount || 0), total, notes, items: { create: items.map((i: any) => ({ itemId: Number(i.itemId), description: i.description || '', quantity: Number(i.quantity), unitPrice: Number(i.unitPrice), discount: Number(i.discount || 0), total: Number(i.total) })) } }, include: { items: true } }); for (const item of items) { await tx.inventoryItem.update({ where: { id: Number(item.itemId) }, data: { currentStock: { increment: Number(item.quantity) } } }); } return cn; }); res.status(201).json(creditNote); } catch (error) { res.status(500).json({ message: 'Server error', error }); } };
export const update = async (req: Request, res: Response): Promise<void> => { try { const { date, customerId, invoiceId, items, tax, discount, notes, status, reason } = req.body; const id = Number(req.params.id); const oldNote = await prisma.creditNote.findUnique({ where: { id }, include: { items: true } }); if (!oldNote) { res.status(404).json({ message: 'Not found' }); return; } const subtotal = items.reduce((sum: number, i: any) => sum + Number(i.total), 0); const total = subtotal + Number(tax || 0) - Number(discount || 0); const creditNote = await prisma.$transaction(async (tx) => { for (const oldItem of oldNote.items) { await tx.inventoryItem.update({ where: { id: oldItem.itemId }, data: { currentStock: { decrement: oldItem.quantity } } }); } await tx.creditNoteItem.deleteMany({ where: { creditNoteId: id } }); const cn = await tx.creditNote.update({ where: { id }, data: { date: new Date(date), customerId: Number(customerId), invoiceId: invoiceId ? Number(invoiceId) : null, status: status || 'Draft', reason: reason || '', subtotal, tax: Number(tax || 0), discount: Number(discount || 0), total, notes, items: { create: items.map((i: any) => ({ itemId: Number(i.itemId), description: i.description || '', quantity: Number(i.quantity), unitPrice: Number(i.unitPrice), discount: Number(i.discount || 0), total: Number(i.total) })) } }, include: { items: true } }); for (const item of items) { await tx.inventoryItem.update({ where: { id: Number(item.itemId) }, data: { currentStock: { increment: Number(item.quantity) } } }); } return cn; }); res.json(creditNote); } catch (error) { res.status(500).json({ message: 'Server error', error }); } };
export const remove = async (req: Request, res: Response): Promise<void> => { try { const id = Number(req.params.id); const note = await prisma.creditNote.findUnique({ where: { id }, include: { items: true } }); if (!note) { res.status(404).json({ message: 'Not found' }); return; } await prisma.$transaction(async (tx) => { for (const item of note.items) { await tx.inventoryItem.update({ where: { id: item.itemId }, data: { currentStock: { decrement: item.quantity } } }); } await tx.creditNote.delete({ where: { id } }); }); res.json({ message: 'Deleted' }); } catch (error) { res.status(500).json({ message: 'Server error', error }); } };
ENDOFFILE
cat > /var/www/accounting-app/backend/src/controllers/debitNoteController.ts << 'ENDOFFILE'
import { Request, Response } from 'express';
import prisma from '../lib/prisma';
const getNextNumber = async () => { const last = await prisma.debitNote.findFirst({ orderBy: { id: 'desc' } }); const num = last ? parseInt(last.debitNumber.replace('DN-', '')) + 1 : 1; return `DN-${String(num).padStart(5, '0')}`; };
export const getAll = async (_req: Request, res: Response): Promise<void> => { try { const notes = await prisma.debitNote.findMany({ include: { supplier: { select: { name: true, phone: true } }, invoice: { select: { invoiceNumber: true } }, items: { include: { item: { select: { name: true, unit: true } } } } }, orderBy: { date: 'desc' } }); res.json(notes); } catch (error) { res.status(500).json({ message: 'Server error', error }); } };
export const getOne = async (req: Request, res: Response): Promise<void> => { try { const note = await prisma.debitNote.findUnique({ where: { id: Number(req.params.id) }, include: { supplier: true, invoice: { select: { invoiceNumber: true } }, items: { include: { item: { select: { name: true, unit: true, code: true } } } } } }); if (!note) { res.status(404).json({ message: 'Not found' }); return; } res.json(note); } catch (error) { res.status(500).json({ message: 'Server error', error }); } };
export const create = async (req: Request, res: Response): Promise<void> => { try { const { date, supplierId, invoiceId, items, tax, discount, notes, status, reason } = req.body; const debitNumber = await getNextNumber(); const subtotal = items.reduce((sum: number, i: any) => sum + Number(i.total), 0); const total = subtotal + Number(tax || 0) - Number(discount || 0); const debitNote = await prisma.$transaction(async (tx) => { const dn = await tx.debitNote.create({ data: { debitNumber, date: new Date(date), supplierId: Number(supplierId), invoiceId: invoiceId ? Number(invoiceId) : null, status: status || 'Draft', reason: reason || '', subtotal, tax: Number(tax || 0), discount: Number(discount || 0), total, notes, items: { create: items.map((i: any) => ({ itemId: Number(i.itemId), description: i.description || '', quantity: Number(i.quantity), unitPrice: Number(i.unitPrice), discount: Number(i.discount || 0), total: Number(i.total) })) } }, include: { items: true } }); for (const item of items) { await tx.inventoryItem.update({ where: { id: Number(item.itemId) }, data: { currentStock: { decrement: Number(item.quantity) } } }); } return dn; }); res.status(201).json(debitNote); } catch (error) { res.status(500).json({ message: 'Server error', error }); } };
export const update = async (req: Request, res: Response): Promise<void> => { try { const { date, supplierId, invoiceId, items, tax, discount, notes, status, reason } = req.body; const id = Number(req.params.id); const oldNote = await prisma.debitNote.findUnique({ where: { id }, include: { items: true } }); if (!oldNote) { res.status(404).json({ message: 'Not found' }); return; } const subtotal = items.reduce((sum: number, i: any) => sum + Number(i.total), 0); const total = subtotal + Number(tax || 0) - Number(discount || 0); const debitNote = await prisma.$transaction(async (tx) => { for (const oldItem of oldNote.items) { await tx.inventoryItem.update({ where: { id: oldItem.itemId }, data: { currentStock: { increment: oldItem.quantity } } }); } await tx.debitNoteItem.deleteMany({ where: { debitNoteId: id } }); const dn = await tx.debitNote.update({ where: { id }, data: { date: new Date(date), supplierId: Number(supplierId), invoiceId: invoiceId ? Number(invoiceId) : null, status: status || 'Draft', reason: reason || '', subtotal, tax: Number(tax || 0), discount: Number(discount || 0), total, notes, items: { create: items.map((i: any) => ({ itemId: Number(i.itemId), description: i.description || '', quantity: Number(i.quantity), unitPrice: Number(i.unitPrice), discount: Number(i.discount || 0), total: Number(i.total) })) } }, include: { items: true } }); for (const item of items) { await tx.inventoryItem.update({ where: { id: Number(item.itemId) }, data: { currentStock: { decrement: Number(item.quantity) } } }); } return dn; }); res.json(debitNote); } catch (error) { res.status(500).json({ message: 'Server error', error }); } };
export const remove = async (req: Request, res: Response): Promise<void> => { try { const id = Number(req.params.id); const note = await prisma.debitNote.findUnique({ where: { id }, include: { items: true } }); if (!note) { res.status(404).json({ message: 'Not found' }); return; } await prisma.$transaction(async (tx) => { for (const item of note.items) { await tx.inventoryItem.update({ where: { id: item.itemId }, data: { currentStock: { increment: item.quantity } } }); } await tx.debitNote.delete({ where: { id } }); }); res.json({ message: 'Deleted' }); } catch (error) { res.status(500).json({ message: 'Server error', error }); } };
ENDOFFILE
cat > /var/www/accounting-app/backend/src/routes/purchaseOrders.ts << 'ENDOFFILE'
import { Router } from 'express';
import { getAll, getOne, create, update, remove } from '../controllers/purchaseOrderController';
import { authenticate } from '../middleware/auth';
const router = Router();
router.get('/', authenticate, getAll);
router.get('/:id', authenticate, getOne);
router.post('/', authenticate, create);
router.put('/:id', authenticate, update);
router.delete('/:id', authenticate, remove);
export default router;
ENDOFFILE
cat > /var/www/accounting-app/backend/src/routes/creditNotes.ts << 'ENDOFFILE'
import { Router } from 'express';
import { getAll, getOne, create, update, remove } from '../controllers/creditNoteController';
import { authenticate } from '../middleware/auth';
const router = Router();
router.get('/', authenticate, getAll);
router.get('/:id', authenticate, getOne);
router.post('/', authenticate, create);
router.put('/:id', authenticate, update);
router.delete('/:id', authenticate, remove);
export default router;
ENDOFFILE
cat > /var/www/accounting-app/backend/src/routes/debitNotes.ts << 'ENDOFFILE'
import { Router } from 'express';
import { getAll, getOne, create, update, remove } from '../controllers/debitNoteController';
import { authenticate } from '../middleware/auth';
const router = Router();
router.get('/', authenticate, getAll);
router.get('/:id', authenticate, getOne);
router.post('/', authenticate, create);
router.put('/:id', authenticate, update);
router.delete('/:id', authenticate, remove);
export default router;
ENDOFFILE
cat > /var/www/accounting-app/backend/src/index.ts << 'ENDOFFILE'
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/auth';
import dashboardRoutes from './routes/dashboard';
import settingsRoutes from './routes/settings';
import bankAccountRoutes from './routes/bankAccounts';
import receiptRoutes from './routes/receipts';
import paymentRoutes from './routes/payments';
import transferRoutes from './routes/transfers';
import customerRoutes from './routes/customers';
import supplierRoutes from './routes/suppliers';
import inventoryRoutes from './routes/inventory';
import salesInvoiceRoutes from './routes/salesInvoices';
import purchaseInvoiceRoutes from './routes/purchaseInvoices';
import employeeRoutes from './routes/employees';
import payslipRoutes from './routes/payslips';
import salesQuoteRoutes from './routes/salesQuotes';
import salesOrderRoutes from './routes/salesOrders';
import deliveryNoteRoutes from './routes/deliveryNotes';
import inventoryTransferRoutes from './routes/inventoryTransfers';
import productionOrderRoutes from './routes/productionOrders';
import fixedAssetRoutes from './routes/fixedAssets';
import depreciationRoutes from './routes/depreciation';
import accountRoutes from './routes/accounts';
import journalEntryRoutes from './routes/journalEntries';
import reportRoutes from './routes/reports';
import purchaseOrderRoutes from './routes/purchaseOrders';
import creditNoteRoutes from './routes/creditNotes';
import debitNoteRoutes from './routes/debitNotes';
dotenv.config();
const app = express();
const PORT = process.env.PORT || 5000;
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/bank-accounts', bankAccountRoutes);
app.use('/api/receipts', receiptRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/transfers', transferRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/suppliers', supplierRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/sales-invoices', salesInvoiceRoutes);
app.use('/api/purchase-invoices', purchaseInvoiceRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/payslips', payslipRoutes);
app.use('/api/sales-quotes', salesQuoteRoutes);
app.use('/api/sales-orders', salesOrderRoutes);
app.use('/api/delivery-notes', deliveryNoteRoutes);
app.use('/api/inventory-transfers', inventoryTransferRoutes);
app.use('/api/production-orders', productionOrderRoutes);
app.use('/api/fixed-assets', fixedAssetRoutes);
app.use('/api/depreciation', depreciationRoutes);
app.use('/api/accounts', accountRoutes);
app.use('/api/journal-entries', journalEntryRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/purchase-orders', purchaseOrderRoutes);
app.use('/api/credit-notes', creditNoteRoutes);
app.use('/api/debit-notes', debitNoteRoutes);
app.get('/api/health', (_req, res) => { res.json({ status: 'OK', message: 'Accounting API is running' }); });
app.listen(PORT, () => { console.log(`Server running on http://localhost:${PORT}`); });
ENDOFFILE
cat > /var/www/accounting-app/backend/prisma/migrations/20260515000001_add_new_features/migration.sql << 'ENDOFFILE'
CREATE TABLE IF NOT EXISTS "PurchaseOrder" ("id" SERIAL NOT NULL,"orderNumber" TEXT NOT NULL,"date" TIMESTAMP(3) NOT NULL,"expectedDate" TIMESTAMP(3),"supplierId" INTEGER NOT NULL,"status" "OrderStatus" NOT NULL DEFAULT 'DRAFT',"subtotal" DOUBLE PRECISION NOT NULL DEFAULT 0,"tax" DOUBLE PRECISION NOT NULL DEFAULT 0,"discount" DOUBLE PRECISION NOT NULL DEFAULT 0,"total" DOUBLE PRECISION NOT NULL DEFAULT 0,"notes" TEXT,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,CONSTRAINT "PurchaseOrder_pkey" PRIMARY KEY ("id"));
CREATE TABLE IF NOT EXISTS "PurchaseOrderItem" ("id" SERIAL NOT NULL,"orderId" INTEGER NOT NULL,"itemId" INTEGER NOT NULL,"description" TEXT,"quantity" DOUBLE PRECISION NOT NULL,"unitPrice" DOUBLE PRECISION NOT NULL,"discount" DOUBLE PRECISION NOT NULL DEFAULT 0,"total" DOUBLE PRECISION NOT NULL,CONSTRAINT "PurchaseOrderItem_pkey" PRIMARY KEY ("id"));
CREATE TABLE IF NOT EXISTS "CreditNote" ("id" SERIAL NOT NULL,"creditNumber" TEXT NOT NULL,"date" TIMESTAMP(3) NOT NULL,"customerId" INTEGER NOT NULL,"invoiceId" INTEGER,"status" TEXT NOT NULL DEFAULT 'Draft',"reason" TEXT,"subtotal" DOUBLE PRECISION NOT NULL DEFAULT 0,"tax" DOUBLE PRECISION NOT NULL DEFAULT 0,"discount" DOUBLE PRECISION NOT NULL DEFAULT 0,"total" DOUBLE PRECISION NOT NULL DEFAULT 0,"notes" TEXT,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,CONSTRAINT "CreditNote_pkey" PRIMARY KEY ("id"));
CREATE TABLE IF NOT EXISTS "CreditNoteItem" ("id" SERIAL NOT NULL,"creditNoteId" INTEGER NOT NULL,"itemId" INTEGER NOT NULL,"description" TEXT,"quantity" DOUBLE PRECISION NOT NULL,"unitPrice" DOUBLE PRECISION NOT NULL,"discount" DOUBLE PRECISION NOT NULL DEFAULT 0,"total" DOUBLE PRECISION NOT NULL,CONSTRAINT "CreditNoteItem_pkey" PRIMARY KEY ("id"));
CREATE TABLE IF NOT EXISTS "DebitNote" ("id" SERIAL NOT NULL,"debitNumber" TEXT NOT NULL,"date" TIMESTAMP(3) NOT NULL,"supplierId" INTEGER NOT NULL,"invoiceId" INTEGER,"status" TEXT NOT NULL DEFAULT 'Draft',"reason" TEXT,"subtotal" DOUBLE PRECISION NOT NULL DEFAULT 0,"tax" DOUBLE PRECISION NOT NULL DEFAULT 0,"discount" DOUBLE PRECISION NOT NULL DEFAULT 0,"total" DOUBLE PRECISION NOT NULL DEFAULT 0,"notes" TEXT,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,CONSTRAINT "DebitNote_pkey" PRIMARY KEY ("id"));
CREATE TABLE IF NOT EXISTS "DebitNoteItem" ("id" SERIAL NOT NULL,"debitNoteId" INTEGER NOT NULL,"itemId" INTEGER NOT NULL,"description" TEXT,"quantity" DOUBLE PRECISION NOT NULL,"unitPrice" DOUBLE PRECISION NOT NULL,"discount" DOUBLE PRECISION NOT NULL DEFAULT 0,"total" DOUBLE PRECISION NOT NULL,CONSTRAINT "DebitNoteItem_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseOrder_orderNumber_key" ON "PurchaseOrder"("orderNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "CreditNote_creditNumber_key" ON "CreditNote"("creditNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "DebitNote_debitNumber_key" ON "DebitNote"("debitNumber");
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PurchaseOrder_supplierId_fkey') THEN ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'PurchaseOrderItem_orderId_fkey') THEN ALTER TABLE "PurchaseOrderItem" ADD CONSTRAINT "PurchaseOrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CreditNote_customerId_fkey') THEN ALTER TABLE "CreditNote" ADD CONSTRAINT "CreditNote_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DebitNote_supplierId_fkey') THEN ALTER TABLE "DebitNote" ADD CONSTRAINT "DebitNote_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE; END IF; END $$;
ENDOFFILE
cd /var/www/accounting-app/backend
npx prisma migrate deploy
npx prisma generate
npm run build
pm2 restart accounting-backend || pm2 start dist/index.js --name accounting-backend
echo "--- Backend done ---"
'@

$part2 = @'
echo "--- Writing App.tsx ---"
cat > /var/www/accounting-app/frontend/src/App.tsx << 'ENDOFFILE'
import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Layout from './components/layout/Layout';
import Login from './pages/auth/Login';
import Dashboard from './pages/dashboard/Dashboard';
import Settings from './pages/settings/Settings';
import BankAccounts from './pages/banking/BankAccounts';
import Receipts from './pages/banking/Receipts';
import Payments from './pages/banking/Payments';
import Transfers from './pages/banking/Transfers';
import Customers from './pages/customers/Customers';
import Suppliers from './pages/suppliers/Suppliers';
import InventoryItems from './pages/inventory/InventoryItems';
import InventoryTransfers from './pages/inventory/InventoryTransfers';
import SalesQuotes from './pages/sales/SalesQuotes';
import SalesOrders from './pages/sales/SalesOrders';
import DeliveryNotes from './pages/sales/DeliveryNotes';
import SalesInvoices from './pages/sales/SalesInvoices';
import PurchaseInvoices from './pages/purchases/PurchaseInvoices';
import PurchaseOrders from './pages/purchases/PurchaseOrders';
import CreditNotes from './pages/sales/CreditNotes';
import DebitNotes from './pages/purchases/DebitNotes';
import ProductionOrders from './pages/production/ProductionOrders';
import FixedAssets from './pages/assets/FixedAssets';
import DepreciationEntries from './pages/assets/DepreciationEntries';
import JournalEntries from './pages/accounting/JournalEntries';
import Reports from './pages/reports/Reports';
import Employees from './pages/employees/Employees';
import Payslips from './pages/employees/Payslips';
const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return (<div className="flex items-center justify-center min-h-screen"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600"></div></div>);
  return user ? <>{children}</> : <Navigate to="/login" replace />;
};
function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
        <Route index element={<Dashboard />} />
        <Route path="settings" element={<Settings />} />
        <Route path="bank-accounts" element={<BankAccounts />} />
        <Route path="receipts" element={<Receipts />} />
        <Route path="payments" element={<Payments />} />
        <Route path="transfers" element={<Transfers />} />
        <Route path="customers" element={<Customers />} />
        <Route path="sales-quotes" element={<SalesQuotes />} />
        <Route path="sales-orders" element={<SalesOrders />} />
        <Route path="sales-invoices" element={<SalesInvoices />} />
        <Route path="delivery-notes" element={<DeliveryNotes />} />
        <Route path="suppliers" element={<Suppliers />} />
        <Route path="purchase-invoices" element={<PurchaseInvoices />} />
        <Route path="purchase-orders" element={<PurchaseOrders />} />
        <Route path="credit-notes" element={<CreditNotes />} />
        <Route path="debit-notes" element={<DebitNotes />} />
        <Route path="inventory" element={<InventoryItems />} />
        <Route path="inventory-transfers" element={<InventoryTransfers />} />
        <Route path="production-orders" element={<ProductionOrders />} />
        <Route path="employees" element={<Employees />} />
        <Route path="payslips" element={<Payslips />} />
        <Route path="fixed-assets" element={<FixedAssets />} />
        <Route path="depreciation" element={<DepreciationEntries />} />
        <Route path="journal-entries" element={<JournalEntries />} />
        <Route path="reports" element={<Reports />} />
      </Route>
    </Routes>
  );
}
function App() {
  return (<BrowserRouter><AuthProvider><AppRoutes /></AuthProvider></BrowserRouter>);
}
export default App;
ENDOFFILE
'@

$part3 = @'
echo "--- Writing PurchaseOrders.tsx ---"
cat > /var/www/accounting-app/frontend/src/pages/purchases/PurchaseOrders.tsx << 'ENDOFFILE'
import React, { useEffect, useState, useCallback } from 'react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
interface OrderItem { itemId: string; description: string; quantity: string; unitPrice: string; discount: string; total: number; }
interface InventoryItem { id: number; name: string; code: string; costPrice: number; unit: string; }
interface Supplier { id: number; name: string; }
const STATUS_COLORS: Record<string, string> = { DRAFT: 'bg-gray-100 text-gray-600', CONFIRMED: 'bg-blue-100 text-blue-700', DELIVERED: 'bg-green-100 text-green-700', CANCELLED: 'bg-red-100 text-red-500' };
const today = new Date().toISOString().split('T')[0];
const emptyItem = (): OrderItem => ({ itemId: '', description: '', quantity: '1', unitPrice: '0', discount: '0', total: 0 });
const emptyForm = () => ({ date: today, expectedDate: '', supplierId: '', tax: '0', discount: '0', notes: '', status: 'DRAFT' });
const PurchaseOrders: React.FC = () => {
  const [orders, setOrders] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [viewModal, setViewModal] = useState(false);
  const [viewing, setViewing] = useState<any>(null);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>(emptyForm());
  const [lineItems, setLineItems] = useState<OrderItem[]>([emptyItem()]);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const load = useCallback(() => {
    Promise.all([api.get('/purchase-orders'), api.get('/suppliers'), api.get('/inventory')]).then(([ord, sup, items]) => { setOrders(ord.data); setSuppliers(sup.data); setInventoryItems(items.data); }).finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);
  const calcItemTotal = (item: OrderItem) => { const qty = Number(item.quantity)||0; const price = Number(item.unitPrice)||0; const disc = Number(item.discount)||0; return (qty*price)-disc; };
  const updateLineItem = (index: number, field: keyof OrderItem, value: string) => { setLineItems(prev => { const updated = [...prev]; updated[index] = { ...updated[index], [field]: value }; if (field === 'itemId') { const found = inventoryItems.find(i => i.id === Number(value)); if (found) updated[index].unitPrice = String(found.costPrice); } updated[index].total = calcItemTotal({ ...updated[index], [field]: value }); return updated; }); };
  const subtotal = lineItems.reduce((s, i) => s + (i.total||0), 0);
  const grandTotal = subtotal + (Number(form.tax)||0) - (Number(form.discount)||0);
  const fmt = (n: number) => String.fromCharCode(2547) + Number(n).toLocaleString('en-BD', { minimumFractionDigits: 2 });
  const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-BD');
  const openCreate = () => { setEditing(null); setForm(emptyForm()); setLineItems([emptyItem()]); setModal(true); };
  const openEdit = (ord: any) => { setEditing(ord); setForm({ date: ord.date.split('T')[0], expectedDate: ord.expectedDate ? ord.expectedDate.split('T')[0] : '', supplierId: String(ord.supplierId), tax: String(ord.tax), discount: String(ord.discount), notes: ord.notes||'', status: ord.status }); setLineItems(ord.items.map((i: any) => ({ itemId: String(i.itemId), description: i.description||'', quantity: String(i.quantity), unitPrice: String(i.unitPrice), discount: String(i.discount), total: i.total }))); setModal(true); };
  const handleSubmit = async (e: React.FormEvent) => { e.preventDefault(); if (lineItems.some(i => !i.itemId)) { alert('Please select item for all rows'); return; } setSaving(true); try { const payload = { ...form, items: lineItems.map(i => ({ ...i, total: calcItemTotal(i) })) }; if (editing) await api.put('/purchase-orders/'+editing.id, payload); else await api.post('/purchase-orders', payload); setModal(false); load(); } catch (err: any) { alert(err.response?.data?.message||'Error'); } finally { setSaving(false); } };
  const filtered = orders.filter(o => o.orderNumber.includes(search) || o.supplier?.name?.toLowerCase().includes(search.toLowerCase()));
  if (loading) return <div className="flex justify-center items-center h-64"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600"></div></div>;
  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Purchase Orders</h1>
        <button onClick={openCreate} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 text-sm font-medium"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>New Order</button>
      </div>
      <div className="mb-4"><input placeholder="Search..." value={search} onChange={e => setSearch(e.target.value)} className="w-full max-w-sm px-4 py-2 border border-gray-300 rounded-lg text-sm" /></div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[{label:'Total Orders',value:orders.reduce((s,o)=>s+o.total,0),color:'text-blue-600'},{label:'Draft',value:orders.filter(o=>o.status==='DRAFT').length,color:'text-gray-600',isCount:true},{label:'Confirmed',value:orders.filter(o=>o.status==='CONFIRMED').length,color:'text-blue-600',isCount:true},{label:'Delivered',value:orders.filter(o=>o.status==='DELIVERED').length,color:'text-green-600',isCount:true}].map(c=>(
          <div key={c.label} className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm"><p className="text-xs text-gray-500">{c.label}</p><p className={'text-xl font-bold '+c.color}>{c.isCount?c.value:fmt(c.value as number)}</p></div>
        ))}
      </div>
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b"><tr>{['Order #','Date','Expected','Supplier','Items','Total','Status','Actions'].map(h=><th key={h} className="text-left px-4 py-3 font-semibold text-gray-600 whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-gray-50">{filtered.length===0?<tr><td colSpan={8} className="text-center py-12 text-gray-400">No purchase orders found.</td></tr>:filtered.map(ord=>(
            <tr key={ord.id} className="hover:bg-gray-50">
              <td className="px-4 py-3 font-medium text-blue-600">{ord.orderNumber}</td>
              <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{fmtDate(ord.date)}</td>
              <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{ord.expectedDate?fmtDate(ord.expectedDate):'-'}</td>
              <td className="px-4 py-3 font-medium">{ord.supplier?.name}</td>
              <td className="px-4 py-3 text-gray-500">{ord.items?.length||0} items</td>
              <td className="px-4 py-3 font-semibold">{fmt(ord.total)}</td>
              <td className="px-4 py-3"><span className={'inline-flex px-2 py-0.5 rounded-full text-xs font-semibold '+(STATUS_COLORS[ord.status]||'bg-gray-100 text-gray-600')}>{ord.status}</span></td>
              <td className="px-4 py-3"><div className="flex gap-1">
                <button onClick={()=>{setViewing(ord);setViewModal(true);}} className="p-1.5 rounded hover:bg-blue-50 text-gray-400 hover:text-blue-600"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg></button>
                <button onClick={()=>openEdit(ord)} className="p-1.5 rounded hover:bg-blue-50 text-gray-400 hover:text-blue-600"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg></button>
                <button onClick={()=>setDeleteId(ord.id)} className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></button>
              </div></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <Modal isOpen={modal} onClose={()=>setModal(false)} title={editing?'Edit Order - '+editing.orderNumber:'New Purchase Order'} size="xl">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Date *</label><input type="date" value={form.date} onChange={e=>setForm({...form,date:e.target.value})} required className="w-full px-3 py-2 border rounded-lg text-sm"/></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Expected Date</label><input type="date" value={form.expectedDate} onChange={e=>setForm({...form,expectedDate:e.target.value})} className="w-full px-3 py-2 border rounded-lg text-sm"/></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Supplier *</label><select value={form.supplierId} onChange={e=>setForm({...form,supplierId:e.target.value})} required className="w-full px-3 py-2 border rounded-lg text-sm"><option value="">Select...</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Status</label><select value={form.status} onChange={e=>setForm({...form,status:e.target.value})} className="w-full px-3 py-2 border rounded-lg text-sm">{['DRAFT','CONFIRMED','DELIVERED','CANCELLED'].map(s=><option key={s}>{s}</option>)}</select></div>
          </div>
          <div><div className="flex justify-between mb-2"><span className="text-sm font-semibold">Items</span><button type="button" onClick={()=>setLineItems(p=>[...p,emptyItem()])} className="text-xs text-blue-600">+ Add Row</button></div>
            <table className="w-full text-xs border rounded"><thead className="bg-gray-50"><tr>{['Item','Desc','Qty','Price','Disc','Total',''].map(h=><th key={h} className="text-left px-2 py-2">{h}</th>)}</tr></thead>
              <tbody>{lineItems.map((item,idx)=><tr key={idx}>
                <td className="px-1 py-1"><select value={item.itemId} onChange={e=>updateLineItem(idx,'itemId',e.target.value)} className="w-36 px-1 py-1 border rounded text-xs"><option value="">Select...</option>{inventoryItems.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</select></td>
                <td className="px-1 py-1"><input value={item.description} onChange={e=>updateLineItem(idx,'description',e.target.value)} className="w-24 px-1 py-1 border rounded text-xs"/></td>
                <td className="px-1 py-1"><input type="number" min="0" step="0.01" value={item.quantity} onChange={e=>updateLineItem(idx,'quantity',e.target.value)} className="w-14 px-1 py-1 border rounded text-xs text-right"/></td>
                <td className="px-1 py-1"><input type="number" min="0" step="0.01" value={item.unitPrice} onChange={e=>updateLineItem(idx,'unitPrice',e.target.value)} className="w-20 px-1 py-1 border rounded text-xs text-right"/></td>
                <td className="px-1 py-1"><input type="number" min="0" step="0.01" value={item.discount} onChange={e=>updateLineItem(idx,'discount',e.target.value)} className="w-16 px-1 py-1 border rounded text-xs text-right"/></td>
                <td className="px-1 py-1 text-right font-semibold">{fmt(calcItemTotal(item))}</td>
                <td className="px-1 py-1">{lineItems.length>1&&<button type="button" onClick={()=>setLineItems(p=>p.filter((_,i)=>i!==idx))} className="text-red-400">x</button>}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="flex justify-end gap-4 text-sm">
            <span>Subtotal: {fmt(subtotal)}</span>
            <span>Tax: <input type="number" value={form.tax} onChange={e=>setForm({...form,tax:e.target.value})} className="w-20 border rounded px-1 text-right"/></span>
            <span>Discount: <input type="number" value={form.discount} onChange={e=>setForm({...form,discount:e.target.value})} className="w-20 border rounded px-1 text-right"/></span>
            <span className="font-bold">Total: {fmt(grandTotal)}</span>
          </div>
          <div><textarea value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} placeholder="Notes" rows={2} className="w-full px-3 py-2 border rounded-lg text-sm"/></div>
          <div className="flex gap-3 justify-end border-t pt-3">
            <button type="button" onClick={()=>setModal(false)} className="px-4 py-2 text-sm border rounded-lg">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm bg-blue-600 text-white rounded-lg disabled:opacity-50">{saving?'Saving...':editing?'Update':'Create'}</button>
          </div>
        </form>
      </Modal>
      <Modal isOpen={viewModal} onClose={()=>setViewModal(false)} title={'PO - '+(viewing?.orderNumber||'')} size="lg">
        {viewing&&<div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3"><div>Supplier: <b>{viewing.supplier?.name}</b></div><div>Date: {fmtDate(viewing.date)}</div><div>Expected: {viewing.expectedDate?fmtDate(viewing.expectedDate):'-'}</div><div>Status: <span className={'px-2 py-0.5 rounded-full text-xs font-semibold '+(STATUS_COLORS[viewing.status]||'')}>{viewing.status}</span></div></div>
          <table className="w-full border rounded"><thead className="bg-gray-50"><tr>{['Item','Qty','Price','Disc','Total'].map(h=><th key={h} className="text-left px-3 py-2">{h}</th>)}</tr></thead><tbody>{viewing.items?.map((item:any,i:number)=><tr key={i} className="border-t"><td className="px-3 py-2">{item.item?.name}</td><td className="px-3 py-2">{item.quantity}</td><td className="px-3 py-2">{fmt(item.unitPrice)}</td><td className="px-3 py-2">{fmt(item.discount)}</td><td className="px-3 py-2 font-semibold">{fmt(item.total)}</td></tr>)}</tbody></table>
          <div className="text-right space-y-1"><div>Subtotal: {fmt(viewing.subtotal)}</div><div>Tax: {fmt(viewing.tax)}</div><div>Discount: -{fmt(viewing.discount)}</div><div className="font-bold text-base">Total: <span className="text-blue-600">{fmt(viewing.total)}</span></div></div>
        </div>}
      </Modal>
      <ConfirmDialog isOpen={deleteId!==null} onClose={()=>setDeleteId(null)} onConfirm={()=>deleteId&&api.delete('/purchase-orders/'+deleteId).then(()=>{setDeleteId(null);load();})} title="Delete Purchase Order" message="Are you sure?" />
    </div>
  );
};
export default PurchaseOrders;
ENDOFFILE
'@

$part4 = @'
echo "--- Writing CreditNotes.tsx ---"
cat > /var/www/accounting-app/frontend/src/pages/sales/CreditNotes.tsx << 'ENDOFFILE'
import React, { useEffect, useState, useCallback } from 'react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
interface NoteItem { itemId: string; description: string; quantity: string; unitPrice: string; discount: string; total: number; }
interface InventoryItem { id: number; name: string; salePrice: number; unit: string; }
interface Customer { id: number; name: string; }
interface SalesInvoice { id: number; invoiceNumber: string; }
const STATUS_COLORS: Record<string,string> = { Draft:'bg-gray-100 text-gray-600', Approved:'bg-green-100 text-green-700', Cancelled:'bg-red-100 text-red-500' };
const today = new Date().toISOString().split('T')[0];
const emptyItem = (): NoteItem => ({ itemId:'', description:'', quantity:'1', unitPrice:'0', discount:'0', total:0 });
const emptyForm = () => ({ date:today, customerId:'', invoiceId:'', reason:'', tax:'0', discount:'0', notes:'', status:'Draft' });
const CreditNotes: React.FC = () => {
  const [notes, setNotes] = useState<any[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [salesInvoices, setSalesInvoices] = useState<SalesInvoice[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [viewModal, setViewModal] = useState(false);
  const [viewing, setViewing] = useState<any>(null);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>(emptyForm());
  const [lineItems, setLineItems] = useState<NoteItem[]>([emptyItem()]);
  const [deleteId, setDeleteId] = useState<number|null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const load = useCallback(() => {
    Promise.all([api.get('/credit-notes'),api.get('/customers'),api.get('/sales-invoices'),api.get('/inventory')]).then(([cn,cust,inv,items])=>{setNotes(cn.data);setCustomers(cust.data);setSalesInvoices(inv.data);setInventoryItems(items.data);}).finally(()=>setLoading(false));
  }, []);
  useEffect(()=>{load();},[load]);
  const calcItemTotal = (item: NoteItem) => { const qty=Number(item.quantity)||0; const price=Number(item.unitPrice)||0; const disc=Number(item.discount)||0; return (qty*price)-disc; };
  const updateLineItem = (index: number, field: keyof NoteItem, value: string) => { setLineItems(prev=>{const updated=[...prev];updated[index]={...updated[index],[field]:value};if(field==='itemId'){const found=inventoryItems.find(i=>i.id===Number(value));if(found)updated[index].unitPrice=String(found.salePrice);}updated[index].total=calcItemTotal({...updated[index],[field]:value});return updated;}); };
  const subtotal = lineItems.reduce((s,i)=>s+(i.total||0),0);
  const grandTotal = subtotal+(Number(form.tax)||0)-(Number(form.discount)||0);
  const fmt = (n: number) => String.fromCharCode(2547)+Number(n).toLocaleString('en-BD',{minimumFractionDigits:2});
  const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-BD');
  const openCreate = () => { setEditing(null);setForm(emptyForm());setLineItems([emptyItem()]);setModal(true); };
  const openEdit = (note: any) => { setEditing(note);setForm({date:note.date.split('T')[0],customerId:String(note.customerId),invoiceId:note.invoiceId?String(note.invoiceId):'',reason:note.reason||'',tax:String(note.tax),discount:String(note.discount),notes:note.notes||'',status:note.status});setLineItems(note.items.map((i:any)=>({itemId:String(i.itemId),description:i.description||'',quantity:String(i.quantity),unitPrice:String(i.unitPrice),discount:String(i.discount),total:i.total})));setModal(true); };
  const handleSubmit = async (e: React.FormEvent) => { e.preventDefault();if(lineItems.some(i=>!i.itemId)){alert('Please select item for all rows');return;}setSaving(true);try{const payload={...form,invoiceId:form.invoiceId||null,items:lineItems.map(i=>({...i,total:calcItemTotal(i)}))};if(editing)await api.put('/credit-notes/'+editing.id,payload);else await api.post('/credit-notes',payload);setModal(false);load();}catch(err:any){alert(err.response?.data?.message||'Error');}finally{setSaving(false);} };
  const filtered = notes.filter(n=>n.creditNumber.includes(search)||n.customer?.name?.toLowerCase().includes(search.toLowerCase()));
  if(loading)return <div className="flex justify-center items-center h-64"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600"></div></div>;
  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Credit Notes</h1>
        <button onClick={openCreate} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 text-sm font-medium"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/></svg>New Credit Note</button>
      </div>
      <div className="mb-4"><input placeholder="Search..." value={search} onChange={e=>setSearch(e.target.value)} className="w-full max-w-sm px-4 py-2 border rounded-lg text-sm"/></div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[{label:'Total Credit',value:notes.reduce((s,n)=>s+n.total,0),color:'text-green-600'},{label:'Draft',value:notes.filter(n=>n.status==='Draft').length,color:'text-gray-600',isCount:true},{label:'Approved',value:notes.filter(n=>n.status==='Approved').length,color:'text-green-600',isCount:true},{label:'Total Notes',value:notes.length,color:'text-blue-600',isCount:true}].map(c=>(
          <div key={c.label} className="bg-white rounded-xl p-4 border shadow-sm"><p className="text-xs text-gray-500">{c.label}</p><p className={'text-xl font-bold '+c.color}>{c.isCount?c.value:fmt(c.value as number)}</p></div>
        ))}
      </div>
      <div className="bg-white rounded-xl border shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b"><tr>{['Credit #','Date','Customer','Invoice Ref','Reason','Items','Total','Status','Actions'].map(h=><th key={h} className="text-left px-4 py-3 font-semibold text-gray-600 whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-gray-50">{filtered.length===0?<tr><td colSpan={9} className="text-center py-12 text-gray-400">No credit notes found.</td></tr>:filtered.map(note=>(
            <tr key={note.id} className="hover:bg-gray-50">
              <td className="px-4 py-3 font-medium text-green-600">{note.creditNumber}</td>
              <td className="px-4 py-3 whitespace-nowrap">{fmtDate(note.date)}</td>
              <td className="px-4 py-3 font-medium">{note.customer?.name}</td>
              <td className="px-4 py-3 text-gray-500">{note.invoice?.invoiceNumber||'-'}</td>
              <td className="px-4 py-3 text-gray-500 max-w-xs truncate">{note.reason||'-'}</td>
              <td className="px-4 py-3 text-gray-500">{note.items?.length||0} items</td>
              <td className="px-4 py-3 font-semibold">{fmt(note.total)}</td>
              <td className="px-4 py-3"><span className={'inline-flex px-2 py-0.5 rounded-full text-xs font-semibold '+(STATUS_COLORS[note.status]||'bg-gray-100 text-gray-600')}>{note.status}</span></td>
              <td className="px-4 py-3"><div className="flex gap-1">
                <button onClick={()=>{setViewing(note);setViewModal(true);}} className="p-1.5 rounded hover:bg-blue-50 text-gray-400 hover:text-blue-600"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg></button>
                <button onClick={()=>openEdit(note)} className="p-1.5 rounded hover:bg-blue-50 text-gray-400 hover:text-blue-600"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg></button>
                <button onClick={()=>setDeleteId(note.id)} className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></button>
              </div></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <Modal isOpen={modal} onClose={()=>setModal(false)} title={editing?'Edit CN - '+editing.creditNumber:'New Credit Note'} size="xl">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Date *</label><input type="date" value={form.date} onChange={e=>setForm({...form,date:e.target.value})} required className="w-full px-3 py-2 border rounded-lg text-sm"/></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Customer *</label><select value={form.customerId} onChange={e=>setForm({...form,customerId:e.target.value})} required className="w-full px-3 py-2 border rounded-lg text-sm"><option value="">Select...</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Invoice Ref</label><select value={form.invoiceId} onChange={e=>setForm({...form,invoiceId:e.target.value})} className="w-full px-3 py-2 border rounded-lg text-sm"><option value="">None</option>{salesInvoices.map(i=><option key={i.id} value={i.id}>{i.invoiceNumber}</option>)}</select></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Status</label><select value={form.status} onChange={e=>setForm({...form,status:e.target.value})} className="w-full px-3 py-2 border rounded-lg text-sm">{['Draft','Approved','Cancelled'].map(s=><option key={s}>{s}</option>)}</select></div>
            <div className="col-span-2 lg:col-span-4"><label className="block text-sm font-medium text-gray-700 mb-1">Reason</label><input value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})} placeholder="e.g. Defective goods..." className="w-full px-3 py-2 border rounded-lg text-sm"/></div>
          </div>
          <div><div className="flex justify-between mb-2"><span className="text-sm font-semibold">Returned Items</span><button type="button" onClick={()=>setLineItems(p=>[...p,emptyItem()])} className="text-xs text-blue-600">+ Add Row</button></div>
            <table className="w-full text-xs border rounded"><thead className="bg-gray-50"><tr>{['Item','Desc','Qty','Price','Disc','Total',''].map(h=><th key={h} className="text-left px-2 py-2">{h}</th>)}</tr></thead>
              <tbody>{lineItems.map((item,idx)=><tr key={idx}>
                <td className="px-1 py-1"><select value={item.itemId} onChange={e=>updateLineItem(idx,'itemId',e.target.value)} className="w-36 px-1 py-1 border rounded text-xs"><option value="">Select...</option>{inventoryItems.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</select></td>
                <td className="px-1 py-1"><input value={item.description} onChange={e=>updateLineItem(idx,'description',e.target.value)} className="w-24 px-1 py-1 border rounded text-xs"/></td>
                <td className="px-1 py-1"><input type="number" min="0" step="0.01" value={item.quantity} onChange={e=>updateLineItem(idx,'quantity',e.target.value)} className="w-14 px-1 py-1 border rounded text-xs text-right"/></td>
                <td className="px-1 py-1"><input type="number" min="0" step="0.01" value={item.unitPrice} onChange={e=>updateLineItem(idx,'unitPrice',e.target.value)} className="w-20 px-1 py-1 border rounded text-xs text-right"/></td>
                <td className="px-1 py-1"><input type="number" min="0" step="0.01" value={item.discount} onChange={e=>updateLineItem(idx,'discount',e.target.value)} className="w-16 px-1 py-1 border rounded text-xs text-right"/></td>
                <td className="px-1 py-1 text-right font-semibold">{fmt(calcItemTotal(item))}</td>
                <td className="px-1 py-1">{lineItems.length>1&&<button type="button" onClick={()=>setLineItems(p=>p.filter((_,i)=>i!==idx))} className="text-red-400">x</button>}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="flex justify-end gap-4 text-sm">
            <span>Subtotal: {fmt(subtotal)}</span>
            <span>Tax: <input type="number" value={form.tax} onChange={e=>setForm({...form,tax:e.target.value})} className="w-20 border rounded px-1 text-right"/></span>
            <span>Discount: <input type="number" value={form.discount} onChange={e=>setForm({...form,discount:e.target.value})} className="w-20 border rounded px-1 text-right"/></span>
            <span className="font-bold text-green-600">Total: {fmt(grandTotal)}</span>
          </div>
          <div><textarea value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} placeholder="Notes" rows={2} className="w-full px-3 py-2 border rounded-lg text-sm"/></div>
          <div className="flex gap-3 justify-end border-t pt-3">
            <button type="button" onClick={()=>setModal(false)} className="px-4 py-2 text-sm border rounded-lg">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm bg-blue-600 text-white rounded-lg disabled:opacity-50">{saving?'Saving...':editing?'Update':'Create'}</button>
          </div>
        </form>
      </Modal>
      <Modal isOpen={viewModal} onClose={()=>setViewModal(false)} title={'CN - '+(viewing?.creditNumber||'')} size="lg">
        {viewing&&<div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3"><div>Customer: <b>{viewing.customer?.name}</b></div><div>Date: {fmtDate(viewing.date)}</div><div>Invoice: {viewing.invoice?.invoiceNumber||'-'}</div><div>Status: <span className={'px-2 py-0.5 rounded-full text-xs font-semibold '+(STATUS_COLORS[viewing.status]||'')}>{viewing.status}</span></div>{viewing.reason&&<div className="col-span-2">Reason: {viewing.reason}</div>}</div>
          <table className="w-full border rounded"><thead className="bg-gray-50"><tr>{['Item','Qty','Price','Disc','Total'].map(h=><th key={h} className="text-left px-3 py-2">{h}</th>)}</tr></thead><tbody>{viewing.items?.map((item:any,i:number)=><tr key={i} className="border-t"><td className="px-3 py-2">{item.item?.name}</td><td className="px-3 py-2">{item.quantity}</td><td className="px-3 py-2">{fmt(item.unitPrice)}</td><td className="px-3 py-2">{fmt(item.discount)}</td><td className="px-3 py-2 font-semibold">{fmt(item.total)}</td></tr>)}</tbody></table>
          <div className="text-right space-y-1"><div>Subtotal: {fmt(viewing.subtotal)}</div><div>Tax: {fmt(viewing.tax)}</div><div>Discount: -{fmt(viewing.discount)}</div><div className="font-bold text-base">Total: <span className="text-green-600">{fmt(viewing.total)}</span></div></div>
        </div>}
      </Modal>
      <ConfirmDialog isOpen={deleteId!==null} onClose={()=>setDeleteId(null)} onConfirm={()=>deleteId&&api.delete('/credit-notes/'+deleteId).then(()=>{setDeleteId(null);load();})} title="Delete Credit Note" message="This will reverse stock changes. Are you sure?" />
    </div>
  );
};
export default CreditNotes;
ENDOFFILE
'@

$part5 = @'
echo "--- Writing DebitNotes.tsx ---"
cat > /var/www/accounting-app/frontend/src/pages/purchases/DebitNotes.tsx << 'ENDOFFILE'
import React, { useEffect, useState, useCallback } from 'react';
import api from '../../api/axios';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
interface NoteItem { itemId: string; description: string; quantity: string; unitPrice: string; discount: string; total: number; }
interface InventoryItem { id: number; name: string; costPrice: number; unit: string; }
interface Supplier { id: number; name: string; }
interface PurchaseInvoice { id: number; invoiceNumber: string; }
const STATUS_COLORS: Record<string,string> = { Draft:'bg-gray-100 text-gray-600', Approved:'bg-green-100 text-green-700', Cancelled:'bg-red-100 text-red-500' };
const today = new Date().toISOString().split('T')[0];
const emptyItem = (): NoteItem => ({ itemId:'', description:'', quantity:'1', unitPrice:'0', discount:'0', total:0 });
const emptyForm = () => ({ date:today, supplierId:'', invoiceId:'', reason:'', tax:'0', discount:'0', notes:'', status:'Draft' });
const DebitNotes: React.FC = () => {
  const [notes, setNotes] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchaseInvoices, setPurchaseInvoices] = useState<PurchaseInvoice[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [viewModal, setViewModal] = useState(false);
  const [viewing, setViewing] = useState<any>(null);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<any>(emptyForm());
  const [lineItems, setLineItems] = useState<NoteItem[]>([emptyItem()]);
  const [deleteId, setDeleteId] = useState<number|null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const load = useCallback(() => {
    Promise.all([api.get('/debit-notes'),api.get('/suppliers'),api.get('/purchase-invoices'),api.get('/inventory')]).then(([dn,sup,inv,items])=>{setNotes(dn.data);setSuppliers(sup.data);setPurchaseInvoices(inv.data);setInventoryItems(items.data);}).finally(()=>setLoading(false));
  }, []);
  useEffect(()=>{load();},[load]);
  const calcItemTotal = (item: NoteItem) => { const qty=Number(item.quantity)||0; const price=Number(item.unitPrice)||0; const disc=Number(item.discount)||0; return (qty*price)-disc; };
  const updateLineItem = (index: number, field: keyof NoteItem, value: string) => { setLineItems(prev=>{const updated=[...prev];updated[index]={...updated[index],[field]:value};if(field==='itemId'){const found=inventoryItems.find(i=>i.id===Number(value));if(found)updated[index].unitPrice=String(found.costPrice);}updated[index].total=calcItemTotal({...updated[index],[field]:value});return updated;}); };
  const subtotal = lineItems.reduce((s,i)=>s+(i.total||0),0);
  const grandTotal = subtotal+(Number(form.tax)||0)-(Number(form.discount)||0);
  const fmt = (n: number) => String.fromCharCode(2547)+Number(n).toLocaleString('en-BD',{minimumFractionDigits:2});
  const fmtDate = (d: string) => new Date(d).toLocaleDateString('en-BD');
  const openCreate = () => { setEditing(null);setForm(emptyForm());setLineItems([emptyItem()]);setModal(true); };
  const openEdit = (note: any) => { setEditing(note);setForm({date:note.date.split('T')[0],supplierId:String(note.supplierId),invoiceId:note.invoiceId?String(note.invoiceId):'',reason:note.reason||'',tax:String(note.tax),discount:String(note.discount),notes:note.notes||'',status:note.status});setLineItems(note.items.map((i:any)=>({itemId:String(i.itemId),description:i.description||'',quantity:String(i.quantity),unitPrice:String(i.unitPrice),discount:String(i.discount),total:i.total})));setModal(true); };
  const handleSubmit = async (e: React.FormEvent) => { e.preventDefault();if(lineItems.some(i=>!i.itemId)){alert('Please select item for all rows');return;}setSaving(true);try{const payload={...form,invoiceId:form.invoiceId||null,items:lineItems.map(i=>({...i,total:calcItemTotal(i)}))};if(editing)await api.put('/debit-notes/'+editing.id,payload);else await api.post('/debit-notes',payload);setModal(false);load();}catch(err:any){alert(err.response?.data?.message||'Error');}finally{setSaving(false);} };
  const filtered = notes.filter(n=>n.debitNumber.includes(search)||n.supplier?.name?.toLowerCase().includes(search.toLowerCase()));
  if(loading)return <div className="flex justify-center items-center h-64"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600"></div></div>;
  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Debit Notes</h1>
        <button onClick={openCreate} className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 text-sm font-medium"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4"/></svg>New Debit Note</button>
      </div>
      <div className="mb-4"><input placeholder="Search..." value={search} onChange={e=>setSearch(e.target.value)} className="w-full max-w-sm px-4 py-2 border rounded-lg text-sm"/></div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[{label:'Total Debit',value:notes.reduce((s,n)=>s+n.total,0),color:'text-orange-600'},{label:'Draft',value:notes.filter(n=>n.status==='Draft').length,color:'text-gray-600',isCount:true},{label:'Approved',value:notes.filter(n=>n.status==='Approved').length,color:'text-green-600',isCount:true},{label:'Total Notes',value:notes.length,color:'text-blue-600',isCount:true}].map(c=>(
          <div key={c.label} className="bg-white rounded-xl p-4 border shadow-sm"><p className="text-xs text-gray-500">{c.label}</p><p className={'text-xl font-bold '+c.color}>{c.isCount?c.value:fmt(c.value as number)}</p></div>
        ))}
      </div>
      <div className="bg-white rounded-xl border shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b"><tr>{['Debit #','Date','Supplier','Invoice Ref','Reason','Items','Total','Status','Actions'].map(h=><th key={h} className="text-left px-4 py-3 font-semibold text-gray-600 whitespace-nowrap">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-gray-50">{filtered.length===0?<tr><td colSpan={9} className="text-center py-12 text-gray-400">No debit notes found.</td></tr>:filtered.map(note=>(
            <tr key={note.id} className="hover:bg-gray-50">
              <td className="px-4 py-3 font-medium text-orange-600">{note.debitNumber}</td>
              <td className="px-4 py-3 whitespace-nowrap">{fmtDate(note.date)}</td>
              <td className="px-4 py-3 font-medium">{note.supplier?.name}</td>
              <td className="px-4 py-3 text-gray-500">{note.invoice?.invoiceNumber||'-'}</td>
              <td className="px-4 py-3 text-gray-500 max-w-xs truncate">{note.reason||'-'}</td>
              <td className="px-4 py-3 text-gray-500">{note.items?.length||0} items</td>
              <td className="px-4 py-3 font-semibold">{fmt(note.total)}</td>
              <td className="px-4 py-3"><span className={'inline-flex px-2 py-0.5 rounded-full text-xs font-semibold '+(STATUS_COLORS[note.status]||'bg-gray-100 text-gray-600')}>{note.status}</span></td>
              <td className="px-4 py-3"><div className="flex gap-1">
                <button onClick={()=>{setViewing(note);setViewModal(true);}} className="p-1.5 rounded hover:bg-blue-50 text-gray-400 hover:text-blue-600"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg></button>
                <button onClick={()=>openEdit(note)} className="p-1.5 rounded hover:bg-blue-50 text-gray-400 hover:text-blue-600"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg></button>
                <button onClick={()=>setDeleteId(note.id)} className="p-1.5 rounded hover:bg-red-50 text-gray-400 hover:text-red-600"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg></button>
              </div></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <Modal isOpen={modal} onClose={()=>setModal(false)} title={editing?'Edit DN - '+editing.debitNumber:'New Debit Note'} size="xl">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Date *</label><input type="date" value={form.date} onChange={e=>setForm({...form,date:e.target.value})} required className="w-full px-3 py-2 border rounded-lg text-sm"/></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Supplier *</label><select value={form.supplierId} onChange={e=>setForm({...form,supplierId:e.target.value})} required className="w-full px-3 py-2 border rounded-lg text-sm"><option value="">Select...</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Invoice Ref</label><select value={form.invoiceId} onChange={e=>setForm({...form,invoiceId:e.target.value})} className="w-full px-3 py-2 border rounded-lg text-sm"><option value="">None</option>{purchaseInvoices.map(i=><option key={i.id} value={i.id}>{i.invoiceNumber}</option>)}</select></div>
            <div><label className="block text-sm font-medium text-gray-700 mb-1">Status</label><select value={form.status} onChange={e=>setForm({...form,status:e.target.value})} className="w-full px-3 py-2 border rounded-lg text-sm">{['Draft','Approved','Cancelled'].map(s=><option key={s}>{s}</option>)}</select></div>
            <div className="col-span-2 lg:col-span-4"><label className="block text-sm font-medium text-gray-700 mb-1">Reason</label><input value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})} placeholder="e.g. Defective goods..." className="w-full px-3 py-2 border rounded-lg text-sm"/></div>
          </div>
          <div><div className="flex justify-between mb-2"><span className="text-sm font-semibold">Returned Items</span><button type="button" onClick={()=>setLineItems(p=>[...p,emptyItem()])} className="text-xs text-blue-600">+ Add Row</button></div>
            <table className="w-full text-xs border rounded"><thead className="bg-gray-50"><tr>{['Item','Desc','Qty','Price','Disc','Total',''].map(h=><th key={h} className="text-left px-2 py-2">{h}</th>)}</tr></thead>
              <tbody>{lineItems.map((item,idx)=><tr key={idx}>
                <td className="px-1 py-1"><select value={item.itemId} onChange={e=>updateLineItem(idx,'itemId',e.target.value)} className="w-36 px-1 py-1 border rounded text-xs"><option value="">Select...</option>{inventoryItems.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}</select></td>
                <td className="px-1 py-1"><input value={item.description} onChange={e=>updateLineItem(idx,'description',e.target.value)} className="w-24 px-1 py-1 border rounded text-xs"/></td>
                <td className="px-1 py-1"><input type="number" min="0" step="0.01" value={item.quantity} onChange={e=>updateLineItem(idx,'quantity',e.target.value)} className="w-14 px-1 py-1 border rounded text-xs text-right"/></td>
                <td className="px-1 py-1"><input type="number" min="0" step="0.01" value={item.unitPrice} onChange={e=>updateLineItem(idx,'unitPrice',e.target.value)} className="w-20 px-1 py-1 border rounded text-xs text-right"/></td>
                <td className="px-1 py-1"><input type="number" min="0" step="0.01" value={item.discount} onChange={e=>updateLineItem(idx,'discount',e.target.value)} className="w-16 px-1 py-1 border rounded text-xs text-right"/></td>
                <td className="px-1 py-1 text-right font-semibold">{fmt(calcItemTotal(item))}</td>
                <td className="px-1 py-1">{lineItems.length>1&&<button type="button" onClick={()=>setLineItems(p=>p.filter((_,i)=>i!==idx))} className="text-red-400">x</button>}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="flex justify-end gap-4 text-sm">
            <span>Subtotal: {fmt(subtotal)}</span>
            <span>Tax: <input type="number" value={form.tax} onChange={e=>setForm({...form,tax:e.target.value})} className="w-20 border rounded px-1 text-right"/></span>
            <span>Discount: <input type="number" value={form.discount} onChange={e=>setForm({...form,discount:e.target.value})} className="w-20 border rounded px-1 text-right"/></span>
            <span className="font-bold text-orange-600">Total: {fmt(grandTotal)}</span>
          </div>
          <div><textarea value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} placeholder="Notes" rows={2} className="w-full px-3 py-2 border rounded-lg text-sm"/></div>
          <div className="flex gap-3 justify-end border-t pt-3">
            <button type="button" onClick={()=>setModal(false)} className="px-4 py-2 text-sm border rounded-lg">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm bg-blue-600 text-white rounded-lg disabled:opacity-50">{saving?'Saving...':editing?'Update':'Create'}</button>
          </div>
        </form>
      </Modal>
      <Modal isOpen={viewModal} onClose={()=>setViewModal(false)} title={'DN - '+(viewing?.debitNumber||'')} size="lg">
        {viewing&&<div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3"><div>Supplier: <b>{viewing.supplier?.name}</b></div><div>Date: {fmtDate(viewing.date)}</div><div>Invoice: {viewing.invoice?.invoiceNumber||'-'}</div><div>Status: <span className={'px-2 py-0.5 rounded-full text-xs font-semibold '+(STATUS_COLORS[viewing.status]||'')}>{viewing.status}</span></div>{viewing.reason&&<div className="col-span-2">Reason: {viewing.reason}</div>}</div>
          <table className="w-full border rounded"><thead className="bg-gray-50"><tr>{['Item','Qty','Price','Disc','Total'].map(h=><th key={h} className="text-left px-3 py-2">{h}</th>)}</tr></thead><tbody>{viewing.items?.map((item:any,i:number)=><tr key={i} className="border-t"><td className="px-3 py-2">{item.item?.name}</td><td className="px-3 py-2">{item.quantity}</td><td className="px-3 py-2">{fmt(item.unitPrice)}</td><td className="px-3 py-2">{fmt(item.discount)}</td><td className="px-3 py-2 font-semibold">{fmt(item.total)}</td></tr>)}</tbody></table>
          <div className="text-right space-y-1"><div>Subtotal: {fmt(viewing.subtotal)}</div><div>Tax: {fmt(viewing.tax)}</div><div>Discount: -{fmt(viewing.discount)}</div><div className="font-bold text-base">Total: <span className="text-orange-600">{fmt(viewing.total)}</span></div></div>
        </div>}
      </Modal>
      <ConfirmDialog isOpen={deleteId!==null} onClose={()=>setDeleteId(null)} onConfirm={()=>deleteId&&api.delete('/debit-notes/'+deleteId).then(()=>{setDeleteId(null);load();})} title="Delete Debit Note" message="This will reverse stock changes. Are you sure?" />
    </div>
  );
};
export default DebitNotes;
ENDOFFILE

echo "--- Building frontend ---"
cd /var/www/accounting-app/frontend
REACT_APP_API_URL=/api npm run build
echo "=== ALL DONE! Visit http://62.72.12.105 ==="
'@

# Write all parts to deploy.sh
$part1 | Out-File -FilePath "C:\Users\USER\accounting-app\deploy.sh" -Encoding utf8 -NoNewline
$part2 | Out-File -FilePath "C:\Users\USER\accounting-app\deploy.sh" -Encoding utf8 -Append -NoNewline
$part3 | Out-File -FilePath "C:\Users\USER\accounting-app\deploy.sh" -Encoding utf8 -Append -NoNewline
$part4 | Out-File -FilePath "C:\Users\USER\accounting-app\deploy.sh" -Encoding utf8 -Append -NoNewline
$part5 | Out-File -FilePath "C:\Users\USER\accounting-app\deploy.sh" -Encoding utf8 -Append -NoNewline

Write-Host "deploy.sh created. Size: $((Get-Item 'C:\Users\USER\accounting-app\deploy.sh').Length) bytes"
