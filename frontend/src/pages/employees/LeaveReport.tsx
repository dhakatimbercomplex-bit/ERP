import React, { useEffect, useState, useCallback } from 'react';
import { Printer, ChevronLeft, ChevronRight } from 'lucide-react';

import api from '../../api/axios';

interface AttendanceRecord {
  id: number;
  employeeId: number;
  date: string;
  status: string;
  overtimeHours: number;
  remarks: string | null;
  employee: { id: number; name: string; code: string; designation: string | null };
}

const MONTHS = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: ['January','February','March','April','May','June','July','August','September','October','November','December'][i] }));
const CURRENT_YEAR = new Date().getFullYear();

// status -> short code for the day grid
const CODE: Record<string, string> = {
  Present: 'P', Late: 'L', Leave: 'LV', Holiday: 'H', HalfDay: 'Hd', Absent: 'A',
};
const CELL: Record<string, string> = {
  Present: 'bg-green-100 text-green-700',
  Late:    'bg-yellow-100 text-yellow-700',
  Leave:   'bg-purple-100 text-purple-700',
  Holiday: 'bg-blue-100 text-blue-700',
  HalfDay: 'bg-orange-100 text-orange-700',
  Absent:  'bg-red-100 text-red-700',
};

interface EmpRow {
  employee: { id: number; name: string; code: string; designation: string | null };
  days: Record<string, AttendanceRecord>; // date -> record
  present: number;
  late: number;
  halfDay: number;
  leave: number;
  holiday: number;
  absent: number;
}

export default function LeaveReport() {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [rows, setRows] = useState<EmpRow[]>([]);
  const [loading, setLoading] = useState(true);

  const daysInMonth = new Date(year, month, 0).getDate();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/attendance', { params: { month, year } });
      const list = (res.data || []) as AttendanceRecord[];
      const map = new Map<number, EmpRow>();
      for (const r of list) {
        let row = map.get(r.employeeId);
        if (!row) {
          row = { employee: r.employee, days: {}, present: 0, late: 0, halfDay: 0, leave: 0, holiday: 0, absent: 0 };
          map.set(r.employeeId, row);
        }
        const key = new Date(r.date).toISOString().slice(0, 10);
        row.days[key] = r;
        switch (r.status) {
          case 'Present': row.present++; break;
          case 'Late': row.late++; break;
          case 'HalfDay': row.halfDay++; break;
          case 'Leave': row.leave++; break;
          case 'Holiday': row.holiday++; break;
          case 'Absent': row.absent++; break;
        }
      }
      setRows(Array.from(map.values()).sort((a, b) => a.employee.name.localeCompare(b.employee.name)));
    } catch { /* ignore */ }
    setLoading(false);
  }, [month, year]);

  useEffect(() => { load(); }, [load]);

  const dayCols = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const totalPresent = rows.reduce((s, r) => s + r.present + r.late + r.holiday, 0);
  const totalAbsent = rows.reduce((s, r) => s + r.absent, 0);
  const totalLeave = rows.reduce((s, r) => s + r.leave, 0);

  const changeMonth = (delta: number) => {
    let m = month + delta;
    let y = year;
    if (m < 1) { m = 12; y--; }
    if (m > 12) { m = 1; y++; }
    setMonth(m); setYear(y);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Leave / Attendance Report</h1>
          <p className="text-sm text-gray-500 mt-1">Monthly attendance report — {MONTHS[month - 1].label} {year}</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-lg px-3 py-2">
            <button onClick={() => changeMonth(-1)} className="text-gray-500 hover:text-gray-800"><ChevronLeft className="w-4 h-4" /></button>
            <select value={month} onChange={(e) => setMonth(Number(e.target.value))}
              className="border-0 text-sm focus:ring-0 w-28 bg-transparent">
              {MONTHS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
            <select value={year} onChange={(e) => setYear(Number(e.target.value))}
              className="border-0 text-sm focus:ring-0 w-20 bg-transparent">
              {Array.from({ length: 5 }, (_, i) => CURRENT_YEAR - 1 - i).map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
            <button onClick={() => changeMonth(1)} className="text-gray-500 hover:text-gray-800"><ChevronRight className="w-4 h-4" /></button>
          </div>
          <button onClick={() => window.print()}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition-colors print:hidden">
            <Printer className="w-4 h-4" /> Print
          </button>
        </div>
      </div>

      <div className="hidden print:block">
        <h1 className="text-lg font-bold">Attendance Report — {MONTHS[month - 1].label} {year}</h1>
        <p className="text-sm text-gray-500">Generated {new Date().toLocaleDateString('en-GB')}</p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-sm text-gray-500">Total Present</p>
          <p className="text-2xl font-bold text-green-600 mt-1">{totalPresent}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-sm text-gray-500">Total Absent</p>
          <p className="text-2xl font-bold text-red-600 mt-1">{totalAbsent}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-sm text-gray-500">Total Leave</p>
          <p className="text-2xl font-bold text-purple-600 mt-1">{totalLeave}</p>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden print:border">
        <div className="overflow-x-auto">
          <table className="text-xs min-w-max">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200 text-gray-600">
                <th className="sticky left-0 bg-gray-50 text-left px-3 py-2 font-semibold min-w-[160px]">Employee</th>
                {dayCols.map((d) => (
                  <th key={d} className="px-1 py-2 font-semibold text-center w-6 min-w-[22px]">{d}</th>
                ))}
                <th className="px-2 py-2 font-semibold text-center w-10">P</th>
                <th className="px-2 py-2 font-semibold text-center w-10">A</th>
                <th className="px-2 py-2 font-semibold text-center w-10">LV</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr><td colSpan={dayCols.length + 4} className="px-4 py-8 text-center text-gray-400">Loading...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={dayCols.length + 4} className="px-4 py-8 text-center text-gray-400">No attendance records for {MONTHS[month - 1].label} {year}</td></tr>
              ) : rows.map((r) => (
                <tr key={r.employee.id} className="hover:bg-gray-50">
                  <td className="sticky left-0 bg-white px-3 py-2">
                    <div className="font-medium text-gray-900 whitespace-nowrap">{r.employee.name}</div>
                    <div className="text-gray-400">{r.employee.code}</div>
                  </td>
                  {dayCols.map((d) => {
                    const key = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                    const rec = r.days[key];
                    if (!rec) return <td key={d} className="px-1 py-2 text-center text-gray-200">·</td>;
                    return (
                      <td key={d} className={`px-1 py-2 text-center font-medium ${CELL[rec.status] || ''}`}
                        title={`${rec.status}${rec.overtimeHours ? ` +${rec.overtimeHours}h OT` : ''}`}>
                        {CODE[rec.status] || rec.status}
                      </td>
                    );
                  })}
                  <td className="px-2 py-2 text-center text-green-700 font-semibold">{r.present + r.late + r.holiday}</td>
                  <td className="px-2 py-2 text-center text-red-700 font-semibold">{r.absent}</td>
                  <td className="px-2 py-2 text-center text-purple-700 font-semibold">{r.leave}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex flex-wrap gap-4 text-xs text-gray-600 print:hidden">
        <span className="flex items-center gap-1"><span className="w-3 h-3 bg-green-100 border border-green-300 inline-block" /> Present</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 bg-yellow-100 border border-yellow-300 inline-block" /> Late</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 bg-orange-100 border border-orange-300 inline-block" /> Half Day</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 bg-purple-100 border border-purple-300 inline-block" /> Leave</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 bg-blue-100 border border-blue-300 inline-block" /> Holiday</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 bg-red-100 border border-red-300 inline-block" /> Absent</span>
      </div>

      <style>{`
        @media print {
          body { background: white; }
          .sticky { position: static !important; }
          .print\\:hidden { display: none !important; }
        }
      `}</style>
    </div>
  );
}
