"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getReport = exports.remove = exports.update = exports.create = exports.getAll = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
const getAll = async (req, res) => {
    try {
        const centers = await prisma_1.default.costCenter.findMany({
            where: { ...(0, branchFilter_1.getBranchFilter)(req) },
            include: { customer: { select: { id: true, name: true } } },
            orderBy: { createdAt: 'desc' },
        });
        res.json(centers);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const create = async (req, res) => {
    try {
        const { name, customerId, makingCost, notes, status } = req.body;
        const center = await prisma_1.default.costCenter.create({
            data: {
                name,
                customerId: customerId ? Number(customerId) : null,
                makingCost: Number(makingCost || 0),
                notes: notes || null,
                status: status || 'Active',
                branchId: (0, branchFilter_1.getCreateBranchId)(req),
            },
            include: { customer: { select: { id: true, name: true } } },
        });
        res.status(201).json(center);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { name, customerId, makingCost, notes, status } = req.body;
        const center = await prisma_1.default.costCenter.update({
            where: { id: Number(req.params.id) },
            data: {
                name,
                customerId: customerId ? Number(customerId) : null,
                makingCost: Number(makingCost || 0),
                notes: notes || null,
                status: status || 'Active',
            },
            include: { customer: { select: { id: true, name: true } } },
        });
        res.json(center);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        await prisma_1.default.costCenter.delete({ where: { id: Number(req.params.id) } });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
const getReport = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const center = await prisma_1.default.costCenter.findUnique({
            where: { id },
            include: {
                customer: { select: { id: true, name: true } },
                expenses: {
                    select: { id: true, date: true, category: true, description: true, amount: true, expenseNumber: true },
                    orderBy: { date: 'asc' },
                },
                salesInvoices: {
                    select: {
                        id: true, invoiceNumber: true, date: true, total: true, amountPaid: true, status: true,
                        items: {
                            select: {
                                id: true, description: true, quantity: true, unitPrice: true, total: true,
                                item: { select: { id: true, name: true, costPrice: true, unit: true } },
                            },
                        },
                    },
                    orderBy: { date: 'asc' },
                },
            },
        });
        if (!center) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        // Calculate revenue
        const revenue = center.salesInvoices.reduce((s, inv) => s + inv.total, 0);
        // Calculate COGS from invoice items (inventory items have costPrice)
        let cogs = 0;
        for (const inv of center.salesInvoices) {
            for (const item of inv.items) {
                if (item.item?.costPrice && item.quantity) {
                    cogs += item.item.costPrice * item.quantity;
                }
            }
        }
        // Direct expenses tagged to this cost center
        const directExpenses = center.expenses.reduce((s, e) => s + e.amount, 0);
        // Making cost (manually set, not double-counted in P&L)
        const makingCost = center.makingCost;
        const grossProfit = revenue - cogs;
        const netProfit = revenue - cogs - directExpenses - makingCost;
        res.json({
            costCenter: {
                id: center.id,
                name: center.name,
                customer: center.customer,
                status: center.status,
                notes: center.notes,
                makingCost: center.makingCost,
            },
            summary: { revenue, cogs, grossProfit, directExpenses, makingCost, netProfit },
            salesInvoices: center.salesInvoices,
            expenses: center.expenses,
        });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getReport = getReport;
