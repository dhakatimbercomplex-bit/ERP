"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.remove = exports.bulkMark = exports.upsert = exports.getSummary = exports.getAll = void 0;
const branchFilter_1 = require("../utils/branchFilter");
const prisma_1 = __importDefault(require("../lib/prisma"));
/* ── GET /attendance?month=&year=&employeeId= ── */
const getAll = async (req, res) => {
    try {
        const { month, year, employeeId } = req.query;
        const where = { ...(0, branchFilter_1.getBranchFilter)(req) };
        if (employeeId)
            where.employeeId = Number(employeeId);
        if (month && year) {
            const m = Number(month);
            const y = Number(year);
            where.date = {
                gte: new Date(y, m - 1, 1),
                lt: new Date(y, m, 1),
            };
        }
        const records = await prisma_1.default.attendance.findMany({
            where,
            include: { employee: { select: { id: true, name: true, code: true, designation: true } } },
            orderBy: [{ date: 'asc' }, { employeeId: 'asc' }],
        });
        res.json(records);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getAll = getAll;
/* ── GET /attendance/summary?month=&year=&employeeId= ── */
const getSummary = async (req, res) => {
    try {
        const { month, year, employeeId } = req.query;
        const m = Number(month);
        const y = Number(year);
        const where = {
            ...(0, branchFilter_1.getBranchFilter)(req),
            date: { gte: new Date(y, m - 1, 1), lt: new Date(y, m, 1) },
        };
        if (employeeId)
            where.employeeId = Number(employeeId);
        const records = await prisma_1.default.attendance.findMany({ where });
        // Group by employee
        const map = {};
        for (const r of records) {
            if (!map[r.employeeId])
                map[r.employeeId] = { Present: 0, Absent: 0, Late: 0, HalfDay: 0, Holiday: 0, Leave: 0 };
            map[r.employeeId][r.status] = (map[r.employeeId][r.status] || 0) + 1;
        }
        res.json(map);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.getSummary = getSummary;
/* ── POST /attendance  (upsert single day) ── */
const upsert = async (req, res) => {
    try {
        const { employeeId, date, status, overtimeHours, checkIn, checkOut, notes } = req.body;
        const dateObj = new Date(date);
        dateObj.setUTCHours(0, 0, 0, 0);
        const ot = Number(overtimeHours) || 0;
        const record = await prisma_1.default.attendance.upsert({
            where: { employeeId_date: { employeeId: Number(employeeId), date: dateObj } },
            create: {
                employeeId: Number(employeeId),
                date: dateObj,
                status: status || 'Present',
                overtimeHours: ot,
                checkIn: checkIn || null,
                checkOut: checkOut || null,
                notes: notes || null,
                branchId: (0, branchFilter_1.getCreateBranchId)(req),
            },
            update: {
                status: status || 'Present',
                overtimeHours: ot,
                checkIn: checkIn || null,
                checkOut: checkOut || null,
                notes: notes || null,
            },
            include: { employee: { select: { id: true, name: true, code: true } } },
        });
        res.json(record);
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.upsert = upsert;
/* ── POST /attendance/bulk  (mark all employees for a date) ── */
const bulkMark = async (req, res) => {
    try {
        const { date, records } = req.body;
        // records: Array<{ employeeId, status, checkIn?, checkOut?, notes? }>
        const dateObj = new Date(date);
        dateObj.setUTCHours(0, 0, 0, 0);
        const branchId = (0, branchFilter_1.getCreateBranchId)(req);
        const results = await Promise.all(records.map(r => prisma_1.default.attendance.upsert({
            where: { employeeId_date: { employeeId: Number(r.employeeId), date: dateObj } },
            create: { employeeId: Number(r.employeeId), date: dateObj, status: r.status || 'Present', checkIn: r.checkIn || null, checkOut: r.checkOut || null, notes: r.notes || null, branchId },
            update: { status: r.status || 'Present', checkIn: r.checkIn || null, checkOut: r.checkOut || null, notes: r.notes || null },
        })));
        res.json({ count: results.length, message: `${results.length} records saved` });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.bulkMark = bulkMark;
/* ── DELETE /attendance/:id ── */
const remove = async (req, res) => {
    try {
        await prisma_1.default.attendance.delete({ where: { id: Number(req.params.id) } });
        res.json({ message: 'Deleted' });
    }
    catch (error) {
        res.status(500).json({ message: 'Server error', error });
    }
};
exports.remove = remove;
