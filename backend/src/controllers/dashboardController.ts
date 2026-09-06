import { Request, Response } from 'express';
import prisma from '../lib/prisma';

export const getSummary = async (_req: Request, res: Response): Promise<void> => {
  try {
    const [
      totalCustomers,
      totalSuppliers,
      totalInventoryItems,
      totalEmployees,
      salesInvoices,
      purchaseInvoices,
      bankAccounts,
      loansGiven,
      loansReceived,
      unpaidPayslips,
      customerOpeningBalances,
      supplierOpeningBalances,
      totalExpenses,
      paidSalaries,
    ] = await Promise.all([
      prisma.customer.count({ where: { isActive: true } }),
      prisma.supplier.count({ where: { isActive: true } }),
      prisma.inventoryItem.count({ where: { isActive: true } }),
      prisma.employee.count({ where: { isActive: true } }),
      prisma.salesInvoice.findMany({ where: { status: { not: 'CANCELLED' } }, select: { total: true, amountPaid: true, status: true } }),
      prisma.purchaseInvoice.findMany({ where: { status: { not: 'CANCELLED' } }, select: { total: true, amountPaid: true, status: true } }),
      prisma.bankAccount.findMany({ select: { id: true, name: true, currentBalance: true, type: true } }),
      prisma.loan.findMany({ where: { type: { in: ['given', 'Given'] },    status: { not: 'Paid' } }, include: { repayments: { select: { principal: true } } } }),
      prisma.loan.findMany({ where: { type: { in: ['received', 'Received'] }, status: { not: 'Paid' } }, include: { repayments: { select: { principal: true } } } }),
      prisma.payslip.findMany({ where: { status: { not: 'Paid' } }, select: { netSalary: true } }),
      prisma.customer.aggregate({ where: { isActive: true }, _sum: { openingBalance: true } }),
      prisma.supplier.aggregate({ where: { isActive: true }, _sum: { openingBalance: true } }),
      prisma.expense.aggregate({ _sum: { amount: true } }),
      prisma.payslip.aggregate({ where: { status: 'Paid' }, _sum: { netSalary: true } }),
    ]);

    // Employee designation breakdown
    const employeeList = await prisma.employee.findMany({
      where: { isActive: true },
      select: { designation: true, basicSalary: true },
      orderBy: { basicSalary: 'desc' },
    });

    const DESIG_ORDER = ['Manager','Web Developer','Marketing','Accountant','Salesman','Mistri','Polish Mistri','Lacquer Mistri','Helper','Driver','Guard','Other'];
    const desigMap: Record<string, { count: number; totalSalary: number }> = {};
    for (const emp of employeeList) {
      const key = emp.designation || 'Other';
      if (!desigMap[key]) desigMap[key] = { count: 0, totalSalary: 0 };
      desigMap[key].count++;
      desigMap[key].totalSalary += emp.basicSalary || 0;
    }
    const employeeByDesignation = Object.entries(desigMap)
      .map(([designation, data]) => ({ designation, ...data }))
      .sort((a, b) => {
        const ai = DESIG_ORDER.indexOf(a.designation);
        const bi = DESIG_ORDER.indexOf(b.designation);
        return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi);
      });
    const totalMonthlySalary = employeeList.reduce((s, e) => s + (e.basicSalary || 0), 0);

    const totalExpenseAmount  = totalExpenses._sum.amount ?? 0;
    const totalPaidSalary     = paidSalaries._sum.netSalary ?? 0;

    const totalSales = salesInvoices.reduce((sum, inv) => sum + inv.total, 0);
    const invoiceReceivable = salesInvoices
      .filter(inv => inv.status !== 'PAID')
      .reduce((sum, inv) => sum + (inv.total - inv.amountPaid), 0);
    const custOpeningTotal = customerOpeningBalances._sum.openingBalance ?? 0;
    const totalReceivable = invoiceReceivable + custOpeningTotal;

    const totalPurchases = purchaseInvoices.reduce((sum, inv) => sum + inv.total, 0);
    const invoicePayable = purchaseInvoices
      .filter(inv => inv.status !== 'PAID')
      .reduce((sum, inv) => sum + (inv.total - inv.amountPaid), 0);
    const suppOpeningTotal = supplierOpeningBalances._sum.openingBalance ?? 0;
    const totalPayable = invoicePayable + suppOpeningTotal;

    const totalCash = bankAccounts.reduce((sum, acc) => sum + acc.currentBalance, 0);

    // Loan outstanding calculations
    const loanGivenOutstanding    = loansGiven.reduce((sum, l) => {
      const paid = l.repayments.reduce((s: number, r: any) => s + r.principal, 0);
      return sum + Math.max(0, l.principalAmount - paid);
    }, 0);
    const loanReceivedOutstanding = loansReceived.reduce((sum, l) => {
      const paid = l.repayments.reduce((s: number, r: any) => s + r.principal, 0);
      return sum + Math.max(0, l.principalAmount - paid);
    }, 0);

    const totalDueSalary = unpaidPayslips.reduce((sum, p) => sum + p.netSalary, 0);

    res.json({
      totalCustomers,
      totalSuppliers,
      totalInventoryItems,
      totalEmployees,
      totalSales,
      totalReceivable,
      totalPurchases,
      totalPayable,
      totalCash,
      bankAccounts,
      loanGivenOutstanding,
      loanReceivedOutstanding,
      totalDueSalary,
      employeeByDesignation,
      totalMonthlySalary,
      totalExpenseAmount,
      totalPaidSalary,
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error });
  }
};
