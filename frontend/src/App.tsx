import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Layout from './components/layout/Layout';
import Login from './pages/auth/Login';

// Lazy-loaded pages: only fetch the code for the page the user actually opens.
// Each route becomes its own chunk so initial load is small and page changes are instant.
const Dashboard = lazy(() => import('./pages/dashboard/Dashboard'));
const Settings = lazy(() => import('./pages/settings/Settings'));
const BankAccounts = lazy(() => import('./pages/banking/BankAccounts'));
const BankAccountStatement = lazy(() => import('./pages/banking/BankAccountStatement'));
const Documents = lazy(() => import('./pages/documents/Documents'));
const ImageGallery = lazy(() => import('./pages/images/ImageGallery'));
const Receipts = lazy(() => import('./pages/banking/Receipts'));
const Payments = lazy(() => import('./pages/banking/Payments'));
const Transfers = lazy(() => import('./pages/banking/Transfers'));
const Customers = lazy(() => import('./pages/customers/Customers'));
const Suppliers = lazy(() => import('./pages/suppliers/Suppliers'));
const InventoryItems = lazy(() => import('./pages/inventory/InventoryItems'));
const InventoryTransfers = lazy(() => import('./pages/inventory/InventoryTransfers'));
const SalesQuotes = lazy(() => import('./pages/sales/SalesQuotes'));
const SalesOrders = lazy(() => import('./pages/sales/SalesOrders'));
const DeliveryNotes = lazy(() => import('./pages/sales/DeliveryNotes'));
const SalesInvoices = lazy(() => import('./pages/sales/SalesInvoices'));
const PurchaseInvoices = lazy(() => import('./pages/purchases/PurchaseInvoices'));
const PurchaseOrders = lazy(() => import('./pages/purchases/PurchaseOrders'));
const CreditNotes = lazy(() => import('./pages/sales/CreditNotes'));
const DebitNotes = lazy(() => import('./pages/purchases/DebitNotes'));
const ProductionOrders = lazy(() => import('./pages/production/ProductionOrders'));
const FixedAssets = lazy(() => import('./pages/assets/FixedAssets'));
const DepreciationEntries = lazy(() => import('./pages/assets/DepreciationEntries'));
const JournalEntries = lazy(() => import('./pages/accounting/JournalEntries'));
const Reports = lazy(() => import('./pages/reports/Reports'));
const DailyTransactions = lazy(() => import('./pages/banking/DailyTransactions'));
const DailySummary = lazy(() => import('./pages/banking/DailySummary'));
const ChequeManagement = lazy(() => import('./pages/banking/ChequeManagement'));
const Payslips = lazy(() => import('./pages/employees/Payslips'));
const Salary = lazy(() => import('./pages/employees/Salary'));
const Attendance = lazy(() => import('./pages/employees/Attendance'));
const AdvancePayments = lazy(() => import('./pages/employees/AdvancePayments'));
const LeaveReport = lazy(() => import('./pages/employees/LeaveReport'));
const Employees = lazy(() => import('./pages/employees/Employees'));
const EmployeeProfile = lazy(() => import('./pages/employees/EmployeeProfile'));
const EmployeeLoans = lazy(() => import('./pages/employees/EmployeeLoans'));
const EmployeeDocuments = lazy(() => import('./pages/employees/EmployeeDocuments'));
const OvertimeReport = lazy(() => import('./pages/employees/OvertimeReport'));
const WeeklyPayments = lazy(() => import('./pages/employees/WeeklyPayments'));
const Expenses = lazy(() => import('./pages/expenses/Expenses'));
const Loans = lazy(() => import('./pages/loans/Loans'));
const Accounts = lazy(() => import('./pages/accounting/Accounts'));
const Branches = lazy(() => import('./pages/branches/Branches'));
const Users = lazy(() => import('./pages/users/Users'));

const LoadingFallback: React.FC = () => (
  <div className="flex items-center justify-center min-h-[60vh]">
    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600" />
  </div>
);

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600"></div>
    </div>
  );
  return user ? <>{children}</> : <Navigate to="/login" replace />;
};


function AppRoutes() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
        <Route index element={<Dashboard />} />
        <Route path="settings" element={<Settings />} />
        <Route path="bank-accounts" element={<BankAccounts />} />
        <Route path="daily-transactions" element={<DailyTransactions />} />
        <Route path="cheques" element={<ChequeManagement />} />
        <Route path="daily-summary" element={<DailySummary />} />
        <Route path="bank-accounts/:id" element={<BankAccountStatement />} />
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
        <Route path="advance-payments" element={<AdvancePayments />} />
        <Route path="employee-loans" element={<EmployeeLoans />} />
        <Route path="weekly-payments" element={<WeeklyPayments />} />
        <Route path="employee-documents" element={<EmployeeDocuments />} />
        <Route path="overtime" element={<OvertimeReport />} />
        <Route path="leave-report" element={<LeaveReport />} />
        <Route path="employee-profile/:id" element={<EmployeeProfile />} />
        <Route path="attendance" element={<Attendance />} />
        <Route path="payslips" element={<Payslips />} />
        <Route path="salary" element={<Salary />} />
        <Route path="salary-history" element={<Salary />} />
        <Route path="salary-calculator" element={<Salary />} />
        <Route path="fixed-assets" element={<FixedAssets />} />
        <Route path="depreciation" element={<DepreciationEntries />} />
        <Route path="expenses" element={<Expenses />} />
        <Route path="loans" element={<Loans />} />
        <Route path="documents" element={<Documents />} />
        <Route path="images" element={<ImageGallery />} />
        <Route path="accounts" element={<Accounts />} />
        <Route path="journal-entries" element={<JournalEntries />} />
        <Route path="reports" element={<Reports />} />
        <Route path="branches" element={<Branches />} />
        <Route path="users" element={<Users />} />
      </Route>
    </Routes>
    </Suspense>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
