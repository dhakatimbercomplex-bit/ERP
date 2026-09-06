"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getDueSummary = exports.getEmployeeDetail = exports.calcDueRows = exports.getAttendanceSummary = exports.generateBulk = exports.remove = exports.update = exports.create = exports.getOne = exports.getAll = void 0;
const prisma_1 = __importDefault(require("../lib/prisma"));
const branchFilter_1 = require("../utils/branchFilter");
/* ─── helpers ─── */
const getNextNumber = async () => {
    const last = await prisma_1.default.payslip.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.payslipNumber.replace('PAY-', '')) + 1 : 1;
    return `PAY-${String(num).padStart(5, '0')}`;
};
const getNextRepaymentNumber = async () => {
    const last = await prisma_1.default.loanRepayment.findFirst({ orderBy: { id: 'desc' } });
    const num = last ? parseInt(last.repaymentNumber.replace('RPAY-', '')) + 1 : 1;
    return `RPAY-${String(num).padStart(5, '0')}`;
};
const syncLoanRepayment = async (payslipId, loanId, loanDeduction, date) => {
    await prisma_1.default.loanRepayment.deleteMany({ where: { payslipId } });
    if (loanId && loanDeduction > 0) {
        const repaymentNumber = await getNextRepaymentNumber();
        await prisma_1.default.loanRepayment.create({
            data: { repaymentNumber, loanId, payslipId, date, amount: loanDeduction, principal: loanDeduction, interest: 0, description: 'Salary deduction' },
        });
        await recalcLoanStatus(loanId);
    }
    else if (loanId) {
        await recalcLoanStatus(loanId);
    }
};
const recalcLoanStatus = async (loanId) => {
    const [allRepayments, loan] = await Promise.all([
        prisma_1.default.loanRepayment.findMany({ where: { loanId } }),
        prisma_1.default.loan.findUnique({ where: { id: loanId } }),
    ]);
    if (!loan)
        return;
    const totalPaid = allRepayments.reduce((s, r) => s + r.principal, 0);
    const newStatus = totalPaid >= loan.principalAmount - 0.01 ? 'Paid' : totalPaid > 0 ? 'Partial' : 'Active';
    await prisma_1.default.loan.update({ where: { id: loanId }, data: { status: newStatus } });
};
/** Calculate attendance-based totals from Attendance records for a given employee/month/year */
const calcFromAttendance = async (employeeId, month, year) => {
    const records = await prisma_1.default.attendance.findMany({
        where: {
            employeeId,
            date: { gte: new Date(year, month - 1, 1), lt: new Date(year, month, 1) },
        },
    });
    let presentDays = 0, absentDays = 0, halfDays = 0, lateDays = 0, leaveDays = 0, holidayDays = 0;
    let totalOvertimeHours = 0;
    const recordedDates = new Set();
    for (const r of records) {
        // তারিখ key (YYYY-MM-DD) সংরক্ষণ করি
        const d = new Date(r.date);
        const dateKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        recordedDates.add(dateKey);
        if (r.status === 'Present') {
            presentDays++;
        }
        else if (r.status === 'Absent') {
            absentDays++;
        }
        else if (r.status === 'HalfDay') {
            halfDays++;
            presentDays += 0.5;
            absentDays += 0.5;
        }
        else if (r.status === 'Late') {
            lateDays++;
            presentDays++;
        }
        else if (r.status === 'Leave') {
            leaveDays++;
            presentDays++;
        } // অনুমোদিত ছুটি = বেতন পাবে
        else if (r.status === 'Holiday') {
            holidayDays++;
            presentDays++;
        } // সরকারি ছুটি = বেতন পাবে
        totalOvertimeHours += r.overtimeHours || 0;
    }
    // শুক্রবার (সাপ্তাহিক ছুটি) = বেতন পাবেন — attendance record না থাকলেও auto যোগ হবে
    let autoFridays = 0;
    if (records.length > 0) {
        const dates = records.map(r => new Date(r.date));
        const startDate = new Date(Math.min(...dates.map(d => d.getTime())));
        const endDate = new Date(Math.max(...dates.map(d => d.getTime())));
        for (let cur = new Date(startDate); cur <= endDate; cur.setDate(cur.getDate() + 1)) {
            if (cur.getDay() === 5) { // 5 = শুক্রবার
                const key = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
                if (!recordedDates.has(key)) {
                    autoFridays++; // attendance-এ নেই কিন্তু শুক্রবার — paid holiday
                }
            }
        }
    }
    presentDays += autoFridays;
    holidayDays += autoFridays;
    const workingDays = records.length + autoFridays;
    return { workingDays, presentDays, absentDays, halfDays, lateDays, leaveDays, holidayDays, totalOvertimeHours, totalRecords: records.length };
};
/**
 * Overtime formula (standard BD factory):
 *   hourlyRate  = basicSalary / daysInMonth / 11
 *   overtimeAmount = hourlyRate × overtimeHours × 2
 *
 * 11 = দৈনিক কর্মঘণ্টা, 2 = OT multiplier (double)
 */
const calcOvertimeRate = (basicSalary, daysInMonth) => {
    if (daysInMonth <= 0)
        return 0;
    return basicSalary / daysInMonth / 11;
};
/** Compute all salary fields from inputs */
const computeSalary = (params) => {
    const { basicSalary, houseRent, medicalAllowance, transportAllowance, workingDays, presentDays, absentDays, daysInMonth, overtimeHours, eidBonus, allowances, dailyMealCost, deductions, loanDeduction } = params;
    // Per-day rate based on full calendar days in month
    const totalMonthly = basicSalary + houseRent + medicalAllowance + transportAllowance;
    const perDay = daysInMonth > 0 ? totalMonthly / daysInMonth : 0;
    // Gross = উপস্থিত দিনের উপর ভিত্তি করে (32000/31 × presentDays)
    const earnedSalary = perDay * presentDays;
    const absentDeduction = perDay * absentDays; // তথ্যের জন্য সংরক্ষিত, মোট কর্তনে যোগ হবে না
    // OT: মূল বেতন ÷ মাসের দিন ÷ ১১ × OT ঘণ্টা × ২ (পূর্ণ সংখ্যা)
    const overtimeRate = calcOvertimeRate(basicSalary, daysInMonth);
    const overtimeAmount = Math.round(overtimeRate * overtimeHours * 2);
    const mealDeduction = dailyMealCost; // মোট খাবার খরচ সরাসরি
    const grossSalary = earnedSalary + overtimeAmount + eidBonus + allowances;
    const totalDeductions = mealDeduction + deductions + loanDeduction; // absent ইতিমধ্যে gross-এ reflect হয়েছে
    const netSalary = Math.max(0, grossSalary - totalDeductions);
    const r = (v) => Math.round(v * 100) / 100;
    return {
        overtimeRate: r(overtimeRate),
        overtimeAmount: r(overtimeAmount),
        absentDeduction: r(absentDeduction),
        mealDeduction: r(mealDeduction),
        grossSalary: r(grossSalary),
        totalDeductions: r(totalDeductions),
        netSalary: r(netSalary),
    };
};
/* ─── controllers ─── */
const getAll = async (req, res) => {
    try {
        const { employeeId, month, year, fromMonth, fromYear, toMonth, toYear } = req.query;
        const where = { ...req.user?.role !== 'ADMIN' ? { employee: { branchId: req.user?.branchId } } : {} };
        if (employeeId)
            where.employeeId = Number(employeeId);
        // Date range filter
        if (fromMonth && fromYear && toMonth && toYear) {
            const fY = Number(fromYear), fM = Number(fromMonth);
            const tY = Number(toYear), tM = Number(toMonth);
            const orConditions = [];
            for (let y = fY; y <= tY; y++) {
                orConditions.push({ year: y, month: { gte: y === fY ? fM : 1, lte: y === tY ? tM : 12 } });
            }
            where.OR = orConditions;
        }
        else if (month && year) {
            where.month = Number(month);
            where.year = Number(year);
        }
        const payslips = await prisma_1.default.payslip.findMany({
            where,
            include: {
                employee: { select: { name: true, code: true, designation: true, department: true } },
                loan: { select: { loanNumber: true, principalAmount: true, status: true } },
            },
            orderBy: [{ year: 'desc' }, { month: 'desc' }],
        });
        const result = await Promise.all(payslips.map(async (ps) => {
            const agg = await prisma_1.default.payment.aggregate({ where: { payslipId: ps.id }, _sum: { amount: true } });
            const paidViaBank = agg._sum.amount || 0;
            // Salary advances paid to this employee during the payslip month (not linked to any payslip)
            const monthStart = new Date(ps.year, ps.month - 1, 1);
            const monthEnd = new Date(ps.year, ps.month, 1);
            const advAgg = await prisma_1.default.payment.aggregate({
                where: { employeeId: ps.employeeId, payslipId: null, date: { gte: monthStart, lt: monthEnd } },
                _sum: { amount: true },
            });
            const advancePaid = advAgg._sum.amount || 0;
            return { ...ps, paidViaBank, advancePaid, balance: ps.netSalary - paidViaBank - advancePaid };
        }));
        res.json(result);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
const getOne = async (req, res) => {
    try {
        const payslip = await prisma_1.default.payslip.findUnique({
            where: { id: Number(req.params.id) },
            include: { employee: true, loan: { select: { loanNumber: true, principalAmount: true, status: true } } },
        });
        if (!payslip) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const agg = await prisma_1.default.payment.aggregate({ where: { payslipId: payslip.id }, _sum: { amount: true } });
        const paidViaBank = agg._sum.amount || 0;
        const monthStart = new Date(payslip.year, payslip.month - 1, 1);
        const monthEnd = new Date(payslip.year, payslip.month, 1);
        const advAgg = await prisma_1.default.payment.aggregate({
            where: { employeeId: payslip.employeeId, payslipId: null, date: { gte: monthStart, lt: monthEnd } },
            _sum: { amount: true },
        });
        const advancePaid = advAgg._sum.amount || 0;
        res.json({ ...payslip, paidViaBank, advancePaid, balance: payslip.netSalary - paidViaBank - advancePaid });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getOne = getOne;
const create = async (req, res) => {
    try {
        const { employeeId, month, year, basicSalary, houseRent, medicalAllowance, transportAllowance, workingDays, presentDays, absentDays, halfDays, lateDays, leaveDays, overtimeHours, eidBonus, allowances, deductions, loanDeduction, loanId, dailyMealCost, notes, status, paidDate, } = req.body;
        const existing = await prisma_1.default.payslip.findFirst({
            where: { employeeId: Number(employeeId), month: Number(month), year: Number(year) },
        });
        if (existing) {
            res.status(400).json({ message: `এই মাসের জন্য payslip ইতিমধ্যে আছে (${month}/${year})` });
            return;
        }
        const m = Number(month);
        const y = Number(year);
        const basic = Number(basicSalary) || 0;
        const hRent = Number(houseRent) || 0;
        const medical = Number(medicalAllowance) || 0;
        const transport = Number(transportAllowance) || 0;
        const wDays = Number(workingDays) || 0;
        const pDays = Number(presentDays) || 0;
        const aDays = Number(absentDays) || 0;
        const halfD = Number(halfDays) || 0;
        const lateD = Number(lateDays) || 0;
        const leaveD = Number(leaveDays) || 0;
        const otHours = Number(overtimeHours) || 0;
        const eid = Number(eidBonus) || 0;
        const allow = Number(allowances) || 0;
        const deduct = Number(deductions) || 0;
        const loanDed = Number(loanDeduction) || 0;
        const mealCost = Number(dailyMealCost) || 0;
        const dInMonth = getDaysInMonth(m, y);
        const computed = computeSalary({
            basicSalary: basic, houseRent: hRent, medicalAllowance: medical, transportAllowance: transport,
            workingDays: wDays, presentDays: pDays, absentDays: aDays, daysInMonth: dInMonth,
            overtimeHours: otHours,
            eidBonus: eid, allowances: allow,
            dailyMealCost: mealCost, deductions: deduct, loanDeduction: loanDed,
        });
        const payslipNumber = await getNextNumber();
        const date = paidDate ? new Date(paidDate) : new Date();
        const payslip = await prisma_1.default.payslip.create({
            data: {
                payslipNumber, employeeId: Number(employeeId),
                month: m, year: y,
                workingDays: wDays, presentDays: pDays, absentDays: aDays,
                halfDays: halfD, lateDays: lateD, leaveDays: leaveD,
                basicSalary: basic, houseRent: hRent, medicalAllowance: medical, transportAllowance: transport,
                overtimeHours: otHours,
                overtimeRate: computed.overtimeRate, // auto-calculated hourly rate
                overtimeAmount: computed.overtimeAmount,
                eidBonus: eid, allowances: allow,
                mealDeduction: computed.mealDeduction, absentDeduction: computed.absentDeduction,
                deductions: deduct, loanDeduction: loanDed,
                loanId: loanId ? Number(loanId) : null,
                grossSalary: computed.grossSalary, totalDeductions: computed.totalDeductions, netSalary: computed.netSalary,
                status: status || 'Draft',
                paidDate: paidDate ? new Date(paidDate) : null,
                notes,
            },
            include: { employee: { select: { name: true, code: true } }, loan: { select: { loanNumber: true, principalAmount: true, status: true } } },
        });
        if (loanDed > 0 && loanId)
            await syncLoanRepayment(payslip.id, Number(loanId), loanDed, date);
        res.status(201).json(payslip);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.create = create;
const update = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const { basicSalary, houseRent, medicalAllowance, transportAllowance, workingDays, presentDays, absentDays, halfDays, lateDays, leaveDays, overtimeHours, eidBonus, allowances, deductions, loanDeduction, loanId, dailyMealCost, notes, status, paidDate, } = req.body;
        const old = await prisma_1.default.payslip.findUnique({ where: { id } });
        if (!old) {
            res.status(404).json({ message: 'Not found' });
            return;
        }
        const basic = Number(basicSalary) || 0;
        const hRent = Number(houseRent) || 0;
        const medical = Number(medicalAllowance) || 0;
        const transport = Number(transportAllowance) || 0;
        const wDays = Number(workingDays) || 0;
        const pDays = Number(presentDays) || 0;
        const aDays = Number(absentDays) || 0;
        const halfD = Number(halfDays) || 0;
        const lateD = Number(lateDays) || 0;
        const leaveD = Number(leaveDays) || 0;
        const otHours = Number(overtimeHours) || 0;
        const eid = Number(eidBonus) || 0;
        const allow = Number(allowances) || 0;
        const deduct = Number(deductions) || 0;
        const loanDed = Number(loanDeduction) || 0;
        const mealCost = Number(dailyMealCost) || 0;
        const newLoanId = loanId ? Number(loanId) : null;
        const dInMonth = getDaysInMonth(old.month, old.year);
        const computed = computeSalary({
            basicSalary: basic, houseRent: hRent, medicalAllowance: medical, transportAllowance: transport,
            workingDays: wDays, presentDays: pDays, absentDays: aDays, daysInMonth: dInMonth,
            overtimeHours: otHours,
            eidBonus: eid, allowances: allow,
            dailyMealCost: mealCost, deductions: deduct, loanDeduction: loanDed,
        });
        const date = paidDate ? new Date(paidDate) : new Date();
        const payslip = await prisma_1.default.payslip.update({
            where: { id },
            data: {
                workingDays: wDays, presentDays: pDays, absentDays: aDays,
                halfDays: halfD, lateDays: lateD, leaveDays: leaveD,
                basicSalary: basic, houseRent: hRent, medicalAllowance: medical, transportAllowance: transport,
                overtimeHours: otHours,
                overtimeRate: computed.overtimeRate,
                overtimeAmount: computed.overtimeAmount,
                eidBonus: eid, allowances: allow,
                mealDeduction: computed.mealDeduction, absentDeduction: computed.absentDeduction,
                deductions: deduct, loanDeduction: loanDed, loanId: newLoanId,
                grossSalary: computed.grossSalary, totalDeductions: computed.totalDeductions, netSalary: computed.netSalary,
                status, paidDate: paidDate ? new Date(paidDate) : null, notes,
            },
            include: { employee: { select: { name: true, code: true } }, loan: { select: { loanNumber: true, principalAmount: true, status: true } } },
        });
        await syncLoanRepayment(id, newLoanId || old.loanId, loanDed, date);
        if (old.loanId && old.loanId !== newLoanId)
            await recalcLoanStatus(old.loanId);
        res.json(payslip);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.update = update;
const remove = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const ps = await prisma_1.default.payslip.findUnique({ where: { id } });
        if (ps?.loanId) {
            await prisma_1.default.loanRepayment.deleteMany({ where: { payslipId: id } });
            await recalcLoanStatus(ps.loanId);
        }
        await prisma_1.default.payslip.delete({ where: { id } });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
const generateBulk = async (req, res) => {
    try {
        const { month, year } = req.body;
        const m = Number(month);
        const y = Number(year);
        const branchFilter = (0, branchFilter_1.getBranchFilter)(req);
        const employees = await prisma_1.default.employee.findMany({ where: { isActive: true, ...branchFilter } });
        const created = [];
        const skipped = [];
        for (const emp of employees) {
            const existing = await prisma_1.default.payslip.findFirst({ where: { employeeId: emp.id, month: m, year: y } });
            if (existing) {
                skipped.push(emp.name);
                continue;
            }
            // Pull attendance
            const att = await calcFromAttendance(emp.id, m, y);
            const wDays = att.workingDays || getDaysInMonth(m, y);
            const pDays = att.presentDays;
            const aDays = att.absentDays;
            const dInMonth = getDaysInMonth(m, y);
            const computed = computeSalary({
                basicSalary: emp.basicSalary, houseRent: emp.houseRent,
                medicalAllowance: emp.medicalAllowance, transportAllowance: emp.transportAllowance,
                workingDays: wDays, presentDays: pDays, absentDays: aDays, daysInMonth: dInMonth,
                overtimeHours: 0,
                eidBonus: 0, allowances: 0,
                dailyMealCost: emp.dailyMealCost, deductions: 0, loanDeduction: 0,
            });
            const payslipNumber = await getNextNumber();
            const ps = await prisma_1.default.payslip.create({
                data: {
                    payslipNumber, employeeId: emp.id, month: m, year: y,
                    workingDays: wDays, presentDays: att.presentDays, absentDays: att.absentDays,
                    halfDays: att.halfDays, lateDays: att.lateDays, leaveDays: att.leaveDays,
                    basicSalary: emp.basicSalary, houseRent: emp.houseRent,
                    medicalAllowance: emp.medicalAllowance, transportAllowance: emp.transportAllowance,
                    overtimeRate: computed.overtimeRate,
                    mealDeduction: computed.mealDeduction, absentDeduction: computed.absentDeduction,
                    grossSalary: computed.grossSalary, totalDeductions: computed.totalDeductions, netSalary: computed.netSalary,
                    status: 'Draft',
                },
            });
            created.push(ps);
        }
        res.json({ created: created.length, skipped: skipped.length, message: `${created.length}টি payslip তৈরি হয়েছে। ${skipped.length}টি ইতিমধ্যে আছে।` });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.generateBulk = generateBulk;
/** Load attendance summary for a given employee + month, to pre-fill payslip form */
const getAttendanceSummary = async (req, res) => {
    try {
        const { employeeId, month, year } = req.query;
        const att = await calcFromAttendance(Number(employeeId), Number(month), Number(year));
        res.json({ ...att, workingDays: att.workingDays || getDaysInMonth(Number(month), Number(year)) });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAttendanceSummary = getAttendanceSummary;
const getDaysInMonth = (month, year) => new Date(year, month, 0).getDate();
/**
 * Compute per-employee due-salary rows for a month (branch-aware).
 * Reusable by the due-summary route AND the dashboard liabilities figure.
 */
const calcDueRows = async (bf, month, year) => {
    const employees = await prisma_1.default.employee.findMany({
        where: { isActive: true, ...bf },
        orderBy: { name: 'asc' },
    });
    const daysInMonth = getDaysInMonth(month, year);
    const monthStart = new Date(year, month - 1, 1);
    const monthEnd = new Date(year, month, 1);
    const rows = await Promise.all(employees.map(async (e) => {
        const att = await calcFromAttendance(e.id, month, year);
        const totalMonthly = e.basicSalary + e.houseRent + e.medicalAllowance + e.transportAllowance;
        const perDay = daysInMonth > 0 ? totalMonthly / daysInMonth : 0;
        // Advances paid this month (employee payments not linked to a payslip)
        const advAgg = await prisma_1.default.payment.aggregate({
            where: { employeeId: e.id, payslipId: null, date: { gte: monthStart, lt: monthEnd } },
            _sum: { amount: true },
        });
        const advance = advAgg._sum.amount || 0;
        // Existing payslip for this month
        const payslip = await prisma_1.default.payslip.findFirst({ where: { employeeId: e.id, month, year } });
        // A payslip counts as "real" only if it has actual figures. Auto-created/empty
        // payslips (all zero) are ignored so we fall back to live attendance.
        const realPayslip = payslip && (payslip.grossSalary > 0 || payslip.netSalary > 0 || payslip.presentDays > 0);
        let attendanceSalary, overtime, eidBonus, mealCost, paid = 0;
        // Money already paid against this month's payslip (even an empty one may have advances)
        if (payslip) {
            const pAgg = await prisma_1.default.payment.aggregate({ where: { payslipId: payslip.id }, _sum: { amount: true } });
            paid = pAgg._sum.amount || 0;
        }
        let loanDeduction = 0;
        if (realPayslip) {
            // use stored payslip values
            overtime = Math.round(payslip.overtimeAmount);
            eidBonus = Math.round(payslip.eidBonus);
            mealCost = Math.round(payslip.mealDeduction);
            loanDeduction = Math.round(payslip.loanDeduction || 0);
            attendanceSalary = Math.round(payslip.grossSalary - payslip.overtimeAmount - payslip.eidBonus - payslip.allowances);
        }
        else {
            // project from attendance + employee fields
            attendanceSalary = Math.round(perDay * att.presentDays);
            const overtimeRate = calcOvertimeRate(e.basicSalary, daysInMonth);
            overtime = Math.round(overtimeRate * att.totalOvertimeHours * 2);
            eidBonus = 0;
            mealCost = Math.round(e.dailyMealCost * att.presentDays); // উপস্থিত দিনের খাবার খরচ
        }
        // Direct loan repayments this month (from Loans page, not via payslip)
        const directLoanAgg = await prisma_1.default.loanRepayment.aggregate({
            where: {
                loan: { employeeId: e.id },
                payslipId: null,
                date: { gte: monthStart, lt: monthEnd },
            },
            _sum: { amount: true },
        });
        const directLoanRepayment = Math.round(directLoanAgg._sum.amount || 0);
        const totalLoanDeduction = loanDeduction + directLoanRepayment;
        // Net payable = attendance salary + overtime + Eid bonus − meal cost − loan deduction
        const netPayable = attendanceSalary + overtime + eidBonus - mealCost;
        const due = Math.max(0, netPayable - totalLoanDeduction - advance - paid);
        return {
            id: e.id, code: e.code, name: e.name, designation: e.designation || '',
            basicSalary: Math.round(totalMonthly),
            presentDays: att.presentDays,
            overtimeHours: att.totalOvertimeHours,
            attendanceSalary, overtime, eidBonus, mealCost, loanDeduction: totalLoanDeduction, advance, paid, due,
        };
    }));
    // Sort by basic (monthly) salary — highest first
    rows.sort((a, b) => b.basicSalary - a.basicSalary);
    return rows;
};
exports.calcDueRows = calcDueRows;
/**
 * Full detail data for one employee in a month — used by DueSalary detail modals.
 * Returns raw attendance records, advance payments, payslip, and direct loan repayments.
 */
const getEmployeeDetail = async (req, res) => {
    try {
        const employeeId = Number(req.query.employeeId);
        const month = Number(req.query.month);
        const year = Number(req.query.year);
        if (!employeeId || !month || !year) {
            res.status(400).json({ message: 'employeeId, month, year required' });
            return;
        }
        const monthStart = new Date(year, month - 1, 1);
        const monthEnd = new Date(year, month, 1);
        const [attendance, advances, payslip, loanRepayments, employee] = await Promise.all([
            prisma_1.default.attendance.findMany({
                where: { employeeId, date: { gte: monthStart, lt: monthEnd } },
                orderBy: { date: 'asc' },
            }),
            prisma_1.default.payment.findMany({
                where: { employeeId, payslipId: null, date: { gte: monthStart, lt: monthEnd } },
                include: { bankAccount: { select: { name: true } } },
                orderBy: { date: 'asc' },
            }),
            prisma_1.default.payslip.findFirst({
                where: { employeeId, month, year },
                include: { loan: { select: { loanNumber: true, principalAmount: true } } },
            }),
            prisma_1.default.loanRepayment.findMany({
                where: { loan: { employeeId }, payslipId: null, date: { gte: monthStart, lt: monthEnd } },
                include: { loan: { select: { loanNumber: true } } },
                orderBy: { date: 'asc' },
            }),
            prisma_1.default.employee.findUnique({ where: { id: employeeId }, select: { name: true, basicSalary: true, dailyMealCost: true } }),
        ]);
        const daysInMonth = getDaysInMonth(month, year);
        res.json({ employeeId, month, year, daysInMonth, attendance, advances, payslip, loanRepayments, employee });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getEmployeeDetail = getEmployeeDetail;
/**
 * Due-salary summary per employee for a month (branch-aware).
 * Columns: basic (monthly), attendance-based salary, overtime, eid bonus, meal cost, advance, due.
 */
const getDueSummary = async (req, res) => {
    try {
        const now = new Date();
        const month = Number(req.query.month) || (now.getMonth() + 1);
        const year = Number(req.query.year) || now.getFullYear();
        const bf = (0, branchFilter_1.getBranchFilter)(req);
        const rows = await (0, exports.calcDueRows)(bf, month, year);
        const totals = rows.reduce((t, r) => ({
            basicSalary: t.basicSalary + r.basicSalary,
            attendanceSalary: t.attendanceSalary + r.attendanceSalary,
            overtime: t.overtime + r.overtime,
            eidBonus: t.eidBonus + r.eidBonus,
            mealCost: t.mealCost + r.mealCost,
            loanDeduction: t.loanDeduction + r.loanDeduction,
            advance: t.advance + r.advance,
            paid: t.paid + r.paid,
            due: t.due + r.due,
        }), { basicSalary: 0, attendanceSalary: 0, overtime: 0, eidBonus: 0, mealCost: 0, loanDeduction: 0, advance: 0, paid: 0, due: 0 });
        res.json({ month, year, employees: rows, totals });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getDueSummary = getDueSummary;
