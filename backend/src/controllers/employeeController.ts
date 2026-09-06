import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';
import prisma from '../lib/prisma';

const getNextCode = async () => {
  const last = await prisma.employee.findFirst({ orderBy: { id: 'desc' } });
  const num = last ? parseInt(last.code.replace('EMP-', '')) + 1 : 1;
  return `EMP-${String(num).padStart(4, '0')}`;
};

export const getAll = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const employees = await prisma.employee.findMany({
      where: { ...getBranchFilter(req) },
      orderBy: { name: 'asc' },
    });
    res.json(employees);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const getOne = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const employee = await prisma.employee.findUnique({
      where: { id: Number(req.params.id) },
      include: { payslips: { orderBy: [{ year: 'desc' }, { month: 'desc' }] } },
    });
    if (!employee) { res.status(404).json({ message: 'Not found' }); return; }
    res.json(employee);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const create = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, email, phone, address, designation, department, joiningDate,
            basicSalary, houseRent, medicalAllowance, transportAllowance,
            dailyMealCost, overtimeRatePerHour } = req.body;
    const code = await getNextCode();
    const employee = await prisma.employee.create({
      data: {
        code, name, email, phone, address, designation, department,
        joiningDate: joiningDate ? new Date(joiningDate) : null,
        basicSalary:         Number(basicSalary)         || 0,
        houseRent:           Number(houseRent)           || 0,
        medicalAllowance:    Number(medicalAllowance)    || 0,
        transportAllowance:  Number(transportAllowance)  || 0,
        dailyMealCost:       Number(dailyMealCost)       || 0,
        overtimeRatePerHour: Number(overtimeRatePerHour) || 0,
        branchId: getCreateBranchId(req),
      },
    });
    res.status(201).json(employee);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const update = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, email, phone, address, designation, department, joiningDate,
            basicSalary, houseRent, medicalAllowance, transportAllowance,
            dailyMealCost, overtimeRatePerHour, isActive } = req.body;
    const employee = await prisma.employee.update({
      where: { id: Number(req.params.id) },
      data: {
        name, email, phone, address, designation, department,
        joiningDate: joiningDate ? new Date(joiningDate) : null,
        basicSalary:         Number(basicSalary),
        houseRent:           Number(houseRent)           || 0,
        medicalAllowance:    Number(medicalAllowance)    || 0,
        transportAllowance:  Number(transportAllowance)  || 0,
        dailyMealCost:       Number(dailyMealCost)       || 0,
        overtimeRatePerHour: Number(overtimeRatePerHour) || 0,
        isActive,
      },
    });
    res.json(employee);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  const id    = Number(req.params.id);
  const force = req.query.force === 'true';
  try {
    const [payslipCount, paymentCount, loanCount] = await Promise.all([
      prisma.payslip.count({ where: { employeeId: id } }),
      prisma.payment.count({ where: { employeeId: id } }),
      prisma.loan.count({ where: { employeeId: id } }),
    ]);

    const totalUsage = payslipCount + paymentCount + loanCount;

    if (totalUsage === 0) {
      await prisma.employee.delete({ where: { id } });
      res.json({ message: 'deleted' }); return;
    }

    if (!force) {
      res.status(409).json({
        message: 'in_use',
        totalUsage,
        usage: {
          payslip:  payslipCount,
          payment:  paymentCount,
          loan:     loanCount,
        },
      }); return;
    }

    // force=true — cascade delete related records then employee
    await prisma.$transaction(async (tx) => {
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
  } catch (error) {
    res.status(500).json({ message: 'Server error', error });
  }
};
