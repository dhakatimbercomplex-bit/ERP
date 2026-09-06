import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';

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
import expenseRoutes from './routes/expenses';
import loanRoutes from './routes/loans';
import documentRoutes from './routes/documents';
import branchRoutes from './routes/branches';
import attendanceRoutes from './routes/attendance';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const isProduction = process.env.NODE_ENV === 'production';

app.use(cors({
  origin: isProduction ? true : 'http://localhost:3000',
  credentials: true,
}));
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
app.use('/api/expenses', expenseRoutes);
app.use('/api/loans', loanRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/branches', branchRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/uploads', express.static('uploads'));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'OK', message: 'Accounting API is running' });
});

// Serve React frontend build in production
if (isProduction) {
  const frontendBuild = path.join(__dirname, '../../frontend/build');
  app.use(express.static(frontendBuild));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(frontendBuild, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
