'use client';

import { useState, useEffect } from 'react';
import {
  Plus,
  Phone,
  CalendarBlank,
  CaretRight,
  FolderDashed,
  Trash,
  PencilSimple,
  DotsThreeVertical,
  MagnifyingGlass,
  Briefcase,
  ChartPie,
  TrendUp,
  FolderOpen,
  FileXls,
  FilePdf,
  Coins,
  Table,
  DownloadSimple,
  X
} from '@phosphor-icons/react';
import Script from 'next/script';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import Swal from 'sweetalert2';
import { useAuth } from '@/components/AuthProvider';

const filterOptions = ['ทั้งหมด', 'ใหม่', 'นัดวัด', 'เสนอราคา', 'รอติดตั้ง', 'รอรับเงิน', 'รอปิดงาน', 'เสร็จสิ้น', 'ยกเลิก'];

const getStatusColor = (s: string) => {
  return (
    {
      ใหม่: 'bg-gray-100 text-gray-700',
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

const getStatusDotColor = (s: string) => {
  return (
    {
      ใหม่: 'bg-gray-400',
      นัดวัด: 'bg-yellow-400',
      เสนอราคา: 'bg-blue-400',
      รอติดตั้ง: 'bg-purple-400',
      รอรับเงิน: 'bg-orange-400',
      รอปิดงาน: 'bg-orange-400',
      เสร็จสิ้น: 'bg-green-400',
      ยกเลิก: 'bg-red-500'
    }[s] || 'bg-gray-300'
  );
};

export default function ProjectsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [projects, setProjects] = useState<any[]>([]);
  const [allTransactions, setAllTransactions] = useState<any[]>([]);
  const [filter, setFilter] = useState('ทั้งหมด');
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [form, setForm] = useState({ name: '', tel: '', note: '', date: new Date().toISOString().split('T')[0] });
  const [editModal, setEditModal] = useState<any>(null);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [clearedMap, setClearedMap] = useState<Record<string, string>>({});

  // Export & Profit Report Modal for Completed Projects
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportModalTab, setExportModalTab] = useState<'all' | 'install'>('all');

  const loadData = async () => {
    setLoading(true);
    const [{ data }, { data: trData }, { data: clrLogs }] = await Promise.all([
      supabase.from('projects').select('*').order('created_at', { ascending: false }),
      supabase.from('project_transactions').select('*').order('action_date', { ascending: true }),
      supabase.from('app_logs').select('*').eq('action_type', 'BILL_CLEARING').order('created_at', { ascending: false })
    ]);
    const cMap: Record<string, string> = {};
    if (clrLogs) {
      for (const row of clrLogs) {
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
    setClearedMap(cMap);
    setProjects(data || []);
    setAllTransactions(trData || []);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  // Compute detailed cost/income breakdown per project
  const getProjectBreakdown = (proj: any) => {
    const trans = allTransactions.filter(t => t.project_id === proj.id);
    let depositIncome = 0;
    let finalIncome = 0;
    let measureCost = 0;
    let filmCost = 0;
    let superviseCost = 0;
    let installCost = 0;
    let otherCost = 0;

    const expenseItems: any[] = [];
    const incomeItems: any[] = [];

    trans.forEach(t => {
      const amt = Number(t.amount) || 0;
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
    });

    const totalIncome = Number(proj.total_income) || depositIncome + finalIncome;
    const totalExpense = Number(proj.total_expense) || measureCost + filmCost + superviseCost + installCost + otherCost;
    const netProfit = proj.net_profit !== undefined && proj.net_profit !== null ? Number(proj.net_profit) : totalIncome - totalExpense;
    const marginPct = totalIncome > 0 ? (netProfit / totalIncome) * 100 : 0;

    return {
      project: proj,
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
      expenseItems,
      incomeItems,
      allItems: trans
    };
  };

  const filtered = (filter === 'ทั้งหมด' ? projects : projects.filter(p => p.status === filter)).filter(
    p => !searchQuery || p.name?.toLowerCase().includes(searchQuery.toLowerCase()) || p.tel?.includes(searchQuery)
  );

  // Completed projects with full breakdown
  const completedProjectsList = projects.filter(p => p.status === 'เสร็จสิ้น').map(getProjectBreakdown);
  const completedSummary = completedProjectsList.reduce(
    (acc, cur) => {
      acc.income += cur.totalIncome;
      acc.expense += cur.totalExpense;
      acc.profit += cur.netProfit;
      acc.measure += cur.measureCost;
      acc.film += cur.filmCost;
      acc.supervise += cur.superviseCost;
      acc.install += cur.installCost;
      acc.other += cur.otherCost;
      return acc;
    },
    { income: 0, expense: 0, profit: 0, measure: 0, film: 0, supervise: 0, install: 0, other: 0 }
  );

  // Installation-only items for completed projects
  const completedInstallItems = completedProjectsList
    .flatMap(b =>
      b.allItems
        .filter(
          (t: any) =>
            t.is_cost &&
            Number(t.amount) > 0 &&
            t.stage_name?.includes('ค่าติดตั้ง') &&
            !t.stage_name?.includes('คุมงานติดตั้ง')
        )
        .map((t: any) => ({
          id: t.id,
          projectId: b.project.id,
          projectName: b.project.name,
          customerName: b.project.customer_name || '',
          projectIncome: b.totalIncome,
          actionDate: t.action_date || b.project.created_at,
          detail: t.detail || t.stage_name || 'ค่าติดตั้ง',
          amount: Number(t.amount) || 0,
          evidenceUrl: t.evidence_url || ''
        }))
    )
    .sort((a, b) => (b.actionDate || '').localeCompare(a.actionDate || ''));
  const completedInstallProjectCount = new Set(completedInstallItems.map(i => i.projectId)).size;

  const submitPrj = async () => {
    if (!form.name) return Swal.fire('เตือน', 'กรุณาระบุชื่อโปรเจกต์', 'warning');
    const id = 'PJ' + new Date().getTime();
    const createdAtIso = form.date ? new Date(form.date + 'T12:00:00').toISOString() : new Date().toISOString();
    const { error } = await supabase.from('projects').insert({
      id,
      name: form.name,
      tel: form.tel,
      note: form.note,
      status: 'ใหม่',
      created_at: createdAtIso
    });
    if (error) return Swal.fire('ผิดพลาด', error.message, 'error');
    await supabase.from('app_logs').insert({
      action_by: user?.name,
      action_type: 'CREATE',
      description: `สร้างโปรเจกต์ ${form.name}`,
      ref_id: id
    });
    Swal.fire('สำเร็จ', 'สร้างโปรเจกต์เรียบร้อย', 'success');
    setShowAdd(false);
    setForm({ name: '', tel: '', note: '', date: new Date().toISOString().split('T')[0] });
    loadData();
  };

  const deletePrj = async (p: any) => {
    const result = await Swal.fire({
      title: 'ลบโปรเจกต์?',
      text: `ยืนยันลบ "${p.name}" ?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'ลบ',
      cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#ef4444'
    });
    if (!result.isConfirmed) return;
    const { error } = await supabase.from('projects').delete().eq('id', p.id);
    if (error) return Swal.fire('ผิดพลาด', error.message, 'error');
    await supabase.from('app_logs').insert({
      action_by: user?.name,
      action_type: 'DELETE',
      description: `ลบโปรเจกต์ ${p.name}`,
      ref_id: p.id
    });
    Swal.fire('ลบแล้ว', '', 'success');
    setMenuOpenId(null);
    loadData();
  };

  const openEdit = (p: any) => {
    const dateStr = p.created_at ? new Date(p.created_at).toISOString().split('T')[0] : new Date().toISOString().split('T')[0];
    setEditModal({ id: p.id, name: p.name, tel: p.tel || '', note: p.note || '', status: p.status, date: dateStr });
    setMenuOpenId(null);
  };

  const submitEdit = async () => {
    if (!editModal) return;
    const createdAtIso = editModal.date ? new Date(editModal.date + 'T12:00:00').toISOString() : undefined;
    const updatePayload: any = {
      name: editModal.name,
      tel: editModal.tel,
      note: editModal.note,
      status: editModal.status,
      updated_at: new Date().toISOString()
    };
    if (createdAtIso) updatePayload.created_at = createdAtIso;
    const { error } = await supabase.from('projects').update(updatePayload).eq('id', editModal.id);
    if (error) return Swal.fire('ผิดพลาด', error.message, 'error');
    Swal.fire('บันทึกแล้ว', '', 'success');
    setEditModal(null);
    loadData();
  };

  const fmt = (num: number) => new Intl.NumberFormat('th-TH').format(num || 0);
  const formatDate = (date: string) => {
    if (!date) return '';
    return new Date(date).toLocaleDateString('th-TH', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  // ==================== EXPORT EXCEL (.XLSX) ====================
  const exportCompletedToExcel = () => {
    // @ts-ignore
    if (typeof window === 'undefined' || !window.XLSX) {
      Swal.fire('รอสักครู่', 'ระบบกำลังโหลดโมดูล Excel กรุณากดใหม่อีกครั้งครับ', 'warning');
      return;
    }
    if (completedProjectsList.length === 0) {
      Swal.fire('ไม่มีข้อมูล', 'ยังไม่มีโปรเจกต์ที่สถานะ "เสร็จสิ้น"', 'info');
      return;
    }

    // Sheet 1: Summary of Completed Projects (1 row per project)
    const summaryRows: any[][] = [
      [
        'ลำดับ',
        'วันที่สร้างโปรเจกต์',
        'ชื่อโปรเจกต์',
        'ลูกค้า',
        'รายรับรวม (บาท)',
        'ค่าวัดหน้างาน (บาท)',
        'ค่าฟิล์มตัดสต็อก (บาท)',
        'ค่าคุมงานติดตั้ง (บาท)',
        'ค่าช่างติดตั้ง (บาท)',
        'ค่าใช้จ่ายอื่น (บาท)',
        'รวมค่าใช้จ่ายทั้งหมด (บาท)',
        'กำไรสุทธิ (บาท)',
        '% กำไร',
        'สถานะเคลียร์ค่าวัด/คุมงาน'
      ]
    ];

    completedProjectsList.forEach((b, idx) => {
      summaryRows.push([
        idx + 1,
        formatDate(b.project.created_at),
        b.project.name,
        b.project.customer_name || '-',
        b.totalIncome,
        b.measureCost,
        b.filmCost,
        b.superviseCost,
        b.installCost,
        b.otherCost,
        b.totalExpense,
        b.netProfit,
        `${b.marginPct.toFixed(1)}%`,
        clearedMap[b.project.id]
          ? `เคลียร์แล้ว (${formatDate(clearedMap[b.project.id])})`
          : b.measureCost <= 0 && b.superviseCost <= 0
            ? 'เคลียร์แล้ว (ค่าวัด/คุมงาน 0 บาท)'
            : 'รอเคลียร์บิล'
      ]);
    });

    // Total row at bottom of Sheet 1
    summaryRows.push([
      '',
      '',
      'รวมทั้งหมด (' + completedProjectsList.length + ' โปรเจกต์)',
      '',
      completedSummary.income,
      completedSummary.measure,
      completedSummary.film,
      completedSummary.supervise,
      completedSummary.install,
      completedSummary.other,
      completedSummary.expense,
      completedSummary.profit,
      completedSummary.income > 0 ? `${((completedSummary.profit / completedSummary.income) * 100).toFixed(1)}%` : '0%',
      ''
    ]);

    // Sheet 2: Detailed Expense & Income Items of each completed project
    const detailRows: any[][] = [
      ['ชื่อโปรเจกต์', 'วันที่ทำรายการ', 'ประเภทรายการ', 'ขั้นตอน', 'รายละเอียดค่าใช้จ่าย/รายรับ', 'ผู้รับผิดชอบ', 'รายรับ (บาท)', 'ค่าใช้จ่าย (บาท)']
    ];

    completedProjectsList.forEach(b => {
      b.allItems.forEach((t: any) => {
        if (t.type === 'Income' || t.is_cost) {
          detailRows.push([
            b.project.name,
            formatDate(t.action_date),
            t.is_cost ? 'ค่าใช้จ่าย (ต้นทุน)' : 'รายรับ',
            t.stage_name,
            t.detail || t.stage_name,
            t.ref_user_id || '-',
            t.type === 'Income' ? Number(t.amount) || 0 : 0,
            t.is_cost ? Number(t.amount) || 0 : 0
          ]);
        }
      });
    });

    // Sheet 3: Installation Fee Only (สรุปเฉพาะค่าติดตั้ง)
    const installRows: any[][] = [
      ['ลำดับ', 'วันที่', 'ชื่อโปรเจกต์', 'ลูกค้า', 'รายละเอียดค่าติดตั้ง', 'รายรับโปรเจกต์ (บาท)', 'ค่าติดตั้ง (บาท)', '% ของรายรับ']
    ];

    completedInstallItems.forEach((item, idx) => {
      const pctOfIncome = item.projectIncome > 0 ? `${((item.amount / item.projectIncome) * 100).toFixed(1)}%` : '-';
      installRows.push([
        idx + 1,
        formatDate(item.actionDate),
        item.projectName,
        item.customerName || '-',
        item.detail,
        item.projectIncome,
        item.amount,
        pctOfIncome
      ]);
    });

    installRows.push([
      '',
      '',
      `รวมทั้งหมด (${completedInstallItems.length} รายการ / ${completedInstallProjectCount} โปรเจกต์)`,
      '',
      '',
      '',
      completedSummary.install,
      ''
    ]);

    // @ts-ignore
    const wb = window.XLSX.utils.book_new();
    // @ts-ignore
    const wsSummary = window.XLSX.utils.aoa_to_sheet(summaryRows);
    // @ts-ignore
    const wsDetail = window.XLSX.utils.aoa_to_sheet(detailRows);
    // @ts-ignore
    const wsInstall = window.XLSX.utils.aoa_to_sheet(installRows);
    // @ts-ignore
    window.XLSX.utils.book_append_sheet(wb, wsSummary, 'สรุปกำไรแต่ละโปรเจกต์');
    // @ts-ignore
    window.XLSX.utils.book_append_sheet(wb, wsDetail, 'รายละเอียดค่าใช้จ่ายรายโปรเจกต์');
    // @ts-ignore
    window.XLSX.utils.book_append_sheet(wb, wsInstall, 'สรุปเฉพาะค่าติดตั้ง');
    const fileName = `TomiFilm_CompletedProjects_Profit_${new Date().toISOString().split('T')[0]}.xlsx`;
    // @ts-ignore
    window.XLSX.writeFile(wb, fileName);
    Swal.fire({ title: 'Export Excel สำเร็จ!', text: `ดาวน์โหลดไฟล์ ${fileName} เรียบร้อยแล้ว`, icon: 'success', timer: 1800, showConfirmButton: false });
  };

  // ==================== EXPORT PDF (.PDF) ====================
  const exportCompletedToPDF = async () => {
    // @ts-ignore
    if (typeof window === 'undefined' || !window.jspdf || !window.domtoimage) {
      Swal.fire('รอสักครู่', 'ระบบกำลังโหลดโมดูลทำเอกสาร PDF กรุณากดใหม่อีกครั้งครับ', 'warning');
      return;
    }
    if (completedProjectsList.length === 0) {
      Swal.fire('ไม่มีข้อมูล', 'ยังไม่มีโปรเจกต์ที่สถานะ "เสร็จสิ้น"', 'info');
      return;
    }

    Swal.fire({ title: 'กำลังสร้างไฟล์ PDF...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    try {
      const el = document.getElementById('completed-projects-pdf-template');
      if (!el) throw new Error('ไม่พบเทมเพลต PDF');
      el.style.position = 'fixed';
      el.style.left = '0';
      el.style.top = '0';
      el.style.zIndex = '-1';
      el.style.opacity = '1';

      await new Promise(r => setTimeout(r, 350));

      // @ts-ignore
      const imgData = await window.domtoimage.toJpeg(el, {
        bgcolor: '#ffffff',
        quality: 0.98
      });

      const scrollH = el.scrollHeight || 1100;
      el.style.position = 'absolute';
      el.style.left = '-9999px';
      el.style.zIndex = '';
      el.style.opacity = '';

      // @ts-ignore
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF('l', 'mm', 'a4'); // Landscape A4 for wide table
      const pageWidth = 297;
      const pageHeight = 210;
      const margin = 10;
      const contentWidth = pageWidth - margin * 2;
      const imgHeight = (scrollH * contentWidth) / 1100;

      let heightLeft = imgHeight;
      let position = margin;

      doc.addImage(imgData, 'JPEG', margin, position, contentWidth, imgHeight);
      heightLeft -= pageHeight - margin * 2;

      while (heightLeft > 5) {
        position = heightLeft - imgHeight + margin;
        doc.addPage();
        doc.addImage(imgData, 'JPEG', margin, position, contentWidth, imgHeight);
        heightLeft -= pageHeight - margin * 2;
      }

      const fileName = `TomiFilm_CompletedProjects_Profit_${new Date().toISOString().split('T')[0]}.pdf`;
      doc.save(fileName);
      Swal.fire({ title: 'Export PDF สำเร็จ!', text: `ดาวน์โหลดไฟล์ ${fileName} เรียบร้อยแล้ว`, icon: 'success', timer: 1800, showConfirmButton: false });
    } catch (e: any) {
      const el = document.getElementById('completed-projects-pdf-template');
      if (el) {
        el.style.position = 'absolute';
        el.style.left = '-9999px';
      }
      Swal.fire('ผิดพลาด', 'ไม่สามารถสร้าง PDF ได้: ' + (e.message || ''), 'error');
    }
  };

  const activeCount = projects.filter(p => !['เสร็จสิ้น', 'ยกเลิก'].includes(p.status)).length;
  const completedCount = projects.filter(p => p.status === 'เสร็จสิ้น').length;

  return (
    <div className="space-y-4 animate-in fade-in duration-500 max-w-full overflow-x-hidden" onClick={() => menuOpenId && setMenuOpenId(null)}>
      <Script src="https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js" strategy="lazyOnload" />
      <Script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js" strategy="lazyOnload" />
      <Script src="https://cdnjs.cloudflare.com/ajax/libs/dom-to-image/2.6.0/dom-to-image.min.js" strategy="lazyOnload" />

      {/* Header Section */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-2 no-print">
        <div>
          <h2 className="text-2xl md:text-3xl font-black text-slate-800 flex items-center gap-3 tracking-tight">
            <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center border border-blue-100">
              <Briefcase weight="fill" className="text-blue-600 text-xl" />
            </div>
            โปรเจกต์
          </h2>
          <p className="text-sm text-slate-400 mt-1 font-medium ml-[52px]">
            จัดการโปรเจกต์ติดตั้งฟิล์มทั้งหมด • ดูต้นทุนและกำไรแต่ละโปรเจกต์
          </p>
        </div>
        <div className="flex flex-wrap gap-2 w-full md:w-auto">
          <button
            onClick={() => setShowExportModal(true)}
            className="flex-1 md:flex-none justify-center bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 px-4 rounded-xl font-bold shadow-md shadow-emerald-200 gap-2 flex items-center hover:-translate-y-0.5 transition cursor-pointer text-sm"
          >
            <Table weight="bold" className="text-lg" /> สรุปกำไร & Export งานที่เสร็จแล้ว ({completedCount})
          </button>
          <button
            onClick={() => setShowAdd(true)}
            className="flex-1 md:flex-none justify-center bg-blue-600 text-white py-2.5 px-5 rounded-xl font-bold shadow-lg shadow-blue-200 gap-2 flex items-center hover:-translate-y-0.5 transition hover:bg-blue-700 cursor-pointer text-sm"
          >
            <Plus weight="bold" /> สร้างโปรเจกต์
          </button>
        </div>
      </div>

      {/* Stats Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 no-print">
        <div className="bg-white rounded-xl p-3.5 shadow-sm border border-slate-100 flex items-center gap-3">
          <div className="w-9 h-9 bg-blue-50 rounded-lg flex items-center justify-center border border-blue-100 shrink-0">
            <FolderOpen weight="duotone" className="text-blue-500" />
          </div>
          <div>
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">ทั้งหมด</div>
            <div className="text-lg font-black text-slate-800 leading-none mt-0.5">{projects.length} งาน</div>
          </div>
        </div>
        <div className="bg-white rounded-xl p-3.5 shadow-sm border border-slate-100 flex items-center gap-3">
          <div className="w-9 h-9 bg-amber-50 rounded-lg flex items-center justify-center border border-amber-100 shrink-0">
            <TrendUp weight="duotone" className="text-amber-500" />
          </div>
          <div>
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">กำลังดำเนินการ</div>
            <div className="text-lg font-black text-amber-600 leading-none mt-0.5">{activeCount} งาน</div>
          </div>
        </div>
        <div className="bg-white rounded-xl p-3.5 shadow-sm border border-slate-100 flex items-center gap-3">
          <div className="w-9 h-9 bg-green-50 rounded-lg flex items-center justify-center border border-green-100 shrink-0">
            <ChartPie weight="duotone" className="text-green-500" />
          </div>
          <div>
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">เสร็จสิ้นแล้ว</div>
            <div className="text-lg font-black text-green-600 leading-none mt-0.5">{completedCount} งาน</div>
          </div>
        </div>
        <div
          onClick={() => setShowExportModal(true)}
          className="bg-gradient-to-br from-emerald-600 to-teal-700 text-white rounded-xl p-3.5 shadow-sm flex items-center justify-between gap-2 cursor-pointer hover:opacity-95 transition"
        >
          <div>
            <div className="text-[10px] font-bold text-emerald-100 uppercase tracking-wider">กำไรสุทธิรวม (งานเสร็จสิ้น)</div>
            <div className="text-lg font-black leading-none mt-0.5">฿{fmt(completedSummary.profit)}</div>
          </div>
          <DownloadSimple weight="bold" className="text-xl text-emerald-100 shrink-0" />
        </div>
      </div>

      {/* Search */}
      <div className="bg-white p-3 rounded-xl shadow-sm border border-slate-100 no-print">
        <div className="relative">
          <MagnifyingGlass className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="ค้นหาชื่อโปรเจกต์ หรือ เบอร์โทร..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium text-slate-700 text-sm"
          />
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-3 mb-2 w-full no-print">
        {filterOptions.map(f => {
          const count = f === 'ทั้งหมด' ? projects.length : projects.filter(p => p.status === f).length;
          const isActive = filter === f;
          return (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-2 rounded-full text-sm font-bold transition-all whitespace-nowrap flex items-center shadow-sm border cursor-pointer ${
                isActive
                  ? 'bg-slate-800 text-white border-slate-800 scale-105 shadow-md flex-shrink-0'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 flex-shrink-0'
              }`}
            >
              {f !== 'ทั้งหมด' && !isActive && <div className={`w-2 h-2 rounded-full mr-2 ${getStatusDotColor(f)}`}></div>}
              {f}
              <span
                className={`ml-2 text-[10px] px-1.5 py-0.5 rounded-full ${
                  isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid md:grid-cols-2 gap-4 w-full">
        {filtered.map(p => {
          const b = getProjectBreakdown(p);
          return (
            <div
              key={p.id}
              className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-100 hover:border-blue-300 hover:shadow-md transition group relative min-w-0"
            >
              <div className="flex justify-between items-start mb-3 min-w-0">
                <h3
                  onClick={() => router.push(`/projects/${p.id}`)}
                  className="font-bold text-lg text-slate-800 leading-tight flex-1 mr-2 group-hover:text-blue-600 transition truncate cursor-pointer min-w-0"
                >
                  {p.name}
                </h3>
                <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                  {clearedMap[p.id] ? (
                    <span className="px-2 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                      🏷️ เคลียร์แล้ว ({formatDate(clearedMap[p.id])})
                    </span>
                  ) : p.status === 'เสร็จสิ้น' && b.measureCost <= 0 && b.superviseCost <= 0 ? (
                    <span className="px-2 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                      🏷️ เคลียร์แล้ว
                    </span>
                  ) : p.status === 'เสร็จสิ้น' ? (
                    <span className="px-2 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                      ⏳ รอเคลียร์บิล
                    </span>
                  ) : null}
                  <span className={`px-2 py-1 rounded-full text-[11px] font-bold whitespace-nowrap ${getStatusColor(p.status)}`}>
                    {p.status}
                  </span>
                  <button
                    onClick={e => {
                      e.stopPropagation();
                      setMenuOpenId(menuOpenId === p.id ? null : p.id);
                    }}
                    className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition"
                  >
                    <DotsThreeVertical weight="bold" className="text-lg" />
                  </button>
                </div>
              </div>

              {/* Dropdown menu */}
              {menuOpenId === p.id && (
                <div
                  className="absolute right-4 top-14 bg-white rounded-xl shadow-xl border border-slate-200 z-50 overflow-hidden min-w-[140px]"
                  onClick={e => e.stopPropagation()}
                >
                  <button
                    onClick={() => openEdit(p)}
                    className="w-full flex items-center gap-2 px-4 py-3 text-sm font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-600 transition"
                  >
                    <PencilSimple weight="bold" /> แก้ไข
                  </button>
                  <button
                    onClick={() => deletePrj(p)}
                    className="w-full flex items-center gap-2 px-4 py-3 text-sm font-medium text-red-500 hover:bg-red-50 transition border-t border-slate-100"
                  >
                    <Trash weight="bold" /> ลบ
                  </button>
                </div>
              )}

              <div className="space-y-2 mb-4 cursor-pointer" onClick={() => router.push(`/projects/${p.id}`)}>
                <div className="text-sm text-gray-500 flex items-center">
                  <Phone weight="fill" className="mr-2 text-gray-400" /> {p.tel || '-'}
                </div>
                <div className="text-xs text-gray-400 flex items-center gap-2">
                  <span className="flex items-center">
                    <CalendarBlank weight="fill" className="mr-2" /> สร้าง: {formatDate(p.created_at)}
                  </span>
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      openEdit(p);
                    }}
                    className="text-slate-400 hover:text-blue-600 hover:bg-blue-50 p-1 rounded-md transition flex items-center gap-0.5 text-[10px] font-bold"
                    title="แก้ไขวันที่โปรเจกต์"
                  >
                    <PencilSimple weight="bold" /> แก้ไขวันที่
                  </button>
                </div>
                {p.note && (
                  <div className="text-xs text-slate-500 bg-slate-50 rounded-lg p-2 border border-slate-100 line-clamp-2 mt-1">
                    📝 {p.note}
                  </div>
                )}
              </div>

              {/* Financial Breakdown (Income, Expense, Profit) for every project */}
              <div
                className="pt-3 border-t border-slate-100 cursor-pointer space-y-2"
                onClick={() => router.push(`/projects/${p.id}`)}
              >
                <div className="grid grid-cols-3 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold block">รายรับ</span>
                    <span className="font-bold text-slate-700">฿{fmt(b.totalIncome)}</span>
                  </div>
                  <div className="border-l border-slate-200 pl-2">
                    <span className="text-[10px] text-slate-400 font-bold block">ค่าใช้จ่ายรวม</span>
                    <span className="font-bold text-red-600">-฿{fmt(b.totalExpense)}</span>
                  </div>
                  <div className="border-l border-slate-200 pl-2">
                    <span className="text-[10px] text-slate-400 font-bold block">กำไรสุทธิ</span>
                    <span className={`font-black text-sm ${b.netProfit >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                      ฿{fmt(b.netProfit)}
                    </span>
                  </div>
                </div>

                {b.totalExpense > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500 px-1">
                    <div className="flex flex-wrap gap-x-2 gap-y-0.5">
                      {b.measureCost > 0 && <span>วัด: ฿{fmt(b.measureCost)}</span>}
                      {b.filmCost > 0 && <span>ฟิล์ม: ฿{fmt(b.filmCost)}</span>}
                      {b.superviseCost > 0 && <span>คุม: ฿{fmt(b.superviseCost)}</span>}
                      {b.installCost > 0 && <span>ติดตั้ง: ฿{fmt(b.installCost)}</span>}
                      {b.otherCost > 0 && <span>อื่นๆ: ฿{fmt(b.otherCost)}</span>}
                    </div>
                    <CaretRight weight="bold" className="text-gray-300 group-hover:text-blue-500 group-hover:translate-x-1 transition text-base shrink-0" />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {!loading && filtered.length === 0 && (
        <div className="text-center text-gray-400 py-16 border-2 border-dashed border-slate-200 rounded-2xl bg-white flex flex-col items-center">
          <FolderDashed className="text-4xl mb-3 text-slate-300" />
          <span className="font-medium">ไม่พบโปรเจกต์{filter !== 'ทั้งหมด' ? ` ในสถานะ "${filter}"` : ''}</span>
          {searchQuery && <span className="text-sm mt-1">ลองเปลี่ยนคำค้นหา</span>}
        </div>
      )}

      {/* ==================== EXPORT & COMPLETED PROJECTS PROFIT MODAL ==================== */}
      {showExportModal && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[70] flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200"
          onClick={() => setShowExportModal(false)}
        >
          <div
            className="bg-white w-full max-w-6xl rounded-3xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-4 sm:p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Coins weight="fill" className="text-2xl" />
                </div>
                <div>
                  <h3 className="font-black text-lg sm:text-xl text-slate-800">
                    สรุปค่าใช้จ่ายและกำไรแต่ละโปรเจกต์ (เฉพาะที่ทำเสร็จแล้ว {completedProjectsList.length} โปรเจกต์)
                  </h3>
                  <p className="text-xs text-slate-500">
                    เปรียบเทียบรายรับ ค่าใช้จ่ายแยกตามหมวดหมู่ และกำไรสุทธิ พร้อม Export เป็นไฟล์ Excel หรือ PDF
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={exportCompletedToExcel}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                >
                  <FileXls weight="fill" className="text-lg" /> Export Excel (.xlsx)
                </button>
                <button
                  onClick={exportCompletedToPDF}
                  className="bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                >
                  <FilePdf weight="fill" className="text-lg" /> Export PDF (.pdf)
                </button>
                <button
                  onClick={() => setShowExportModal(false)}
                  className="w-9 h-9 rounded-full bg-slate-200/80 hover:bg-slate-300 text-slate-600 flex items-center justify-center transition cursor-pointer ml-1"
                >
                  <X weight="bold" />
                </button>
              </div>
            </div>

            {/* Summary Totals Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 sm:px-6 bg-white border-b border-slate-100">
              <div className="p-3 rounded-2xl bg-blue-50 border border-blue-100">
                <span className="text-[11px] font-bold text-blue-600 uppercase block">รวมรายรับทั้งหมด</span>
                <span className="text-xl font-black text-blue-900">฿{fmt(completedSummary.income)}</span>
              </div>
              <div className="p-3 rounded-2xl bg-red-50 border border-red-100">
                <span className="text-[11px] font-bold text-red-600 uppercase block">รวมค่าใช้จ่ายทั้งหมด</span>
                <span className="text-xl font-black text-red-700">-฿{fmt(completedSummary.expense)}</span>
              </div>
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
                <span className="text-[11px] font-bold text-emerald-700 uppercase block">รวมกำไรสุทธิ</span>
                <span className="text-xl font-black text-emerald-800">฿{fmt(completedSummary.profit)}</span>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <span className="text-[11px] font-bold text-slate-500 uppercase block">อัตรากำไรเฉลี่ย (Margin)</span>
                <span className="text-xl font-black text-slate-800">
                  {completedSummary.income > 0 ? ((completedSummary.profit / completedSummary.income) * 100).toFixed(1) : '0.0'}%
                </span>
              </div>
            </div>

            {/* Modal Tabs */}
            <div className="px-4 sm:px-6 pt-3 bg-white border-b border-slate-200 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setExportModalTab('all')}
                className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-t-xl border-b-2 transition cursor-pointer ${
                  exportModalTab === 'all'
                    ? 'border-emerald-600 text-emerald-700 bg-emerald-50/50'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                สรุปกำไรทั้งหมด ({completedProjectsList.length})
              </button>
              <button
                type="button"
                onClick={() => setExportModalTab('install')}
                className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-t-xl border-b-2 transition cursor-pointer ${
                  exportModalTab === 'install'
                    ? 'border-indigo-600 text-indigo-700 bg-indigo-50/50'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                สรุปเฉพาะค่าติดตั้ง ({completedInstallItems.length} รายการ • ฿{fmt(completedSummary.install)})
              </button>
            </div>

            {/* Table Body */}
            <div className="flex-1 overflow-auto p-4 sm:p-6">
              {exportModalTab === 'install' ? (
                completedInstallItems.length === 0 ? (
                  <div className="py-16 text-center text-slate-400">ยังไม่มีรายการค่าติดตั้งในงานที่เสร็จสิ้น</div>
                ) : (
                  <table className="w-full text-xs border-collapse border border-slate-200">
                    <thead>
                      <tr className="bg-indigo-900 text-white font-bold">
                        <th className="p-2.5 border border-indigo-800 text-center w-10">#</th>
                        <th className="p-2.5 border border-indigo-800 text-center w-28">วันที่</th>
                        <th className="p-2.5 border border-indigo-800 text-left min-w-[180px]">โปรเจกต์</th>
                        <th className="p-2.5 border border-indigo-800 text-left min-w-[180px]">รายละเอียดค่าติดตั้ง</th>
                        <th className="p-2.5 border border-indigo-800 text-right">รายรับโปรเจกต์</th>
                        <th className="p-2.5 border border-indigo-800 text-right text-amber-300">ค่าติดตั้ง</th>
                        <th className="p-2.5 border border-indigo-800 text-right w-24">% ของรายรับ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {completedInstallItems.map((item, idx) => {
                        const pctOfIncome = item.projectIncome > 0 ? (item.amount / item.projectIncome) * 100 : null;
                        return (
                          <tr key={item.id} className="hover:bg-indigo-50/40 transition">
                            <td className="p-2.5 border border-slate-200 text-center font-bold text-slate-400">{idx + 1}</td>
                            <td className="p-2.5 border border-slate-200 text-center text-slate-500 whitespace-nowrap">
                              {formatDate(item.actionDate)}
                            </td>
                            <td className="p-2.5 border border-slate-200 font-bold text-slate-800">
                              <div
                                onClick={() => {
                                  setShowExportModal(false);
                                  router.push(`/projects/${item.projectId}`);
                                }}
                                className="hover:text-indigo-600 cursor-pointer underline"
                              >
                                {item.projectName}
                              </div>
                              {item.customerName && (
                                <span className="text-[10px] text-slate-400 block font-normal">ลูกค้า: {item.customerName}</span>
                              )}
                            </td>
                            <td className="p-2.5 border border-slate-200 text-slate-700">
                              {item.detail}
                              {item.evidenceUrl && (
                                <a
                                  href={item.evidenceUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="ml-2 text-[10px] text-blue-600 hover:underline font-bold"
                                >
                                  [ดูสลิป]
                                </a>
                              )}
                            </td>
                            <td className="p-2.5 border border-slate-200 text-right text-slate-500">
                              {item.projectIncome > 0 ? `฿${fmt(item.projectIncome)}` : '-'}
                            </td>
                            <td className="p-2.5 border border-slate-200 text-right font-black text-indigo-700 bg-indigo-50/50 text-sm">
                              ฿{fmt(item.amount)}
                            </td>
                            <td className="p-2.5 border border-slate-200 text-right text-slate-500">
                              {pctOfIncome !== null ? `${pctOfIncome.toFixed(1)}%` : '-'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-900 text-white font-black text-xs">
                        <td colSpan={5} className="p-3 text-right border border-slate-700">
                          รวมค่าติดตั้งทั้งหมด ({completedInstallItems.length} รายการ / {completedInstallProjectCount} โปรเจกต์)
                        </td>
                        <td className="p-3 text-right border border-slate-700 text-amber-300 text-sm">
                          ฿{fmt(completedSummary.install)}
                        </td>
                        <td className="p-3 border border-slate-700"></td>
                      </tr>
                    </tfoot>
                  </table>
                )
              ) : completedProjectsList.length === 0 ? (
                <div className="py-16 text-center text-slate-400">ยังไม่มีโปรเจกต์ที่สถานะ &ldquo;เสร็จสิ้น&rdquo;</div>
              ) : (
                <table className="w-full text-xs border-collapse border border-slate-200">
                  <thead>
                    <tr className="bg-slate-800 text-white font-bold">
                      <th className="p-2.5 border border-slate-700 text-center w-10">#</th>
                      <th className="p-2.5 border border-slate-700 text-left min-w-[180px]">โปรเจกต์</th>
                      <th className="p-2.5 border border-slate-700 text-center w-24">วันที่</th>
                      <th className="p-2.5 border border-slate-700 text-right text-emerald-300">รายรับรวม</th>
                      <th className="p-2.5 border border-slate-700 text-right">วัดหน้างาน</th>
                      <th className="p-2.5 border border-slate-700 text-right">ค่าฟิล์ม</th>
                      <th className="p-2.5 border border-slate-700 text-right">คุมงาน</th>
                      <th className="p-2.5 border border-slate-700 text-right">ค่าติดตั้ง</th>
                      <th className="p-2.5 border border-slate-700 text-right">ใช้จ่ายอื่น</th>
                      <th className="p-2.5 border border-slate-700 text-right text-red-300">รวมค่าใช้จ่าย</th>
                      <th className="p-2.5 border border-slate-700 text-right text-amber-300">กำไรสุทธิ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {completedProjectsList.map((b, idx) => (
                      <tr key={b.project.id} className="hover:bg-slate-50 transition">
                        <td className="p-2.5 border border-slate-200 text-center font-bold text-slate-400">{idx + 1}</td>
                        <td className="p-2.5 border border-slate-200 font-bold text-slate-800">
                          <div
                            onClick={() => {
                              setShowExportModal(false);
                              router.push(`/projects/${b.project.id}`);
                            }}
                            className="hover:text-blue-600 cursor-pointer underline"
                          >
                            {b.project.name}
                          </div>
                          {b.project.customer_name && (
                            <span className="text-[10px] text-slate-400 block font-normal">ลูกค้า: {b.project.customer_name}</span>
                          )}
                        </td>
                        <td className="p-2.5 border border-slate-200 text-center text-slate-500">
                          {formatDate(b.project.created_at)}
                        </td>
                        <td className="p-2.5 border border-slate-200 text-right font-bold text-emerald-700 bg-emerald-50/30">
                          ฿{fmt(b.totalIncome)}
                        </td>
                        <td className="p-2.5 border border-slate-200 text-right text-slate-600">
                          {b.measureCost > 0 ? `฿${fmt(b.measureCost)}` : '-'}
                        </td>
                        <td className="p-2.5 border border-slate-200 text-right text-slate-600">
                          {b.filmCost > 0 ? `฿${fmt(b.filmCost)}` : '-'}
                        </td>
                        <td className="p-2.5 border border-slate-200 text-right text-slate-600">
                          {b.superviseCost > 0 ? `฿${fmt(b.superviseCost)}` : '-'}
                        </td>
                        <td className="p-2.5 border border-slate-200 text-right text-slate-600">
                          {b.installCost > 0 ? `฿${fmt(b.installCost)}` : '-'}
                        </td>
                        <td className="p-2.5 border border-slate-200 text-right text-slate-600">
                          {b.otherCost > 0 ? `฿${fmt(b.otherCost)}` : '-'}
                        </td>
                        <td className="p-2.5 border border-slate-200 text-right font-bold text-red-600 bg-red-50/30">
                          ฿{fmt(b.totalExpense)}
                        </td>
                        <td className="p-2.5 border border-slate-200 text-right font-black text-emerald-700 bg-emerald-50/60 text-sm">
                          ฿{fmt(b.netProfit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-900 text-white font-black text-xs">
                      <td colSpan={3} className="p-3 text-right border border-slate-700">
                        รวมทั้งหมด ({completedProjectsList.length} โปรเจกต์)
                      </td>
                      <td className="p-3 text-right border border-slate-700 text-emerald-300">฿{fmt(completedSummary.income)}</td>
                      <td className="p-3 text-right border border-slate-700">฿{fmt(completedSummary.measure)}</td>
                      <td className="p-3 text-right border border-slate-700">฿{fmt(completedSummary.film)}</td>
                      <td className="p-3 text-right border border-slate-700">฿{fmt(completedSummary.supervise)}</td>
                      <td className="p-3 text-right border border-slate-700">฿{fmt(completedSummary.install)}</td>
                      <td className="p-3 text-right border border-slate-700">฿{fmt(completedSummary.other)}</td>
                      <td className="p-3 text-right border border-slate-700 text-red-300">฿{fmt(completedSummary.expense)}</td>
                      <td className="p-3 text-right border border-slate-700 text-amber-300 text-sm">฿{fmt(completedSummary.profit)}</td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ADD MODAL */}
      {showAdd && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setShowAdd(false)}
        >
          <div
            className="bg-white w-full max-w-md rounded-2xl p-6 shadow-2xl animate-in zoom-in-95 duration-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center border border-blue-100">
                <Briefcase weight="fill" className="text-blue-600" />
              </div>
              <div>
                <h3 className="font-bold text-xl text-slate-800">สร้างโปรเจกต์ใหม่</h3>
                <p className="text-xs text-slate-400 font-medium">เพิ่มโปรเจกต์ติดตั้งฟิล์มใหม่</p>
              </div>
            </div>
            <label className="block text-sm font-semibold text-slate-700 mb-1 mt-3">
              ชื่อโปรเจกต์ <span className="text-red-500">*</span>
            </label>
            <input
              value={form.name}
              onChange={e => setForm({ ...form, name: e.target.value })}
              className="w-full border border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition text-base"
              placeholder="ระบุชื่อโปรเจกต์"
            />
            <label className="block text-sm font-semibold text-slate-700 mb-1 mt-4">วันที่สร้างโปรเจกต์</label>
            <input
              type="date"
              value={form.date || ''}
              onChange={e => setForm({ ...form, date: e.target.value })}
              className="w-full border border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition text-base"
            />
            <label className="block text-sm font-semibold text-slate-700 mb-1 mt-4">เบอร์โทรศัพท์</label>
            <input
              value={form.tel}
              onChange={e => setForm({ ...form, tel: e.target.value })}
              className="w-full border border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition text-base"
              placeholder="0xx-xxx-xxxx"
            />
            <label className="block text-sm font-semibold text-slate-700 mb-1 mt-4">หมายเหตุ (Note)</label>
            <textarea
              value={form.note}
              onChange={e => setForm({ ...form, note: e.target.value })}
              className="w-full border border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition min-h-[100px] text-base"
              placeholder="รายละเอียดเบื้องต้น"
            ></textarea>
            <div className="flex gap-3 mt-8 pt-4 border-t border-slate-100">
              <button
                onClick={() => setShowAdd(false)}
                className="flex-1 font-semibold py-2.5 bg-slate-100 text-slate-600 rounded-xl hover:bg-slate-200 transition"
              >
                ยกเลิก
              </button>
              <button
                onClick={submitPrj}
                className="flex-1 font-semibold py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 shadow-md shadow-blue-200 transition"
              >
                บันทึก
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {editModal && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setEditModal(null)}
        >
          <div
            className="bg-white w-full max-w-md rounded-2xl p-6 shadow-2xl animate-in zoom-in-95 duration-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center border border-amber-100">
                <PencilSimple weight="fill" className="text-amber-600" />
              </div>
              <div>
                <h3 className="font-bold text-xl text-slate-800">แก้ไขโปรเจกต์</h3>
                <p className="text-xs text-slate-400 font-medium">อัปเดตข้อมูลโปรเจกต์</p>
              </div>
            </div>
            <label className="block text-sm font-semibold text-slate-700 mb-1 mt-3">ชื่อโปรเจกต์</label>
            <input
              value={editModal.name}
              onChange={e => setEditModal({ ...editModal, name: e.target.value })}
              className="w-full border border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition text-base"
            />
            <label className="block text-sm font-semibold text-slate-700 mb-1 mt-4">วันที่สร้างโปรเจกต์</label>
            <input
              type="date"
              value={editModal.date || ''}
              onChange={e => setEditModal({ ...editModal, date: e.target.value })}
              className="w-full border border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition text-base"
            />
            <label className="block text-sm font-semibold text-slate-700 mb-1 mt-4">เบอร์โทรศัพท์</label>
            <input
              value={editModal.tel}
              onChange={e => setEditModal({ ...editModal, tel: e.target.value })}
              className="w-full border border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition text-base"
            />
            <label className="block text-sm font-semibold text-slate-700 mb-1 mt-4">สถานะ</label>
            <select
              value={editModal.status}
              onChange={e => setEditModal({ ...editModal, status: e.target.value })}
              className="w-full border border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:border-blue-500 transition text-base bg-white"
            >
              {filterOptions
                .filter(f => f !== 'ทั้งหมด')
                .map(s => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
            </select>
            <label className="block text-sm font-semibold text-slate-700 mb-1 mt-4">หมายเหตุ</label>
            <textarea
              value={editModal.note}
              onChange={e => setEditModal({ ...editModal, note: e.target.value })}
              className="w-full border border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100 transition min-h-[80px] text-base"
            ></textarea>
            <div className="flex gap-3 mt-8 pt-4 border-t border-slate-100">
              <button
                onClick={() => setEditModal(null)}
                className="flex-1 font-semibold py-2.5 bg-slate-100 text-slate-600 rounded-xl hover:bg-slate-200 transition"
              >
                ยกเลิก
              </button>
              <button
                onClick={submitEdit}
                className="flex-1 font-semibold py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 shadow-md shadow-blue-200 transition"
              >
                บันทึก
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== HIDDEN PDF TEMPLATE FOR COMPLETED PROJECTS ==================== */}
      <div
        id="completed-projects-pdf-template"
        className="bg-white text-black p-8 w-[1100px] absolute left-[-9999px] font-sans"
      >
        <div className="flex justify-between items-start border-b-4 border-black pb-4 mb-5">
          <div>
            <h1 className="text-2xl font-black text-black">
              รายงานสรุปค่าใช้จ่ายและกำไรสุทธิรายโปรเจกต์ (โปรเจกต์ที่เสร็จสิ้น)
            </h1>
            <p className="text-xs font-bold text-slate-600 mt-1">
              จำนวนทั้งหมด {completedProjectsList.length} โปรเจกต์ &nbsp;|&nbsp; พิมพ์เมื่อ:{' '}
              {new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </div>
          <div className="text-right">
            <div className="text-2xl font-black tracking-widest text-blue-950">TOMI FILM</div>
            <div className="text-xs text-slate-500 font-bold">Project Profit & Cost Report</div>
          </div>
        </div>

        <table className="w-full text-xs border-collapse border-2 border-black">
          <thead>
            <tr className="bg-slate-200 text-black font-black border-b-2 border-black">
              <th className="p-2 border border-black text-center w-10">#</th>
              <th className="p-2 border border-black text-left">ชื่อโปรเจกต์</th>
              <th className="p-2 border border-black text-center w-24">วันที่</th>
              <th className="p-2 border border-black text-right w-24">รายรับรวม</th>
              <th className="p-2 border border-black text-right w-20">วัดหน้างาน</th>
              <th className="p-2 border border-black text-right w-20">ค่าฟิล์ม</th>
              <th className="p-2 border border-black text-right w-20">คุมงาน</th>
              <th className="p-2 border border-black text-right w-20">ค่าติดตั้ง</th>
              <th className="p-2 border border-black text-right w-20">ใช้จ่ายอื่น</th>
              <th className="p-2 border border-black text-right w-24">รวมค่าใช้จ่าย</th>
              <th className="p-2 border border-black text-right w-24">กำไรสุทธิ</th>
            </tr>
          </thead>
          <tbody>
            {completedProjectsList.map((b, idx) => (
              <tr key={b.project.id} className="border-b border-slate-300">
                <td className="p-2 border border-slate-300 text-center font-bold">{idx + 1}</td>
                <td className="p-2 border border-slate-300 font-bold">{b.project.name}</td>
                <td className="p-2 border border-slate-300 text-center">{formatDate(b.project.created_at)}</td>
                <td className="p-2 border border-slate-300 text-right font-bold text-emerald-800">฿{fmt(b.totalIncome)}</td>
                <td className="p-2 border border-slate-300 text-right">{b.measureCost > 0 ? `฿${fmt(b.measureCost)}` : '-'}</td>
                <td className="p-2 border border-slate-300 text-right">{b.filmCost > 0 ? `฿${fmt(b.filmCost)}` : '-'}</td>
                <td className="p-2 border border-slate-300 text-right">{b.superviseCost > 0 ? `฿${fmt(b.superviseCost)}` : '-'}</td>
                <td className="p-2 border border-slate-300 text-right">{b.installCost > 0 ? `฿${fmt(b.installCost)}` : '-'}</td>
                <td className="p-2 border border-slate-300 text-right">{b.otherCost > 0 ? `฿${fmt(b.otherCost)}` : '-'}</td>
                <td className="p-2 border border-slate-300 text-right font-bold text-red-700">฿{fmt(b.totalExpense)}</td>
                <td className="p-2 border border-slate-300 text-right font-black text-black">฿{fmt(b.netProfit)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 border-t-2 border-black font-black text-xs">
              <td colSpan={3} className="p-2.5 text-right border border-black">
                รวมทั้งหมด ({completedProjectsList.length} โปรเจกต์)
              </td>
              <td className="p-2.5 text-right border border-black text-emerald-800">฿{fmt(completedSummary.income)}</td>
              <td className="p-2.5 text-right border border-black">฿{fmt(completedSummary.measure)}</td>
              <td className="p-2.5 text-right border border-black">฿{fmt(completedSummary.film)}</td>
              <td className="p-2.5 text-right border border-black">฿{fmt(completedSummary.supervise)}</td>
              <td className="p-2.5 text-right border border-black">฿{fmt(completedSummary.install)}</td>
              <td className="p-2.5 text-right border border-black">฿{fmt(completedSummary.other)}</td>
              <td className="p-2.5 text-right border border-black text-red-700">฿{fmt(completedSummary.expense)}</td>
              <td className="p-2.5 text-right border border-black text-black text-sm">฿{fmt(completedSummary.profit)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
