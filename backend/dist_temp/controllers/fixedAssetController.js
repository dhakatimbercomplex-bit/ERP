"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.remove = exports.update = exports.create = exports.getOne = exports.getAll = void 0;
const branchFilter_1 = require("../utils/branchFilter");
const prisma_1 = __importDefault(require("../lib/prisma"));
const getNextCode = async () => {
    const last = await prisma_1.default.fixedAsset.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.code.replace('FA-', '')) + 1 : 1;
    return `FA-${String(num).padStart(5, '0')}`;
};
const getAll = async (req, res) => {
    try {
        const assets = await prisma_1.default.fixedAsset.findMany({
            where: { ...(0, branchFilter_1.getBranchFilter)(req) },
            include: { depreciationEntries: { orderBy: { date: 'desc' } } },
            orderBy: { createdAt: 'desc' },
        });
        res.json(assets);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const getOne = async (req, res) => {
    try {
        const asset = await prisma_1.default.fixedAsset.findUnique({
            where: { id: Number(req.params.id) },
            include: { depreciationEntries: { orderBy: { date: 'desc' } } },
        });
        if (!asset) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        res.json(asset);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getOne = getOne;
const getNextPaymentNumber = async () => {
    const last = await prisma_1.default.payment.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.paymentNumber.replace('PAY-', '')) + 1 : 1;
    return `PAY-${String(num).padStart(5, '0')}`;
};
const create = async (req, res) => {
    try {
        const { name, category, purchaseDate, purchasePrice, depreciationMethod, depreciationRate, usefulLife, residualValue, location, isActive, useProvision, provisionAccountId, expenseAccountId, 
        // payment fields
        createPayment, bankAccountId, 
        // credit fields
        creditSupplierId, } = req.body;
        const code = await getNextCode();
        const price = Number(purchasePrice || 0);
        const result = await prisma_1.default.$transaction(async (tx) => {
            // 1️⃣ Create the fixed asset
            const asset = await tx.fixedAsset.create({
                data: {
                    code,
                    name,
                    category: category || null,
                    purchaseDate: purchaseDate ? new Date(purchaseDate) : null,
                    purchasePrice: price,
                    currentValue: price,
                    depreciationMethod: depreciationMethod || 'Straight Line',
                    depreciationRate: Number(depreciationRate || 12),
                    usefulLife: Number(usefulLife || 5),
                    residualValue: Number(residualValue || 0),
                    location: location || null,
                    isActive: isActive !== undefined ? Boolean(isActive) : true,
                    useProvision: useProvision !== undefined ? Boolean(useProvision) : true,
                    provisionAccountId: provisionAccountId ? Number(provisionAccountId) : null,
                    expenseAccountId: expenseAccountId ? Number(expenseAccountId) : null,
                    branchId: (0, branchFilter_1.getCreateBranchId)(req),
                },
            });
            // 2️⃣ Cash/Bank payment — deduct from bank account
            let payment = null;
            if (createPayment && bankAccountId && price > 0) {
                const paymentNumber = await getNextPaymentNumber();
                payment = await tx.payment.create({
                    data: {
                        paymentNumber,
                        date: purchaseDate ? new Date(purchaseDate) : new Date(),
                        bankAccountId: Number(bankAccountId),
                        amount: price,
                        description: `Fixed Asset Purchase: ${name} (${code})`,
                        reference: code,
                        branchId: (0, branchFilter_1.getCreateBranchId)(req),
                    },
                });
                await tx.bankAccount.update({
                    where: { id: Number(bankAccountId) },
                    data: { currentBalance: { decrement: price } },
                });
            }
            // 3️⃣ Credit purchase — add to supplier payable (openingBalance)
            if (creditSupplierId && price > 0) {
                await tx.supplier.update({
                    where: { id: Number(creditSupplierId) },
                    data: { openingBalance: { increment: price } },
                });
            }
            return { asset, payment };
        });
        res.status(201).json(result);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { name, category, purchaseDate, purchasePrice, currentValue, depreciationMethod, depreciationRate, usefulLife, residualValue, location, isActive, useProvision, provisionAccountId, expenseAccountId, } = req.body;
        const id = Number(req.params.id);
        const asset = await prisma_1.default.fixedAsset.update({
            where: { id },
            data: {
                name,
                category: category || null,
                purchaseDate: purchaseDate ? new Date(purchaseDate) : null,
                purchasePrice: Number(purchasePrice || 0),
                currentValue: Number(currentValue || 0),
                depreciationMethod: depreciationMethod || 'Straight Line',
                depreciationRate: Number(depreciationRate || 12),
                usefulLife: Number(usefulLife || 5),
                residualValue: Number(residualValue || 0),
                location: location || null,
                isActive: Boolean(isActive),
                useProvision: useProvision !== undefined ? Boolean(useProvision) : true,
                provisionAccountId: provisionAccountId ? Number(provisionAccountId) : null,
                expenseAccountId: expenseAccountId ? Number(expenseAccountId) : null,
            },
        });
        res.json(asset);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const asset = await prisma_1.default.fixedAsset.findUnique({ where: { id } });
        if (!asset) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        // Delete depreciation entries first (no cascade in schema)
        await prisma_1.default.depreciationEntry.deleteMany({ where: { assetId: id } });
        await prisma_1.default.fixedAsset.delete({ where: { id } });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
