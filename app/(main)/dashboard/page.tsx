'use client';

import { useState, useEffect } from 'react';
import {
  Wallet,
  Funnel,
  ArrowsClockwise,
  Info,
  Briefcase,
  Scroll,
  TrendUp,
  TrendDown,
  CalendarBlank,
  ChartBar,
  CurrencyDollar,
  Package,
  ArrowRight,
  Sparkle,
  Clock,
  Coins,
  User,
  Bank,
  Tag,
  HandCoins
} from '@phosphor-icons/react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/components/AuthProvider';
import Link from 'next/link';

export default function DashboardPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [projectsAll, setProjectsAll] = useState<any[]>([]);
  const [pendingTrans, setPendingTrans] = useState<any[]>([]);
  const [clearingLogs, setClearingLogs] = useState<any[]>([]);

  const [totalStockValue, setTotalStockValue] = useState(0);
  const [stockCount, setStockCount] = useState(0);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [projectStats, setProjectStats] = useState({ total: 0, active: 0, completed: 0 });
  const [recentProjects, setRecentProjects] = useState<any[]>([]);
  const [recentAccounts, setRecentAccounts] = useState<any[]>([]);

  const [filterYear, setFilterYear] = useState(new Date().getFullYear().toString());
  const [filterMonth, setFilterMonth] = useState((new Date().getMonth() + 1).toString());

  const loadData = async () => {
    setLoading(true);

    const [accRes, stockRes, projRes, trRes, logRes] = await Promise.all([
      supabase
        .from('accounts')
        .select('id, transaction_date, type, amount, detail, category, project_id, created_at')
        .order('created_at', { ascending: false }),
      supabase
        .from('stocks')
        .select('cost_per_meter, remaining_length, initial_length, status')
        .gt('remaining_length', 0),
      supabase
        .from('projects')
        .select('id, name, status, created_at, tel')
        .order('created_at', { ascending: false }),
      supabase
        .from('project_transactions')
        .select('*')
        .order('action_date', { ascending: true }),
      supabase
        .from('app_logs')
        .select('*')
        .eq('action_type', 'BILL_CLEARING')
        .order('created_at', { ascending: false })
    ]);

    const accData = accRes.data || [];
    setAccounts(accData);
    setRecentAccounts(accData.slice(0, 5));

    const stockData = stockRes.data;
    let stockVal = 0;
    let lowCount = 0;
    if (stockData) {
      stockData.forEach(s => {
        stockVal += Number(s.cost_per_meter) * Number(s.remaining_length);
        if (s.remaining_length < 5 && s.remaining_length > 0) lowCount++;
      });
    }
    setTotalStockValue(Math.floor(stockVal));
    setStockCount(stockData?.length || 0);
    setLowStockCount(lowCount);

    const projData = projRes.data || [];
    setProjectsAll(projData);
    const active = projData.filter(p => !['เสร็จสิ้น', 'ยกเลิก'].includes(p.status)).length;
    const completed = projData.filter(p => p.status === 'เสร็จสิ้น').length;
    setProjectStats({ total: projData.length, active, completed });
    setRecentProjects(projData.slice(0, 4));

    const measureAndSupervise = (trRes.data || []).filter(
      (t: any) =>
        (t.stage_name?.includes('วัดหน้างาน') || t.stage_name?.includes('คุมงานติดตั้ง')) &&
        Number(t.amount) > 0
    );
    setPendingTrans(measureAndSupervise);

    const parsedHistory: any[] = [];
    if (logRes.data) {
      for (const row of logRes.data) {
        try {
          const parsed = JSON.parse(row.description || '{}');
          if (parsed && (parsed.sub_type || Array.isArray(parsed.project_ids))) {
            parsedHistory.push({
              ...parsed,
              id: parsed.id || row.ref_id || row.id,
              sub_type: parsed.sub_type || 'PROJECT_LABOR',
              created_at: parsed.created_at || row.created_at
            });
          }
        } catch {}
      }
    }
    setClearingLogs(parsedHistory);

    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  // Filtered monthly income & expense
  let income = 0;
  let expense = 0;

  accounts.forEach(acc => {
    if (!acc.transaction_date) return;
    const [y, m] = acc.transaction_date.split('-');
    if (filterYear && y !== filterYear) return;
    if (filterMonth && parseInt(m).toString() !== parseInt(filterMonth).toString()) return;

    const amt = Number(acc.amount);
    if (acc.type?.toLowerCase().includes('income')) income += amt;
    else expense += amt;
  });

  const monthlyNet = income - expense;

  // All-time Account Balance (Same as shown in /accounts)
  const allTimeIncome = accounts
    .filter(a => a.type?.toLowerCase().includes('income'))
    .reduce((sum, a) => sum + Number(a.amount), 0);
  const allTimeExpense = accounts
    .filter(a => !a.type?.toLowerCase().includes('income'))
    .reduce((sum, a) => sum + Number(a.amount), 0);
  const allTimeNetBalance = allTimeIncome - allTimeExpense;

  // Pending Measure & Supervise Calculations (รอจ่ายค่าวัดหน้างาน & คุมงานติดตั้ง)
  const clearedProjectIds = new Set<string>();
  clearingLogs.forEach(clr => {
    if (Array.isArray(clr.project_ids)) {
      clr.project_ids.forEach((pid: string) => clearedProjectIds.add(pid));
    }
  });

  const pendingProjectGroups = projectsAll
    .map(proj => {
      const items = pendingTrans.filter(t => t.project_id === proj.id);
      const totalAmount = items.reduce((s, i) => s + Number(i.amount), 0);
      const isCleared = clearedProjectIds.has(proj.id);
      return { project: proj, items, totalAmount, isCleared };
    })
    .filter(g => g.items.length > 0 && !g.isCleared && g.project.status !== 'ยกเลิก');

  // Completed projects waiting to be cleared vs In-progress projects
  const readyToClearGroups = pendingProjectGroups.filter(g => g.project.status === 'เสร็จสิ้น');
  const inProgressGroups = pendingProjectGroups.filter(g => g.project.status !== 'เสร็จสิ้น');

  const readyToClearTotal = readyToClearGroups.reduce((s, g) => s + g.totalAmount, 0);
  const inProgressPendingTotal = inProgressGroups.reduce((s, g) => s + g.totalAmount, 0);
  const grandTotalPendingLabor = readyToClearTotal + inProgressPendingTotal;

  // Breakdown of pending measure & supervision per person (all uncleared projects)
  const pendingByUser: {
    name: string;
    measureAmt: number;
    superviseAmt: number;
    readyAmt: number;
    inProgressAmt: number;
    total: number;
  }[] = Object.values(
    pendingProjectGroups.reduce((acc: any, group) => {
      const isReady = group.project.status === 'เสร็จสิ้น';
      group.items.forEach((item: any) => {
        const uName = item.ref_user_id || 'ไม่ระบุชื่อ';
        if (!acc[uName]) {
          acc[uName] = {
            name: uName,
            measureAmt: 0,
            superviseAmt: 0,
            readyAmt: 0,
            inProgressAmt: 0,
            total: 0
          };
        }
        const amt = Number(item.amount) || 0;
        if (item.stage_name?.includes('วัดหน้างาน')) acc[uName].measureAmt += amt;
        else acc[uName].superviseAmt += amt;

        if (isReady) acc[uName].readyAmt += amt;
        else acc[uName].inProgressAmt += amt;

        acc[uName].total += amt;
      });
      return acc;
    }, {})
  );

  const latestBankReconcile = clearingLogs.find(
    h => h.sub_type === 'BANK_RECONCILE' || h.actual_bank_balance !== undefined
  );
  const latestLaborClear = clearingLogs.find(h => h.sub_type === 'PROJECT_LABOR');
  const excessOverReserve = Math.max(0, allTimeNetBalance - 50000);
  const suggestedMaxDividend = Math.floor(excessOverReserve / 10000) * 10000;

  const fmt = (num: number) => new Intl.NumberFormat('th-TH').format(num || 0);
  const formatDate = (dateString: string) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'สวัสดีตอนเช้า';
    if (hour < 17) return 'สวัสดีตอนบ่าย';
    return 'สวัสดีตอนเย็น';
  };

  const getStatusColor = (s: string) => {
    return (
      {
        ใหม่: 'bg-gray-100 text-gray-600',
        นัดวัด: 'bg-yellow-100 text-yellow-700',
        เสนอราคา: 'bg-blue-100 text-blue-700',
        รอติดตั้ง: 'bg-purple-100 text-purple-700',
        รอรับเงิน: 'bg-orange-100 text-orange-700',
        รอปิดงาน: 'bg-orange-100 text-orange-700',
        เสร็จสิ้น: 'bg-green-100 text-green-700',
        ยกเลิก: 'bg-red-100 text-red-700'
      }[s] || 'bg-gray-100 text-gray-700'
    );
  };

  const monthNames = ['', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Greeting & Filter Bar */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 no-print">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Sparkle weight="fill" className="text-amber-400 text-lg" />
            <span className="text-sm text-slate-400 font-medium">{getGreeting()}</span>
          </div>
          <h2 className="text-2xl md:text-3xl font-black text-slate-800 tracking-tight">ภาพรวมร้าน</h2>
          <p className="text-sm text-slate-400 mt-0.5 font-medium">สรุปข้อมูลธุรกิจ TOMI FILM ทั้งหมด</p>
        </div>
        <div className="flex gap-2 items-center bg-white p-2.5 rounded-xl shadow-sm border border-slate-200">
          <span className="text-xs text-slate-400 flex items-center gap-1 font-medium">
            <Funnel weight="fill" className="text-blue-500" /> กรองเดือน:
          </span>
          <select
            value={filterYear}
            onChange={e => setFilterYear(e.target.value)}
            className="w-auto border border-slate-200 rounded-lg py-1.5 px-3 text-sm outline-none focus:border-blue-600 bg-slate-50 font-bold text-slate-700"
          >
            <option value="">ทุกปี</option>
            <option value="2025">2025</option>
            <option value="2026">2026</option>
            <option value="2027">2027</option>
            <option value="2028">2028</option>
          </select>
          <select
            value={filterMonth}
            onChange={e => setFilterMonth(e.target.value)}
            className="w-auto border border-slate-200 rounded-lg py-1.5 px-3 text-sm outline-none focus:border-blue-600 bg-slate-50 font-bold text-slate-700"
          >
            <option value="">ทุกเดือน</option>
            {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
              <option key={m} value={m}>
                {monthNames[m]}
              </option>
            ))}
          </select>
          <button
            onClick={loadData}
            className="bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-100 py-1.5 px-2.5 rounded-lg h-8 flex items-center justify-center transition cursor-pointer"
          >
            <ArrowsClockwise className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Main Financial Cards: 1. ยอดในบัญชีปัจจุบัน, 2. รอจ่ายค่าวัด/ค่าคุม, 3. มูลค่าสต็อก */}
      <div className="grid lg:grid-cols-3 gap-5">
        {/* Card 1: ยอดเงินคงเหลือในระบบบัญชีปัจจุบัน (ตรงกับหน้าบัญชี — 2027 Soft Eye-Friendly Card) */}
        <div className="bg-white rounded-3xl p-6 shadow-[0_8px_30px_rgba(15,23,42,0.04)] border border-slate-200/90 relative overflow-hidden flex flex-col justify-between group transition duration-500">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3 relative">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 bg-blue-50 rounded-xl flex items-center justify-center border border-blue-100">
                  <Bank weight="duotone" className="text-blue-600 text-xl" />
                </div>
                <div>
                  <span className="text-slate-800 text-sm font-black block leading-tight">ยอดคงเหลือในบัญชี</span>
                  <span className="text-[11px] text-slate-400 font-medium">ยอดเงินในระบบบัญชีปัจจุบัน</span>
                </div>
              </div>
              <Link
                href="/accounts"
                className="text-xs bg-blue-50 hover:bg-blue-100 text-blue-600 border border-blue-200/80 px-3 py-1.5 rounded-xl font-bold transition shrink-0"
              >
                ดูบัญชี →
              </Link>
            </div>

            <div className="bg-gradient-to-br from-blue-50/80 to-indigo-50/50 border border-blue-100 rounded-2xl p-4 my-2">
              <div className="text-slate-500 text-[11px] mb-0.5 font-bold uppercase tracking-wider">
                ยอดเงินคงเหลือสะสมทั้งหมด
              </div>
              <div className="text-3xl sm:text-4xl font-black tracking-tight text-blue-700">
                {allTimeNetBalance >= 0 ? '' : '-'}฿{fmt(Math.abs(allTimeNetBalance))}
              </div>
              {latestBankReconcile && (
                <div className="mt-2 pt-2 border-t border-blue-200/50 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2">
                  <span>เช็คธนาคารล่าสุด: {formatDate(latestBankReconcile.clear_date)}</span>
                  <span className="bg-white text-indigo-700 border border-indigo-100 px-2 py-0.5 rounded-md font-bold">
                    ดริฟต์: {(latestBankReconcile.diff_amount || 0) > 0 ? '+' : ''}
                    {fmt(latestBankReconcile.diff_amount || 0)}฿
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Monthly Filter Sub-box */}
          <div className="mt-2 pt-3 border-t border-slate-100 relative">
            <div className="flex items-center justify-between text-[11px] text-slate-500 mb-2 font-bold">
              <span>
                สรุปเดือน:{' '}
                {filterMonth ? `${monthNames[parseInt(filterMonth)]} ${filterYear}` : filterYear ? `ปี ${filterYear}` : 'ทั้งหมด'}
              </span>
              <span className="text-slate-700">
                สุทธิเดือนนี้: {monthlyNet >= 0 ? '+' : '-'}฿{fmt(Math.abs(monthlyNet))}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-2.5 rounded-xl border border-slate-200/70 text-xs">
              <div>
                <div className="flex items-center gap-1 text-emerald-600 font-bold text-[10px]">
                  <TrendUp weight="bold" /> รายรับเดือนนี้
                </div>
                <span className="font-black text-sm text-emerald-700">+{fmt(income)}</span>
              </div>
              <div className="border-l border-slate-200 pl-3">
                <div className="flex items-center gap-1 text-red-500 font-bold text-[10px]">
                  <TrendDown weight="bold" /> รายจ่ายเดือนนี้
                </div>
                <span className="font-black text-sm text-red-600">-{fmt(expense)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: รอจ่ายค่าวัดหน้างาน & คุมงานติดตั้ง */}
        <div className="bg-white rounded-3xl p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)] border-2 border-amber-200/80 relative overflow-hidden flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 bg-amber-50 rounded-xl flex items-center justify-center border border-amber-200">
                  <Coins weight="fill" className="text-amber-500 text-xl" />
                </div>
                <div>
                  <span className="text-slate-800 text-sm font-black block leading-tight">
                    รอจ่ายค่าวัด & ค่าคุมงาน
                  </span>
                  <span className="text-[11px] text-slate-400 font-medium">
                    {latestLaborClear ? `เคลียร์ล่าสุด: ${formatDate(latestLaborClear.clear_date)}` : 'รอเคลียร์ตามรอบบิล'}
                  </span>
                </div>
              </div>
              <Link
                href="/accounts"
                className="text-xs bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-xl font-bold shadow-xs transition shrink-0"
              >
                เคลียร์บิล →
              </Link>
            </div>

            <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-3.5 mb-3">
              <div className="flex justify-between items-baseline">
                <span className="text-xs font-bold text-amber-900">
                  พร้อมเคลียร์ (โปรเจกต์เสร็จสิ้น {readyToClearGroups.length} งาน):
                </span>
                <span className="text-2xl font-black text-red-600">฿{fmt(readyToClearTotal)}</span>
              </div>
              <div className="flex justify-between items-center text-[11px] text-amber-700 mt-1 pt-1 border-t border-amber-200/60">
                <span>โปรเจกต์กำลังดำเนินการ ({inProgressGroups.length} งาน):</span>
                <span className="font-bold">฿{fmt(inProgressPendingTotal)}</span>
              </div>
            </div>

            {/* Per-person pending breakdown */}
            <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
              {pendingByUser.length === 0 ? (
                <div className="text-center py-4 text-xs text-slate-400 italic bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  ไม่มีรายการค่าวัด/ค่าคุมค้างจ่าย
                </div>
              ) : (
                pendingByUser.map(u => (
                  <div
                    key={u.name}
                    className="flex items-center justify-between text-xs bg-slate-50 px-3 py-2 rounded-xl border border-slate-200/80"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <User weight="fill" className="text-blue-500 shrink-0" />
                      <span className="font-bold text-slate-700 truncate">{u.name}</span>
                      <span className="text-[10px] text-slate-400 truncate">
                        (วัด ฿{fmt(u.measureAmt)} / คุม ฿{fmt(u.superviseAmt)})
                      </span>
                    </div>
                    <span className="font-black text-slate-800 shrink-0 ml-2">฿{fmt(u.total)}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-slate-100 flex justify-between items-center text-xs">
            <span className="font-bold text-slate-500">รวมรอจ่ายทั้งหมด (ทุกสถานะ):</span>
            <span className="font-black text-sm text-amber-700">฿{fmt(grandTotalPendingLabor)}</span>
          </div>
        </div>

        {/* Card 3: มูลค่าสต็อกฟิล์ม & ยอดพร้อมปันผล */}
        <div className="bg-white rounded-3xl p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)] border border-slate-200 relative overflow-hidden flex flex-col justify-between group transition duration-500">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="text-slate-500 text-xs font-bold uppercase tracking-wider">มูลค่าสต็อกฟิล์มคงเหลือ</div>
              <div className="w-9 h-9 bg-blue-50 rounded-xl flex items-center justify-center border border-blue-100">
                <Package weight="duotone" className="text-blue-500 text-lg" />
              </div>
            </div>
            <div className="text-3xl font-black text-slate-800 tracking-tight leading-none mb-2">
              ฿{fmt(totalStockValue)}
            </div>
            <div className="flex flex-wrap gap-2 mt-2">
              <div className="text-xs font-bold text-blue-600 flex items-center gap-1.5 bg-blue-50 px-3 py-1 rounded-lg border border-blue-100/50">
                <Scroll weight="fill" className="text-blue-400" /> {stockCount} ม้วน คงเหลือ
              </div>
              {lowStockCount > 0 && (
                <div className="text-xs font-bold text-amber-600 flex items-center gap-1.5 bg-amber-50 px-3 py-1 rounded-lg border border-amber-100/50">
                  ⚠️ {lowStockCount} ม้วน ใกล้หมด
                </div>
              )}
            </div>
          </div>

          {/* Dividend Quick Box */}
          <div className="mt-4 pt-3.5 border-t border-slate-100">
            <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-3">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11px] font-bold text-emerald-900 flex items-center gap-1">
                  <HandCoins weight="fill" className="text-emerald-600" /> ยอดพร้อมปันผล (เก็บสำรอง 50,000++)
                </span>
                <Link href="/accounts" className="text-[10px] font-bold text-emerald-700 underline">
                  แบ่งปันผล
                </Link>
              </div>
              <div className="flex justify-between items-baseline">
                <span className="text-lg font-black text-emerald-700">฿{fmt(suggestedMaxDividend)}</span>
                <span className="text-[11px] font-bold text-emerald-600">
                  ก้อนละ ฿{fmt(suggestedMaxDividend / 2)} (50:50)
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Stats Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Link href="/projects" className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 hover:border-blue-300 hover:shadow-md transition-all group">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center border border-indigo-100 group-hover:bg-indigo-100 transition">
              <Briefcase weight="duotone" className="text-indigo-500 text-xl" />
            </div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">โปรเจกต์</span>
          </div>
          <div className="text-2xl font-black text-slate-800 leading-none">{projectStats.total}</div>
          <div className="flex gap-2 mt-2">
            <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-md">
              {projectStats.active} กำลังดำเนินการ
            </span>
          </div>
        </Link>

        <Link href="/projects" className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 hover:border-green-300 hover:shadow-md transition-all group">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center border border-emerald-100 group-hover:bg-emerald-100 transition">
              <ChartBar weight="duotone" className="text-emerald-500 text-xl" />
            </div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">สำเร็จ</span>
          </div>
          <div className="text-2xl font-black text-slate-800 leading-none">{projectStats.completed}</div>
          <div className="flex gap-2 mt-2">
            <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded-md">โปรเจกต์เสร็จสิ้น</span>
          </div>
        </Link>

        <Link href="/stock" className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 hover:border-blue-300 hover:shadow-md transition-all group">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center border border-blue-100 group-hover:bg-blue-100 transition">
              <Scroll weight="duotone" className="text-blue-500 text-xl" />
            </div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">สต็อก</span>
          </div>
          <div className="text-2xl font-black text-slate-800 leading-none">{stockCount}</div>
          <div className="flex gap-2 mt-2">
            <span className="text-[10px] font-bold text-slate-500 bg-slate-50 px-1.5 py-0.5 rounded-md">ม้วนคงเหลือ</span>
          </div>
        </Link>

        <Link href="/accounts" className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 hover:border-purple-300 hover:shadow-md transition-all group">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-purple-50 rounded-xl flex items-center justify-center border border-purple-100 group-hover:bg-purple-100 transition">
              <Wallet weight="duotone" className="text-purple-500 text-xl" />
            </div>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">เคลียร์บิล & บัญชี</span>
          </div>
          <div className="text-2xl font-black text-slate-800 leading-none">฿{fmt(allTimeNetBalance)}</div>
          <div className="flex gap-2 mt-2">
            <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded-md">
              รอเคลียร์ ฿{fmt(readyToClearTotal)}
            </span>
          </div>
        </Link>
      </div>

      {/* Recent Activity Section */}
      <div className="grid md:grid-cols-2 gap-5">
        {/* Recent Projects */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Briefcase weight="fill" className="text-blue-500" />
              <h3 className="font-bold text-slate-800 text-sm">โปรเจกต์ล่าสุด</h3>
            </div>
            <Link href="/projects" className="text-xs text-blue-500 hover:text-blue-700 font-bold flex items-center gap-1 transition">
              ดูทั้งหมด <ArrowRight weight="bold" className="text-[10px]" />
            </Link>
          </div>
          <div className="divide-y divide-slate-50">
            {recentProjects.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-sm font-medium">
                <Briefcase className="text-3xl mx-auto mb-2 text-slate-200" />
                ยังไม่มีโปรเจกต์
              </div>
            ) : (
              recentProjects.map(p => (
                <Link href={`/projects/${p.id}`} key={p.id} className="flex items-center px-5 py-3.5 hover:bg-slate-50 transition gap-3">
                  <div className="w-9 h-9 bg-blue-50 rounded-xl flex items-center justify-center border border-blue-100 shrink-0">
                    <Briefcase weight="duotone" className="text-blue-500 text-sm" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-800 text-sm truncate">{p.name}</div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                      <Clock className="text-[10px]" />
                      {new Date(p.created_at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })}
                    </div>
                  </div>
                  {clearedProjectIds.has(p.id) && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                      🏷️ เคลียร์แล้ว
                    </span>
                  )}
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${getStatusColor(p.status)}`}>
                    {p.status}
                  </span>
                </Link>
              ))
            )}
          </div>
        </div>

        {/* Recent Accounts */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wallet weight="fill" className="text-purple-500" />
              <h3 className="font-bold text-slate-800 text-sm">รายการบัญชีล่าสุด</h3>
            </div>
            <Link href="/accounts" className="text-xs text-blue-500 hover:text-blue-700 font-bold flex items-center gap-1 transition">
              ดูทั้งหมด <ArrowRight weight="bold" className="text-[10px]" />
            </Link>
          </div>
          <div className="divide-y divide-slate-50">
            {recentAccounts.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-sm font-medium">
                <Wallet className="text-3xl mx-auto mb-2 text-slate-200" />
                ยังไม่มีรายการ
              </div>
            ) : (
              recentAccounts.map((acc, idx) => (
                <div key={acc.id || `${acc.created_at}_${acc.amount}_${idx}`} className="flex items-center px-5 py-3.5 hover:bg-slate-50 transition gap-3">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center border shrink-0 ${
                      acc.type === 'Income' ? 'bg-emerald-50 border-emerald-100' : 'bg-red-50 border-red-100'
                    }`}
                  >
                    {acc.type === 'Income' ? (
                      <TrendUp weight="bold" className="text-emerald-500 text-sm" />
                    ) : (
                      <TrendDown weight="bold" className="text-red-400 text-sm" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-800 text-sm truncate">{acc.detail || acc.category || '-'}</div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                      <span className="bg-slate-100 px-1.5 py-0.5 rounded text-[10px] font-medium">{acc.category}</span>
                    </div>
                  </div>
                  <span
                    className={`font-black text-sm shrink-0 ${
                      acc.type === 'Income' ? 'text-emerald-600' : 'text-slate-700'
                    }`}
                  >
                    {acc.type === 'Income' ? '+' : '-'}
                    {fmt(acc.amount)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-gradient-to-br from-slate-50 to-blue-50/50 rounded-2xl p-5 border border-slate-200/80">
        <h3 className="font-bold text-slate-600 text-sm mb-3 flex items-center gap-2">
          <Sparkle weight="fill" className="text-amber-400" /> ทางลัดด่วน
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          <Link
            href="/projects"
            className="bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 hover:text-blue-700 transition-all flex items-center gap-2 shadow-sm"
          >
            <Briefcase weight="duotone" className="text-blue-500" /> สร้างโปรเจกต์
          </Link>
          <Link
            href="/stock"
            className="bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 hover:text-emerald-700 transition-all flex items-center gap-2 shadow-sm"
          >
            <Scroll weight="duotone" className="text-emerald-500" /> ซื้อฟิล์มเพิ่มสต๊อก
          </Link>
          <Link
            href="/accounts"
            className="bg-white hover:bg-purple-50 border border-slate-200 hover:border-purple-300 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 hover:text-purple-700 transition-all flex items-center gap-2 shadow-sm"
          >
            <Wallet weight="duotone" className="text-purple-500" /> เคลียร์บิล / บัญชี
          </Link>
          <Link
            href="/annual-report"
            className="bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 hover:text-indigo-700 transition-all flex items-center gap-2 shadow-sm"
          >
            <ChartBar weight="duotone" className="text-indigo-500" /> รายงานประจำปี / Export
          </Link>
          <Link
            href="/quotations"
            className="bg-white hover:bg-amber-50 border border-slate-200 hover:border-amber-300 rounded-xl px-4 py-3 text-sm font-bold text-slate-700 hover:text-amber-700 transition-all flex items-center gap-2 shadow-sm"
          >
            <CalendarBlank weight="duotone" className="text-amber-500" /> สร้างใบเสนอราคา
          </Link>
        </div>
      </div>
    </div>
  );
}
