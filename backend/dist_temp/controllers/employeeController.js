"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.remove = exports.update = exports.create = exports.getOne = exports.getAll = void 0;
const branchFilter_1 = require("../utils/branchFilter");
const prisma_1 = __importDefault(require("../lib/prisma"));
const getNextCode = async () => {
    const last = await prisma_1.default.employee.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.code.replace('EMP-', '')) + 1 : 1;
    return `EMP-${String(num).padStart(4, '0')}`;
};
const getAll = async (req, res) => {
    try {
        const employees = await prisma_1.default.employee.findMany({
            where: { ...(0, branchFilter_1.getBranchFilter)(req) },
            orderBy: { name: 'asc' },
        });
        // Salary advance paid to each employee THIS MONTH (payments not linked to a payslip)
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        const advances = await prisma_1.default.payment.groupBy({
            by: ['employeeId'],
            where: { employeeId: { not: null }, payslipId: null, date: { gte: monthStart, lt: monthEnd } },
            _sum: { amount: true },
        });
        const advMap = {};
        for (const a of advances) {
            if (a.employeeId != null)
                advMap[a.employeeId] = a._sum.amount ?? 0;
        }
        res.json(employees.map(e => ({ ...e, advanceThisMonth: advMap[e.id] ?? 0 })));
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const getOne = async (req, res) => {
    try {
        const employee = await prisma_1.default.employee.findUnique({
            where: { id: Number(req.params.id) },
            include: { payslips: { orderBy: [{ year: 'desc' }, { month: 'desc' }] } },
        });
        if (!employee) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        res.json(employee);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getOne = getOne;
const create = async (req, res) => {
    try {
        const { name, email, phone, address, designation, department, joiningDate, basicSalary, houseRent, medicalAllowance, transportAllowance, dailyMealCost, overtimeRatePerHour } = req.body;
        const code = await getNextCode();
        const employee = await prisma_1.default.employee.create({
            data: {
                code, name, email, phone, address, designation, department,
                joiningDate: joiningDate ? new Date(joiningDate) : null,
                basicSalary: Number(basicSalary) || 0,
                houseRent: Number(houseRent) || 0,
                medicalAllowance: Number(medicalAllowance) || 0,
                transportAllowance: Number(transportAllowance) || 0,
                dailyMealCost: Number(dailyMealCost) || 0,
                overtimeRatePerHour: Number(overtimeRatePerHour) || 0,
                branchId: (0, branchFilter_1.getCreateBranchId)(req),
            },
        });
        res.status(201).json(employee);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const { name, email, phone, address, designation, department, joiningDate, basicSalary, houseRent, medicalAllowance, transportAllowance, dailyMealCost, overtimeRatePerHour, isActive } = req.body;
        const employee = await prisma_1.default.employee.update({
            where: { id: Number(req.params.id) },
            data: {
                name, email, phone, address, designation, department,
                joiningDate: joiningDate ? new Date(joiningDate) : null,
                basicSalary: Number(basicSalary),
                houseRent: Number(houseRent) || 0,
                medicalAllowance: Number(medicalAllowance) || 0,
                transportAllowance: Number(transportAllowance) || 0,
                dailyMealCost: Number(dailyMealCost) || 0,
                overtimeRatePerHour: Number(overtimeRatePerHour) || 0,
                isActive,
            },
        });
        res.json(employee);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    const id = Number(req.params.id);
    const force = req.query.force === 'true';
    try {
        const [payslipCount, paymentCount, loanCount] = await Promise.all([
            prisma_1.default.payslip.count({ where: { employeeId: id } }),
            prisma_1.default.payment.count({ where: { employeeId: id } }),
            prisma_1.default.loan.count({ where: { employeeId: id } }),
        ]);
        const totalUsage = payslipCount + paymentCount + loanCount;
        if (totalUsage === 0) {
            await prisma_1.default.employee.delete({ where: { id } });
            res.json({ message: 'deleted' });
            return;
        }
        if (!force) {
            res.status(409).json({
                message: 'in_use',
                totalUsage,
                usage: {
                    payslip: payslipCount,
                    payment: paymentCount,
                    loan: loanCount,
                },
            });
            return;
        }
        // force=true — cascade delete related records then employee
        await prisma_1.default.$transaction(async (tx) => {
            // Delete loan repayments first (child of loans)
            const loans = await tx.loan.findMany({ where: { employeeId: id }, select: { id: true } });
            for (const loan of loans) {
                await tx.loanRepayment.deleteMany({ where: { loanId: loan.id } });
            }
            await tx.loan.deleteMany({ where: { employeeId: id } });
            await tx.payslip.deleteMany({ where: { employeeId: id } });
            await tx.payment.updateMany({ where: { employeeId: id }, data: { employeeId: null } });
            await tx.employee.delete({ where: { id } });
        });
        res.json({ message: 'force_deleted', totalUsage });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
