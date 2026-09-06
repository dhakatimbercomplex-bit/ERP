import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { getBranchFilter, getCreateBranchId } from '../utils/branchFilter';
import prisma from '../lib/prisma';

/* ── GET /attendance?month=&year=&employeeId= ── */
export const getAll = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { month, year, employeeId } = req.query;
    const where: any = { ...getBranchFilter(req) };

    if (employeeId) where.employeeId = Number(employeeId);
    if (month && year) {
      const m = Number(month); const y = Number(year);
      where.date = {
        gte: new Date(y, m - 1, 1),
        lt:  new Date(y, m, 1),
      };
    }

    const records = await prisma.attendance.findMany({
      where,
      include: { employee: { select: { id: true, name: true, code: true, designation: true } } },
      orderBy: [{ date: 'asc' }, { employeeId: 'asc' }],
    });
    res.json(records);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

/* ── GET /attendance/summary?month=&year=&employeeId= ── */
export const getSummary = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { month, year, employeeId } = req.query;
    const m = Number(month); const y = Number(year);

    const where: any = {
      ...getBranchFilter(req),
      date: { gte: new Date(y, m - 1, 1), lt: new Date(y, m, 1) },
    };
    if (employeeId) where.employeeId = Number(employeeId);

    const records = await prisma.attendance.findMany({ where });

    // Group by employee
    const map: Record<number, Record<string, number>> = {};
    for (const r of records) {
      if (!map[r.employeeId]) map[r.employeeId] = { Present: 0, Absent: 0, Late: 0, HalfDay: 0, Holiday: 0, Leave: 0 };
      map[r.employeeId][r.status] = (map[r.employeeId][r.status] || 0) + 1;
    }

    res.json(map);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

/* ── POST /attendance  (upsert single day) ── */
export const upsert = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { employeeId, date, status, overtimeHours, checkIn, checkOut, notes } = req.body;
    const dateObj = new Date(date);
    dateObj.setUTCHours(0, 0, 0, 0);
    const ot = Number(overtimeHours) || 0;

    const record = await prisma.attendance.upsert({
      where: { employeeId_date: { employeeId: Number(employeeId), date: dateObj } },
      create: {
        employeeId:    Number(employeeId),
        date:          dateObj,
        status:        status || 'Present',
        overtimeHours: ot,
        checkIn:       checkIn  || null,
        checkOut:      checkOut || null,
        notes:         notes    || null,
        branchId:      getCreateBranchId(req),
      },
      update: {
        status:        status || 'Present',
        overtimeHours: ot,
        checkIn:       checkIn  || null,
        checkOut:      checkOut || null,
        notes:         notes    || null,
      },
      include: { employee: { select: { id: true, name: true, code: true } } },
    });
    res.json(record);
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

/* ── POST /attendance/bulk  (mark all employees for a date) ── */
export const bulkMark = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { date, records } = req.body;
    // records: Array<{ employeeId, status, checkIn?, checkOut?, notes? }>
    const dateObj = new Date(date);
    dateObj.setUTCHours(0, 0, 0, 0);
    const branchId = getCreateBranchId(req);

    const results = await Promise.all(
      (records as any[]).map(r =>
        prisma.attendance.upsert({
          where: { employeeId_date: { employeeId: Number(r.employeeId), date: dateObj } },
          create: { employeeId: Number(r.employeeId), date: dateObj, status: r.status || 'Present', checkIn: r.checkIn || null, checkOut: r.checkOut || null, notes: r.notes || null, branchId },
          update: { status: r.status || 'Present', checkIn: r.checkIn || null, checkOut: r.checkOut || null, notes: r.notes || null },
        })
      )
    );
    res.json({ count: results.length, message: `${results.length} records saved` });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};

/* ── DELETE /attendance/:id ── */
export const remove = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    await prisma.attendance.delete({ where: { id: Number(req.params.id) } });
    res.json({ message: 'Deleted' });
  } catch (error) { res.status(500).json({ message: 'Server error', error }); }
};
