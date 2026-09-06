"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.remove = exports.update = exports.create = exports.getAll = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const DEFAULT_ACCOUNTS = [
    // Assets
    { code: '1000', name: 'Assets', type: 'Asset', subType: 'Header' },
    { code: '1010', name: 'Cash in Hand', type: 'Asset', subType: 'Cash' },
    { code: '1020', name: 'Cash at Bank', type: 'Asset', subType: 'Bank' },
    { code: '1100', name: 'Accounts Receivable', type: 'Asset', subType: 'Receivable' },
    { code: '1200', name: 'Inventory', type: 'Asset', subType: 'Inventory' },
    { code: '1300', name: 'Prepaid Expenses', type: 'Asset', subType: 'Prepaid' },
    { code: '1500', name: 'Fixed Assets', type: 'Asset', subType: 'Fixed Asset' },
    { code: '1510', name: 'Machinery & Equipment', type: 'Asset', subType: 'Fixed Asset' },
    { code: '1520', name: 'Furniture & Fixtures', type: 'Asset', subType: 'Fixed Asset' },
    { code: '1530', name: 'Vehicles', type: 'Asset', subType: 'Fixed Asset' },
    { code: '1590', name: 'Accumulated Depreciation', type: 'Asset', subType: 'Contra Asset' },
    // Liabilities
    { code: '2000', name: 'Liabilities', type: 'Liability', subType: 'Header' },
    { code: '2100', name: 'Accounts Payable', type: 'Liability', subType: 'Payable' },
    { code: '2200', name: 'Short-term Loans', type: 'Liability', subType: 'Loan' },
    { code: '2300', name: 'Salaries Payable', type: 'Liability', subType: 'Payable' },
    { code: '2400', name: 'Tax Payable', type: 'Liability', subType: 'Tax' },
    { code: '2500', name: 'Long-term Loans', type: 'Liability', subType: 'Loan' },
    // Equity
    { code: '3000', name: 'Equity', type: 'Equity', subType: 'Header' },
    { code: '3100', name: "Owner's Capital", type: 'Equity', subType: 'Capital' },
    { code: '3200', name: 'Retained Earnings', type: 'Equity', subType: 'Retained Earnings' },
    { code: '3300', name: 'Drawings', type: 'Equity', subType: 'Drawings' },
    // Revenue
    { code: '4000', name: 'Revenue', type: 'Revenue', subType: 'Header' },
    { code: '4100', name: 'Sales Revenue', type: 'Revenue', subType: 'Sales' },
    { code: '4200', name: 'Service Revenue', type: 'Revenue', subType: 'Service' },
    { code: '4900', name: 'Other Income', type: 'Revenue', subType: 'Other' },
    // Expenses
    { code: '5000', name: 'Expenses', type: 'Expense', subType: 'Header' },
    { code: '5100', name: 'Cost of Goods Sold', type: 'Expense', subType: 'COGS' },
    { code: '5200', name: 'Salaries & Wages', type: 'Expense', subType: 'Payroll' },
    { code: '5300', name: 'Rent Expense', type: 'Expense', subType: 'Operating' },
    { code: '5400', name: 'Utilities Expense', type: 'Expense', subType: 'Operating' },
    { code: '5500', name: 'Depreciation Expense', type: 'Expense', subType: 'Depreciation' },
    { code: '5600', name: 'Repairs & Maintenance', type: 'Expense', subType: 'Operating' },
    { code: '5700', name: 'Transportation Expense', type: 'Expense', subType: 'Operating' },
    { code: '5800', name: 'Bank Charges', type: 'Expense', subType: 'Finance' },
    { code: '5900', name: 'Other Expenses', type: 'Expense', subType: 'Other' },
];
const getAll = async (_req, res) => {
    try {
        const accounts = await prisma_1.default.account.findMany({ orderBy: { code: 'asc' } });
        // If no accounts exist, seed defaults
        if (accounts.length === 0) {
            const created = await prisma_1.default.account.createMany({
                data: DEFAULT_ACCOUNTS.map(a => ({
                    code: a.code,
                    name: a.name,
                    type: a.type,
                    subType: a.subType,
                    isActive: true,
                    openingBalance: 0,
                })),
                skipDuplicates: true,
            });
            const fresh = await prisma_1.default.account.findMany({ orderBy: { code: 'asc' } });
            res.json(fresh);
            return;
        }
        res.json(accounts);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const create = async (req, res) => {
    try {
        const { code, name, type, subType, description, openingBalance } = req.body;
        const account = await prisma_1.default.account.create({
            data: {
                code,
                name,
                type,
                subType: subType || null,
                description: description || null,
                openingBalance: Number(openingBalance || 0),
                isActive: true,
            },
        });
        res.status(201).json(account);
    }
    catch (error) {
        if (error.code === 'P2002') {
            res.status(400).json({ message: 'Account code already exists' });
            return;
        }
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { name, type, subType, description, openingBalance, isActive } = req.body;
        const account = await prisma_1.default.account.update({
            where: { id: Number(req.params.id) },
            data: { name, type, subType: subType || null, description: description || null, openingBalance: Number(openingBalance || 0), isActive: Boolean(isActive) },
        });
        res.json(account);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const lines = await prisma_1.default.journalLine.count({ where: { accountId: id } });
        if (lines > 0) {
            res.status(400).json({ message: 'Cannot delete — account is used in journal entries' });
            return;
        }
        await prisma_1.default.account.delete({ where: { id } });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
