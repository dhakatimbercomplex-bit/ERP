import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';
import prisma from '../lib/prisma';
import multer from 'multer';
import path from 'path';
import { supabase } from '../lib/supabase';

const storage = multer.memoryStorage();
export const uploadMiddleware = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (_req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp|pdf|doc|docx/;
    cb(null, allowed.test(path.extname(file.originalname).toLowerCase()) || allowed.test(file.mimetype));
  },
}).single('attachment');

export const uploadAttachment = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    if (!req.file) { res.status(400).json({ message: 'No file uploaded' }); return; }

    const existing = await prisma.employee.findUnique({ where: { id } });
    if (existing?.attachmentPath && !existing.attachmentPath.startsWith('http')) {
      const parts = existing.attachmentPath.split('/');
      const fileName = parts[parts.length - 1];
      await supabase.storage.from('uploads').remove([`employees/${fileName}`]);
    }

    const fileExt = path.extname(req.file.originalname);
    const fileName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from('uploads')
      .upload(`employees/${fileName}`, req.file.buffer, {
        contentType: req.file.mimetype,
      });

    if (uploadError) throw uploadError;

    const { data: publicUrlData } = supabase.storage
      .from('uploads')
      .getPublicUrl(`employees/${fileName}`);

    const employee = await prisma.employee.update({
      where: { id },
      data: {
        attachmentName: req.file.originalname,
        attachmentPath: publicUrlData.publicUrl,
      },
    });
    res.json({ attachmentName: employee.attachmentName, attachmentPath: employee.attachmentPath });
  } catch (error: any) { console.error('uploadAttachment error:', error); res.status(500).json({ message: 'Server error', error: { msg: error.message } }); }
};

export const deleteAttachment = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const id = Number(req.params.id);
    const employee = await prisma.employee.findUnique({ where: { id } });
    if (!employee) { res.status(404).json({ message: 'Not found' }); return; }

    if (employee.attachmentPath) {
      const urlParts = employee.attachmentPath.split('/');
      const bucketIndex = urlParts.indexOf('uploads');
      if (bucketIndex !== -1) {
        const filePath = urlParts.slice(bucketIndex + 1).join('/');
        await supabase.storage.from('uploads').remove([filePath]);
      }
    }
    await prisma.employee.update({
      where: { id },
      data: { attachmentName: null, attachmentPath: null },
    });
    res.json({ message: 'Attachment deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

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
