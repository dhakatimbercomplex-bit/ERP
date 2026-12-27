import { Request, Response } from 'express';
import prisma from '../lib/prisma';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';

/* ─── helpers ─── */

const getNextNumber = async () => {
  const last = await prisma.payslip.findFirst({ orderBy: { id: 'desc' } });
  const num = last ? parseInt(last.payslipNumber.replace('PAY-', '')) + 1 : 1;
  return `PAY-${String(num).padStart(5, '0')}`;
};

const getNextRepaymentNumber = async () => {
  const last = await prisma.loanRepayment.findFirst({ orderBy: { id: 'desc' } });
  const num = last ? parseInt(last.repaymentNumber.replace('RPAY-', '')) + 1 : 1;
  return `RPAY-${String(num).padStart(5, '0')}`;
};

const syncLoanRepayment = async (payslipId: number, loanId: number | null, loanDeduction: number, date: Date) => {
  await prisma.loanRepayment.deleteMany({ where: { payslipId } });
  if (loanId && loanDeduction > 0) {
    const repaymentNumber = await getNextRepaymentNumber();
    await prisma.loanRepayment.create({
      data: { repaymentNumber, loanId, payslipId, date, amount: loanDeduction, principal: loanDeduction, interest: 0, description: 'Salary deduction' },
    });
    await recalcLoanStatus(loanId);
  } else if (loanId) {
    await recalcLoanStatus(loanId);
  }
};

const recalcLoanStatus = async (loanId: number) => {
  const [allRepayments, loan] = await Promise.all([
    prisma.loanRepayment.findMany({ where: { loanId } }),
    prisma.loan.findUnique({ where: { id: loanId } }),
  ]);
  if (!loan) return;
  const totalPaid = allRepayments.reduce((s, r) => s + r.principal, 0);
  const newStatus = totalPaid >= loan.principalAmount - 0.01 ? 'Paid' : totalPaid > 0 ? 'Partial' : 'Active';
  await prisma.loan.update({ where: { id: loanId }, data: { status: newStatus } });
};

/** Calculate attendance-based totals from Attendance records for a given employee/month/year */
const calcFromAttendance = async (employeeId: number, month: number, year: number) => {
  const records = await prisma.attendance.findMany({
    where: {
      employeeId,
      date: { gte: new Date(year, month - 1, 1), lt: new Date(year, month, 1) },
    },
  });
  let presentDays = 0, absentDays = 0, halfDays = 0, lateDays = 0, leaveDays = 0, holidayDays = 0;
  let totalOvertimeHours = 0;
  const recordedDates = new Set<string>();

  for (const r of records) {
    // তারিখ key (YYYY-MM-DD) সংরক্ষণ করি
    const d = new Date(r.date);
    const dateKey = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    recordedDates.add(dateKey);

    if      (r.status === 'Present')  { presentDays++; }
    else if (r.status === 'Absent')   { absentDays++; }
    else if (r.status === 'HalfDay')  { halfDays++;    presentDays += 0.5; absentDays += 0.5; }
    else if (r.status === 'Late')     { lateDays++;    presentDays++; }
    else if (r.status === 'Leave')    { leaveDays++;   presentDays++; } // অনুমোদিত ছুটি = বেতন পাবে
    else if (r.status === 'Holiday')  { holidayDays++; presentDays++; } // সরকারি ছুটি = বেতন পাবে
    totalOvertimeHours += r.overtimeHours || 0;
  }

  // শুক্রবার (সাপ্তাহিক ছুটি) = বেতন পাবেন — attendance record না থাকলেও auto যোগ হবে
  let autoFridays = 0;
  if (records.length > 0) {
    const dates = records.map(r => new Date(r.date));
    const startDate = new Date(Math.min(...dates.map(d => d.getTime())));
    const endDate   = new Date(Math.max(...dates.map(d => d.getTime())));

    for (let cur = new Date(startDate); cur <= endDate; cur.setDate(cur.getDate() + 1)) {
      if (cur.getDay() === 5) { // 5 = শুক্রবার
        const key = `${cur.getFullYear()}-${String(cur.getMonth()+1).padStart(2,'0')}-${String(cur.getDate()).padStart(2,'0')}`;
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
const calcOvertimeRate = (basicSalary: number, daysInMonth: number): number => {
  if (daysInMonth <= 0) return 0;
  return basicSalary / daysInMonth / 11;
};

/** Compute all salary fields from inputs */
const computeSalary = (params: {
  basicSalary: number; houseRent: number; medicalAllowance: number; transportAllowance: number;
  workingDays: number; presentDays: number; absentDays: number;
  daysInMonth: number;
  overtimeHours: number;
  eidBonus: number; allowances: number;
  dailyMealCost: number; deductions: number; loanDeduction: number; weeklyLoanDeduction?: number;
}) => {
  const { basicSalary, houseRent, medicalAllowance, transportAllowance,
          workingDays, presentDays, absentDays, daysInMonth,
          overtimeHours, eidBonus, allowances,
          dailyMealCost, deductions, loanDeduction, weeklyLoanDeduction = 0 } = params;

  // Per-day rate based on full calendar days in month
  const totalMonthly = basicSalary + houseRent + medicalAllowance + transportAllowance;
  const perDay = daysInMonth > 0 ? totalMonthly / daysInMonth : 0;

  // Gross = উপস্থিত দিনের উপর ভিত্তি করে (32000/31 × presentDays)
  const earnedSalary = perDay * presentDays;
  const absentDeduction = perDay * absentDays; // তথ্যের জন্য সংরক্ষিত, মোট কর্তনে যোগ হবে না

  // OT: মূল বেতন ÷ মাসের দিন ÷ ১১ × OT ঘণ্টা × ২ (পূর্ণ সংখ্যা)
  const overtimeRate   = calcOvertimeRate(basicSalary, daysInMonth);
  const overtimeAmount = Math.round(overtimeRate * overtimeHours * 2);

  const mealDeduction = dailyMealCost; // মোট খাবার খরচ সরাসরি

  const grossSalary    = earnedSalary + overtimeAmount + eidBonus + allowances;
  const totalDeductions = mealDeduction + deductions + loanDeduction + weeklyLoanDeduction; // absent ইতিমধ্যে gross-এ reflect হয়েছে
  const netSalary      = Math.max(0, grossSalary - totalDeductions);

  const r = (v: number) => Math.round(v * 100) / 100;
  return {
    overtimeRate:    r(overtimeRate),
    overtimeAmount:  r(overtimeAmount),
    absentDeduction: r(absentDeduction),
    mealDeduction:   r(mealDeduction),
    grossSalary:     r(grossSalary),
    totalDeductions: r(totalDeductions),
    netSalary:       r(netSalary),
  };
};

/* ─── controllers ─── */

export const getAll = async (req: Request, res: Response): Promise<void> => {
  try {
    const { employeeId, month, year, fromMonth, fromYear, toMonth, toYear } = req.query;
    const where: any = { ...(req as AuthRequest).user?.role !== 'ADMIN' ? { employee: { branchId: (req as AuthRequest).user?.branchId } } : {} };
    if (employeeId) where.employeeId = Number(employeeId);

    // Date range filter
    if (fromMonth && fromYear && toMonth && toYear) {
      const fY = Number(fromYear), fM = Number(fromMonth);
      const tY = Number(toYear),   tM = Number(toMonth);
      const orConditions: any[] = [];
      for (let y = fY; y <= tY; y++) {
        orConditions.push({ year: y, month: { gte: y === fY ? fM : 1, lte: y === tY ? tM : 12 } });
      }
      where.OR = orConditions;
    } else if (month && year) {
      where.month = Number(month);
      where.year  = Number(year);
    }

    const payslips = await prisma.payslip.findMany({
      where,
      include: {
        employee: { select: { name: true, code: true, designation: true, department: true } },
        loan:     { select: { loanNumber: true, principalAmount: true, status: true } },
      },
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
    });

    const result = await Promise.all(payslips.map(async (ps) => {
      const agg = await prisma.payment.aggregate({ where: { payslipId: ps.id }, _sum: { amount: true } });
      const paidViaBank = agg._sum.amount || 0;
      return { ...ps, paidViaBank, balance: ps.netSalary - paidViaBank };
    }));

    res.json(result);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getOne = async (req: Request, res: Response): Promise<void> => {
  try {
    const payslip = await prisma.payslip.findUnique({
      where: { id: Number(req.params.id) },
      include: { employee: true, loan: { select: { loanNumber: true, principalAmount: true, status: true } } },
    });
    if (!payslip) { res.status(404).json({ message: 'Not found' }); return; }
    res.json(payslip);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const create = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      employeeId, month, year,
      basicSalary, houseRent, medicalAllowance, transportAllowance,
      workingDays, presentDays, absentDays, halfDays, lateDays, leaveDays,
      overtimeHours,
      eidBonus, allowances, deductions, loanDeduction, loanId,
      dailyMealCost, notes, status, paidDate, weeklyLoanDeduction,
    } = req.body;

    const existing = await prisma.payslip.findFirst({
      where: { employeeId: Number(employeeId), month: Number(month), year: Number(year) },
    });
    if (existing) {
      res.status(400).json({ message: `এই মাসের জন্য payslip ইতিমধ্যে আছে (${month}/${year})` });
      return;
    }

    const m       = Number(month); const y = Number(year);
    const basic   = Number(basicSalary)        || 0;
    const hRent   = Number(houseRent)           || 0;
    const medical = Number(medicalAllowance)    || 0;
    const transport= Number(transportAllowance) || 0;
    const wDays   = Number(workingDays)         || 0;
    const pDays   = Number(presentDays)         || 0;
    const aDays   = Number(absentDays)          || 0;
    const halfD   = Number(halfDays)            || 0;
    const lateD   = Number(lateDays)            || 0;
    const leaveD  = Number(leaveDays)           || 0;
    const otHours = Number(overtimeHours)       || 0;
    const eid     = Number(eidBonus)            || 0;
    const allow   = Number(allowances)          || 0;
    const deduct  = Number(deductions)          || 0;
    const loanDed = Number(loanDeduction)       || 0;
    const weeklyLoanDed = Number(weeklyLoanDeduction || 0);
    const mealCost= Number(dailyMealCost)       || 0;
    const dInMonth= getDaysInMonth(m, y);

    const computed = computeSalary({
      basicSalary: basic, houseRent: hRent, medicalAllowance: medical, transportAllowance: transport,
      workingDays: wDays, presentDays: pDays, absentDays: aDays, daysInMonth: dInMonth,
      overtimeHours: otHours,
      eidBonus: eid, allowances: allow,
      dailyMealCost: mealCost, deductions: deduct, loanDeduction: loanDed, weeklyLoanDeduction: weeklyLoanDed,
    });

    const payslipNumber = await getNextNumber();
    const date = paidDate ? new Date(paidDate) : new Date();

    const payslip = await prisma.payslip.create({
      data: {
        payslipNumber, employeeId: Number(employeeId),
        month: m, year: y,
        workingDays: wDays, presentDays: pDays, absentDays: aDays,
        halfDays: halfD, lateDays: lateD, leaveDays: leaveD,
        basicSalary: basic, houseRent: hRent, medicalAllowance: medical, transportAllowance: transport,
        overtimeHours: otHours,
        overtimeRate: computed.overtimeRate,   // auto-calculated hourly rate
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

    if (loanDed > 0 && loanId) await syncLoanRepayment(payslip.id, Number(loanId), loanDed, date);
    res.status(201).json(payslip);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const update = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    const {
      basicSalary, houseRent, medicalAllowance, transportAllowance,
      workingDays, presentDays, absentDays, halfDays, lateDays, leaveDays,
      overtimeHours,
      eidBonus, allowances, deductions, loanDeduction, loanId,
      dailyMealCost, notes, status, paidDate, weeklyLoanDeduction,
    } = req.body;

    const old = await prisma.payslip.findUnique({ where: { id } });
    if (!old) { res.status(404).json({ message: 'Not found' }); return; }

    const basic    = Number(basicSalary)        || 0;
    const hRent    = Number(houseRent)           || 0;
    const medical  = Number(medicalAllowance)    || 0;
    const transport= Number(transportAllowance)  || 0;
    const wDays    = Number(workingDays)         || 0;
    const pDays    = Number(presentDays)         || 0;
    const aDays    = Number(absentDays)          || 0;
    const halfD    = Number(halfDays)            || 0;
    const lateD    = Number(lateDays)            || 0;
    const leaveD   = Number(leaveDays)           || 0;
    const otHours  = Number(overtimeHours)       || 0;
    const eid      = Number(eidBonus)            || 0;
    const allow    = Number(allowances)          || 0;
    const deduct   = Number(deductions)          || 0;
    const loanDed  = Number(loanDeduction)       || 0;
    const weeklyLoanDed = Number(weeklyLoanDeduction || 0);
    const mealCost = Number(dailyMealCost)       || 0;
    const newLoanId= loanId ? Number(loanId) : null;
    const dInMonth = getDaysInMonth(old.month, old.year);

    const computed = computeSalary({
      basicSalary: basic, houseRent: hRent, medicalAllowance: medical, transportAllowance: transport,
      workingDays: wDays, presentDays: pDays, absentDays: aDays, daysInMonth: dInMonth,
      overtimeHours: otHours,
      eidBonus: eid, allowances: allow,
      dailyMealCost: mealCost, deductions: deduct, loanDeduction: loanDed, weeklyLoanDeduction: weeklyLoanDed,
    });

    const date = paidDate ? new Date(paidDate) : new Date();

    const payslip = await prisma.payslip.update({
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
    if (old.loanId && old.loanId !== newLoanId) await recalcLoanStatus(old.loanId);

    res.json(payslip);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const remove = async (req: Request, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    const ps = await prisma.payslip.findUnique({ where: { id } });
    if (ps?.loanId) {
      await prisma.loanRepayment.deleteMany({ where: { payslipId: id } });
      await recalcLoanStatus(ps.loanId);
    }
    await prisma.payslip.delete({ where: { id } });
    res.json({ message: 'Deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const generateBulk = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { month, year } = req.body;
    const m = Number(month); const y = Number(year);
    const branchFilter = getBranchFilter(req);
    const employees = await prisma.employee.findMany({ where: { isActive: true, ...branchFilter } });
    const created: any[] = []; const skipped: string[] = [];

    for (const emp of employees) {
      const existing = await prisma.payslip.findFirst({ where: { employeeId: emp.id, month: m, year: y } });
      if (existing) { skipped.push(emp.name); continue; }

      // Pull attendance
      const att = await calcFromAttendance(emp.id, m, y);
      const wDays    = att.workingDays || getDaysInMonth(m, y);
      const pDays    = att.presentDays;
      const aDays    = att.absentDays;

      const dInMonth = getDaysInMonth(m, y);
      const baseComputed = computeSalary({
        basicSalary: emp.basicSalary, houseRent: emp.houseRent,
        medicalAllowance: emp.medicalAllowance, transportAllowance: emp.transportAllowance,
        workingDays: wDays, presentDays: pDays, absentDays: aDays, daysInMonth: dInMonth,
        overtimeHours: 0,
        eidBonus: 0, allowances: 0,
        dailyMealCost: emp.dailyMealCost, deductions: 0, loanDeduction: 0,
      });

      // Active loans with weekly deduction for this employee — auto-deduct from this month's salary
      const weeklyLoans = await prisma.loan.findMany({
        where: { employeeId: emp.id, status: { not: 'Paid' }, weeklyDeduction: { gt: 0 } },
        orderBy: { id: 'asc' },
      });

      let remainingNet = baseComputed.netSalary;
      let totalWeeklyDeduction = 0;
      const repaymentCreations: { loan: any; deduct: number; newCarryover: number }[] = [];

      for (const loan of weeklyLoans) {
        if (remainingNet <= 0) break;
        const dueThisMonth = Number(loan.weeklyDeduction) + Number(loan.weeklyCarryover || 0);
        if (dueThisMonth <= 0) continue;
        const deduct = Math.min(dueThisMonth, remainingNet);
        remainingNet -= deduct;
        totalWeeklyDeduction += deduct;
        repaymentCreations.push({ loan, deduct, newCarryover: dueThisMonth - deduct });
      }

      const computed = computeSalary({
        basicSalary: emp.basicSalary, houseRent: emp.houseRent,
        medicalAllowance: emp.medicalAllowance, transportAllowance: emp.transportAllowance,
        workingDays: wDays, presentDays: pDays, absentDays: aDays, daysInMonth: dInMonth,
        overtimeHours: 0,
        eidBonus: 0, allowances: 0,
        dailyMealCost: emp.dailyMealCost, deductions: 0, loanDeduction: 0, weeklyLoanDeduction: totalWeeklyDeduction,
      });

      const payslipNumber = await getNextNumber();
      const ps = await prisma.payslip.create({
        data: {
          payslipNumber, employeeId: emp.id, month: m, year: y,
          workingDays: wDays, presentDays: att.presentDays, absentDays: att.absentDays,
          halfDays: att.halfDays, lateDays: att.lateDays, leaveDays: att.leaveDays,
          basicSalary: emp.basicSalary, houseRent: emp.houseRent,
          medicalAllowance: emp.medicalAllowance, transportAllowance: emp.transportAllowance,
          overtimeRate: computed.overtimeRate,
          mealDeduction: computed.mealDeduction, absentDeduction: computed.absentDeduction,
          grossSalary: computed.grossSalary, totalDeductions: computed.totalDeductions, netSalary: computed.netSalary,
          loanDeduction: totalWeeklyDeduction,
          status: 'Draft',
        },
      });

      // Create LoanRepayment records (dated this month) + carry over any unpaid portion
      const date = new Date();
      for (const { loan, deduct, newCarryover } of repaymentCreations) {
        if (deduct <= 0) continue;
        const repaymentNumber = await getNextRepaymentNumber();
        await prisma.loanRepayment.create({
          data: { repaymentNumber, loanId: loan.id, payslipId: ps.id, date, amount: deduct, principal: deduct, interest: 0, description: 'সাপ্তাহিক লোন কর্তন' },
        });
        await prisma.loan.update({ where: { id: loan.id }, data: { weeklyCarryover: newCarryover } });
        await recalcLoanStatus(loan.id);
      }

      // Link primary loan to payslip
      if (repaymentCreations.length > 0) {
        await prisma.payslip.update({ where: { id: ps.id }, data: { loanId: repaymentCreations[0].loan.id } });
      }

      created.push(ps);
    }

    res.json({ created: created.length, skipped: skipped.length, message: `${created.length}টি payslip তৈরি হয়েছে। ${skipped.length}টি ইতিমধ্যে আছে।` });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

/** Load attendance summary for a given employee + month, to pre-fill payslip form */
export const getAttendanceSummary = async (req: Request, res: Response): Promise<void> => {
  try {
    const { employeeId, month, year } = req.query;
    const att = await calcFromAttendance(Number(employeeId), Number(month), Number(year));
    res.json({ ...att, workingDays: att.workingDays || getDaysInMonth(Number(month), Number(year)) });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

const getDaysInMonth = (month: number, year: number) => new Date(year, month, 0).getDate();
