import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Layout from './components/layout/Layout';
import Login from './pages/auth/Login';
import Dashboard from './pages/dashboard/Dashboard';
import Settings from './pages/settings/Settings';
import BankAccounts from './pages/banking/BankAccounts';
import BankAccountStatement from './pages/banking/BankAccountStatement';
import Documents from './pages/documents/Documents';
import ImageGallery from './pages/images/ImageGallery';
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
import Salary from './pages/employees/Salary';
import Attendance from './pages/employees/Attendance';
import AdvancePayments from './pages/employees/AdvancePayments';
import LeaveReport from './pages/employees/LeaveReport';
import EmployeeProfile from './pages/employees/EmployeeProfile';
import EmployeeLoans from './pages/employees/EmployeeLoans';
import EmployeeDocuments from './pages/employees/EmployeeDocuments';
import EmployeePerformance from './pages/employees/EmployeePerformance';
import OvertimeReport from './pages/employees/OvertimeReport';
import TrainingSkills from './pages/employees/TrainingSkills';
import TerminationRecords from './pages/employees/TerminationRecords';
import Expenses from './pages/expenses/Expenses';
import Loans from './pages/loans/Loans';
import Accounts from './pages/accounting/Accounts';
import Branches from './pages/branches/Branches';
import Users from './pages/users/Users';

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
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
        <Route index element={<Dashboard />} />
        <Route path="settings" element={<Settings />} />
        <Route path="bank-accounts" element={<BankAccounts />} />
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
        <Route path="employee-documents" element={<EmployeeDocuments />} />
        <Route path="performance" element={<EmployeePerformance />} />
        <Route path="overtime" element={<OvertimeReport />} />
        <Route path="training" element={<TrainingSkills />} />
        <Route path="termination" element={<TerminationRecords />} />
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
