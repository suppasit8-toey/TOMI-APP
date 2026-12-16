'use client';

import { useState, useEffect, useMemo } from 'react';
import Script from 'next/script';
import Link from 'next/link';
import Swal from 'sweetalert2';
import {
  ChartBar,
  ChartPie,
  TrendUp,
  TrendDown,
  FileXls,
  FilePdf,
  Printer,
  Briefcase,
  Coins,
  CalendarBlank,
  Funnel,
  MagnifyingGlass,
  CheckSquare,
  Square,
  CaretDown,
  CaretUp,
  ArrowsClockwise,
  ArrowSquareOut,
  Sparkle,
  X,
  DownloadSimple,
  CheckCircle,
  Wallet,
  User,
  UsersThree,
  Wrench
} from '@phosphor-icons/react';
import { supabase } from '@/lib/supabase';

interface ProjectBreakdown {
  project: any;
  refDate: string; // YYYY-MM-DD
  year: number;
  month: number; // 1-12
  quarter: number; // 1-4
  depositIncome: number;
  finalIncome: number;
  totalIncome: number;
  measureCost: number;
  filmCost: number;
  superviseCost: number;
  installCost: number;
  otherCost: number;
  totalExpense: number;
  netProfit: number;
  marginPct: number;
  incomeItems: any[];
  expenseItems: any[];
  allItems: any[];
}

interface PeriodSummary {
  projectCount: number;
  income: number;
  measure: number;
  film: number;
  supervise: number;
  install: number;
  other: number;
  expense: number;
  profit: number;
  marginPct: number;
}

interface MeasureSupervisePerson {
  name: string;
  measureAmt: number;
  measureCount: number;
  superviseAmt: number;
  superviseCount: number;
  total: number;
  clearedAmt: number;
  pendingAmt: number;
  items: {
    id: string;
    projectId: string;
    projectName: string;
    quarter: number;
    month: number;
    stageName: string;
    detail: string;
    actionDate: string;
    amount: number;
    isCleared: boolean;
  }[];
}

interface MeasureSuperviseSummary {
  totalMeasure: number;
  measureCount: number;
  totalSupervise: number;
  superviseCount: number;
  grandTotal: number;
  clearedTotal: number;
  pendingTotal: number;
  byPerson: MeasureSupervisePerson[];
  byQuarter: { q: number; label: string; range: string; measure: number; supervise: number; total: number }[];
}

interface InstallFeeItem {
  id: string;
  projectId: string;
  projectName: string;
  customerName: string;
  projectStatus: string;
  projectIncome: number;
  quarter: number;
  month: number;
  detail: string;
  actionDate: string;
  amount: number;
  evidenceUrl?: string;
}

interface InstallFeeSummary {
  totalInstall: number;
  itemCount: number;
  projectCount: number;
  avgPerProject: number;
  items: InstallFeeItem[];
  byQuarter: { q: number; label: string; range: string; amount: number; count: number }[];
}

const MONTH_SHORT = ['', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const MONTH_FULL = [
  '',
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม'
];

const QUARTERS = [
  { q: 1, label: 'Q1', range: 'ม.ค. – มี.ค.', months: [1, 2, 3], accent: 'blue' },
  { q: 2, label: 'Q2', range: 'เม.ย. – มิ.ย.', months: [4, 5, 6], accent: 'indigo' },
  { q: 3, label: 'Q3', range: 'ก.ค. – ก.ย.', months: [7, 8, 9], accent: 'emerald' },
  { q: 4, label: 'Q4', range: 'ต.ค. – ธ.ค.', months: [10, 11, 12], accent: 'amber' }
];

const getStatusBadge = (s: string) =>
  ({
    ใหม่: 'bg-gray-100 text-gray-700',
    นัดวัด: 'bg-yellow-100 text-yellow-700',
    เสนอราคา: 'bg-blue-100 text-blue-700',
    รอติดตั้ง: 'bg-purple-100 text-purple-700',
    รอรับเงิน: 'bg-orange-100 text-orange-700',
    รอปิดงาน: 'bg-orange-100 text-orange-700',
    เสร็จสิ้น: 'bg-emerald-100 text-emerald-700',
    ยกเลิก: 'bg-red-100 text-red-700'
  }[s] || 'bg-gray-100 text-gray-700');

const emptySummary = (): PeriodSummary => ({
  projectCount: 0,
  income: 0,
  measure: 0,
  film: 0,
  supervise: 0,
  install: 0,
  other: 0,
  expense: 0,
  profit: 0,
  marginPct: 0
});

const summarizeList = (list: ProjectBreakdown[]): PeriodSummary => {
  const s = emptySummary();
  s.projectCount = list.length;
  for (const b of list) {
    s.income += b.totalIncome;
    s.measure += b.measureCost;
    s.film += b.filmCost;
    s.supervise += b.superviseCost;
    s.install += b.installCost;
    s.other += b.otherCost;
    s.expense += b.totalExpense;
    s.profit += b.netProfit;
  }
  s.marginPct = s.income > 0 ? (s.profit / s.income) * 100 : 0;
  return s;
};

const summarizeMeasureSupervise = (
  list: ProjectBreakdown[],
  clearedMap: Record<string, string>
): MeasureSuperviseSummary => {
  let totalMeasure = 0;
  let measureCount = 0;
  let totalSupervise = 0;
  let superviseCount = 0;
  let clearedTotal = 0;
  let pendingTotal = 0;

  const personMap: Record<string, MeasureSupervisePerson> = {};
  const qMap: Record<number, { measure: number; supervise: number }> = {
    1: { measure: 0, supervise: 0 },
    2: { measure: 0, supervise: 0 },
    3: { measure: 0, supervise: 0 },
    4: { measure: 0, supervise: 0 }
  };

  for (const b of list) {
    const isCleared = !!clearedMap[b.project.id];
    for (const t of b.allItems) {
      const amt = Number(t.amount) || 0;
      if (amt <= 0) continue;
      const isMeasure = t.stage_name?.includes('วัดหน้างาน');
      const isSupervise = t.stage_name?.includes('คุมงานติดตั้ง');
      if (!isMeasure && !isSupervise) continue;

      const uName = t.ref_user_id || 'ไม่ระบุผู้รับผิดชอบ';
      if (!personMap[uName]) {
        personMap[uName] = {
          name: uName,
          measureAmt: 0,
          measureCount: 0,
          superviseAmt: 0,
          superviseCount: 0,
          total: 0,
          clearedAmt: 0,
          pendingAmt: 0,
          items: []
        };
      }

      if (isMeasure) {
        totalMeasure += amt;
        measureCount += 1;
        personMap[uName].measureAmt += amt;
        personMap[uName].measureCount += 1;
        qMap[b.quarter].measure += amt;
      } else {
        totalSupervise += amt;
        superviseCount += 1;
        personMap[uName].superviseAmt += amt;
        personMap[uName].superviseCount += 1;
        qMap[b.quarter].supervise += amt;
      }

      personMap[uName].total += amt;
      if (isCleared) {
        clearedTotal += amt;
        personMap[uName].clearedAmt += amt;
      } else {
        pendingTotal += amt;
        personMap[uName].pendingAmt += amt;
      }

      personMap[uName].items.push({
        id: t.id,
        projectId: b.project.id,
        projectName: b.project.name,
        quarter: b.quarter,
        month: b.month,
        stageName: t.stage_name || '-',
        detail: t.detail || t.stage_name || '-',
        actionDate: t.action_date || b.refDate,
        amount: amt,
        isCleared
      });
    }
  }

  const byPerson = Object.values(personMap).sort((a, b) => b.total - a.total);
  const byQuarter = QUARTERS.map(q => ({
    q: q.q,
    label: q.label,
    range: q.range,
    measure: qMap[q.q].measure,
    supervise: qMap[q.q].supervise,
    total: qMap[q.q].measure + qMap[q.q].supervise
  }));

  return {
    totalMeasure,
    measureCount,
    totalSupervise,
    superviseCount,
    grandTotal: totalMeasure + totalSupervise,
    clearedTotal,
    pendingTotal,
    byPerson,
    byQuarter
  };
};

const summarizeInstallFees = (list: ProjectBreakdown[]): InstallFeeSummary => {
  let totalInstall = 0;
  const projectIdSet = new Set<string>();
  const items: InstallFeeItem[] = [];
  const qMap: Record<number, { amount: number; count: number }> = {
    1: { amount: 0, count: 0 },
    2: { amount: 0, count: 0 },
    3: { amount: 0, count: 0 },
    4: { amount: 0, count: 0 }
  };

  for (const b of list) {
    for (const t of b.allItems) {
      const amt = Number(t.amount) || 0;
      if (!t.is_cost || amt <= 0) continue;
      if (t.stage_name?.includes('คุมงานติดตั้ง')) continue;
      if (!t.stage_name?.includes('ค่าติดตั้ง')) continue;

      totalInstall += amt;
      projectIdSet.add(b.project.id);
      qMap[b.quarter].amount += amt;
      qMap[b.quarter].count += 1;

      items.push({
        id: t.id,
        projectId: b.project.id,
        projectName: b.project.name,
        customerName: b.project.customer_name || '',
        projectStatus: b.project.status || '',
        projectIncome: b.totalIncome,
        quarter: b.quarter,
        month: b.month,
        detail: t.detail || t.stage_name || 'ค่าติดตั้ง',
        actionDate: t.action_date || b.refDate,
        amount: amt,
        evidenceUrl: t.evidence_url || ''
      });
    }
  }

  items.sort((a, b) => (b.actionDate || '').localeCompare(a.actionDate || ''));

  const projectCount = projectIdSet.size;
  const avgPerProject = projectCount > 0 ? totalInstall / projectCount : 0;
  const byQuarter = QUARTERS.map(q => ({
    q: q.q,
    label: q.label,
    range: q.range,
    amount: qMap[q.q].amount,
    count: qMap[q.q].count
  }));

  return {
    totalInstall,
    itemCount: items.length,
    projectCount,
    avgPerProject,
    items,
    byQuarter
  };
};

export default function AnnualReportPage() {
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [clearedMap, setClearedMap] = useState<Record<string, string>>({});

  // Filter controls
  const [selectedYear, setSelectedYear] = useState<string>(new Date().getFullYear().toString());
  const [statusMode, setStatusMode] = useState<'completed' | 'active_all'>('completed');
  const [dateMode, setDateMode] = useState<'created' | 'closed'>('created');
  const [includeLaborInCost, setIncludeLaborInCost] = useState<boolean>(true);
  const [selectedQuarter, setSelectedQuarter] = useState<number | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'date_desc' | 'profit_desc' | 'profit_asc' | 'income_desc' | 'margin_desc'>('date_desc');

  // Row expand & checkbox selection for custom Export
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [expandedPersonNames, setExpandedPersonNames] = useState<Record<string, boolean>>({});
  const [deselectedIds, setDeselectedIds] = useState<Record<string, boolean>>({});
  const [hoveredMonth, setHoveredMonth] = useState<number | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);

  const loadData = async () => {
    setLoading(true);
    const [projRes, trRes, clrRes] = await Promise.all([
      supabase.from('projects').select('*').order('created_at', { ascending: false }),
      supabase.from('project_transactions').select('*').order('action_date', { ascending: true }),
      supabase.from('app_logs').select('*').eq('action_type', 'BILL_CLEARING').order('created_at', { ascending: false })
    ]);

    const projData = projRes.data || [];
    const trData = trRes.data || [];

    const cMap: Record<string, string> = {};
    if (clrRes.data) {
      for (const row of clrRes.data) {
        try {
          const parsed = JSON.parse(row.description || '{}');
          if (Array.isArray(parsed.project_ids)) {
            parsed.project_ids.forEach((pid: string) => {
              if (!cMap[pid]) cMap[pid] = parsed.clear_date || '';
            });
          }
        } catch {}
      }
    }

    setProjects(projData);
    setTransactions(trData);
    setClearedMap(cMap);

    // Auto-select latest year with data if current year has no projects
    if (projData.length > 0) {
      const currentYr = new Date().getFullYear().toString();
      const yearsFound = Array.from(
        new Set(
          projData
            .map(p => (p.created_at ? new Date(p.created_at).getFullYear().toString() : ''))
            .filter(Boolean)
        )
      ).sort((a, b) => Number(b) - Number(a));
      if (yearsFound.length > 0 && !yearsFound.includes(currentYr)) {
        setSelectedYear(yearsFound[0]);
      }
    }

    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  // Build full breakdown for all projects
  const allBreakdowns: ProjectBreakdown[] = useMemo(() => {
    const trByProject: Record<string, any[]> = {};
    for (const t of transactions) {
      if (!t.project_id) continue;
      if (!trByProject[t.project_id]) trByProject[t.project_id] = [];
      trByProject[t.project_id].push(t);
    }

    return projects.map(proj => {
      const trans = trByProject[proj.id] || [];
      let depositIncome = 0;
      let finalIncome = 0;
      let measureCost = 0;
      let filmCost = 0;
      let superviseCost = 0;
      let installCost = 0;
      let otherCost = 0;
      const incomeItems: any[] = [];
      const expenseItems: any[] = [];

      let finalStageDate = '';
      let latestActionDate = '';

      for (const t of trans) {
        const amt = Number(t.amount) || 0;
        if (t.action_date) {
          if (t.action_date > latestActionDate) latestActionDate = t.action_date;
          if (t.stage_name?.includes('งวดสุดท้าย') && t.action_date > finalStageDate) {
            finalStageDate = t.action_date;
          }
        }
        if (t.type === 'Income') {
          if (t.stage_name?.includes('รับมัดจำ')) depositIncome += amt;
          else finalIncome += amt;
          incomeItems.push(t);
        }
        if (t.is_cost) {
          if (t.stage_name?.includes('วัดหน้างาน')) measureCost += amt;
          else if (t.stage_name?.includes('ใช้ฟิล์ม')) filmCost += amt;
          else if (t.stage_name?.includes('คุมงานติดตั้ง')) superviseCost += amt;
          else if (t.stage_name?.includes('ค่าติดตั้ง')) installCost += amt;
          else otherCost += amt;
          expenseItems.push(t);
        }
      }

      const totalIncome = Number(proj.total_income) || depositIncome + finalIncome;
      const rawExpense =
        Number(proj.total_expense) || measureCost + filmCost + superviseCost + installCost + otherCost;
      const totalExpense = includeLaborInCost
        ? rawExpense
        : Math.max(0, rawExpense - measureCost - superviseCost);
      const netProfit = includeLaborInCost
        ? proj.net_profit !== undefined && proj.net_profit !== null
          ? Number(proj.net_profit)
          : totalIncome - totalExpense
        : totalIncome - totalExpense;
      const marginPct = totalIncome > 0 ? (netProfit / totalIncome) * 100 : 0;

      const createdStr = proj.created_at
        ? new Date(proj.created_at).toISOString().split('T')[0]
        : new Date().toISOString().split('T')[0];

      const refDate = dateMode === 'closed' ? finalStageDate || latestActionDate || createdStr : createdStr;
      const [yStr, mStr] = refDate.split('-');
      const year = parseInt(yStr, 10) || new Date().getFullYear();
      const month = Math.min(12, Math.max(1, parseInt(mStr, 10) || 1));
      const quarter = Math.ceil(month / 3);

      return {
        project: proj,
        refDate,
        year,
        month,
        quarter,
        depositIncome,
        finalIncome,
        totalIncome,
        measureCost,
        filmCost,
        superviseCost,
        installCost,
        otherCost,
        totalExpense,
        netProfit,
        marginPct,
        incomeItems,
        expenseItems,
        allItems: trans
      };
    });
  }, [projects, transactions, dateMode, includeLaborInCost]);

  // Available years dropdown
  const availableYears = useMemo(() => {
    const yrs = new Set<number>([new Date().getFullYear()]);
    allBreakdowns.forEach(b => yrs.add(b.year));
    return Array.from(yrs).sort((a, b) => b - a);
  }, [allBreakdowns]);

  // Projects filtered by Year & Status (used for Annual KPI, Quarterly, Monthly summaries)
  const yearProjects = useMemo(() => {
    return allBreakdowns.filter(b => {
      if (statusMode === 'completed' && b.project.status !== 'เสร็จสิ้น') return false;
      if (statusMode === 'active_all' && b.project.status === 'ยกเลิก') return false;
      if (selectedYear !== 'ALL' && b.year.toString() !== selectedYear) return false;
      return true;
    });
  }, [allBreakdowns, statusMode, selectedYear]);

  // Annual summary
  const annualSummary = useMemo(() => summarizeList(yearProjects), [yearProjects]);

  // Quarterly summaries (Q1 - Q4)
  const quarterlyData = useMemo(() => {
    return QUARTERS.map(qInfo => {
      const list = yearProjects.filter(b => b.quarter === qInfo.q);
      const summary = summarizeList(list);
      return { ...qInfo, summary, projects: list };
    });
  }, [yearProjects]);

  // Monthly summaries (1 - 12)
  const monthlyData = useMemo(() => {
    return Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const q = Math.ceil(m / 3);
      const list = yearProjects.filter(b => b.month === m);
      const summary = summarizeList(list);
      return { month: m, quarter: q, shortName: MONTH_SHORT[m], fullName: MONTH_FULL[m], summary, projects: list };
    });
  }, [yearProjects]);

  // Highlights: Best Quarter, Best Month, Top Project
  const bestQuarter = useMemo(() => {
    const withData = quarterlyData.filter(q => q.summary.projectCount > 0);
    if (withData.length === 0) return null;
    return withData.reduce((best, cur) => (cur.summary.profit > best.summary.profit ? cur : best), withData[0]);
  }, [quarterlyData]);

  const bestMonth = useMemo(() => {
    const withData = monthlyData.filter(m => m.summary.projectCount > 0);
    if (withData.length === 0) return null;
    return withData.reduce((best, cur) => (cur.summary.profit > best.summary.profit ? cur : best), withData[0]);
  }, [monthlyData]);

  const topProject = useMemo(() => {
    if (yearProjects.length === 0) return null;
    return yearProjects.reduce((best, cur) => (cur.netProfit > best.netProfit ? cur : best), yearProjects[0]);
  }, [yearProjects]);

  // Filtered & sorted project list for the Detailed Breakdown table
  const visibleProjects = useMemo(() => {
    let list = yearProjects.filter(b => {
      if (selectedQuarter && b.quarter !== selectedQuarter) return false;
      if (selectedMonth && b.month !== selectedMonth) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const nameMatch = b.project.name?.toLowerCase().includes(q);
        const custMatch = b.project.customer_name?.toLowerCase().includes(q);
        const telMatch = b.project.tel?.toLowerCase().includes(q);
        if (!nameMatch && !custMatch && !telMatch) return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sortBy === 'profit_desc') return b.netProfit - a.netProfit;
      if (sortBy === 'profit_asc') return a.netProfit - b.netProfit;
      if (sortBy === 'income_desc') return b.totalIncome - a.totalIncome;
      if (sortBy === 'margin_desc') return b.marginPct - a.marginPct;
      return b.refDate.localeCompare(a.refDate);
    });

    return list;
  }, [yearProjects, selectedQuarter, selectedMonth, searchQuery, sortBy]);

  // Selected projects for Export (default: all visible projects are selected unless unchecked)
  const selectedProjectsForExport = useMemo(() => {
    return visibleProjects.filter(b => !deselectedIds[b.project.id]);
  }, [visibleProjects, deselectedIds]);

  const selectedExportSummary = useMemo(
    () => summarizeList(selectedProjectsForExport),
    [selectedProjectsForExport]
  );

  // Measure & Supervise summaries (UI follows visibleProjects, Export follows selectedProjectsForExport)
  const measureSuperviseUI = useMemo(
    () => summarizeMeasureSupervise(visibleProjects, clearedMap),
    [visibleProjects, clearedMap]
  );

  const measureSuperviseExport = useMemo(
    () => summarizeMeasureSupervise(selectedProjectsForExport, clearedMap),
    [selectedProjectsForExport, clearedMap]
  );

  // Installation Fee summaries (UI follows visibleProjects, Export follows selectedProjectsForExport)
  const installFeeUI = useMemo(
    () => summarizeInstallFees(visibleProjects),
    [visibleProjects]
  );

  const installFeeExport = useMemo(
    () => summarizeInstallFees(selectedProjectsForExport),
    [selectedProjectsForExport]
  );

  // Chunk selected projects into clean PDF pages (16 rows per page so no row is ever cut)
  const pdfProjectChunks = useMemo(() => {
    const chunkSize = 16;
    const chunks: ProjectBreakdown[][] = [];
    for (let i = 0; i < selectedProjectsForExport.length; i += chunkSize) {
      chunks.push(selectedProjectsForExport.slice(i, i + chunkSize));
    }
    return chunks.length > 0 ? chunks : [[]];
  }, [selectedProjectsForExport]);

  const totalPdfPages = 3 + pdfProjectChunks.length;

  const toggleProjectSelect = (id: string) => {
    setDeselectedIds(prev => {
      const next = { ...prev };
      if (next[id]) delete next[id];
      else next[id] = true;
      return next;
    });
  };

  const selectAllVisible = () => {
    setDeselectedIds(prev => {
      const next = { ...prev };
      visibleProjects.forEach(b => delete next[b.project.id]);
      return next;
    });
  };

  const deselectAllVisible = () => {
    setDeselectedIds(prev => {
      const next = { ...prev };
      visibleProjects.forEach(b => {
        next[b.project.id] = true;
      });
      return next;
    });
  };

  const toggleExpand = (id: string) => {
    setExpandedIds(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleQuarterClick = (q: number) => {
    setSelectedMonth(null);
    setSelectedQuarter(prev => (prev === q ? null : q));
  };

  const handleMonthClick = (m: number) => {
    setSelectedQuarter(Math.ceil(m / 3));
    setSelectedMonth(prev => (prev === m ? null : m));
  };

  const clearPeriodFilter = () => {
    setSelectedQuarter(null);
    setSelectedMonth(null);
  };

  const fmt = (num: number) => new Intl.NumberFormat('th-TH', { maximumFractionDigits: 0 }).format(Math.round(num || 0));
  const fmtDate = (dateStr: string) => {
    if (!dateStr) return '-';
    try {
      return new Date(dateStr).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  };

  const periodTitle = useMemo(() => {
    const yrLabel = selectedYear === 'ALL' ? 'ทุกปี' : `ปี ${selectedYear} (พ.ศ. ${Number(selectedYear) + 543})`;
    if (selectedMonth) return `${MONTH_FULL[selectedMonth]} ${yrLabel}`;
    if (selectedQuarter) {
      const qObj = QUARTERS.find(q => q.q === selectedQuarter);
      return `ไตรมาส ${selectedQuarter} (${qObj?.range}) ${yrLabel}`;
    }
    return `ประจำ${yrLabel}`;
  }, [selectedYear, selectedQuarter, selectedMonth]);

  // Max value for monthly bar chart scaling
  const maxMonthlyValue = useMemo(() => {
    let maxVal = 1;
    monthlyData.forEach(m => {
      maxVal = Math.max(maxVal, m.summary.income, m.summary.expense, Math.abs(m.summary.profit));
    });
    return maxVal;
  }, [monthlyData]);

  // ==================== EXPORT EXCEL (.XLSX) ====================
  const exportToExcel = () => {
    // @ts-ignore
    if (typeof window === 'undefined' || !window.XLSX) {
      Swal.fire('รอสักครู่', 'ระบบกำลังโหลดโมดูล Excel กรุณากดใหม่อีกครั้งครับ', 'warning');
      return;
    }
    if (selectedProjectsForExport.length === 0) {
      Swal.fire('ยังไม่ได้เลือกโปรเจกต์', 'กรุณาเลือกอย่างน้อย 1 โปรเจกต์เพื่อ Export ครับ', 'info');
      return;
    }

    const yearLabel = selectedYear === 'ALL' ? 'ALL' : selectedYear;

    // Sheet 1: Quarterly Summary (Q1-Q4)
    const sheet1Rows: any[][] = [
      [`TOMI FILM — รายงานสรุปผลประกอบการประจำปี (${periodTitle})`],
      [`สถานะข้อมูล: ${statusMode === 'completed' ? 'เฉพาะโปรเจกต์เสร็จสิ้น' : 'ทั้งหมด (ไม่รวมยกเลิก)'} | อ้างอิงวันที่: ${dateMode === 'created' ? 'วันที่สร้างโปรเจกต์' : 'วันที่ปิดงาน/งวดสุดท้าย'} | โหมดต้นทุน: ${includeLaborInCost ? 'รวมค่าวัด/ค่าคุมในต้นทุน' : 'ไม่รวมค่าวัด/ค่าคุมในต้นทุน'}`],
      [],
      [
        'ไตรมาส',
        'ช่วงเดือน',
        'จำนวนโปรเจกต์',
        'รายรับรวม (บาท)',
        'ค่าฟิล์มตัดสต็อก (บาท)',
        'ค่าช่างติดตั้ง (บาท)',
        'ค่าวัดหน้างาน (บาท)',
        'ค่าคุมงานติดตั้ง (บาท)',
        'ค่าใช้จ่ายอื่น (บาท)',
        'ต้นทุนรวม (บาท)',
        'กำไรสุทธิ (บาท)',
        '% กำไร (Margin)',
        'สัดส่วนกำไรทั้งปี (%)'
      ]
    ];

    quarterlyData.forEach(q => {
      const sharePct = annualSummary.profit > 0 ? (q.summary.profit / annualSummary.profit) * 100 : 0;
      sheet1Rows.push([
        q.label,
        q.range,
        q.summary.projectCount,
        Math.round(q.summary.income),
        Math.round(q.summary.film),
        Math.round(q.summary.install),
        Math.round(q.summary.measure),
        Math.round(q.summary.supervise),
        Math.round(q.summary.other),
        Math.round(q.summary.expense),
        Math.round(q.summary.profit),
        `${q.summary.marginPct.toFixed(1)}%`,
        `${sharePct.toFixed(1)}%`
      ]);
    });

    sheet1Rows.push([
      'รวมทั้งปี',
      'ม.ค. – ธ.ค.',
      annualSummary.projectCount,
      Math.round(annualSummary.income),
      Math.round(annualSummary.film),
      Math.round(annualSummary.install),
      Math.round(annualSummary.measure),
      Math.round(annualSummary.supervise),
      Math.round(annualSummary.other),
      Math.round(annualSummary.expense),
      Math.round(annualSummary.profit),
      `${annualSummary.marginPct.toFixed(1)}%`,
      '100.0%'
    ]);

    // Sheet 2: Monthly Summary (12 months + Q subtotals)
    const sheet2Rows: any[][] = [
      [`TOMI FILM — สรุปรายรับ-ต้นทุน-กำไร รายเดือน (${selectedYear === 'ALL' ? 'ทุกปี' : `ปี ${selectedYear}`})`],
      [],
      [
        'ไตรมาส',
        'เดือน',
        'จำนวนโปรเจกต์',
        'รายรับรวม (บาท)',
        'ค่าฟิล์มตัดสต็อก (บาท)',
        'ค่าช่างติดตั้ง (บาท)',
        'ค่าวัดหน้างาน (บาท)',
        'ค่าคุมงานติดตั้ง (บาท)',
        'ค่าใช้จ่ายอื่น (บาท)',
        'ต้นทุนรวม (บาท)',
        'กำไรสุทธิ (บาท)',
        '% กำไร'
      ]
    ];

    QUARTERS.forEach(qInfo => {
      qInfo.months.forEach(mNum => {
        const mObj = monthlyData[mNum - 1];
        sheet2Rows.push([
          qInfo.label,
          mObj.fullName,
          mObj.summary.projectCount,
          Math.round(mObj.summary.income),
          Math.round(mObj.summary.film),
          Math.round(mObj.summary.install),
          Math.round(mObj.summary.measure),
          Math.round(mObj.summary.supervise),
          Math.round(mObj.summary.other),
          Math.round(mObj.summary.expense),
          Math.round(mObj.summary.profit),
          `${mObj.summary.marginPct.toFixed(1)}%`
        ]);
      });
      const qObj = quarterlyData[qInfo.q - 1];
      sheet2Rows.push([
        `รวม ${qInfo.label}`,
        qInfo.range,
        qObj.summary.projectCount,
        Math.round(qObj.summary.income),
        Math.round(qObj.summary.film),
        Math.round(qObj.summary.install),
        Math.round(qObj.summary.measure),
        Math.round(qObj.summary.supervise),
        Math.round(qObj.summary.other),
        Math.round(qObj.summary.expense),
        Math.round(qObj.summary.profit),
        `${qObj.summary.marginPct.toFixed(1)}%`
      ]);
    });

    sheet2Rows.push([
      'รวมทั้งปี',
      '12 เดือน',
      annualSummary.projectCount,
      Math.round(annualSummary.income),
      Math.round(annualSummary.film),
      Math.round(annualSummary.install),
      Math.round(annualSummary.measure),
      Math.round(annualSummary.supervise),
      Math.round(annualSummary.other),
      Math.round(annualSummary.expense),
      Math.round(annualSummary.profit),
      `${annualSummary.marginPct.toFixed(1)}%`
    ]);

    // Sheet 3: Selected Projects Detailed Profit
    const sheet3Rows: any[][] = [
      [`รายละเอียดกำไรรายโปรเจกต์ — ${periodTitle} (เลือก Export ${selectedProjectsForExport.length} โปรเจกต์)`],
      [],
      [
        'ลำดับ',
        'ไตรมาส',
        'เดือน',
        'วันที่อ้างอิง',
        'ชื่อโปรเจกต์',
        'ลูกค้า',
        'สถานะ',
        'รับมัดจำ (บาท)',
        'งวดสุดท้าย (บาท)',
        'รายรับรวม (บาท)',
        'ค่าฟิล์ม (บาท)',
        'ค่าช่างติดตั้ง (บาท)',
        'ค่าวัดหน้างาน (บาท)',
        'ค่าคุมงาน (บาท)',
        'ค่าใช้จ่ายอื่น (บาท)',
        'ต้นทุนรวม (บาท)',
        'กำไรสุทธิ (บาท)',
        '% กำไร',
        'สถานะเคลียร์บิล'
      ]
    ];

    selectedProjectsForExport.forEach((b, idx) => {
      sheet3Rows.push([
        idx + 1,
        `Q${b.quarter}`,
        MONTH_FULL[b.month],
        fmtDate(b.refDate),
        b.project.name,
        b.project.customer_name || '-',
        b.project.status,
        Math.round(b.depositIncome),
        Math.round(b.finalIncome),
        Math.round(b.totalIncome),
        Math.round(b.filmCost),
        Math.round(b.installCost),
        Math.round(b.measureCost),
        Math.round(b.superviseCost),
        Math.round(b.otherCost),
        Math.round(b.totalExpense),
        Math.round(b.netProfit),
        `${b.marginPct.toFixed(1)}%`,
        clearedMap[b.project.id]
          ? `เคลียร์แล้ว (${fmtDate(clearedMap[b.project.id])})`
          : b.project.status === 'เสร็จสิ้น' && b.measureCost <= 0 && b.superviseCost <= 0
            ? 'เคลียร์แล้ว (ค่าวัด/คุมงาน 0 บาท)'
            : 'รอเคลียร์บิล'
      ]);
    });

    sheet3Rows.push([
      '',
      '',
      '',
      '',
      `รวมทั้งหมด (${selectedExportSummary.projectCount} โปรเจกต์)`,
      '',
      '',
      '',
      '',
      Math.round(selectedExportSummary.income),
      Math.round(selectedExportSummary.film),
      Math.round(selectedExportSummary.install),
      Math.round(selectedExportSummary.measure),
      Math.round(selectedExportSummary.supervise),
      Math.round(selectedExportSummary.other),
      Math.round(selectedExportSummary.expense),
      Math.round(selectedExportSummary.profit),
      `${selectedExportSummary.marginPct.toFixed(1)}%`,
      ''
    ]);

    // Sheet 4: Itemized Transactions of Selected Projects
    const sheet4Rows: any[][] = [
      ['ไตรมาส', 'เดือน', 'ชื่อโปรเจกต์', 'วันที่ทำรายการ', 'ประเภท', 'ขั้นตอน', 'รายละเอียด', 'ผู้รับผิดชอบ', 'รายรับ (บาท)', 'ต้นทุน/รายจ่าย (บาท)']
    ];

    selectedProjectsForExport.forEach(b => {
      b.allItems.forEach((t: any) => {
        if (t.type === 'Income' || t.is_cost) {
          sheet4Rows.push([
            `Q${b.quarter}`,
            MONTH_FULL[b.month],
            b.project.name,
            fmtDate(t.action_date),
            t.is_cost ? 'ต้นทุน/รายจ่าย' : 'รายรับ',
            t.stage_name || '-',
            t.detail || t.stage_name || '-',
            t.ref_user_id || '-',
            t.type === 'Income' ? Math.round(Number(t.amount) || 0) : 0,
            t.is_cost ? Math.round(Number(t.amount) || 0) : 0
          ]);
        }
      });
    });

    // Sheet 5: Measure & Supervise Fee Summary (รายบุคคล + รายไตรมาส)
    const sheet5Rows: any[][] = [
      [`TOMI FILM — สรุปค่าวัดหน้างาน & ค่าคุมงานติดตั้ง (${periodTitle})`],
      [],
      ['สรุปรายบุคคล'],
      ['ลำดับ', 'ผู้รับผิดชอบ', 'จำนวนวัดหน้างาน (ครั้ง)', 'ค่าวัดหน้างาน (บาท)', 'จำนวนคุมงาน (ครั้ง)', 'ค่าคุมงานติดตั้ง (บาท)', 'รวมทั้งหมด (บาท)', 'เคลียร์บิลแล้ว (บาท)', 'รอเคลียร์บิล (บาท)']
    ];

    measureSuperviseExport.byPerson.forEach((p, idx) => {
      sheet5Rows.push([
        idx + 1,
        p.name,
        p.measureCount,
        Math.round(p.measureAmt),
        p.superviseCount,
        Math.round(p.superviseAmt),
        Math.round(p.total),
        Math.round(p.clearedAmt),
        Math.round(p.pendingAmt)
      ]);
    });

    sheet5Rows.push([
      '',
      'รวมทั้งหมด',
      measureSuperviseExport.measureCount,
      Math.round(measureSuperviseExport.totalMeasure),
      measureSuperviseExport.superviseCount,
      Math.round(measureSuperviseExport.totalSupervise),
      Math.round(measureSuperviseExport.grandTotal),
      Math.round(measureSuperviseExport.clearedTotal),
      Math.round(measureSuperviseExport.pendingTotal)
    ]);

    sheet5Rows.push([], ['สรุปค่าวัด & ค่าคุมงาน รายไตรมาส'], ['ไตรมาส', 'ช่วงเดือน', 'ค่าวัดหน้างาน (บาท)', 'ค่าคุมงานติดตั้ง (บาท)', 'รวม (บาท)']);
    measureSuperviseExport.byQuarter.forEach(q => {
      sheet5Rows.push([q.label, q.range, Math.round(q.measure), Math.round(q.supervise), Math.round(q.total)]);
    });

    // Sheet 6: Installation Fee Summary (สรุปเฉพาะค่าติดตั้ง)
    const sheet6Rows: any[][] = [
      [`TOMI FILM — สรุปเฉพาะค่าติดตั้ง (${periodTitle})`],
      [],
      ['ลำดับ', 'วันที่', 'ไตรมาส', 'เดือน', 'ชื่อโปรเจกต์', 'ลูกค้า', 'รายละเอียดค่าติดตั้ง', 'รายรับโปรเจกต์ (บาท)', 'ค่าติดตั้ง (บาท)', '% ของรายรับ']
    ];

    installFeeExport.items.forEach((item, idx) => {
      const pctOfIncome = item.projectIncome > 0 ? `${((item.amount / item.projectIncome) * 100).toFixed(1)}%` : '-';
      sheet6Rows.push([
        idx + 1,
        fmtDate(item.actionDate),
        `Q${item.quarter}`,
        MONTH_FULL[item.month],
        item.projectName,
        item.customerName || '-',
        item.detail,
        Math.round(item.projectIncome),
        Math.round(item.amount),
        pctOfIncome
      ]);
    });

    sheet6Rows.push([
      '',
      '',
      '',
      '',
      `รวมทั้งหมด (${installFeeExport.itemCount} รายการ / ${installFeeExport.projectCount} โปรเจกต์)`,
      '',
      '',
      '',
      Math.round(installFeeExport.totalInstall),
      ''
    ]);

    sheet6Rows.push([], ['สรุปค่าติดตั้งรายไตรมาส'], ['ไตรมาส', 'ช่วงเดือน', 'จำนวนรายการ', 'ค่าติดตั้งรวม (บาท)']);
    installFeeExport.byQuarter.forEach(q => {
      sheet6Rows.push([q.label, q.range, q.count, Math.round(q.amount)]);
    });

    // @ts-ignore
    const XLSX = window.XLSX;
    const wb = XLSX.utils.book_new();
    const ws1 = XLSX.utils.aoa_to_sheet(sheet1Rows);
    const ws2 = XLSX.utils.aoa_to_sheet(sheet2Rows);
    const ws3 = XLSX.utils.aoa_to_sheet(sheet3Rows);
    const ws4 = XLSX.utils.aoa_to_sheet(sheet4Rows);
    const ws5 = XLSX.utils.aoa_to_sheet(sheet5Rows);
    const ws6 = XLSX.utils.aoa_to_sheet(sheet6Rows);

    ws1['!cols'] = [{ wch: 12 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 18 }, { wch: 14 }, { wch: 16 }];
    ws2['!cols'] = [{ wch: 12 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 18 }, { wch: 12 }];
    ws3['!cols'] = [{ wch: 8 }, { wch: 10 }, { wch: 14 }, { wch: 15 }, { wch: 32 }, { wch: 20 }, { wch: 12 }, { wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 10 }, { wch: 22 }];
    ws4['!cols'] = [{ wch: 10 }, { wch: 14 }, { wch: 30 }, { wch: 15 }, { wch: 16 }, { wch: 20 }, { wch: 34 }, { wch: 16 }, { wch: 15 }, { wch: 16 }];
    ws5['!cols'] = [{ wch: 8 }, { wch: 22 }, { wch: 20 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 18 }];
    ws6['!cols'] = [{ wch: 8 }, { wch: 15 }, { wch: 10 }, { wch: 14 }, { wch: 32 }, { wch: 20 }, { wch: 32 }, { wch: 18 }, { wch: 16 }, { wch: 12 }];

    XLSX.utils.book_append_sheet(wb, ws1, 'สรุปรายไตรมาส');
    XLSX.utils.book_append_sheet(wb, ws2, 'สรุปรายเดือน');
    XLSX.utils.book_append_sheet(wb, ws3, 'กำไรรายโปรเจกต์');
    XLSX.utils.book_append_sheet(wb, ws4, 'รายการรับจ่ายละเอียด');
    XLSX.utils.book_append_sheet(wb, ws5, 'สรุปค่าวัด-คุมงาน');
    XLSX.utils.book_append_sheet(wb, ws6, 'สรุปค่าติดตั้ง');

    const scopeSuffix = selectedMonth
      ? `M${String(selectedMonth).padStart(2, '0')}`
      : selectedQuarter
      ? `Q${selectedQuarter}`
      : 'FullYear';
    const fileName = `TomiFilm_AnnualReport_${yearLabel}_${scopeSuffix}.xlsx`;
    XLSX.writeFile(wb, fileName);

    Swal.fire({
      title: 'Export Excel สำเร็จ!',
      text: `ดาวน์โหลดไฟล์ ${fileName} (6 ชีทพร้อมพรีเซนต์) เรียบร้อยแล้ว`,
      icon: 'success',
      timer: 2200,
      showConfirmButton: false
    });
  };

  // ==================== EXPORT PDF (.PDF — MULTI-PAGE A4 LANDSCAPE EXECUTIVE DECK) ====================
  const exportToPDF = async () => {
    // @ts-ignore
    if (typeof window === 'undefined' || !window.jspdf || !window.domtoimage) {
      Swal.fire('รอสักครู่', 'ระบบกำลังโหลดโมดูลสร้าง PDF กรุณากดใหม่อีกครั้งครับ', 'warning');
      return;
    }
    if (selectedProjectsForExport.length === 0) {
      Swal.fire('ยังไม่ได้เลือกโปรเจกต์', 'กรุณาเลือกอย่างน้อย 1 โปรเจกต์เพื่อ Export PDF ครับ', 'info');
      return;
    }

    setExportingPdf(true);
    Swal.fire({
      title: 'กำลังสร้างเอกสาร PDF รายงานประจำปี...',
      text: `กำลังจัดหน้าเอกสารพรีเซนต์ ${totalPdfPages} หน้า (ภาพรวม, รายเดือน, ค่าวัด/คุมงาน, รายโปรเจกต์)`,
      allowOutsideClick: false,
      didOpen: () => Swal.showLoading()
    });

    try {
      const container = document.getElementById('annual-report-pdf-deck');
      if (!container) throw new Error('ไม่พบเทมเพลต PDF');

      const pageNodes = Array.from(container.querySelectorAll('.annual-pdf-page')) as HTMLElement[];
      if (pageNodes.length === 0) throw new Error('ไม่พบหน้าเอกสาร PDF');

      container.style.position = 'fixed';
      container.style.left = '0';
      container.style.top = '0';
      container.style.zIndex = '-1';
      container.style.opacity = '1';

      await new Promise(r => setTimeout(r, 350));

      // @ts-ignore
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF('l', 'mm', 'a4'); // 297mm x 210mm

      for (let i = 0; i < pageNodes.length; i++) {
        const node = pageNodes[i];
        const scale = 2;
        // @ts-ignore
        const imgData = await window.domtoimage.toJpeg(node, {
          bgcolor: '#ffffff',
          quality: 0.96,
          width: 1122 * scale,
          height: 794 * scale,
          style: {
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            width: '1122px',
            height: '794px'
          }
        });

        if (i > 0) doc.addPage();
        doc.addImage(imgData, 'JPEG', 0, 0, 297, 210);
      }

      container.style.position = 'absolute';
      container.style.left = '-9999px';
      container.style.zIndex = '';
      container.style.opacity = '';

      const yearLabel = selectedYear === 'ALL' ? 'ALL' : selectedYear;
      const scopeSuffix = selectedMonth
        ? `M${String(selectedMonth).padStart(2, '0')}`
        : selectedQuarter
        ? `Q${selectedQuarter}`
        : 'FullYear';
      const fileName = `TomiFilm_AnnualReport_${yearLabel}_${scopeSuffix}.pdf`;
      doc.save(fileName);

      Swal.fire({
        title: 'Export PDF สำเร็จ!',
        text: `บันทึกไฟล์ ${fileName} (${pageNodes.length} หน้า A4 แนวนอนพร้อมพรีเซนต์) เรียบร้อยแล้ว`,
        icon: 'success',
        timer: 2200,
        showConfirmButton: false
      });
    } catch (err: any) {
      Swal.fire('เกิดข้อผิดพลาด', err?.message || 'ไม่สามารถสร้าง PDF ได้', 'error');
    } finally {
      setExportingPdf(false);
    }
  };

  // Cost structure percentages
  const costBreakdownBars = useMemo(() => {
    const total = annualSummary.expense || 1;
    return [
      { label: 'ค่าฟิล์มตัดสต็อก', amount: annualSummary.film, pct: (annualSummary.film / total) * 100, color: 'bg-blue-500', dot: 'bg-blue-500', excluded: false },
      { label: 'ค่าช่างติดตั้ง', amount: annualSummary.install, pct: (annualSummary.install / total) * 100, color: 'bg-indigo-500', dot: 'bg-indigo-500', excluded: false },
      { label: 'ค่าวัดหน้างาน', amount: annualSummary.measure, pct: includeLaborInCost ? (annualSummary.measure / total) * 100 : 0, color: 'bg-amber-500', dot: 'bg-amber-500', excluded: !includeLaborInCost },
      { label: 'ค่าคุมงานติดตั้ง', amount: annualSummary.supervise, pct: includeLaborInCost ? (annualSummary.supervise / total) * 100 : 0, color: 'bg-purple-500', dot: 'bg-purple-500', excluded: !includeLaborInCost },
      { label: 'ค่าใช้จ่ายอื่น', amount: annualSummary.other, pct: (annualSummary.other / total) * 100, color: 'bg-slate-400', dot: 'bg-slate-400', excluded: false }
    ];
  }, [annualSummary, includeLaborInCost]);

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* External Export Scripts (matching existing project pattern) */}
      <Script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js" strategy="lazyOnload" />
      <Script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js" strategy="lazyOnload" />
      <Script src="https://cdnjs.cloudflare.com/ajax/libs/dom-to-image/2.6.0/dom-to-image.min.js" strategy="lazyOnload" />

      {/* Print-only Executive Header */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-4 mb-4">
        <div className="flex justify-between items-end">
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-blue-600">TOMI FILM — EXECUTIVE ANNUAL REPORT</div>
            <h1 className="text-2xl font-black text-slate-900">รายงานสรุปผลประกอบการและกำไร {periodTitle}</h1>
          </div>
          <div className="text-right text-xs text-slate-500">
            <div>พิมพ์เมื่อ: {new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
            <div>สถานะข้อมูล: {statusMode === 'completed' ? 'โปรเจกต์เสร็จสิ้น' : 'ทั้งหมด (ไม่รวมยกเลิก)'} · {includeLaborInCost ? 'รวมค่าวัด/ค่าคุมในต้นทุน' : 'ไม่รวมค่าวัด/ค่าคุมในต้นทุน'}</div>
          </div>
        </div>
      </div>

      {/* Header & Main Action Bar */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-4 no-print">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Sparkle weight="fill" className="text-amber-400 text-lg" />
            <span className="text-xs font-bold uppercase tracking-wider text-blue-600">Executive Annual Report</span>
          </div>
          <h2 className="text-2xl md:text-3xl font-black text-slate-800 tracking-tight">รายงานประจำปี & สรุปกำไร</h2>
          <p className="text-sm text-slate-500 mt-0.5 font-medium">
            สรุปผลประกอบการรายไตรมาส (Q1–Q4) รายเดือน และกำไรละเอียดแต่ละโปรเจกต์ พร้อม Export สำหรับพรีเซนต์ผู้บริหาร
          </p>
        </div>

        {/* Export Buttons */}
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <button
            onClick={exportToExcel}
            className="flex-1 sm:flex-none bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 transition cursor-pointer active:scale-95"
          >
            <FileXls weight="fill" className="text-lg" />
            <span>Export Excel ({selectedProjectsForExport.length})</span>
          </button>
          <button
            onClick={exportToPDF}
            disabled={exportingPdf}
            className="flex-1 sm:flex-none bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-4 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-md shadow-blue-600/20 transition cursor-pointer active:scale-95"
          >
            <FilePdf weight="fill" className="text-lg" />
            <span>Export PDF</span>
          </button>
          <button
            onClick={() => window.print()}
            className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 px-3.5 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 shadow-xs transition cursor-pointer active:scale-95"
            title="พิมพ์หรือบันทึกเป็น PDF แบบคมชัด"
          >
            <Printer weight="duotone" className="text-lg text-slate-600" />
            <span className="hidden sm:inline">พิมพ์</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white rounded-2xl p-3.5 shadow-xs border border-slate-200/90 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
            <Funnel weight="fill" className="text-blue-500" /> ตัวกรองรายงาน:
          </span>

          {/* Year Select */}
          <select
            value={selectedYear}
            onChange={e => {
              setSelectedYear(e.target.value);
              clearPeriodFilter();
            }}
            className="border border-slate-200 rounded-xl py-1.5 px-3 text-sm font-bold text-slate-800 bg-slate-50 outline-none focus:border-blue-500"
          >
            {availableYears.map(yr => (
              <option key={yr} value={yr.toString()}>
                ปี {yr} (พ.ศ. {yr + 543})
              </option>
            ))}
            <option value="ALL">รวมทุกปี</option>
          </select>

          {/* Status Scope */}
          <select
            value={statusMode}
            onChange={e => setStatusMode(e.target.value as 'completed' | 'active_all')}
            className="border border-slate-200 rounded-xl py-1.5 px-3 text-sm font-bold text-slate-700 bg-slate-50 outline-none focus:border-blue-500"
          >
            <option value="completed">เฉพาะโปรเจกต์เสร็จสิ้น</option>
            <option value="active_all">ทุกสถานะ (ไม่รวมยกเลิก)</option>
          </select>

          {/* Date Mode */}
          <select
            value={dateMode}
            onChange={e => setDateMode(e.target.value as 'created' | 'closed')}
            className="border border-slate-200 rounded-xl py-1.5 px-3 text-sm font-bold text-slate-700 bg-slate-50 outline-none focus:border-blue-500"
          >
            <option value="created">นับตามวันที่สร้างโปรเจกต์</option>
            <option value="closed">นับตามวันที่ปิดงาน / งวดสุดท้าย</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          {(selectedQuarter || selectedMonth) && (
            <button
              onClick={clearPeriodFilter}
              className="text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 px-3 py-1.5 rounded-xl flex items-center gap-1 transition cursor-pointer"
            >
              <span>
                กำลังกรอง: {selectedMonth ? MONTH_FULL[selectedMonth] : `ไตรมาส ${selectedQuarter}`}
              </span>
              <X weight="bold" />
            </button>
          )}
          <button
            onClick={loadData}
            className="bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 p-2 rounded-xl transition cursor-pointer"
            title="รีเฟรชข้อมูล"
          >
            <ArrowsClockwise weight="bold" className={loading ? 'animate-spin text-blue-600' : ''} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-3xl p-16 text-center border border-slate-200/80 shadow-xs">
          <ArrowsClockwise className="text-4xl text-blue-500 animate-spin mx-auto mb-3" />
          <div className="font-bold text-slate-600">กำลังประมวลผลรายงานประจำปี...</div>
        </div>
      ) : (
        <>
          {/* 1. EXECUTIVE KPI CARDS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Total Revenue */}
            <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-[0_8px_24px_rgba(15,23,42,0.03)]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">รายรับรวมจากโปรเจกต์</span>
                <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center">
                  <TrendUp weight="bold" className="text-blue-600 text-lg" />
                </div>
              </div>
              <div className="text-2xl xl:text-3xl font-black text-slate-900 tracking-tight">
                ฿{fmt(annualSummary.income)}
              </div>
              <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>จำนวน {annualSummary.projectCount} โปรเจกต์</span>
                <span className="font-bold text-blue-600">
                  เฉลี่ย ฿{fmt(annualSummary.projectCount > 0 ? annualSummary.income / annualSummary.projectCount : 0)}/งาน
                </span>
              </div>
            </div>

            {/* Total Cost */}
            <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-[0_8px_24px_rgba(15,23,42,0.03)]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">ต้นทุน & ค่าใช้จ่ายรวม</span>
                <div className="w-9 h-9 rounded-xl bg-red-50 border border-red-100 flex items-center justify-center">
                  <TrendDown weight="bold" className="text-red-500 text-lg" />
                </div>
              </div>
              <div className="text-2xl xl:text-3xl font-black text-slate-900 tracking-tight">
                ฿{fmt(annualSummary.expense)}
              </div>
              <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>สัดส่วนต้นทุนต่อรายรับ</span>
                <span className="font-bold text-red-600">
                  {annualSummary.income > 0 ? ((annualSummary.expense / annualSummary.income) * 100).toFixed(1) : '0.0'}%
                </span>
              </div>
            </div>

            {/* Net Profit */}
            <div className="bg-gradient-to-br from-emerald-50/90 via-white to-white rounded-3xl p-5 border-2 border-emerald-200 shadow-[0_8px_24px_rgba(12,166,120,0.08)]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-emerald-800 uppercase tracking-wider">กำไรสุทธิรวมทั้งปี</span>
                <div className="w-9 h-9 rounded-xl bg-emerald-100 border border-emerald-200 flex items-center justify-center">
                  <Coins weight="fill" className="text-emerald-600 text-lg" />
                </div>
              </div>
              <div className={`text-2xl xl:text-3xl font-black tracking-tight ${annualSummary.profit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                {annualSummary.profit >= 0 ? '+' : '-'}฿{fmt(Math.abs(annualSummary.profit))}
              </div>
              <div className="mt-2 pt-2 border-t border-emerald-200/60 flex items-center justify-between text-xs">
                <span className="font-bold text-emerald-800 bg-emerald-100/80 px-2 py-0.5 rounded-md">
                  Margin {annualSummary.marginPct.toFixed(1)}%
                </span>
                <span className="font-bold text-emerald-700">
                  เฉลี่ย ฿{fmt(annualSummary.projectCount > 0 ? annualSummary.profit / annualSummary.projectCount : 0)}/งาน
                </span>
              </div>
            </div>

            {/* Highlights */}
            <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-[0_8px_24px_rgba(15,23,42,0.03)] flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">ไฮไลท์ประจำปี</span>
                <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center">
                  <Sparkle weight="fill" className="text-amber-500 text-lg" />
                </div>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded-lg">
                  <span className="text-slate-500 font-medium">ไตรมาสทำกำไรสูงสุด:</span>
                  <span className="font-black text-blue-700">
                    {bestQuarter ? `${bestQuarter.label} (฿${fmt(bestQuarter.summary.profit)})` : '-'}
                  </span>
                </div>
                <div className="flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded-lg">
                  <span className="text-slate-500 font-medium">เดือนทำกำไรสูงสุด:</span>
                  <span className="font-black text-emerald-700">
                    {bestMonth ? `${bestMonth.shortName} (฿${fmt(bestMonth.summary.profit)})` : '-'}
                  </span>
                </div>
                <div className="flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded-lg gap-2">
                  <span className="text-slate-500 font-medium shrink-0">โปรเจกต์กำไรสูงสุด:</span>
                  <span className="font-bold text-slate-800 truncate" title={topProject?.project.name}>
                    {topProject ? `${topProject.project.name} (฿${fmt(topProject.netProfit)})` : '-'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 2. QUARTERLY SUMMARY (Q1 - Q4) */}
          <section className="bg-white rounded-3xl p-5 md:p-6 border border-slate-200/90 shadow-[0_8px_24px_rgba(15,23,42,0.03)]">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base md:text-lg font-black text-slate-800 flex items-center gap-2 flex-wrap">
                  <ChartPie weight="duotone" className="text-blue-600 text-xl" />
                  <span>สรุปผลประกอบการรายไตรมาส (Q1 – Q4)</span>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                      includeLaborInCost
                        ? 'bg-slate-100 text-slate-600 border-slate-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {includeLaborInCost ? 'รวมค่าวัด/ค่าคุมในต้นทุน' : 'ไม่รวมค่าวัด/ค่าคุมในต้นทุน'}
                  </span>
                </h3>
                <p className="text-xs text-slate-400 font-medium mt-0.5">
                  คลิกที่การ์ดไตรมาสเพื่อกรองดูรายชื่อโปรเจกต์ หรือสลับโหมดการคิดต้นทุนค่าวัด/ค่าคุมงานได้ทันที (มีผลกับตาราง กราฟ Excel และ PDF)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 no-print">
                {/* Segmented Toggle: Include vs Exclude Measure & Supervise in Project Cost */}
                <div className="inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200/80">
                  <button
                    type="button"
                    onClick={() => setIncludeLaborInCost(true)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      includeLaborInCost
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    รวมค่าวัด/ค่าคุมเป็นต้นทุน
                  </button>
                  <button
                    type="button"
                    onClick={() => setIncludeLaborInCost(false)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      !includeLaborInCost
                        ? 'bg-amber-500 text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    ไม่รวมค่าวัด/ค่าคุมเป็นต้นทุน
                  </button>
                </div>

                {selectedQuarter && (
                  <button
                    onClick={clearPeriodFilter}
                    className="text-xs font-bold text-blue-600 hover:underline px-2 cursor-pointer"
                  >
                    แสดงครบทั้ง 4 ไตรมาส
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {quarterlyData.map(q => {
                const isSelected = selectedQuarter === q.q && !selectedMonth;
                const sharePct =
                  annualSummary.profit > 0
                    ? Math.max(0, Math.min(100, (q.summary.profit / annualSummary.profit) * 100))
                    : 0;
                const isBest = bestQuarter?.q === q.q && q.summary.profit > 0;

                return (
                  <button
                    key={q.q}
                    type="button"
                    onClick={() => handleQuarterClick(q.q)}
                    className={`text-left rounded-2xl p-4 border-2 transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/40 shadow-md shadow-blue-600/10'
                        : 'border-slate-200/80 bg-slate-50/50 hover:border-blue-300 hover:bg-white'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-xs font-black px-2.5 py-1 rounded-lg ${
                              isSelected ? 'bg-blue-600 text-white' : 'bg-slate-800 text-white'
                            }`}
                          >
                            {q.label}
                          </span>
                          <span className="text-xs font-bold text-slate-500">{q.range}</span>
                        </div>
                        {isBest && (
                          <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                            สูงสุด
                          </span>
                        )}
                      </div>

                      <div className="mt-3">
                        <div className="text-[11px] font-bold text-slate-400">กำไรสุทธิ</div>
                        <div
                          className={`text-2xl font-black tracking-tight ${
                            q.summary.profit >= 0 ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {q.summary.profit >= 0 ? '' : '-'}฿{fmt(Math.abs(q.summary.profit))}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 mt-3 pt-2.5 border-t border-slate-200/70 text-xs">
                        <div>
                          <div className="text-[10px] text-slate-400 font-medium">รายรับ</div>
                          <div className="font-bold text-slate-700">฿{fmt(q.summary.income)}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400 font-medium">ต้นทุน</div>
                          <div className="font-bold text-slate-600">฿{fmt(q.summary.expense)}</div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-200/70">
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="text-slate-500 font-medium">{q.summary.projectCount} โปรเจกต์</span>
                        <span className="font-bold text-emerald-700">
                          Margin {q.summary.marginPct.toFixed(1)}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                          style={{ width: `${sharePct}%` }}
                        />
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1 text-right">
                        สัดส่วน {sharePct.toFixed(1)}% ของกำไรทั้งปี
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Cost Structure Bar */}
            {annualSummary.expense > 0 && (
              <div className="mt-5 pt-4 border-t border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-600">
                    โครงสร้างต้นทุนประจำปี (รวม ฿{fmt(annualSummary.expense)}
                    {!includeLaborInCost ? ' · ไม่รวมค่าวัด/ค่าคุมงาน' : ''})
                  </span>
                </div>
                <div className="w-full h-3 rounded-full overflow-hidden flex bg-slate-100">
                  {costBreakdownBars.map(c =>
                    c.pct > 0 ? (
                      <div
                        key={c.label}
                        className={`${c.color} h-full transition-all duration-500`}
                        style={{ width: `${c.pct}%` }}
                        title={`${c.label}: ฿${fmt(c.amount)} (${c.pct.toFixed(1)}%)`}
                      />
                    ) : null
                  )}
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-1.5 mt-2.5">
                  {costBreakdownBars.map(c => (
                    <div key={c.label} className={`flex items-center gap-1.5 text-xs ${c.excluded ? 'opacity-50 line-through' : ''}`}>
                      <span className={`w-2.5 h-2.5 rounded-full ${c.dot}`} />
                      <span className="text-slate-600 font-medium">{c.label}:</span>
                      <span className="font-bold text-slate-800">฿{fmt(c.amount)}</span>
                      <span className="text-slate-400 text-[11px]">
                        {c.excluded ? '(ไม่นับในต้นทุน)' : `(${c.pct.toFixed(1)}%)`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* 3. MONTHLY CHART & 12-MONTH TABLE */}
          <section className="bg-white rounded-3xl p-5 md:p-6 border border-slate-200/90 shadow-[0_8px_24px_rgba(15,23,42,0.03)] space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base md:text-lg font-black text-slate-800 flex items-center gap-2">
                  <ChartBar weight="duotone" className="text-emerald-600 text-xl" />
                  กราฟและตารางสรุปผลประกอบการรายเดือน (ม.ค. – ธ.ค.)
                </h3>
                <p className="text-xs text-slate-400 font-medium">
                  เปรียบเทียบรายรับ ต้นทุน และกำไรสุทธิทุกเดือน คลิกที่เดือนเพื่อดูโปรเจกต์ในเดือนนั้น
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs font-bold">
                <span className="flex items-center gap-1.5 text-slate-600">
                  <span className="w-3 h-3 rounded-xs bg-blue-500 inline-block" /> รายรับ
                </span>
                <span className="flex items-center gap-1.5 text-slate-600">
                  <span className="w-3 h-3 rounded-xs bg-slate-300 inline-block" /> ต้นทุน
                </span>
                <span className="flex items-center gap-1.5 text-slate-600">
                  <span className="w-3 h-3 rounded-xs bg-emerald-500 inline-block" /> กำไรสุทธิ
                </span>
              </div>
            </div>

            {/* Interactive 12-Month Grouped Bar Chart */}
            <div className="bg-slate-50/70 rounded-2xl p-4 border border-slate-200/70 overflow-x-auto">
              <div className="min-w-[680px]">
                {/* Hover Info Banner */}
                <div className="h-7 mb-2 flex items-center justify-between text-xs px-1">
                  {hoveredMonth ? (
                    (() => {
                      const m = monthlyData[hoveredMonth - 1];
                      return (
                        <div className="flex flex-wrap items-center gap-3 bg-white border border-slate-200 px-3 py-1 rounded-lg shadow-xs">
                          <span className="font-black text-slate-800">
                            Q{m.quarter} · {m.fullName} ({m.summary.projectCount} งาน)
                          </span>
                          <span className="text-blue-600 font-bold">รายรับ ฿{fmt(m.summary.income)}</span>
                          <span className="text-slate-500 font-bold">ต้นทุน ฿{fmt(m.summary.expense)}</span>
                          <span className="text-emerald-700 font-black">
                            กำไร ฿{fmt(m.summary.profit)} ({m.summary.marginPct.toFixed(1)}%)
                          </span>
                        </div>
                      );
                    })()
                  ) : (
                    <span className="text-slate-400">ชี้เมาส์หรือคลิกที่แท่งกราฟแต่ละเดือนเพื่อดูตัวเลขละเอียด</span>
                  )}
                </div>

                {/* Bars Container */}
                <div className="grid grid-cols-12 gap-2 items-end h-52 pt-4 pb-2 border-b border-slate-200">
                  {monthlyData.map(m => {
                    const incH = m.summary.income > 0 ? Math.max(4, (m.summary.income / maxMonthlyValue) * 100) : 0;
                    const expH = m.summary.expense > 0 ? Math.max(4, (m.summary.expense / maxMonthlyValue) * 100) : 0;
                    const profH =
                      m.summary.profit !== 0
                        ? Math.max(4, (Math.abs(m.summary.profit) / maxMonthlyValue) * 100)
                        : 0;
                    const isActive = selectedMonth === m.month;

                    return (
                      <div
                        key={m.month}
                        onMouseEnter={() => setHoveredMonth(m.month)}
                        onMouseLeave={() => setHoveredMonth(null)}
                        onClick={() => handleMonthClick(m.month)}
                        className={`flex flex-col items-center h-full justify-end cursor-pointer rounded-xl px-1 pt-1 transition ${
                          isActive ? 'bg-blue-100/70 ring-1 ring-blue-400' : 'hover:bg-white/80'
                        }`}
                      >
                        <div className="text-[10px] font-bold text-emerald-700 mb-1 truncate max-w-full">
                          {m.summary.profit !== 0 ? `${m.summary.profit >= 0 ? '' : '-'}${fmt(Math.abs(m.summary.profit) / 1000)}k` : ''}
                        </div>
                        <div className="flex items-end justify-center gap-0.5 w-full h-36">
                          <div
                            className="w-2.5 bg-blue-500 rounded-t-sm transition-all duration-500"
                            style={{ height: `${incH}%` }}
                          />
                          <div
                            className="w-2.5 bg-slate-300 rounded-t-sm transition-all duration-500"
                            style={{ height: `${expH}%` }}
                          />
                          <div
                            className={`w-2.5 rounded-t-sm transition-all duration-500 ${
                              m.summary.profit >= 0 ? 'bg-emerald-500' : 'bg-red-500'
                            }`}
                            style={{ height: `${profH}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Month & Quarter Labels */}
                <div className="grid grid-cols-12 gap-2 pt-2">
                  {monthlyData.map(m => (
                    <button
                      key={m.month}
                      type="button"
                      onClick={() => handleMonthClick(m.month)}
                      className={`text-center py-1 rounded-lg transition cursor-pointer ${
                        selectedMonth === m.month
                          ? 'bg-blue-600 text-white font-black'
                          : 'text-slate-600 hover:bg-slate-200/60 font-bold'
                      }`}
                    >
                      <div className="text-xs">{m.shortName}</div>
                      <div className={`text-[9px] ${selectedMonth === m.month ? 'text-blue-100' : 'text-slate-400'}`}>
                        {m.summary.projectCount} งาน
                      </div>
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-4 gap-2 mt-2 pt-1.5 border-t border-dashed border-slate-200 text-center text-[11px] font-black text-slate-400">
                  <div>Q1 (ม.ค. – มี.ค.)</div>
                  <div>Q2 (เม.ย. – มิ.ย.)</div>
                  <div>Q3 (ก.ค. – ก.ย.)</div>
                  <div>Q4 (ต.ค. – ธ.ค.)</div>
                </div>
              </div>
            </div>

            {/* 12-Month Breakdown Table Grouped by Quarter */}
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-xs md:text-sm text-left">
                <thead className="bg-slate-800 text-white font-bold">
                  <tr>
                    <th className="py-3 px-3.5">เดือน / ไตรมาส</th>
                    <th className="py-3 px-2.5 text-center">งาน</th>
                    <th className="py-3 px-3 text-right">รายรับรวม</th>
                    <th className="py-3 px-2.5 text-right hidden lg:table-cell">ค่าฟิล์ม</th>
                    <th className="py-3 px-2.5 text-right hidden lg:table-cell">ค่าติดตั้ง</th>
                    <th className="py-3 px-2.5 text-right hidden xl:table-cell">วัด/คุมงาน</th>
                    <th className="py-3 px-2.5 text-right hidden xl:table-cell">อื่นๆ</th>
                    <th className="py-3 px-3 text-right">ต้นทุนรวม</th>
                    <th className="py-3 px-3.5 text-right">กำไรสุทธิ</th>
                    <th className="py-3 px-3 text-right">% กำไร</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {QUARTERS.map(qInfo => {
                    const qSummary = quarterlyData[qInfo.q - 1].summary;
                    return (
                      <QuarterTableGroup
                        key={qInfo.q}
                        qInfo={qInfo}
                        qSummary={qSummary}
                        monthlyData={monthlyData}
                        selectedMonth={selectedMonth}
                        onMonthClick={handleMonthClick}
                        fmt={fmt}
                      />
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-900 text-white font-black text-sm">
                    <td className="py-3.5 px-3.5">รวมทั้งปี ({selectedYear === 'ALL' ? 'ทุกปี' : selectedYear})</td>
                    <td className="py-3.5 px-2.5 text-center">{annualSummary.projectCount}</td>
                    <td className="py-3.5 px-3 text-right">฿{fmt(annualSummary.income)}</td>
                    <td className="py-3.5 px-2.5 text-right hidden lg:table-cell">฿{fmt(annualSummary.film)}</td>
                    <td className="py-3.5 px-2.5 text-right hidden lg:table-cell">฿{fmt(annualSummary.install)}</td>
                    <td className="py-3.5 px-2.5 text-right hidden xl:table-cell">
                      ฿{fmt(annualSummary.measure + annualSummary.supervise)}
                    </td>
                    <td className="py-3.5 px-2.5 text-right hidden xl:table-cell">฿{fmt(annualSummary.other)}</td>
                    <td className="py-3.5 px-3 text-right text-red-300">฿{fmt(annualSummary.expense)}</td>
                    <td className="py-3.5 px-3.5 text-right text-emerald-300 text-base">
                      ฿{fmt(annualSummary.profit)}
                    </td>
                    <td className="py-3.5 px-3 text-right text-emerald-300">
                      {annualSummary.marginPct.toFixed(1)}%
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {/* 3.5. MEASURE & SUPERVISE FEE SUMMARY (สรุปค่าวัดหน้างาน & ค่าคุมงานติดตั้ง) */}
          <section className="bg-white rounded-3xl p-5 md:p-6 border border-slate-200/90 shadow-[0_8px_24px_rgba(15,23,42,0.03)] space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base md:text-lg font-black text-slate-800 flex items-center gap-2">
                  <UsersThree weight="duotone" className="text-amber-500 text-xl" />
                  สรุปค่าวัดหน้างาน & ค่าคุมงานติดตั้ง ({periodTitle})
                </h3>
                <p className="text-xs text-slate-400 font-medium">
                  สรุปยอดค่าวัดและค่าคุมงานแยกตามรายบุคคล รายไตรมาส และสถานะการเคลียร์บิล (รวมในไฟล์ PDF & Excel อัตโนมัติ)
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-1 rounded-xl font-bold">
                  เคลียร์แล้ว ฿{fmt(measureSuperviseUI.clearedTotal)}
                </span>
                <span className="bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-1 rounded-xl font-bold">
                  รอเคลียร์ ฿{fmt(measureSuperviseUI.pendingTotal)}
                </span>
              </div>
            </div>

            {/* 4 Mini KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4">
                <div className="text-[11px] font-bold text-amber-800">ค่าวัดหน้างานรวม</div>
                <div className="text-xl md:text-2xl font-black text-amber-700 mt-1">
                  ฿{fmt(measureSuperviseUI.totalMeasure)}
                </div>
                <div className="text-[11px] text-amber-700/80 font-semibold mt-1">
                  {measureSuperviseUI.measureCount} ครั้ง
                </div>
              </div>
              <div className="bg-purple-50/70 border border-purple-200/80 rounded-2xl p-4">
                <div className="text-[11px] font-bold text-purple-800">ค่าคุมงานติดตั้งรวม</div>
                <div className="text-xl md:text-2xl font-black text-purple-700 mt-1">
                  ฿{fmt(measureSuperviseUI.totalSupervise)}
                </div>
                <div className="text-[11px] text-purple-700/80 font-semibold mt-1">
                  {measureSuperviseUI.superviseCount} ครั้ง
                </div>
              </div>
              <div className="bg-blue-50/70 border border-blue-200/80 rounded-2xl p-4">
                <div className="text-[11px] font-bold text-blue-800">รวมค่าวัด + ค่าคุมงาน</div>
                <div className="text-xl md:text-2xl font-black text-blue-700 mt-1">
                  ฿{fmt(measureSuperviseUI.grandTotal)}
                </div>
                <div className="text-[11px] text-blue-700/80 font-semibold mt-1">
                  {measureSuperviseUI.byPerson.length} ผู้รับผิดชอบ
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex flex-col justify-between">
                <div className="text-[11px] font-bold text-slate-600">แบ่งตามไตรมาส (Q1–Q4)</div>
                <div className="grid grid-cols-2 gap-1.5 mt-1.5 text-[11px]">
                  {measureSuperviseUI.byQuarter.map(q => (
                    <div key={q.q} className="flex justify-between bg-white px-2 py-1 rounded-lg border border-slate-200/70">
                      <span className="font-black text-slate-500">{q.label}</span>
                      <span className="font-bold text-slate-800">฿{fmt(q.total)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Per-Person Table */}
            {measureSuperviseUI.byPerson.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400 italic bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                ไม่มีรายการค่าวัดหน้างานหรือค่าคุมงานติดตั้งในช่วงเวลาที่เลือก
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-xs md:text-sm text-left">
                  <thead className="bg-slate-800 text-white font-bold">
                    <tr>
                      <th className="py-3 px-4">ผู้รับผิดชอบ</th>
                      <th className="py-3 px-3 text-right">ค่าวัดหน้างาน</th>
                      <th className="py-3 px-3 text-right">ค่าคุมงานติดตั้ง</th>
                      <th className="py-3 px-3 text-right">รวมทั้งหมด</th>
                      <th className="py-3 px-3 text-right hidden sm:table-cell">เคลียร์แล้ว</th>
                      <th className="py-3 px-3 text-right hidden sm:table-cell">รอเคลียร์</th>
                      <th className="py-3 px-2 w-10 no-print"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {measureSuperviseUI.byPerson.map(person => {
                      const isOpen = !!expandedPersonNames[person.name];
                      return (
                        <MeasurePersonRow
                          key={person.name}
                          person={person}
                          isOpen={isOpen}
                          onToggle={() =>
                            setExpandedPersonNames(prev => ({ ...prev, [person.name]: !prev[person.name] }))
                          }
                          fmt={fmt}
                          fmtDate={fmtDate}
                        />
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-amber-50/90 border-t-2 border-amber-200 font-black text-slate-900">
                      <td className="py-3 px-4">รวมทั้งหมด ({measureSuperviseUI.byPerson.length} คน)</td>
                      <td className="py-3 px-3 text-right text-amber-800">
                        ฿{fmt(measureSuperviseUI.totalMeasure)}
                        <span className="text-[10px] font-semibold text-slate-500 ml-1">({measureSuperviseUI.measureCount})</span>
                      </td>
                      <td className="py-3 px-3 text-right text-purple-800">
                        ฿{fmt(measureSuperviseUI.totalSupervise)}
                        <span className="text-[10px] font-semibold text-slate-500 ml-1">({measureSuperviseUI.superviseCount})</span>
                      </td>
                      <td className="py-3 px-3 text-right text-blue-800 text-base">
                        ฿{fmt(measureSuperviseUI.grandTotal)}
                      </td>
                      <td className="py-3 px-3 text-right text-emerald-700 hidden sm:table-cell">
                        ฿{fmt(measureSuperviseUI.clearedTotal)}
                      </td>
                      <td className="py-3 px-3 text-right text-red-600 hidden sm:table-cell">
                        ฿{fmt(measureSuperviseUI.pendingTotal)}
                      </td>
                      <td className="no-print"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </section>

          {/* 3.6. INSTALLATION FEE SUMMARY (สรุปเฉพาะค่าติดตั้ง / ค่าช่างติดตั้ง) */}
          <section className="bg-white rounded-3xl p-5 md:p-6 border border-slate-200/90 shadow-[0_8px_24px_rgba(15,23,42,0.03)] space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-base md:text-lg font-black text-slate-800 flex items-center gap-2">
                  <Wrench weight="duotone" className="text-indigo-600 text-xl" />
                  สรุปเฉพาะค่าติดตั้ง ({periodTitle})
                </h3>
                <p className="text-xs text-slate-400 font-medium">
                  สรุปรายการค่าช่างติดตั้งแยกตามโปรเจกต์ รายละเอียด และรายไตรมาส (รวมในไฟล์ Excel อัตโนมัติ)
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="bg-indigo-50 text-indigo-700 border border-indigo-200 px-2.5 py-1 rounded-xl font-bold">
                  รวม ฿{fmt(installFeeUI.totalInstall)} ({installFeeUI.itemCount} รายการ)
                </span>
              </div>
            </div>

            {/* 4 Mini KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-2xl p-4">
                <div className="text-[11px] font-bold text-indigo-800">ค่าติดตั้งรวมทั้งหมด</div>
                <div className="text-xl md:text-2xl font-black text-indigo-700 mt-1">
                  ฿{fmt(installFeeUI.totalInstall)}
                </div>
                <div className="text-[11px] text-indigo-700/80 font-semibold mt-1">
                  {installFeeUI.itemCount} รายการ
                </div>
              </div>
              <div className="bg-blue-50/70 border border-blue-200/80 rounded-2xl p-4">
                <div className="text-[11px] font-bold text-blue-800">โปรเจกต์ที่มีค่าติดตั้ง</div>
                <div className="text-xl md:text-2xl font-black text-blue-700 mt-1">
                  {installFeeUI.projectCount} งาน
                </div>
                <div className="text-[11px] text-blue-700/80 font-semibold mt-1">
                  จากทั้งหมด {visibleProjects.length} โปรเจกต์
                </div>
              </div>
              <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-4">
                <div className="text-[11px] font-bold text-emerald-800">ค่าติดตั้งเฉลี่ย / โปรเจกต์</div>
                <div className="text-xl md:text-2xl font-black text-emerald-700 mt-1">
                  ฿{fmt(Math.round(installFeeUI.avgPerProject))}
                </div>
                <div className="text-[11px] text-emerald-700/80 font-semibold mt-1">
                  เฉลี่ยต่อหน้างานที่ติดตั้ง
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex flex-col justify-between">
                <div className="text-[11px] font-bold text-slate-600">แบ่งตามไตรมาส (Q1–Q4)</div>
                <div className="grid grid-cols-2 gap-1.5 mt-1.5 text-[11px]">
                  {installFeeUI.byQuarter.map(q => (
                    <div key={q.q} className="flex justify-between bg-white px-2 py-1 rounded-lg border border-slate-200/70">
                      <span className="font-black text-slate-500">{q.label}</span>
                      <span className="font-bold text-slate-800">฿{fmt(q.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Installation Fee Table */}
            {installFeeUI.items.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400 italic bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                ไม่มีรายการค่าติดตั้งในช่วงเวลาที่เลือก
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-xs md:text-sm text-left">
                  <thead className="bg-slate-800 text-white font-bold">
                    <tr>
                      <th className="py-3 px-3 text-center w-10">#</th>
                      <th className="py-3 px-3 whitespace-nowrap">วันที่</th>
                      <th className="py-3 px-3">โปรเจกต์</th>
                      <th className="py-3 px-3">รายละเอียดค่าติดตั้ง</th>
                      <th className="py-3 px-3 text-center hidden md:table-cell">ไตรมาส</th>
                      <th className="py-3 px-3 text-right hidden sm:table-cell">รายรับโปรเจกต์</th>
                      <th className="py-3 px-3 text-right">ค่าติดตั้ง</th>
                      <th className="py-3 px-3 text-right hidden lg:table-cell">% ของรายรับ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {installFeeUI.items.map((item, idx) => {
                      const pctOfIncome = item.projectIncome > 0 ? (item.amount / item.projectIncome) * 100 : null;
                      return (
                        <tr key={item.id} className="hover:bg-indigo-50/40 transition">
                          <td className="py-3 px-3 text-center font-bold text-slate-400">{idx + 1}</td>
                          <td className="py-3 px-3 text-slate-500 whitespace-nowrap">{fmtDate(item.actionDate)}</td>
                          <td className="py-3 px-3">
                            <Link
                              href={`/projects/${item.projectId}`}
                              className="font-bold text-slate-800 hover:text-indigo-600 transition inline-flex items-center gap-1"
                            >
                              {item.projectName}
                              <ArrowSquareOut weight="bold" className="text-xs text-slate-400 shrink-0" />
                            </Link>
                            {item.customerName && (
                              <div className="text-[11px] text-slate-400">ลูกค้า: {item.customerName}</div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-slate-700 font-medium">
                            <span>{item.detail}</span>
                            {item.evidenceUrl && (
                              <a
                                href={item.evidenceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="ml-2 text-[11px] text-blue-600 hover:underline font-bold whitespace-nowrap"
                              >
                                [ดูสลิป]
                              </a>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center hidden md:table-cell">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                              Q{item.quarter} ({MONTH_SHORT[item.month]})
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right text-slate-500 hidden sm:table-cell whitespace-nowrap">
                            {item.projectIncome > 0 ? `฿${fmt(item.projectIncome)}` : '-'}
                          </td>
                          <td className="py-3 px-3 text-right font-black text-indigo-700 whitespace-nowrap">
                            ฿{fmt(item.amount)}
                          </td>
                          <td className="py-3 px-3 text-right text-slate-500 hidden lg:table-cell whitespace-nowrap">
                            {pctOfIncome !== null ? `${pctOfIncome.toFixed(1)}%` : '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-indigo-50/90 border-t-2 border-indigo-200 font-black text-slate-900">
                      <td colSpan={4} className="py-3 px-4">
                        รวมค่าติดตั้งทั้งหมด ({installFeeUI.itemCount} รายการ / {installFeeUI.projectCount} โปรเจกต์)
                      </td>
                      <td className="py-3 px-3 hidden md:table-cell"></td>
                      <td className="py-3 px-3 hidden sm:table-cell"></td>
                      <td className="py-3 px-3 text-right text-indigo-800 text-base whitespace-nowrap">
                        ฿{fmt(installFeeUI.totalInstall)}
                      </td>
                      <td className="py-3 px-3 hidden lg:table-cell"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </section>

          {/* 4. DETAILED PROJECT PROFIT TABLE (SELECTABLE FOR EXPORT) */}
          <section className="bg-white rounded-3xl p-5 md:p-6 border border-slate-200/90 shadow-[0_8px_24px_rgba(15,23,42,0.03)] space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-base md:text-lg font-black text-slate-800 flex items-center gap-2">
                  <Briefcase weight="duotone" className="text-indigo-600 text-xl" />
                  รายละเอียดกำไรแต่ละโปรเจกต์ ({periodTitle})
                </h3>
                <p className="text-xs text-slate-400 font-medium">
                  ติ๊กเลือกโปรเจกต์ที่ต้องการรวมในไฟล์ Export Excel / PDF หรือคลิกเพื่อขยายดูต้นทุนแต่ละรายการ
                </p>
              </div>

              {/* Search & Sort */}
              <div className="flex flex-wrap items-center gap-2 no-print">
                <div className="relative flex-1 sm:flex-none">
                  <MagnifyingGlass className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="ค้นหาชื่อโปรเจกต์ / ลูกค้า..."
                    className="pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-xl bg-slate-50 outline-none focus:border-blue-500 w-full sm:w-52"
                  />
                </div>
                <select
                  value={sortBy}
                  onChange={e => setSortBy(e.target.value as any)}
                  className="border border-slate-200 rounded-xl py-1.5 px-3 text-xs font-bold text-slate-700 bg-slate-50 outline-none focus:border-blue-500"
                >
                  <option value="date_desc">เรียง: วันที่ล่าสุด</option>
                  <option value="profit_desc">เรียง: กำไรสูงสุด → ต่ำสุด</option>
                  <option value="profit_asc">เรียง: กำไรต่ำสุด → สูงสุด</option>
                  <option value="income_desc">เรียง: รายรับสูงสุด</option>
                  <option value="margin_desc">เรียง: % กำไรสูงสุด</option>
                </select>
              </div>
            </div>

            {/* Selection Summary Bar */}
            <div className="bg-blue-50/70 border border-blue-200/80 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 no-print">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={selectAllVisible}
                  className="font-bold text-blue-700 hover:underline cursor-pointer"
                >
                  เลือกทั้งหมด ({visibleProjects.length})
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={deselectAllVisible}
                  className="font-bold text-slate-500 hover:underline cursor-pointer"
                >
                  ยกเลิกทั้งหมด
                </button>
                <span className="text-slate-300">|</span>
                <span className="font-bold text-slate-700">
                  เลือก Export แล้ว{' '}
                  <span className="text-blue-700 font-black">{selectedProjectsForExport.length}</span> โปรเจกต์
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
                <span className="text-slate-600">
                  รายรับ: <span className="text-slate-900">฿{fmt(selectedExportSummary.income)}</span>
                </span>
                <span className="text-slate-600">
                  ต้นทุน: <span className="text-red-600">฿{fmt(selectedExportSummary.expense)}</span>
                </span>
                <span className="bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-lg font-black">
                  กำไรรวม: ฿{fmt(selectedExportSummary.profit)} ({selectedExportSummary.marginPct.toFixed(1)}%)
                </span>
              </div>
            </div>

            {/* Projects Table */}
            {visibleProjects.length === 0 ? (
              <div className="text-center py-12 text-slate-400 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                <Briefcase className="text-4xl mx-auto mb-2 text-slate-300" />
                <div className="font-bold text-slate-500">ไม่พบโปรเจกต์ในช่วงเวลาที่เลือก</div>
                <p className="text-xs mt-1">ลองเปลี่ยนปี ไตรมาส หรือเลือกแสดง "ทุกสถานะ (ไม่รวมยกเลิก)"</p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200">
                <table className="w-full text-xs md:text-sm text-left">
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-3 w-10 text-center no-print">เลือก</th>
                      <th className="py-3 px-3">ช่วงเวลา</th>
                      <th className="py-3 px-3">ชื่อโปรเจกต์</th>
                      <th className="py-3 px-3 text-right">รายรับรวม</th>
                      <th className="py-3 px-2.5 text-right hidden lg:table-cell">ค่าฟิล์ม</th>
                      <th className="py-3 px-2.5 text-right hidden lg:table-cell">ค่าติดตั้ง</th>
                      <th className="py-3 px-2.5 text-right hidden xl:table-cell">วัด/คุม/อื่น</th>
                      <th className="py-3 px-3 text-right">ต้นทุนรวม</th>
                      <th className="py-3 px-3 text-right">กำไรสุทธิ</th>
                      <th className="py-3 px-3 text-right">% กำไร</th>
                      <th className="py-3 px-2 w-10 no-print"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleProjects.map(b => {
                      const isChecked = !deselectedIds[b.project.id];
                      const isExpanded = !!expandedIds[b.project.id];
                      const otherTotal = b.measureCost + b.superviseCost + b.otherCost;

                      return (
                        <ProjectRow
                          key={b.project.id}
                          b={b}
                          isChecked={isChecked}
                          isExpanded={isExpanded}
                          otherTotal={otherTotal}
                          clearedDate={
                            clearedMap[b.project.id] ||
                            (b.project.status === 'เสร็จสิ้น' && b.measureCost <= 0 && b.superviseCost <= 0
                              ? 'AUTO_ZERO'
                              : undefined)
                          }
                          onToggleSelect={() => toggleProjectSelect(b.project.id)}
                          onToggleExpand={() => toggleExpand(b.project.id)}
                          fmt={fmt}
                          fmtDate={fmtDate}
                        />
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-emerald-50/90 border-t-2 border-emerald-200 font-black text-slate-900">
                      <td className="py-3.5 px-3 no-print"></td>
                      <td colSpan={2} className="py-3.5 px-3">
                        รวมที่เลือก Export ({selectedExportSummary.projectCount} โปรเจกต์)
                      </td>
                      <td className="py-3.5 px-3 text-right">฿{fmt(selectedExportSummary.income)}</td>
                      <td className="py-3.5 px-2.5 text-right hidden lg:table-cell">
                        ฿{fmt(selectedExportSummary.film)}
                      </td>
                      <td className="py-3.5 px-2.5 text-right hidden lg:table-cell">
                        ฿{fmt(selectedExportSummary.install)}
                      </td>
                      <td className="py-3.5 px-2.5 text-right hidden xl:table-cell">
                        ฿{fmt(selectedExportSummary.measure + selectedExportSummary.supervise + selectedExportSummary.other)}
                      </td>
                      <td className="py-3.5 px-3 text-right text-red-600">฿{fmt(selectedExportSummary.expense)}</td>
                      <td className="py-3.5 px-3 text-right text-emerald-700 text-base">
                        ฿{fmt(selectedExportSummary.profit)}
                      </td>
                      <td className="py-3.5 px-3 text-right text-emerald-700">
                        {selectedExportSummary.marginPct.toFixed(1)}%
                      </td>
                      <td className="no-print"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {/* ==================== HIDDEN EXECUTIVE MULTI-PAGE PDF DECK (A4 LANDSCAPE 1122x794) ==================== */}
      <div
        id="annual-report-pdf-deck"
        style={{
          position: 'absolute',
          left: '-9999px',
          top: 0,
          width: '1122px',
          fontFamily: 'sans-serif',
          color: '#111726'
        }}
      >
        {/* ==================== PDF PAGE 1: EXECUTIVE OVERVIEW, Q1-Q4 & CHART ==================== */}
        <div
          className="annual-pdf-page"
          style={{
            width: '1122px',
            height: '794px',
            backgroundColor: '#ffffff',
            padding: '28px 34px 20px 34px',
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            overflow: 'hidden'
          }}
        >
          <div>
            {/* Executive Banner */}
            <div
              style={{
                background: 'linear-gradient(135deg, #131c4e 0%, #2b40a8 60%, #4263eb 100%)',
                color: '#ffffff',
                borderRadius: '16px',
                padding: '18px 24px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '16px'
              }}
            >
              <div>
                <div style={{ fontSize: '10px', fontWeight: 800, letterSpacing: '2px', color: '#bac8ff', textTransform: 'uppercase' }}>
                  TOMI FILM · EXECUTIVE ANNUAL PROFIT REPORT
                </div>
                <div style={{ fontSize: '24px', fontWeight: 900, marginTop: '3px', letterSpacing: '-0.3px' }}>
                  รายงานสรุปผลประกอบการและกำไร {periodTitle}
                </div>
                <div style={{ fontSize: '11px', color: '#dbe4ff', marginTop: '4px' }}>
                  ขอบเขตข้อมูล: {statusMode === 'completed' ? 'เฉพาะโปรเจกต์เสร็จสิ้น' : 'ทุกสถานะ (ไม่รวมยกเลิก)'} · อ้างอิงวันที่:{' '}
                  {dateMode === 'created' ? 'วันที่สร้างโปรเจกต์' : 'วันที่ปิดงาน / งวดสุดท้าย'} · โหมดต้นทุน:{' '}
                  {includeLaborInCost ? 'รวมค่าวัด/ค่าคุมงาน' : 'ไม่รวมค่าวัด/ค่าคุมงาน'}
                </div>
              </div>
              <div style={{ textAlign: 'right', backgroundColor: 'rgba(255,255,255,0.12)', padding: '10px 16px', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.2)' }}>
                <div style={{ fontSize: '10px', color: '#dbe4ff', fontWeight: 700 }}>วันที่ออกรายงาน</div>
                <div style={{ fontSize: '13px', fontWeight: 800, marginTop: '2px' }}>
                  {new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' })}
                </div>
                <div style={{ fontSize: '10px', color: '#b2f2bb', fontWeight: 700, marginTop: '2px' }}>
                  ทั้งหมด {annualSummary.projectCount} โปรเจกต์
                </div>
              </div>
            </div>

            {/* 4 Executive KPI Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '16px' }}>
              <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderTop: '4px solid #4263eb', borderRadius: '12px', padding: '12px 14px' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#5a657d' }}>รายรับรวมจากโปรเจกต์</div>
                <div style={{ fontSize: '22px', fontWeight: 900, color: '#1e2e7a', marginTop: '4px' }}>฿{fmt(annualSummary.income)}</div>
                <div style={{ fontSize: '10px', color: '#5a657d', marginTop: '4px' }}>
                  เฉลี่ย ฿{fmt(annualSummary.projectCount > 0 ? annualSummary.income / annualSummary.projectCount : 0)} / โปรเจกต์
                </div>
              </div>
              <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderTop: '4px solid #ef4444', borderRadius: '12px', padding: '12px 14px' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#5a657d' }}>ต้นทุนและค่าใช้จ่ายรวม</div>
                <div style={{ fontSize: '22px', fontWeight: 900, color: '#dc2626', marginTop: '4px' }}>฿{fmt(annualSummary.expense)}</div>
                <div style={{ fontSize: '10px', color: '#5a657d', marginTop: '4px' }}>
                  คิดเป็น {annualSummary.income > 0 ? ((annualSummary.expense / annualSummary.income) * 100).toFixed(1) : '0.0'}% ของรายรับ
                </div>
              </div>
              <div style={{ backgroundColor: '#ebfbee', border: '1.5px solid #0ca678', borderTop: '4px solid #099268', borderRadius: '12px', padding: '12px 14px' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#087f5b' }}>กำไรสุทธิรวมทั้งปี</div>
                <div style={{ fontSize: '22px', fontWeight: 900, color: '#066346', marginTop: '4px' }}>฿{fmt(annualSummary.profit)}</div>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#087f5b', marginTop: '4px' }}>
                  Profit Margin: {annualSummary.marginPct.toFixed(1)}%
                </div>
              </div>
              <div style={{ backgroundColor: '#fff9db', border: '1px solid #ffec99', borderTop: '4px solid #f59f00', borderRadius: '12px', padding: '12px 14px' }}>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#b45309' }}>ค่าวัดหน้างาน + ค่าคุมงาน</div>
                <div style={{ fontSize: '22px', fontWeight: 900, color: '#b45309', marginTop: '4px' }}>
                  ฿{fmt(annualSummary.measure + annualSummary.supervise)}
                </div>
                <div style={{ fontSize: '10px', color: '#92400e', marginTop: '4px' }}>
                  วัด ฿{fmt(annualSummary.measure)} · คุมงาน ฿{fmt(annualSummary.supervise)}
                </div>
              </div>
            </div>

            {/* Section 1: Quarterly Table */}
            <div style={{ fontSize: '13px', fontWeight: 900, color: '#1b2234', marginBottom: '7px', borderLeft: '4px solid #4263eb', paddingLeft: '8px' }}>
              1. สรุปผลประกอบการรายไตรมาส (Q1 – Q4)
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', marginBottom: '16px', border: '1px solid #e2e8f0' }}>
              <thead>
                <tr style={{ backgroundColor: '#1b2234', color: '#ffffff' }}>
                  <th style={{ padding: '7px 8px', textAlign: 'left' }}>ไตรมาส</th>
                  <th style={{ padding: '7px 6px', textAlign: 'center' }}>งาน</th>
                  <th style={{ padding: '7px 8px', textAlign: 'right' }}>รายรับรวม</th>
                  <th style={{ padding: '7px 8px', textAlign: 'right' }}>ค่าฟิล์ม</th>
                  <th style={{ padding: '7px 8px', textAlign: 'right' }}>ค่าติดตั้ง</th>
                  <th style={{ padding: '7px 8px', textAlign: 'right' }}>ค่าวัดหน้างาน</th>
                  <th style={{ padding: '7px 8px', textAlign: 'right' }}>ค่าคุมงาน</th>
                  <th style={{ padding: '7px 8px', textAlign: 'right' }}>อื่นๆ</th>
                  <th style={{ padding: '7px 8px', textAlign: 'right' }}>ต้นทุนรวม</th>
                  <th style={{ padding: '7px 8px', textAlign: 'right' }}>กำไรสุทธิ</th>
                  <th style={{ padding: '7px 8px', textAlign: 'right' }}>% กำไร</th>
                </tr>
              </thead>
              <tbody>
                {quarterlyData.map((q, i) => (
                  <tr key={q.q} style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: i % 2 === 1 ? '#f8fafc' : '#ffffff' }}>
                    <td style={{ padding: '6px 8px', fontWeight: 800, color: '#1b2234' }}>{q.label} ({q.range})</td>
                    <td style={{ padding: '6px 6px', textAlign: 'center', fontWeight: 700 }}>{q.summary.projectCount}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700 }}>฿{fmt(q.summary.income)}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', color: '#434d63' }}>฿{fmt(q.summary.film)}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', color: '#434d63' }}>฿{fmt(q.summary.install)}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', color: '#b45309' }}>฿{fmt(q.summary.measure)}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', color: '#6741d9' }}>฿{fmt(q.summary.supervise)}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', color: '#5a657d' }}>฿{fmt(q.summary.other)}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', color: '#dc2626', fontWeight: 700 }}>฿{fmt(q.summary.expense)}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 900, color: '#066346' }}>฿{fmt(q.summary.profit)}</td>
                    <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 800, color: '#2b40a8' }}>{q.summary.marginPct.toFixed(1)}%</td>
                  </tr>
                ))}
                <tr style={{ backgroundColor: '#ebfbee', fontWeight: 900, borderTop: '2px solid #099268' }}>
                  <td style={{ padding: '8px' }}>รวมทั้งปี</td>
                  <td style={{ padding: '8px 6px', textAlign: 'center' }}>{annualSummary.projectCount}</td>
                  <td style={{ padding: '8px', textAlign: 'right' }}>฿{fmt(annualSummary.income)}</td>
                  <td style={{ padding: '8px', textAlign: 'right' }}>฿{fmt(annualSummary.film)}</td>
                  <td style={{ padding: '8px', textAlign: 'right' }}>฿{fmt(annualSummary.install)}</td>
                  <td style={{ padding: '8px', textAlign: 'right', color: '#b45309' }}>฿{fmt(annualSummary.measure)}</td>
                  <td style={{ padding: '8px', textAlign: 'right', color: '#6741d9' }}>฿{fmt(annualSummary.supervise)}</td>
                  <td style={{ padding: '8px', textAlign: 'right' }}>฿{fmt(annualSummary.other)}</td>
                  <td style={{ padding: '8px', textAlign: 'right', color: '#dc2626' }}>฿{fmt(annualSummary.expense)}</td>
                  <td style={{ padding: '8px', textAlign: 'right', color: '#066346', fontSize: '12px' }}>฿{fmt(annualSummary.profit)}</td>
                  <td style={{ padding: '8px', textAlign: 'right', color: '#066346' }}>{annualSummary.marginPct.toFixed(1)}%</td>
                </tr>
              </tbody>
            </table>

            {/* Visual 12-Month Bar Chart for PDF */}
            <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px 16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <div style={{ fontSize: '12px', fontWeight: 900, color: '#1b2234' }}>กราฟเปรียบเทียบรายรับ – ต้นทุน – กำไรสุทธิ รายเดือน (12 เดือน)</div>
                <div style={{ display: 'flex', gap: '14px', fontSize: '10px', fontWeight: 700, color: '#434d63' }}>
                  <span><span style={{ display: 'inline-block', width: '9px', height: '9px', backgroundColor: '#4263eb', borderRadius: '2px', marginRight: '4px' }} />รายรับ</span>
                  <span><span style={{ display: 'inline-block', width: '9px', height: '9px', backgroundColor: '#cbd5e1', borderRadius: '2px', marginRight: '4px' }} />ต้นทุน</span>
                  <span><span style={{ display: 'inline-block', width: '9px', height: '9px', backgroundColor: '#0ca678', borderRadius: '2px', marginRight: '4px' }} />กำไรสุทธิ</span>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: '8px', height: '145px', alignItems: 'end', borderBottom: '1px solid #cbd5e1', paddingBottom: '4px' }}>
                {monthlyData.map(m => {
                  const incH = m.summary.income > 0 ? Math.max(4, Math.round((m.summary.income / maxMonthlyValue) * 110)) : 0;
                  const expH = m.summary.expense > 0 ? Math.max(4, Math.round((m.summary.expense / maxMonthlyValue) * 110)) : 0;
                  const profH = m.summary.profit !== 0 ? Math.max(4, Math.round((Math.abs(m.summary.profit) / maxMonthlyValue) * 110)) : 0;
                  return (
                    <div key={m.month} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
                      <div style={{ fontSize: '9px', fontWeight: 800, color: '#087f5b', marginBottom: '3px' }}>
                        {m.summary.profit !== 0 ? `${fmt(m.summary.profit / 1000)}k` : ''}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'flex-end', gap: '3px', height: '112px' }}>
                        <div style={{ width: '10px', height: `${incH}px`, backgroundColor: '#4263eb', borderRadius: '2px 2px 0 0' }} />
                        <div style={{ width: '10px', height: `${expH}px`, backgroundColor: '#cbd5e1', borderRadius: '2px 2px 0 0' }} />
                        <div style={{ width: '10px', height: `${profH}px`, backgroundColor: m.summary.profit >= 0 ? '#0ca678' : '#ef4444', borderRadius: '2px 2px 0 0' }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: '8px', marginTop: '5px', textAlign: 'center', fontSize: '10px', fontWeight: 800, color: '#434d63' }}>
                {monthlyData.map(m => (
                  <div key={m.month}>{m.shortName}</div>
                ))}
              </div>
            </div>
          </div>

          {/* Page 1 Footer */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #e2e8f0', paddingTop: '8px', fontSize: '10px', color: '#8e98b0' }}>
            <div>TOMI FILM — รายงานสรุปผลประกอบการประจำปี ({periodTitle})</div>
            <div style={{ fontWeight: 800, color: '#434d63' }}>หน้า 1 / {totalPdfPages}</div>
          </div>
        </div>

        {/* ==================== PDF PAGE 2: MONTHLY 12-MONTH BREAKDOWN ==================== */}
        <div
          className="annual-pdf-page"
          style={{
            width: '1122px',
            height: '794px',
            backgroundColor: '#ffffff',
            padding: '28px 34px 20px 34px',
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            overflow: 'hidden'
          }}
        >
          <div>
            {/* Compact Top Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #1b2234', paddingBottom: '10px', marginBottom: '16px' }}>
              <div>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#4263eb', letterSpacing: '1.2px' }}>TOMI FILM · ANNUAL REPORT</div>
                <div style={{ fontSize: '18px', fontWeight: 900, color: '#111726' }}>2. สรุปผลประกอบการรายเดือนอย่างละเอียด (มกราคม – ธันวาคม)</div>
              </div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#434d63' }}>{periodTitle}</div>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', border: '1px solid #e2e8f0' }}>
              <thead>
                <tr style={{ backgroundColor: '#1b2234', color: '#ffffff' }}>
                  <th style={{ padding: '8px', textAlign: 'left' }}>เดือน</th>
                  <th style={{ padding: '8px 6px', textAlign: 'center' }}>ไตรมาส</th>
                  <th style={{ padding: '8px 6px', textAlign: 'center' }}>งาน</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>รายรับรวม</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>ค่าฟิล์ม</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>ค่าติดตั้ง</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>ค่าวัดหน้างาน</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>ค่าคุมงาน</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>อื่นๆ</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>ต้นทุนรวม</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>กำไรสุทธิ</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>% กำไร</th>
                </tr>
              </thead>
              <tbody>
                {monthlyData.map((m, idx) => (
                  <tr
                    key={m.month}
                    style={{
                      borderBottom: m.month % 3 === 0 ? '2px solid #cbd5e1' : '1px solid #e2e8f0',
                      backgroundColor: idx % 2 === 1 ? '#f8fafc' : '#ffffff'
                    }}
                  >
                    <td style={{ padding: '7px 8px', fontWeight: 800, color: '#1b2234' }}>{m.fullName}</td>
                    <td style={{ padding: '7px 6px', textAlign: 'center', fontWeight: 700, color: '#4263eb' }}>Q{m.quarter}</td>
                    <td style={{ padding: '7px 6px', textAlign: 'center', fontWeight: 700 }}>{m.summary.projectCount}</td>
                    <td style={{ padding: '7px 8px', textAlign: 'right', fontWeight: 700 }}>{m.summary.income > 0 ? `฿${fmt(m.summary.income)}` : '-'}</td>
                    <td style={{ padding: '7px 8px', textAlign: 'right', color: '#434d63' }}>{m.summary.film > 0 ? `฿${fmt(m.summary.film)}` : '-'}</td>
                    <td style={{ padding: '7px 8px', textAlign: 'right', color: '#434d63' }}>{m.summary.install > 0 ? `฿${fmt(m.summary.install)}` : '-'}</td>
                    <td style={{ padding: '7px 8px', textAlign: 'right', color: '#b45309' }}>{m.summary.measure > 0 ? `฿${fmt(m.summary.measure)}` : '-'}</td>
                    <td style={{ padding: '7px 8px', textAlign: 'right', color: '#6741d9' }}>{m.summary.supervise > 0 ? `฿${fmt(m.summary.supervise)}` : '-'}</td>
                    <td style={{ padding: '7px 8px', textAlign: 'right', color: '#5a657d' }}>{m.summary.other > 0 ? `฿${fmt(m.summary.other)}` : '-'}</td>
                    <td style={{ padding: '7px 8px', textAlign: 'right', color: '#dc2626', fontWeight: 700 }}>{m.summary.expense > 0 ? `฿${fmt(m.summary.expense)}` : '-'}</td>
                    <td style={{ padding: '7px 8px', textAlign: 'right', fontWeight: 900, color: m.summary.profit >= 0 ? '#066346' : '#dc2626' }}>
                      {m.summary.profit !== 0 ? `฿${fmt(m.summary.profit)}` : '-'}
                    </td>
                    <td style={{ padding: '7px 8px', textAlign: 'right', fontWeight: 700 }}>{m.summary.income > 0 ? `${m.summary.marginPct.toFixed(1)}%` : '-'}</td>
                  </tr>
                ))}
                <tr style={{ backgroundColor: '#1b2234', color: '#ffffff', fontWeight: 900 }}>
                  <td colSpan={2} style={{ padding: '10px 8px' }}>รวมทั้งปี ({selectedYear === 'ALL' ? 'ทุกปี' : selectedYear})</td>
                  <td style={{ padding: '10px 6px', textAlign: 'center' }}>{annualSummary.projectCount}</td>
                  <td style={{ padding: '10px 8px', textAlign: 'right' }}>฿{fmt(annualSummary.income)}</td>
                  <td style={{ padding: '10px 8px', textAlign: 'right' }}>฿{fmt(annualSummary.film)}</td>
                  <td style={{ padding: '10px 8px', textAlign: 'right' }}>฿{fmt(annualSummary.install)}</td>
                  <td style={{ padding: '10px 8px', textAlign: 'right', color: '#ffec99' }}>฿{fmt(annualSummary.measure)}</td>
                  <td style={{ padding: '10px 8px', textAlign: 'right', color: '#d0bfff' }}>฿{fmt(annualSummary.supervise)}</td>
                  <td style={{ padding: '10px 8px', textAlign: 'right' }}>฿{fmt(annualSummary.other)}</td>
                  <td style={{ padding: '10px 8px', textAlign: 'right', color: '#fca5a5' }}>฿{fmt(annualSummary.expense)}</td>
                  <td style={{ padding: '10px 8px', textAlign: 'right', color: '#6ee7b7', fontSize: '13px' }}>฿{fmt(annualSummary.profit)}</td>
                  <td style={{ padding: '10px 8px', textAlign: 'right', color: '#6ee7b7' }}>{annualSummary.marginPct.toFixed(1)}%</td>
                </tr>
              </tbody>
            </table>

            {/* Cost Structure Summary Box */}
            <div style={{ marginTop: '18px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '14px 18px' }}>
              <div style={{ fontSize: '12px', fontWeight: 900, color: '#1b2234', marginBottom: '10px' }}>
                โครงสร้างต้นทุนรวมทั้งปี (฿{fmt(annualSummary.expense)})
              </div>
              <div style={{ display: 'flex', height: '14px', borderRadius: '999px', overflow: 'hidden', backgroundColor: '#e2e8f0', marginBottom: '10px' }}>
                <div style={{ width: `${costBreakdownBars[0].pct}%`, backgroundColor: '#4263eb' }} />
                <div style={{ width: `${costBreakdownBars[1].pct}%`, backgroundColor: '#6741d9' }} />
                <div style={{ width: `${costBreakdownBars[2].pct}%`, backgroundColor: '#f59f00' }} />
                <div style={{ width: `${costBreakdownBars[3].pct}%`, backgroundColor: '#ae3ec9' }} />
                <div style={{ width: `${costBreakdownBars[4].pct}%`, backgroundColor: '#94a3b8' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: 700, color: '#434d63' }}>
                <span>ค่าฟิล์ม: ฿{fmt(annualSummary.film)} ({costBreakdownBars[0].pct.toFixed(1)}%)</span>
                <span>ค่าติดตั้ง: ฿{fmt(annualSummary.install)} ({costBreakdownBars[1].pct.toFixed(1)}%)</span>
                <span style={{ color: '#b45309' }}>ค่าวัดหน้างาน: ฿{fmt(annualSummary.measure)} ({costBreakdownBars[2].pct.toFixed(1)}%)</span>
                <span style={{ color: '#6741d9' }}>ค่าคุมงาน: ฿{fmt(annualSummary.supervise)} ({costBreakdownBars[3].pct.toFixed(1)}%)</span>
                <span>อื่นๆ: ฿{fmt(annualSummary.other)} ({costBreakdownBars[4].pct.toFixed(1)}%)</span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #e2e8f0', paddingTop: '8px', fontSize: '10px', color: '#8e98b0' }}>
            <div>TOMI FILM — รายงานสรุปผลประกอบการประจำปี ({periodTitle})</div>
            <div style={{ fontWeight: 800, color: '#434d63' }}>หน้า 2 / {totalPdfPages}</div>
          </div>
        </div>

        {/* ==================== PDF PAGE 3: MEASURE & SUPERVISE SUMMARY ==================== */}
        <div
          className="annual-pdf-page"
          style={{
            width: '1122px',
            height: '794px',
            backgroundColor: '#ffffff',
            padding: '28px 34px 20px 34px',
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            overflow: 'hidden'
          }}
        >
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #b45309', paddingBottom: '10px', marginBottom: '16px' }}>
              <div>
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#d9480f', letterSpacing: '1.2px' }}>TOMI FILM · MEASURE & SUPERVISE SUMMARY</div>
                <div style={{ fontSize: '18px', fontWeight: 900, color: '#111726' }}>3. สรุปค่าวัดหน้างาน & ค่าคุมงานติดตั้ง (รายบุคคล & รายไตรมาส)</div>
              </div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#434d63' }}>
                {periodTitle} ({selectedProjectsForExport.length} โปรเจกต์ที่เลือก)
              </div>
            </div>

            {/* 4 KPI Boxes for Measure & Supervise */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '18px' }}>
              <div style={{ backgroundColor: '#fff9db', border: '1px solid #ffec99', borderRadius: '12px', padding: '14px' }}>
                <div style={{ fontSize: '11px', fontWeight: 800, color: '#b45309' }}>ค่าวัดหน้างานรวม</div>
                <div style={{ fontSize: '22px', fontWeight: 900, color: '#92400e', marginTop: '4px' }}>฿{fmt(measureSuperviseExport.totalMeasure)}</div>
                <div style={{ fontSize: '10px', color: '#b45309', marginTop: '3px' }}>จำนวน {measureSuperviseExport.measureCount} ครั้ง</div>
              </div>
              <div style={{ backgroundColor: '#f3f0ff', border: '1px solid #d0bfff', borderRadius: '12px', padding: '14px' }}>
                <div style={{ fontSize: '11px', fontWeight: 800, color: '#5f3dc4' }}>ค่าคุมงานติดตั้งรวม</div>
                <div style={{ fontSize: '22px', fontWeight: 900, color: '#4c319e', marginTop: '4px' }}>฿{fmt(measureSuperviseExport.totalSupervise)}</div>
                <div style={{ fontSize: '10px', color: '#5f3dc4', marginTop: '3px' }}>จำนวน {measureSuperviseExport.superviseCount} ครั้ง</div>
              </div>
              <div style={{ backgroundColor: '#f0f4ff', border: '1.5px solid #4263eb', borderRadius: '12px', padding: '14px' }}>
                <div style={{ fontSize: '11px', fontWeight: 800, color: '#2b40a8' }}>รวมค่าวัด + ค่าคุมงานทั้งหมด</div>
                <div style={{ fontSize: '22px', fontWeight: 900, color: '#1e2e7a', marginTop: '4px' }}>฿{fmt(measureSuperviseExport.grandTotal)}</div>
                <div style={{ fontSize: '10px', color: '#364fc7', marginTop: '3px' }}>ผู้รับผิดชอบ {measureSuperviseExport.byPerson.length} คน</div>
              </div>
              <div style={{ backgroundColor: '#ebfbee', border: '1px solid #b2f2bb', borderRadius: '12px', padding: '14px' }}>
                <div style={{ fontSize: '11px', fontWeight: 800, color: '#087f5b' }}>สถานะการเคลียร์บิล</div>
                <div style={{ fontSize: '13px', fontWeight: 900, color: '#066346', marginTop: '6px' }}>
                  เคลียร์แล้ว: ฿{fmt(measureSuperviseExport.clearedTotal)}
                </div>
                <div style={{ fontSize: '13px', fontWeight: 900, color: '#dc2626', marginTop: '3px' }}>
                  รอเคลียร์: ฿{fmt(measureSuperviseExport.pendingTotal)}
                </div>
              </div>
            </div>

            {/* Quarterly Measure & Supervise Mini-Table */}
            <div style={{ fontSize: '13px', fontWeight: 900, color: '#1b2234', marginBottom: '7px', borderLeft: '4px solid #f59f00', paddingLeft: '8px' }}>
              สรุปค่าวัดหน้างานและค่าคุมงานแยกตามไตรมาส
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', marginBottom: '18px', border: '1px solid #e2e8f0' }}>
              <thead>
                <tr style={{ backgroundColor: '#2c3548', color: '#ffffff' }}>
                  <th style={{ padding: '7px 10px', textAlign: 'left' }}>ไตรมาส</th>
                  <th style={{ padding: '7px 10px', textAlign: 'right' }}>ค่าวัดหน้างาน</th>
                  <th style={{ padding: '7px 10px', textAlign: 'right' }}>ค่าคุมงานติดตั้ง</th>
                  <th style={{ padding: '7px 10px', textAlign: 'right' }}>รวมทั้งหมด</th>
                </tr>
              </thead>
              <tbody>
                {measureSuperviseExport.byQuarter.map((q, i) => (
                  <tr key={q.q} style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: i % 2 === 1 ? '#f8fafc' : '#ffffff' }}>
                    <td style={{ padding: '6px 10px', fontWeight: 800 }}>{q.label} ({q.range})</td>
                    <td style={{ padding: '6px 10px', textAlign: 'right', color: '#b45309', fontWeight: 700 }}>฿{fmt(q.measure)}</td>
                    <td style={{ padding: '6px 10px', textAlign: 'right', color: '#6741d9', fontWeight: 700 }}>฿{fmt(q.supervise)}</td>
                    <td style={{ padding: '6px 10px', textAlign: 'right', fontWeight: 900, color: '#1e2e7a' }}>฿{fmt(q.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Per-Person Table */}
            <div style={{ fontSize: '13px', fontWeight: 900, color: '#1b2234', marginBottom: '7px', borderLeft: '4px solid #6741d9', paddingLeft: '8px' }}>
              สรุปค่าวัดหน้างานและค่าคุมงานติดตั้งแยกตามรายบุคคล
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px', border: '1px solid #e2e8f0' }}>
              <thead>
                <tr style={{ backgroundColor: '#1b2234', color: '#ffffff' }}>
                  <th style={{ padding: '8px', textAlign: 'center', width: '40px' }}>#</th>
                  <th style={{ padding: '8px', textAlign: 'left' }}>ผู้รับผิดชอบ</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>ค่าวัดหน้างาน (ครั้ง)</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>ค่าคุมงานติดตั้ง (ครั้ง)</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>ยอดรวมทั้งหมด</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>เคลียร์บิลแล้ว</th>
                  <th style={{ padding: '8px', textAlign: 'right' }}>รอเคลียร์บิล</th>
                </tr>
              </thead>
              <tbody>
                {measureSuperviseExport.byPerson.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '18px', textAlign: 'center', color: '#8e98b0', fontStyle: 'italic' }}>
                      ไม่มีรายการค่าวัดหน้างานหรือค่าคุมงานติดตั้ง
                    </td>
                  </tr>
                ) : (
                  measureSuperviseExport.byPerson.map((p, idx) => (
                    <tr key={p.name} style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: idx % 2 === 1 ? '#f8fafc' : '#ffffff' }}>
                      <td style={{ padding: '7px 8px', textAlign: 'center', fontWeight: 700 }}>{idx + 1}</td>
                      <td style={{ padding: '7px 8px', fontWeight: 800, color: '#1b2234' }}>{p.name}</td>
                      <td style={{ padding: '7px 8px', textAlign: 'right', color: '#b45309', fontWeight: 700 }}>
                        ฿{fmt(p.measureAmt)} <span style={{ fontSize: '10px', color: '#8e98b0' }}>({p.measureCount})</span>
                      </td>
                      <td style={{ padding: '7px 8px', textAlign: 'right', color: '#6741d9', fontWeight: 700 }}>
                        ฿{fmt(p.superviseAmt)} <span style={{ fontSize: '10px', color: '#8e98b0' }}>({p.superviseCount})</span>
                      </td>
                      <td style={{ padding: '7px 8px', textAlign: 'right', fontWeight: 900, color: '#1e2e7a' }}>฿{fmt(p.total)}</td>
                      <td style={{ padding: '7px 8px', textAlign: 'right', color: '#066346', fontWeight: 700 }}>฿{fmt(p.clearedAmt)}</td>
                      <td style={{ padding: '7px 8px', textAlign: 'right', color: p.pendingAmt > 0 ? '#dc2626' : '#8e98b0', fontWeight: 700 }}>
                        ฿{fmt(p.pendingAmt)}
                      </td>
                    </tr>
                  ))
                )}
                {measureSuperviseExport.byPerson.length > 0 && (
                  <tr style={{ backgroundColor: '#fff9db', fontWeight: 900, borderTop: '2px solid #f59f00' }}>
                    <td colSpan={2} style={{ padding: '9px 8px' }}>รวมทั้งหมด ({measureSuperviseExport.byPerson.length} คน)</td>
                    <td style={{ padding: '9px 8px', textAlign: 'right', color: '#b45309' }}>
                      ฿{fmt(measureSuperviseExport.totalMeasure)} ({measureSuperviseExport.measureCount})
                    </td>
                    <td style={{ padding: '9px 8px', textAlign: 'right', color: '#6741d9' }}>
                      ฿{fmt(measureSuperviseExport.totalSupervise)} ({measureSuperviseExport.superviseCount})
                    </td>
                    <td style={{ padding: '9px 8px', textAlign: 'right', color: '#1e2e7a', fontSize: '13px' }}>
                      ฿{fmt(measureSuperviseExport.grandTotal)}
                    </td>
                    <td style={{ padding: '9px 8px', textAlign: 'right', color: '#066346' }}>฿{fmt(measureSuperviseExport.clearedTotal)}</td>
                    <td style={{ padding: '9px 8px', textAlign: 'right', color: '#dc2626' }}>฿{fmt(measureSuperviseExport.pendingTotal)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #e2e8f0', paddingTop: '8px', fontSize: '10px', color: '#8e98b0' }}>
            <div>TOMI FILM — สรุปค่าวัดหน้างานและค่าคุมงานติดตั้ง ({periodTitle})</div>
            <div style={{ fontWeight: 800, color: '#434d63' }}>หน้า 3 / {totalPdfPages}</div>
          </div>
        </div>

        {/* ==================== PDF PAGES 4+: PAGINATED PROJECT PROFIT BREAKDOWN ==================== */}
        {pdfProjectChunks.map((chunk, chunkIdx) => {
          const isLastPage = chunkIdx === pdfProjectChunks.length - 1;
          const pageNum = 4 + chunkIdx;
          const startIdx = chunkIdx * 16;

          return (
            <div
              key={chunkIdx}
              className="annual-pdf-page"
              style={{
                width: '1122px',
                height: '794px',
                backgroundColor: '#ffffff',
                padding: '28px 34px 20px 34px',
                boxSizing: 'border-box',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                overflow: 'hidden'
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #1b2234', paddingBottom: '10px', marginBottom: '14px' }}>
                  <div>
                    <div style={{ fontSize: '10px', fontWeight: 800, color: '#0ca678', letterSpacing: '1.2px' }}>
                      TOMI FILM · PROJECT PROFIT BREAKDOWN
                    </div>
                    <div style={{ fontSize: '18px', fontWeight: 900, color: '#111726' }}>
                      4. รายละเอียดกำไรรายโปรเจกต์ ({selectedProjectsForExport.length} โปรเจกต์ที่เลือก)
                      {pdfProjectChunks.length > 1 ? ` — ส่วนที่ ${chunkIdx + 1}/${pdfProjectChunks.length}` : ''}
                    </div>
                  </div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#434d63' }}>{periodTitle}</div>
                </div>

                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10.5px', border: '1px solid #e2e8f0' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#1b2234', color: '#ffffff' }}>
                      <th style={{ padding: '7px 5px', textAlign: 'center', width: '30px' }}>#</th>
                      <th style={{ padding: '7px 6px', textAlign: 'left', width: '78px' }}>ไตรมาส</th>
                      <th style={{ padding: '7px 6px', textAlign: 'left' }}>ชื่อโปรเจกต์</th>
                      <th style={{ padding: '7px 6px', textAlign: 'right' }}>รายรับ</th>
                      <th style={{ padding: '7px 6px', textAlign: 'right' }}>ค่าฟิล์ม</th>
                      <th style={{ padding: '7px 6px', textAlign: 'right' }}>ค่าติดตั้ง</th>
                      <th style={{ padding: '7px 6px', textAlign: 'right' }}>ค่าวัด</th>
                      <th style={{ padding: '7px 6px', textAlign: 'right' }}>ค่าคุมงาน</th>
                      <th style={{ padding: '7px 6px', textAlign: 'right' }}>อื่นๆ</th>
                      <th style={{ padding: '7px 6px', textAlign: 'right' }}>ต้นทุนรวม</th>
                      <th style={{ padding: '7px 6px', textAlign: 'right' }}>กำไรสุทธิ</th>
                      <th style={{ padding: '7px 6px', textAlign: 'right' }}>% กำไร</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chunk.map((b, idx) => (
                      <tr
                        key={b.project.id}
                        style={{
                          borderBottom: '1px solid #e2e8f0',
                          backgroundColor: idx % 2 === 1 ? '#f8fafc' : '#ffffff'
                        }}
                      >
                        <td style={{ padding: '6px 5px', textAlign: 'center', color: '#5a657d' }}>{startIdx + idx + 1}</td>
                        <td style={{ padding: '6px', whiteSpace: 'nowrap', fontWeight: 700, color: '#4263eb' }}>
                          Q{b.quarter} · {MONTH_SHORT[b.month]}
                        </td>
                        <td style={{ padding: '6px', fontWeight: 700, color: '#1b2234', maxWidth: '230px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {b.project.name}
                        </td>
                        <td style={{ padding: '6px', textAlign: 'right', fontWeight: 700 }}>฿{fmt(b.totalIncome)}</td>
                        <td style={{ padding: '6px', textAlign: 'right', color: '#434d63' }}>{b.filmCost > 0 ? `฿${fmt(b.filmCost)}` : '-'}</td>
                        <td style={{ padding: '6px', textAlign: 'right', color: '#434d63' }}>{b.installCost > 0 ? `฿${fmt(b.installCost)}` : '-'}</td>
                        <td style={{ padding: '6px', textAlign: 'right', color: '#b45309' }}>{b.measureCost > 0 ? `฿${fmt(b.measureCost)}` : '-'}</td>
                        <td style={{ padding: '6px', textAlign: 'right', color: '#6741d9' }}>{b.superviseCost > 0 ? `฿${fmt(b.superviseCost)}` : '-'}</td>
                        <td style={{ padding: '6px', textAlign: 'right', color: '#5a657d' }}>{b.otherCost > 0 ? `฿${fmt(b.otherCost)}` : '-'}</td>
                        <td style={{ padding: '6px', textAlign: 'right', color: '#dc2626', fontWeight: 700 }}>฿{fmt(b.totalExpense)}</td>
                        <td style={{ padding: '6px', textAlign: 'right', fontWeight: 900, color: b.netProfit >= 0 ? '#066346' : '#dc2626' }}>
                          ฿{fmt(b.netProfit)}
                        </td>
                        <td style={{ padding: '6px', textAlign: 'right', fontWeight: 700 }}>{b.marginPct.toFixed(1)}%</td>
                      </tr>
                    ))}

                    {isLastPage && (
                      <tr style={{ backgroundColor: '#ebfbee', fontWeight: 900, borderTop: '2px solid #066346' }}>
                        <td colSpan={3} style={{ padding: '8px 6px' }}>รวมทั้งหมด ({selectedExportSummary.projectCount} โปรเจกต์)</td>
                        <td style={{ padding: '8px 6px', textAlign: 'right' }}>฿{fmt(selectedExportSummary.income)}</td>
                        <td style={{ padding: '8px 6px', textAlign: 'right' }}>฿{fmt(selectedExportSummary.film)}</td>
                        <td style={{ padding: '8px 6px', textAlign: 'right' }}>฿{fmt(selectedExportSummary.install)}</td>
                        <td style={{ padding: '8px 6px', textAlign: 'right', color: '#b45309' }}>฿{fmt(selectedExportSummary.measure)}</td>
                        <td style={{ padding: '8px 6px', textAlign: 'right', color: '#6741d9' }}>฿{fmt(selectedExportSummary.supervise)}</td>
                        <td style={{ padding: '8px 6px', textAlign: 'right' }}>฿{fmt(selectedExportSummary.other)}</td>
                        <td style={{ padding: '8px 6px', textAlign: 'right', color: '#dc2626' }}>฿{fmt(selectedExportSummary.expense)}</td>
                        <td style={{ padding: '8px 6px', textAlign: 'right', color: '#066346', fontSize: '12px' }}>฿{fmt(selectedExportSummary.profit)}</td>
                        <td style={{ padding: '8px 6px', textAlign: 'right', color: '#066346' }}>{selectedExportSummary.marginPct.toFixed(1)}%</td>
                      </tr>
                    )}
                  </tbody>
                </table>

                {/* Executive Signature Block on Final Page */}
                {isLastPage && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '36px', marginTop: '24px', paddingTop: '8px', textAlign: 'center', fontSize: '11px' }}>
                    <div>
                      <div style={{ borderBottom: '1px solid #434d63', height: '32px', width: '210px', margin: '0 auto 6px auto' }} />
                      <div style={{ fontWeight: 800, color: '#1b2234' }}>ผู้จัดทำรายงาน</div>
                      <div style={{ fontSize: '10px', color: '#8e98b0' }}>วันที่ ....... / ....... / .............</div>
                    </div>
                    <div>
                      <div style={{ borderBottom: '1px solid #434d63', height: '32px', width: '210px', margin: '0 auto 6px auto' }} />
                      <div style={{ fontWeight: 800, color: '#1b2234' }}>ผู้ตรวจสอบบัญชี</div>
                      <div style={{ fontSize: '10px', color: '#8e98b0' }}>วันที่ ....... / ....... / .............</div>
                    </div>
                    <div>
                      <div style={{ borderBottom: '1px solid #434d63', height: '32px', width: '210px', margin: '0 auto 6px auto' }} />
                      <div style={{ fontWeight: 800, color: '#1b2234' }}>ผู้บริหาร / รับทราบรายงาน</div>
                      <div style={{ fontSize: '10px', color: '#8e98b0' }}>วันที่ ....... / ....... / .............</div>
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #e2e8f0', paddingTop: '8px', fontSize: '10px', color: '#8e98b0' }}>
                <div>TOMI FILM — รายละเอียดกำไรรายโปรเจกต์ ({periodTitle})</div>
                <div style={{ fontWeight: 800, color: '#434d63' }}>หน้า {pageNum} / {totalPdfPages}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Helper Subcomponent: Quarter Table Group (3 months + Quarter Subtotal row)
function QuarterTableGroup({
  qInfo,
  qSummary,
  monthlyData,
  selectedMonth,
  onMonthClick,
  fmt
}: {
  qInfo: { q: number; label: string; range: string; months: number[] };
  qSummary: PeriodSummary;
  monthlyData: { month: number; quarter: number; shortName: string; fullName: string; summary: PeriodSummary }[];
  selectedMonth: number | null;
  onMonthClick: (m: number) => void;
  fmt: (n: number) => string;
}) {
  return (
    <>
      {qInfo.months.map(mNum => {
        const m = monthlyData[mNum - 1];
        const isSelected = selectedMonth === mNum;
        return (
          <tr
            key={mNum}
            onClick={() => onMonthClick(mNum)}
            className={`cursor-pointer transition ${
              isSelected ? 'bg-blue-50 font-bold' : 'hover:bg-slate-50/80'
            }`}
          >
            <td className="py-2.5 px-3.5 font-bold text-slate-700 flex items-center gap-2">
              <span className="text-[10px] font-black text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                {qInfo.label}
              </span>
              <span>{m.fullName}</span>
            </td>
            <td className="py-2.5 px-2.5 text-center text-slate-600 font-semibold">{m.summary.projectCount}</td>
            <td className="py-2.5 px-3 text-right font-semibold text-slate-800">
              {m.summary.income > 0 ? `฿${fmt(m.summary.income)}` : '-'}
            </td>
            <td className="py-2.5 px-2.5 text-right text-slate-500 hidden lg:table-cell">
              {m.summary.film > 0 ? `฿${fmt(m.summary.film)}` : '-'}
            </td>
            <td className="py-2.5 px-2.5 text-right text-slate-500 hidden lg:table-cell">
              {m.summary.install > 0 ? `฿${fmt(m.summary.install)}` : '-'}
            </td>
            <td className="py-2.5 px-2.5 text-right text-slate-500 hidden xl:table-cell">
              {m.summary.measure + m.summary.supervise > 0 ? `฿${fmt(m.summary.measure + m.summary.supervise)}` : '-'}
            </td>
            <td className="py-2.5 px-2.5 text-right text-slate-500 hidden xl:table-cell">
              {m.summary.other > 0 ? `฿${fmt(m.summary.other)}` : '-'}
            </td>
            <td className="py-2.5 px-3 text-right text-red-600 font-semibold">
              {m.summary.expense > 0 ? `฿${fmt(m.summary.expense)}` : '-'}
            </td>
            <td
              className={`py-2.5 px-3.5 text-right font-black ${
                m.summary.profit > 0
                  ? 'text-emerald-700'
                  : m.summary.profit < 0
                  ? 'text-red-600'
                  : 'text-slate-300'
              }`}
            >
              {m.summary.profit !== 0 ? `฿${fmt(m.summary.profit)}` : '-'}
            </td>
            <td className="py-2.5 px-3 text-right text-slate-600 font-bold">
              {m.summary.income > 0 ? `${m.summary.marginPct.toFixed(1)}%` : '-'}
            </td>
          </tr>
        );
      })}
      {/* Quarter Subtotal */}
      <tr className="bg-blue-50/50 border-t border-b border-blue-200/70 font-black text-slate-800">
        <td className="py-2.5 px-3.5">
          รวมไตรมาส {qInfo.q} <span className="text-xs font-medium text-slate-500">({qInfo.range})</span>
        </td>
        <td className="py-2.5 px-2.5 text-center">{qSummary.projectCount}</td>
        <td className="py-2.5 px-3 text-right">฿{fmt(qSummary.income)}</td>
        <td className="py-2.5 px-2.5 text-right hidden lg:table-cell">฿{fmt(qSummary.film)}</td>
        <td className="py-2.5 px-2.5 text-right hidden lg:table-cell">฿{fmt(qSummary.install)}</td>
        <td className="py-2.5 px-2.5 text-right hidden xl:table-cell">
          ฿{fmt(qSummary.measure + qSummary.supervise)}
        </td>
        <td className="py-2.5 px-2.5 text-right hidden xl:table-cell">฿{fmt(qSummary.other)}</td>
        <td className="py-2.5 px-3 text-right text-red-600">฿{fmt(qSummary.expense)}</td>
        <td className={`py-2.5 px-3.5 text-right ${qSummary.profit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
          ฿{fmt(qSummary.profit)}
        </td>
        <td className="py-2.5 px-3 text-right text-blue-700">{qSummary.marginPct.toFixed(1)}%</td>
      </tr>
    </>
  );
}

// Helper Subcomponent: Expandable & Selectable Project Row
function ProjectRow({
  b,
  isChecked,
  isExpanded,
  otherTotal,
  clearedDate,
  onToggleSelect,
  onToggleExpand,
  fmt,
  fmtDate
}: {
  b: ProjectBreakdown;
  isChecked: boolean;
  isExpanded: boolean;
  otherTotal: number;
  clearedDate?: string;
  onToggleSelect: () => void;
  onToggleExpand: () => void;
  fmt: (n: number) => string;
  fmtDate: (d: string) => string;
}) {
  return (
    <>
      <tr className={`transition ${isChecked ? 'bg-white hover:bg-slate-50/90' : 'bg-slate-50/70 opacity-55'}`}>
        <td className="py-3 px-3 text-center no-print">
          <button
            type="button"
            onClick={onToggleSelect}
            className="text-lg text-blue-600 hover:scale-110 transition cursor-pointer inline-flex items-center justify-center"
            aria-label="เลือกโปรเจกต์"
          >
            {isChecked ? <CheckSquare weight="fill" /> : <Square className="text-slate-400" />}
          </button>
        </td>
        <td className="py-3 px-3 whitespace-nowrap">
          <span className="text-[10px] font-black bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded mr-1">
            Q{b.quarter}
          </span>
          <span className="font-bold text-slate-600">{MONTH_SHORT[b.month]}</span>
          <div className="text-[10px] text-slate-400 mt-0.5">{fmtDate(b.refDate)}</div>
        </td>
        <td className="py-3 px-3">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onToggleExpand}
              className="font-bold text-slate-800 hover:text-blue-600 text-left transition cursor-pointer"
            >
              {b.project.name}
            </button>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${getStatusBadge(b.project.status)}`}>
              {b.project.status}
            </span>
            {clearedDate && (
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-full">
                เคลียร์แล้ว
              </span>
            )}
          </div>
          {b.project.customer_name && (
            <div className="text-[11px] text-slate-400 mt-0.5">ลูกค้า: {b.project.customer_name}</div>
          )}
        </td>
        <td className="py-3 px-3 text-right font-bold text-slate-800 whitespace-nowrap">฿{fmt(b.totalIncome)}</td>
        <td className="py-3 px-2.5 text-right text-slate-500 hidden lg:table-cell whitespace-nowrap">
          {b.filmCost > 0 ? `฿${fmt(b.filmCost)}` : '-'}
        </td>
        <td className="py-3 px-2.5 text-right text-slate-500 hidden lg:table-cell whitespace-nowrap">
          {b.installCost > 0 ? `฿${fmt(b.installCost)}` : '-'}
        </td>
        <td className="py-3 px-2.5 text-right text-slate-500 hidden xl:table-cell whitespace-nowrap">
          {otherTotal > 0 ? `฿${fmt(otherTotal)}` : '-'}
        </td>
        <td className="py-3 px-3 text-right font-semibold text-red-600 whitespace-nowrap">฿{fmt(b.totalExpense)}</td>
        <td
          className={`py-3 px-3 text-right font-black whitespace-nowrap ${
            b.netProfit >= 0 ? 'text-emerald-700' : 'text-red-600'
          }`}
        >
          {b.netProfit >= 0 ? '+' : '-'}฿{fmt(Math.abs(b.netProfit))}
        </td>
        <td className="py-3 px-3 text-right font-bold text-slate-700 whitespace-nowrap">
          {b.marginPct.toFixed(1)}%
        </td>
        <td className="py-3 px-2 text-center no-print">
          <button
            type="button"
            onClick={onToggleExpand}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            title="ดูรายละเอียดต้นทุน"
          >
            {isExpanded ? <CaretUp weight="bold" /> : <CaretDown weight="bold" />}
          </button>
        </td>
      </tr>

      {/* Expanded Cost & Transaction Breakdown */}
      {isExpanded && (
        <tr className="bg-slate-50/90">
          <td colSpan={11} className="p-4 border-b border-slate-200">
            <div className="space-y-3">
              {/* 5 Cost Buckets */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 text-xs">
                <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                  <div className="text-[10px] text-slate-400 font-bold">ค่าฟิล์มตัดสต็อก</div>
                  <div className="font-black text-slate-800 mt-0.5">฿{fmt(b.filmCost)}</div>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                  <div className="text-[10px] text-slate-400 font-bold">ค่าช่างติดตั้ง</div>
                  <div className="font-black text-slate-800 mt-0.5">฿{fmt(b.installCost)}</div>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                  <div className="text-[10px] text-slate-400 font-bold">ค่าวัดหน้างาน</div>
                  <div className="font-black text-slate-800 mt-0.5">฿{fmt(b.measureCost)}</div>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                  <div className="text-[10px] text-slate-400 font-bold">ค่าคุมงานติดตั้ง</div>
                  <div className="font-black text-slate-800 mt-0.5">฿{fmt(b.superviseCost)}</div>
                </div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                  <div className="text-[10px] text-slate-400 font-bold">ค่าใช้จ่ายอื่น</div>
                  <div className="font-black text-slate-800 mt-0.5">฿{fmt(b.otherCost)}</div>
                </div>
              </div>

              {/* Itemized transactions */}
              <div className="grid md:grid-cols-2 gap-3 text-xs">
                <div className="bg-white rounded-xl border border-emerald-200/80 p-3">
                  <div className="font-bold text-emerald-700 mb-2">รายการรายรับ ({b.incomeItems.length})</div>
                  {b.incomeItems.length === 0 ? (
                    <div className="text-slate-400 italic">ไม่มีรายการรายรับ</div>
                  ) : (
                    <div className="space-y-1.5">
                      {b.incomeItems.map(it => (
                        <div key={it.id} className="flex justify-between gap-2 border-b border-slate-100 pb-1 last:border-0">
                          <div>
                            <span className="font-bold text-slate-700">{it.stage_name}</span>
                            {it.detail && <span className="text-slate-500"> · {it.detail}</span>}
                            <span className="text-[10px] text-slate-400 ml-1.5">{fmtDate(it.action_date)}</span>
                          </div>
                          <span className="font-bold text-emerald-700 shrink-0">+฿{fmt(it.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white rounded-xl border border-red-200/80 p-3">
                  <div className="font-bold text-red-600 mb-2">รายการต้นทุน/รายจ่าย ({b.expenseItems.length})</div>
                  {b.expenseItems.length === 0 ? (
                    <div className="text-slate-400 italic">ไม่มีรายการต้นทุน</div>
                  ) : (
                    <div className="space-y-1.5">
                      {b.expenseItems.map(it => (
                        <div key={it.id} className="flex justify-between gap-2 border-b border-slate-100 pb-1 last:border-0">
                          <div>
                            <span className="font-bold text-slate-700">{it.stage_name}</span>
                            {it.detail && <span className="text-slate-500"> · {it.detail}</span>}
                            {it.ref_user_id && <span className="text-[10px] text-blue-600 ml-1">({it.ref_user_id})</span>}
                          </div>
                          <span className="font-bold text-red-600 shrink-0">-฿{fmt(it.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end no-print">
                <Link
                  href={`/projects/${b.project.id}`}
                  className="text-xs font-bold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1"
                >
                  เปิดหน้าโปรเจกต์เต็ม <ArrowSquareOut weight="bold" />
                </Link>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

// Helper Subcomponent: Expandable Measure & Supervise Per-Person Row
function MeasurePersonRow({
  person,
  isOpen,
  onToggle,
  fmt,
  fmtDate
}: {
  person: MeasureSupervisePerson;
  isOpen: boolean;
  onToggle: () => void;
  fmt: (n: number) => string;
  fmtDate: (d: string) => string;
}) {
  return (
    <>
      <tr onClick={onToggle} className="hover:bg-slate-50/90 transition cursor-pointer">
        <td className="py-3 px-4 font-bold text-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
              <User weight="fill" className="text-blue-600 text-sm" />
            </div>
            <span>{person.name}</span>
          </div>
        </td>
        <td className="py-3 px-3 text-right font-bold text-amber-700 whitespace-nowrap">
          ฿{fmt(person.measureAmt)}
          <span className="text-[10px] font-medium text-slate-400 ml-1">({person.measureCount} ครั้ง)</span>
        </td>
        <td className="py-3 px-3 text-right font-bold text-purple-700 whitespace-nowrap">
          ฿{fmt(person.superviseAmt)}
          <span className="text-[10px] font-medium text-slate-400 ml-1">({person.superviseCount} ครั้ง)</span>
        </td>
        <td className="py-3 px-3 text-right font-black text-blue-700 whitespace-nowrap">
          ฿{fmt(person.total)}
        </td>
        <td className="py-3 px-3 text-right font-bold text-emerald-700 hidden sm:table-cell whitespace-nowrap">
          ฿{fmt(person.clearedAmt)}
        </td>
        <td
          className={`py-3 px-3 text-right font-bold hidden sm:table-cell whitespace-nowrap ${
            person.pendingAmt > 0 ? 'text-red-600' : 'text-slate-400'
          }`}
        >
          ฿{fmt(person.pendingAmt)}
        </td>
        <td className="py-3 px-2 text-center no-print">
          <span className="inline-flex p-1 rounded-lg text-slate-400">
            {isOpen ? <CaretUp weight="bold" /> : <CaretDown weight="bold" />}
          </span>
        </td>
      </tr>
      {isOpen && (
        <tr className="bg-slate-50/80">
          <td colSpan={7} className="p-3.5 border-b border-slate-200">
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-100">
                  <tr>
                    <th className="py-2 px-3">วันที่</th>
                    <th className="py-2 px-3">โปรเจกต์</th>
                    <th className="py-2 px-3">ประเภทงาน</th>
                    <th className="py-2 px-3">สถานะบิล</th>
                    <th className="py-2 px-3 text-right">จำนวนเงิน</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {person.items.map(it => (
                    <tr key={it.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 text-slate-500 whitespace-nowrap">{fmtDate(it.actionDate)}</td>
                      <td className="py-2 px-3 font-bold text-slate-700">
                        <Link href={`/projects/${it.projectId}`} className="hover:text-blue-600 hover:underline">
                          {it.projectName}
                        </Link>
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                            it.stageName.includes('วัดหน้างาน')
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-purple-50 text-purple-700 border border-purple-200'
                          }`}
                        >
                          {it.stageName}
                        </span>
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            it.isCleared ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {it.isCleared ? 'เคลียร์แล้ว' : 'รอเคลียร์'}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right font-black text-slate-800 whitespace-nowrap">
                        ฿{fmt(it.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
