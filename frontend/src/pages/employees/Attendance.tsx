import React, { useEffect, useState, useCallback, useRef } from 'react';
import api from '../../api/axios';

const MONTHS_BN = [
  'জানুয়ারি','ফেব্রুয়ারি','মার্চ','এপ্রিল','মে','জুন',
  'জুলাই','আগস্ট','সেপ্টেম্বর','অক্টোবর','নভেম্বর','ডিসেম্বর',
];

const STATUS_OPTIONS = [
  { value: 'Present',  label: 'উপস্থিত',     short: 'উপ',  color: 'bg-green-500',  light: 'bg-green-100 text-green-800 border-green-300' },
  { value: 'Absent',   label: 'অনুপস্থিত',   short: 'অন',  color: 'bg-red-500',    light: 'bg-red-100 text-red-800 border-red-300' },
  { value: 'Late',     label: 'দেরিতে',       short: 'দে',  color: 'bg-yellow-500', light: 'bg-yellow-100 text-yellow-800 border-yellow-300' },
  { value: 'HalfDay',  label: 'অর্ধদিন',      short: '½',   color: 'bg-orange-500', light: 'bg-orange-100 text-orange-800 border-orange-300' },
  { value: 'Leave',    label: 'অনু. ছুটি',    short: 'ছু',  color: 'bg-red-500',   light: 'bg-red-100 text-red-800 border-red-300' },
  { value: 'Holiday',  label: 'সরকারি ছুটি', short: 'ছ',   color: 'bg-purple-500', light: 'bg-purple-100 text-purple-800 border-purple-300' },
];

const statusInfo = (v: string) => STATUS_OPTIONS.find(s => s.value === v);

// Same designation order as Employees page
const DESIGNATIONS = [
  'Manager','Web Developer','Marketing','Accountant','Salesman',
  'Mistri','Polish Mistri','Lacquer Mistri','Helper','Driver','Guard','Other','Cook',
];
const DESIG_ORDER: Record<string, number> = Object.fromEntries(DESIGNATIONS.map((d, i) => [d, i]));

const now          = new Date();
const currentYear  = now.getFullYear();
const currentMonth = now.getMonth() + 1;
const YEARS        = Array.from({ length: 4 }, (_, i) => currentYear - i);

function getDaysInMonth(m: number, y: number) { return new Date(y, m, 0).getDate(); }
function getWeekday(y: number, m: number, d: number) { return new Date(y, m - 1, d).getDay(); }

/* ── EditPopover ── */
interface EditPopoverProps {
  empId: number; empName: string; day: number; month: number; year: number;
  currentStatus: string;
  currentOT: number;
  onSave: (empId: number, day: number, status: string, overtimeHours: number) => Promise<void>;
  onClose: () => void;
  anchorRef: React.RefObject<HTMLButtonElement | null>;
}
function EditPopover({ empId, empName, day, month, year, currentStatus, currentOT, onSave, onClose, anchorRef }: EditPopoverProps) {
  const [selected, setSelected] = useState(currentStatus);
  const [ot, setOt]             = useState(currentOT > 0 ? String(currentOT) : '');
  const [saving, setSaving]     = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) &&
          anchorRef.current && !anchorRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose, anchorRef]);

  const handleSave = async () => {
    setSaving(true);
    await onSave(empId, day, selected, Number(ot) || 0);
    setSaving(false);
    onClose();
  };

  const shortMonths = ['জানু','ফেব্রু','মার্চ','এপ্রি','মে','জুন','জুলা','আগ','সেপ্ট','অক্টো','নভে','ডিসে'];

  return (
    <div ref={ref}
      className="absolute z-50 bg-white rounded-xl shadow-2xl border border-gray-200 p-3 w-52"
      style={{ top: '110%', left: '50%', transform: 'translateX(-50%)' }}>
      <div className="flex items-center justify-between mb-2">
        <div>
          <p className="text-xs font-bold text-gray-800">{empName}</p>
          <p className="text-xs text-gray-400">{day} {shortMonths[month-1]} {year}</p>
        </div>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-lg leading-none">×</button>
      </div>

      <div className="grid grid-cols-2 gap-1.5 mb-3">
        {STATUS_OPTIONS.map(s => (
          <button
            key={s.value}
            onClick={() => setSelected(s.value)}
            className={`px-2 py-1.5 rounded-lg text-xs font-semibold border transition-all
              ${selected === s.value
                ? `${s.light} ring-2 ring-offset-1 ring-current scale-105`
                : 'bg-gray-50 text-gray-500 border-gray-200 hover:bg-gray-100'
              }`}
          >
            {s.label}
            {(s.value === 'Holiday' || s.value === 'Leave') && (
              <span className="block text-xs font-normal opacity-70">বেতন পাবে ✓</span>
            )}
          </button>
        ))}
        <button
          onClick={() => setSelected('')}
          className={`col-span-2 px-2 py-1.5 rounded-lg text-xs font-semibold border transition-all
            ${selected === ''
              ? 'bg-gray-200 text-gray-700 border-gray-400 ring-2 ring-offset-1 ring-gray-400'
              : 'bg-gray-50 text-gray-400 border-gray-200 hover:bg-gray-100'
            }`}
        >
          — চিহ্নিত নয় (মুছুন)
        </button>
      </div>

      {/* Overtime hours */}
      <div className="mb-3">
        <label className="block text-xs font-semibold text-gray-600 mb-1">
          ⏱ Overtime (ঘণ্টা)
          <span className="font-normal text-gray-400 ml-1">— না থাকলে ফাঁকা রাখুন</span>
        </label>
        <input
          type="number"
          min="0"
          step="0.5"
          value={ot}
          onChange={e => setOt(e.target.value)}
          placeholder="যেমন: 2.5"
          className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-purple-400"
        />
      </div>

      <button
        onClick={handleSave}
        disabled={saving}
        className="w-full py-1.5 bg-red-600 text-white rounded-lg text-xs font-semibold hover:bg-red-700 disabled:opacity-50 flex items-center justify-center gap-1"
      >
        {saving
          ? <><span className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />সংরক্ষণ…</>
          : '✓ সংরক্ষণ করুন'
        }
      </button>
    </div>
  );
}

/* ── Main Component ── */
export default function Attendance() {
  const [employees,  setEmployees]  = useState<any[]>([]);
  const [month,      setMonth]      = useState(currentMonth);
  const [year,       setYear]       = useState(currentYear);
  const [filterEmp,  setFilterEmp]  = useState('');
  const [attMap,     setAttMap]     = useState<Record<number, Record<string, any>>>({});
  const [loading,    setLoading]    = useState(true);

  const [popover, setPopover] = useState<{ empId: number; day: number } | null>(null);
  const popAnchorRef = useRef<HTMLButtonElement | null>(null);

  const days    = getDaysInMonth(month, year);
  const daysArr = Array.from({ length: days }, (_, i) => i + 1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [empRes, attRes] = await Promise.all([
        api.get('/employees'),
        api.get('/attendance', { params: { month, year } }),
      ]);
      setEmployees(empRes.data.filter((e: any) => e.isActive));
      const map: Record<number, Record<string, any>> = {};
      for (const r of attRes.data) {
        const dk = r.date.split('T')[0];
        if (!map[r.employeeId]) map[r.employeeId] = {};
        map[r.employeeId][dk] = r;
      }
      setAttMap(map);
    } catch { }
    finally { setLoading(false); }
  }, [month, year]);

  useEffect(() => { load(); }, [load]);

  const dateKey        = (day: number) => `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
  const getStatus      = (empId: number, day: number) => attMap[empId]?.[dateKey(day)]?.status ?? '';
  const getOT          = (empId: number, day: number) => attMap[empId]?.[dateKey(day)]?.overtimeHours ?? 0;
  const isFriday       = (day: number) => getWeekday(year, month, day) === 5;
  // Friday with no record = auto paid weekly off (no DB entry needed)
  const isAutoWeeklyOff  = (empId: number, day: number) => isFriday(day) && !getStatus(empId, day);
  // Friday with Present = worked on holiday → double pay
  const isFridayWork     = (empId: number, day: number) => isFriday(day) && getStatus(empId, day) === 'Present';
  // Absent on a paid day (Friday or Holiday status) → salary না কাটলেও record দেখাবে
  const isPaidDayAbsent  = (empId: number, day: number) => {
    const s = getStatus(empId, day);
    if (s !== 'Absent') return false;
    // Friday = weekly paid off; or if another employee has Holiday on same day
    return isFriday(day);
  };

  const markStatus = async (empId: number, day: number, status: string, overtimeHours: number = 0) => {
    const date = dateKey(day);
    if (status === '') {
      const existing = attMap[empId]?.[date];
      if (existing?.id) {
        try { await api.delete(`/attendance/${existing.id}`); } catch { }
      }
      setAttMap(prev => {
        const next = { ...prev, [empId]: { ...prev[empId] } };
        delete next[empId][date];
        return next;
      });
    } else {
      const res = await api.post('/attendance', { employeeId: empId, date, status, overtimeHours });
      setAttMap(prev => ({
        ...prev,
        [empId]: { ...prev[empId], [date]: res.data },
      }));
    }
  };

  const openPopover = (e: React.MouseEvent<HTMLButtonElement>, empId: number, day: number) => {
    popAnchorRef.current = e.currentTarget;
    setPopover(p => (p?.empId === empId && p?.day === day) ? null : { empId, day });
  };

  // যতদিন পর্যন্ত attendance enter করা হয়েছে
  const lastEnteredDay = (() => {
    let max = 0;
    for (const empMap of Object.values(attMap)) {
      for (const dk of Object.keys(empMap)) {
        const d = parseInt(dk.split('-')[2], 10);
        if (d > max) max = d;
      }
    }
    return max;
  })();

  // বৃহস্পতিবার পর্যন্ত enter করলে পরের শুক্রবার automatically include হবে
  const countUpToDay = (() => {
    let cutoff = lastEnteredDay;
    // পরের দিন শুক্রবার হলে সেটাও include করো (যতক্ষণ মাসের মধ্যে আছে)
    while (cutoff < days && isFriday(cutoff + 1)) {
      cutoff++;
    }
    return cutoff;
  })();

  const getSummary = (empId: number) => {
    const empAtt = attMap[empId] || {};
    const counts = { Present: 0, Absent: 0, Late: 0, HalfDay: 0, Leave: 0, Holiday: 0 };
    for (const r of Object.values(empAtt)) {
      if (r.status in counts) counts[r.status as keyof typeof counts]++;
    }

    let fridayOff      = 0;  // Friday no record  → paid, no deduction
    let fridayWork     = 0;  // Friday + Present   → double pay
    let paidDayAbsent  = 0;  // Absent on paid day → salary ঠিক থাকে, কিন্তু record-এ দেখায়

    for (let d = 1; d <= countUpToDay; d++) {  // ← শুধু আজ পর্যন্ত
      const s = getStatus(empId, d);
      if (isFriday(d)) {
        if (!s)               fridayOff++;
        if (s === 'Present')  fridayWork++;
        if (s === 'Absent')   paidDayAbsent++;
      }
    }

    // Total OT hours (সব দিনের OT যোগ)
    const totalOT = Object.values(empAtt).reduce((s: number, r: any) => s + (r.overtimeHours || 0), 0);

    const regularAbsent = counts.Absent - paidDayAbsent;

    const presentEq = counts.Present + fridayWork
                    + counts.Late
                    + counts.HalfDay * 0.5
                    + counts.Holiday
                    + counts.Leave
                    + fridayOff
                    + paidDayAbsent;

    return { ...counts, presentEq, fridayOff, fridayWork, paidDayAbsent, regularAbsent, totalOT };
  };

  const visibleEmployees = (
    filterEmp
      ? employees.filter(e =>
          e.name.toLowerCase().includes(filterEmp.toLowerCase()) || e.code?.includes(filterEmp)
        )
      : employees
  ).slice().sort((a, b) => {
    const ao = DESIG_ORDER[a.designation] ?? 999;
    const bo = DESIG_ORDER[b.designation] ?? 999;
    if (ao !== bo) return ao - bo;
    // Same designation → salary descending
    return (b.basicSalary || 0) - (a.basicSalary || 0);
  });

  const bulkMarkDay = async (day: number, status: string) => {
    const date = dateKey(day);
    const records = visibleEmployees.map(e => ({ employeeId: e.id, status }));
    try {
      await api.post('/attendance/bulk', { date, records });
      const attRes = await api.get('/attendance', { params: { month, year } });
      const map: Record<number, Record<string, any>> = {};
      for (const r of attRes.data) {
        const dk = r.date.split('T')[0];
        if (!map[r.employeeId]) map[r.employeeId] = {};
        map[r.employeeId][dk] = r;
      }
      setAttMap(map);
    } catch { }
  };

  /* ── Summary card totals ── */
  const allRecords = Object.values(attMap).flatMap(m => Object.values(m));
  const totalPresent  = allRecords.filter(r => ['Present','Late','Holiday'].includes(r.status)).length;
  const totalAbsent   = allRecords.filter(r => r.status === 'Absent').length;
  const totalHoliday  = allRecords.filter(r => r.status === 'Holiday').length;
  const markedToday   = (() => {
    if (month !== currentMonth || year !== currentYear) return null;
    const today = dateKey(now.getDate());
    return employees.filter(e => attMap[e.id]?.[today]).length;
  })();

  if (loading) return (
    <div className="flex justify-center items-center h-64">
      <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-red-600" />
    </div>
  );

  return (
    <div>
      {/* ── Header ── */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">উপস্থিতি (Attendance)</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            সরকারি ছুটির দিন বেতন কাটবে না · যেকোনো cell click করে edit করুন
          </p>
        </div>
        {/* Month / Year picker */}
        <div className="flex items-center gap-2">
          <select value={month} onChange={e => { setMonth(Number(e.target.value)); setPopover(null); }}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
            {MONTHS_BN.map((m, i) => <option key={i+1} value={i+1}>{m}</option>)}
          </select>
          <select value={year} onChange={e => { setYear(Number(e.target.value)); setPopover(null); }}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500">
            {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </div>

      {/* ── Summary Cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          {
            label: 'মোট কর্মী',
            value: employees.length,
            sub: 'সক্রিয় কর্মচারী',
            color: 'bg-red-50 text-red-700',
          },
          {
            label: 'উপস্থিত',
            value: totalPresent,
            sub: `${MONTHS_BN[month-1]} মাসে (উপ+দে+ছুটি)`,
            color: 'bg-green-50 text-green-700',
          },
          {
            label: 'অনুপস্থিত',
            value: totalAbsent,
            sub: `${MONTHS_BN[month-1]} মাসে মোট`,
            color: 'bg-red-50 text-red-700',
          },
          markedToday !== null
            ? {
                label: 'আজ চিহ্নিত',
                value: `${markedToday}/${employees.length}`,
                sub: 'আজকের উপস্থিতি',
                color: 'bg-purple-50 text-purple-700',
              }
            : {
                label: 'সরকারি ছুটি',
                value: totalHoliday,
                sub: `${MONTHS_BN[month-1]} মাসে`,
                color: 'bg-purple-50 text-purple-700',
              },
        ].map(card => (
          <div key={card.label} className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
            <div className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium mb-2 ${card.color}`}>
              {card.label}
            </div>
            <p className="text-2xl font-bold text-gray-800">{card.value}</p>
            <p className="text-xs text-gray-400 mt-0.5">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* ── Filters + Legend ── */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <input
          placeholder="কর্মী খুঁজুন (নাম বা কোড)…"
          value={filterEmp}
          onChange={e => setFilterEmp(e.target.value)}
          className="flex-1 min-w-[200px] max-w-xs px-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
        />
        {filterEmp && (
          <button onClick={() => setFilterEmp('')}
            className="px-3 py-2 text-xs text-red-600 border border-red-200 rounded-lg hover:bg-red-50">
            ✕ Clear
          </button>
        )}
        {/* Status legend */}
        <div className="flex flex-wrap gap-1.5 ml-auto">
          {STATUS_OPTIONS.map(s => (
            <span key={s.value} className={`px-2.5 py-1 rounded-full text-xs font-semibold border ${s.light}`}>
              {s.short} — {s.label}
              {(s.value === 'Holiday' || s.value === 'Leave') && <span className="ml-1 opacity-70">(বেতন পাবে)</span>}
            </span>
          ))}
          <span className="px-2.5 py-1 rounded-full text-xs font-semibold border bg-red-50 text-red-400 border-red-200">
            ছু — শুক্র (সা.ছুটি, বেতন পাবে)
          </span>
          <span className="px-2.5 py-1 rounded-full text-xs font-semibold border bg-green-200 text-green-900 border-green-400">
            ×২ — শুক্র কাজ (Double Pay)
          </span>
          <span className="px-2.5 py-1 rounded-full text-xs font-semibold border border-dashed bg-orange-100 text-orange-700 border-orange-300">
            অন* — ছুটিতে অনুপস্থিত (বেতন কাটবে না)
          </span>
        </div>
      </div>

      {/* ── Edit hint ── */}
      <div className="flex items-center gap-2 mb-4 px-3 py-2 bg-red-50 border border-red-100 rounded-lg text-xs text-red-700">
        <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        শুক্রবার automatically <strong className="mx-1">সাপ্তাহিক ছুটি</strong> — fillup লাগবে না। শুক্রবারে কাজ করলে → <strong>উপস্থিত</strong> দিন (Double Pay)। অফিস-অনুমোদিত ছুটিতে → <strong className="mx-1">অনু. ছুটি</strong> দিন — absent record থাকবে কিন্তু <strong>বেতন কাটবে না</strong>।
      </div>

      {/* ── Attendance Grid ── */}
      {visibleEmployees.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm flex items-center justify-center py-16">
          <p className="text-gray-400 text-sm">কোন কর্মী নেই</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-max text-xs">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="sticky left-0 z-10 bg-gray-50 px-4 py-3 text-left font-semibold text-gray-600 min-w-[180px] border-r border-gray-200 whitespace-nowrap">
                    কর্মী
                  </th>
                  {daysArr.map(d => {
                    const wd    = getWeekday(year, month, d);
                    const isFri = wd === 5;
                    return (
                      <th key={d} className={`px-0 py-2 text-center w-10 ${isFri ? 'bg-red-50' : ''}`}>
                        <div className={`font-bold text-xs ${isFri ? 'text-red-500' : 'text-gray-700'}`}>{d}</div>
                        <div className="text-gray-400 font-normal text-xs">
                          {['রব','সোম','মঙ্গ','বুধ','বৃহ','শুক্র','শনি'][wd]}
                        </div>
                      </th>
                    );
                  })}
                  <th className="px-4 py-3 text-center font-semibold text-gray-600 min-w-[220px] bg-red-50 border-l border-red-100 whitespace-nowrap">
                    সারসংক্ষেপ
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visibleEmployees.map(emp => {
                  const summary = getSummary(emp.id);
                  return (
                    <tr key={emp.id} className="hover:bg-gray-50/50">
                      {/* Employee name cell */}
                      <td className="sticky left-0 z-10 bg-white px-4 py-3 border-r border-gray-100">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-red-100 text-red-700 flex items-center justify-center text-xs font-bold flex-shrink-0">
                            {emp.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-semibold text-gray-800 whitespace-nowrap">{emp.name}</div>
                            <div className="text-gray-400 text-xs">{emp.designation || emp.code}</div>
                          </div>
                        </div>
                      </td>

                      {/* Day cells */}
                      {daysArr.map(d => {
                        const wd           = getWeekday(year, month, d);
                        const isFri        = wd === 5;
                        const status       = getStatus(emp.id, d);
                        const ot           = getOT(emp.id, d);
                        const si           = status ? statusInfo(status) : null;
                        const isOpen       = popover?.empId === emp.id && popover?.day === d;
                        const autoOff      = isAutoWeeklyOff(emp.id, d);
                        const friWork      = isFridayWork(emp.id, d);
                        const paidAbsent   = isPaidDayAbsent(emp.id, d);

                        return (
                          <td key={d} className={`px-0.5 py-1.5 text-center relative ${isFri ? 'bg-red-50/40' : ''}`}>
                            <button
                              onClick={e => openPopover(e, emp.id, d)}
                              title={
                                autoOff    ? 'শুক্রবার — সাপ্তাহিক ছুটি (বেতন পাবে) · click করে পরিবর্তন করুন'
                                : friWork  ? 'শুক্রবারে কাজ — Double Pay · click করে পরিবর্তন করুন'
                                : paidAbsent ? 'ছুটির দিনে অনুপস্থিত — বেতন কাটবে না, record আছে · click করে পরিবর্তন করুন'
                                : si       ? `${si.label} — click করে পরিবর্তন করুন`
                                : 'click করে status দিন'
                              }
                              className={`w-9 h-8 rounded-lg border text-xs font-bold transition-all
                                hover:scale-110 hover:shadow-md hover:z-10 relative
                                ${autoOff
                                  ? 'bg-red-50 text-red-400 border-red-200 hover:bg-red-100'
                                  : friWork
                                    ? 'bg-green-100 text-green-800 border-green-400 ring-1 ring-green-400 hover:brightness-95'
                                    : paidAbsent
                                      ? 'bg-orange-100 text-orange-700 border-orange-300 border-dashed hover:brightness-95'
                                    : si
                                      ? `${si.light} hover:brightness-95`
                                      : 'bg-gray-50 text-gray-300 border-dashed border-gray-300 hover:border-gray-400 hover:bg-gray-100'
                                }
                                ${isOpen ? 'ring-2 ring-red-400 ring-offset-1 scale-110 shadow-md z-10' : ''}
                              `}
                            >
                              <span className="block leading-none">
                                {autoOff ? 'ছু' : friWork ? '×২' : paidAbsent ? 'অন*' : si ? si.short : '·'}
                              </span>
                              {ot > 0 && (
                                <span className="block text-purple-600 font-bold leading-none" style={{ fontSize: '9px' }}>
                                  +{ot}h
                                </span>
                              )}
                            </button>

                            {isOpen && (
                              <EditPopover
                                empId={emp.id}
                                empName={emp.name}
                                day={d}
                                month={month}
                                year={year}
                                currentStatus={status}
                                currentOT={ot}
                                onSave={markStatus}
                                onClose={() => setPopover(null)}
                                anchorRef={popAnchorRef}
                              />
                            )}
                          </td>
                        );
                      })}

                      {/* Summary */}
                      <td className="px-3 py-2 bg-red-50/40 border-l border-red-100">
                        <div className="flex flex-wrap gap-1">
                          <span className="bg-green-100 text-green-800 px-2 py-0.5 rounded-full text-xs font-bold border border-green-200">
                            উপ: {summary.presentEq}দিন
                          </span>
                          {summary.regularAbsent > 0 && (
                            <span className="bg-red-100 text-red-700 px-2 py-0.5 rounded-full text-xs font-bold border border-red-200">
                              অন: {summary.regularAbsent}
                            </span>
                          )}
                          {summary.paidDayAbsent > 0 && (
                            <span className="bg-orange-100 text-orange-700 px-2 py-0.5 rounded-full text-xs font-bold border border-orange-300 border-dashed" title="ছুটির দিনে অনুপস্থিত — বেতন কাটবে না">
                              অন*: {summary.paidDayAbsent} (ছুটি)
                            </span>
                          )}
                          {summary.fridayWork > 0 && (
                            <span className="bg-green-200 text-green-900 px-2 py-0.5 rounded-full text-xs font-bold border border-green-400">
                              শু.কাজ: {summary.fridayWork}×২
                            </span>
                          )}
                          {summary.Holiday > 0 && (
                            <span className="bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full text-xs font-bold border border-purple-200">
                              ছুটি: {summary.Holiday}
                            </span>
                          )}
                          {summary.Late > 0 && (
                            <span className="bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full text-xs font-bold border border-yellow-200">
                              দে: {summary.Late}
                            </span>
                          )}
                          {summary.Leave > 0 && (
                            <span className="bg-red-100 text-red-700 px-2 py-0.5 rounded-full text-xs font-bold border border-red-200" title="অনুমোদিত ছুটি — বেতন কাটবে না">
                              অনু.ছু: {summary.Leave} ✓
                            </span>
                          )}
                          {summary.HalfDay > 0 && (
                            <span className="bg-orange-100 text-orange-700 px-2 py-0.5 rounded-full text-xs font-bold border border-orange-200">
                              ½: {summary.HalfDay}
                            </span>
                          )}
                          {summary.totalOT > 0 && (
                            <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full text-xs font-bold border border-purple-300">
                              OT: {summary.totalOT}ঘণ্টা
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              {/* Footer totals */}
              {visibleEmployees.length > 0 && (
                <tfoot className="bg-red-50 border-t-2 border-red-200">
                  <tr>
                    <td className="sticky left-0 bg-red-50 px-4 py-3 font-bold text-red-700 text-xs border-r border-red-200 whitespace-nowrap">
                      মোট ({visibleEmployees.length} জন)
                    </td>
                    {daysArr.map(d => {
                      const presentCount = visibleEmployees.filter(emp => {
                        const s = getStatus(emp.id, d);
                        return s === 'Present' || s === 'Late' || s === 'Holiday';
                      }).length;
                      const absentCount = visibleEmployees.filter(emp => getStatus(emp.id, d) === 'Absent').length;
                      return (
                        <td key={d} className="px-0.5 py-1.5 text-center">
                          {presentCount > 0 && (
                            <div className="text-green-700 font-bold text-xs leading-none">{presentCount}</div>
                          )}
                          {absentCount > 0 && (
                            <div className="text-red-500 font-bold text-xs leading-none">{absentCount}</div>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-3 py-3 bg-red-100 border-l border-red-200">
                      <div className="flex flex-wrap gap-1">
                        <span className="bg-green-100 text-green-800 px-2 py-0.5 rounded-full text-xs font-bold border border-green-200">
                          উপ: {allRecords.filter(r => ['Present','Late','Holiday'].includes(r.status)).length}
                        </span>
                        <span className="bg-red-100 text-red-700 px-2 py-0.5 rounded-full text-xs font-bold border border-red-200">
                          অন: {totalAbsent}
                        </span>
                        {totalHoliday > 0 && (
                          <span className="bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full text-xs font-bold border border-purple-200">
                            ছুটি: {totalHoliday}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* ── Bulk Quick-Mark ── */}
      {visibleEmployees.length > 0 && (
        <div className="mt-4 bg-white rounded-xl border border-gray-100 shadow-sm p-4">
          <p className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
            <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
            </svg>
            এক ক্লিকে সব কর্মী mark করুন
          </p>
          <div className="flex flex-wrap gap-2">
            {STATUS_OPTIONS.map(s => (
              <button
                key={s.value}
                onClick={() => {
                  const d = prompt(`কোন তারিখে সবাইকে "${s.label}" করবেন? (১–${days})`);
                  const num = Number(d);
                  if (d && num >= 1 && num <= days) bulkMarkDay(num, s.value);
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border ${s.light} hover:opacity-80 transition`}
              >
                <span className={`w-2 h-2 rounded-full ${s.color}`} />
                সবাই {s.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
