'use client';

import { useState, useEffect } from 'react';
import {
  Plus,
  Wallet,
  Image as ImageIcon,
  PencilSimple,
  Receipt,
  Printer,
  Trash,
  ChartLineUp,
  ChartLineDown,
  Scales,
  CalendarBlank,
  Briefcase,
  CheckCircle,
  Clock,
  Bank,
  User,
  LockKey,
  WarningCircle,
  CheckSquare,
  Square,
  CaretDown,
  CaretUp,
  Coins,
  Tag,
  HandCoins,
  ArrowsLeftRight,
  UsersThree,
  DownloadSimple,
  FilePdf
} from '@phosphor-icons/react';
import Script from 'next/script';
import { supabase } from '@/lib/supabase';
import Swal from 'sweetalert2';
import Link from 'next/link';
import { useAuth } from '@/components/AuthProvider';

export type ClearingSubType = 'PROJECT_LABOR' | 'BANK_RECONCILE' | 'DIVIDEND_SHARE';

export interface ClearingHistoryItem {
  id: string;
  sub_type: ClearingSubType;
  clear_date: string;
  // For PROJECT_LABOR
  project_ids?: string[];
  project_names?: string[];
  total_clearing_amount?: number;
  user_summary?: {
    name: string;
    measureAmt?: number;
    superviseAmt?: number;
    amount: number;
    itemsCount: number;
    projects: string[];
    details?: { projectName: string; stageName: string; detail: string; amount: number; actionDate?: string }[];
  }[];
  // For BANK_RECONCILE
  system_balance_before?: number;
  system_balance_after?: number;
  actual_bank_balance?: number;
  diff_amount?: number;
  is_accepted?: boolean;
  // For DIVIDEND_SHARE
  balance_before_dividend?: number;
  total_dividend?: number;
  share_toey_opor?: number;
  share_view_ham?: number;
  balance_remaining?: number;
  // Common
  note?: string;
  cleared_by: string;
  created_at: string;
}

const MIN_RESERVE_BALANCE = 50000;

export default function AccountsPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'transactions' | 'clearing'>('clearing');
  const [accounts, setAccounts] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [pendingTrans, setPendingTrans] = useState<any[]>([]);
  const [clearingHistory, setClearingHistory] = useState<ClearingHistoryItem[]>([]);
  const [historyFilter, setHistoryFilter] = useState<'ALL' | ClearingSubType>('ALL');

  const [filterYear, setFilterYear] = useState(new Date().getFullYear().toString());
  const [filterMonth, setFilterMonth] = useState((new Date().getMonth() + 1).toString());
  const [loading, setLoading] = useState(true);

  // Add Account Modal
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    date: new Date().toISOString().split('T')[0],
    type: 'Income',
    category: '',
    detail: '',
    amount: ''
  });
  const [fileRaw, setFileRaw] = useState<File | null>(null);
  const [uploadModal, setUploadModal] = useState<any>({ open: false, id: null });

  // ==================== PART 1: PROJECT LABOR CLEARING STATE ====================
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [laborClearDate, setLaborClearDate] = useState(new Date().toISOString().split('T')[0]);
  const [laborClearNote, setLaborClearNote] = useState('');
  const [showClearedProjects, setShowClearedProjects] = useState<boolean>(true);
  const [showInProgressProjects, setShowInProgressProjects] = useState<boolean>(false);

  // ==================== PART 2: OVERALL BANK RECONCILIATION STATE ====================
  const [reconcileDate, setReconcileDate] = useState(new Date().toISOString().split('T')[0]);
  const [actualBankBalance, setActualBankBalance] = useState<string>('');
  const [acceptDrift, setAcceptDrift] = useState<boolean>(false);
  const [reconcileNote, setReconcileNote] = useState<string>('');

  // ==================== PART 3: DIVIDEND SHARING STATE ====================
  const [dividendMode, setDividendMode] = useState<'skip' | 'distribute'>('distribute');
  const [dividendDate, setDividendDate] = useState(new Date().toISOString().split('T')[0]);
  const [customDividendTotal, setCustomDividendTotal] = useState<number | null>(null);
  const [dividendNote, setDividendNote] = useState<string>('');
  const [pdfRecord, setPdfRecord] = useState<ClearingHistoryItem | null>(null);

  const loadData = async () => {
    setLoading(true);
    const [accRes, projRes, trRes, logRes] = await Promise.all([
      supabase.from('accounts').select('*, projects(name)').order('transaction_date', { ascending: false }),
      supabase.from('projects').select('*').order('created_at', { ascending: false }),
      supabase.from('project_transactions').select('*').order('action_date', { ascending: true }),
      supabase.from('app_logs').select('*').eq('action_type', 'BILL_CLEARING').order('created_at', { ascending: false })
    ]);

    setAccounts(accRes.data || []);
    setProjects(projRes.data || []);

    // Filter only วัดหน้างาน & คุมงานติดตั้ง transactions with amount > 0
    const measureAndSupervise = (trRes.data || []).filter(
      (t: any) =>
        (t.stage_name?.includes('วัดหน้างาน') || t.stage_name?.includes('คุมงานติดตั้ง')) &&
        Number(t.amount) > 0
    );
    setPendingTrans(measureAndSupervise);

    // Parse clearing history from app_logs
    const parsedHistory: ClearingHistoryItem[] = [];
    if (logRes.data) {
      for (const row of logRes.data) {
        try {
          const parsed = JSON.parse(row.description || '{}');
          if (parsed && (parsed.sub_type || Array.isArray(parsed.project_ids))) {
            // Backward compatibility for records created before sub_type was added
            const subType: ClearingSubType = parsed.sub_type || 'PROJECT_LABOR';
            parsedHistory.push({
              ...parsed,
              id: parsed.id || row.ref_id || row.id,
              sub_type: subType,
              cleared_by: parsed.cleared_by || row.action_by || '-',
              created_at: parsed.created_at || row.created_at
            });
          }
        } catch {}
      }
    }
    setClearingHistory(parsedHistory);
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const uploadFile = async (file: File) => {
    const ext = file.name.split('.').pop();
    const fileName = `${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;
    const { error } = await supabase.storage.from('tomi_files').upload(fileName, file);
    if (error) return null;
    const { data } = supabase.storage.from('tomi_files').getPublicUrl(fileName);
    return data.publicUrl;
  };

  const submitAdd = async () => {
    if (!form.category || !form.amount) return Swal.fire('เตือน', 'กรุณากรอกข้อมูลให้ครบ', 'warning');
    setLoading(true);

    let url = '';
    if (fileRaw) {
      const uploadedUrl = await uploadFile(fileRaw);
      if (uploadedUrl) url = uploadedUrl;
    }

    const { error } = await supabase.from('accounts').insert({
      id: 'ACC' + new Date().getTime(),
      transaction_date: form.date,
      type: form.type,
      category: form.category,
      detail: form.detail,
      amount: Number(form.amount),
      evidence_url: url,
      created_by: user?.name
    });

    if (error) {
      setLoading(false);
      return Swal.fire('ผิดพลาด', error.message, 'error');
    }

    Swal.fire('สำเร็จ', 'บันทึกรายการบัญชีแล้ว', 'success');
    setShowAdd(false);
    setForm({ date: new Date().toISOString().split('T')[0], type: 'Income', category: '', detail: '', amount: '' });
    setFileRaw(null);
    loadData();
  };

  const savePhoto = async () => {
    if (!fileRaw) return;
    setLoading(true);
    const url = await uploadFile(fileRaw);
    if (!url) {
      setLoading(false);
      return Swal.fire('ผิดพลาด', 'อัปโหลดรูปไม่สำเร็จ', 'error');
    }

    const { error } = await supabase
      .from('accounts')
      .update({ evidence_url: url, updated_at: new Date().toISOString() })
      .eq('id', uploadModal.id);
    if (error) {
      setLoading(false);
      return Swal.fire('ผิดพลาด', error.message, 'error');
    }

    Swal.fire('สำเร็จ', 'อัปเดตรูปภาพแล้ว', 'success');
    setUploadModal({ open: false, id: null });
    setFileRaw(null);
    loadData();
  };

  const deleteAccount = async (id: string, detail: string) => {
    const result = await Swal.fire({
      title: 'ลบรายการนี้?',
      text: `คุณต้องการลบรายการ "${detail || 'รายการนี้'}" ใช่หรือไม่?\nข้อมูลการเงินจะลดลงตามรายการที่ลบ`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'ลบรายการ',
      cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#ef4444'
    });

    if (!result.isConfirmed) return;

    setLoading(true);
    const { error } = await supabase.from('accounts').delete().eq('id', id);
    if (error) {
      setLoading(false);
      return Swal.fire('ผิดพลาด', error.message, 'error');
    }

    await supabase.from('app_logs').insert({
      action_by: user?.name,
      action_type: 'DELETE',
      description: `ลบรายการบัญชี ${detail}`,
      ref_id: id
    });
    Swal.fire('สำเร็จ', 'ลบรายการแล้ว', 'success');
    loadData();
  };

  // ==================== FILTERED ACCOUNTS (MONTHLY VIEW) ====================
  const filtered = accounts.filter(a => {
    if (!a.transaction_date) return false;
    const [y, m] = a.transaction_date.split('-');
    if (filterYear && y !== filterYear) return false;
    if (filterMonth && parseInt(m).toString() !== parseInt(filterMonth).toString()) return false;
    return true;
  });

  const sumIncome = filtered.filter(a => a.type === 'Income').reduce((sum, a) => sum + Number(a.amount), 0);
  const sumExpense = filtered.filter(a => a.type === 'Expense').reduce((sum, a) => sum + Number(a.amount), 0);
  const net = sumIncome - sumExpense;

  // ==================== ALL-TIME SYSTEM BALANCE ====================
  const allTimeIncome = accounts.filter(a => a.type === 'Income').reduce((sum, a) => sum + Number(a.amount), 0);
  const allTimeExpense = accounts.filter(a => a.type === 'Expense').reduce((sum, a) => sum + Number(a.amount), 0);
  const allTimeNetBalance = allTimeIncome - allTimeExpense;

  // ==================== PART 1 COMPUTATIONS: PROJECT LABOR CLEARING ====================
  // Map of project_id -> ClearingHistoryItem for projects that have already been cleared
  const clearedProjectMap = new Map<string, ClearingHistoryItem>();
  clearingHistory.forEach(clr => {
    if (Array.isArray(clr.project_ids)) {
      clr.project_ids.forEach(pid => {
        if (!clearedProjectMap.has(pid)) {
          clearedProjectMap.set(pid, clr);
        }
      });
    }
  });

  const projectClearingGroups = projects
    .map(proj => {
      const items = pendingTrans.filter(t => t.project_id === proj.id);
      const totalAmount = items.reduce((s, i) => s + Number(i.amount), 0);
      const clearedRecord = clearedProjectMap.get(proj.id) || null;

      // Group per user inside this project
      const perUserMap: Record<string, { name: string; measureAmt: number; superviseAmt: number; total: number }> = {};
      items.forEach(it => {
        const uName = it.ref_user_id || 'ไม่ระบุชื่อ';
        if (!perUserMap[uName]) {
          perUserMap[uName] = { name: uName, measureAmt: 0, superviseAmt: 0, total: 0 };
        }
        const amt = Number(it.amount) || 0;
        if (it.stage_name?.includes('วัดหน้างาน')) perUserMap[uName].measureAmt += amt;
        else perUserMap[uName].superviseAmt += amt;
        perUserMap[uName].total += amt;
      });

      const itemsWithAccountCheck = items.map(item => {
        const alreadyInAccounts = accounts.some(
          acc =>
            acc.project_id === proj.id &&
            acc.type === 'Expense' &&
            Number(acc.amount) === Number(item.amount) &&
            (acc.id?.includes(item.id) || acc.detail === item.detail || acc.detail?.includes(item.detail))
        );
        return { ...item, alreadyInAccounts };
      });

      const amountToInsertIntoAccounts = itemsWithAccountCheck
        .filter(i => !i.alreadyInAccounts)
        .reduce((s, i) => s + Number(i.amount), 0);

      return {
        project: proj,
        items: itemsWithAccountCheck,
        perUserList: Object.values(perUserMap),
        totalAmount,
        amountToInsertIntoAccounts,
        isCleared: Boolean(clearedRecord),
        clearedRecord
      };
    })
    .filter(g => g.items.length > 0);

  // Completed & Not Cleared -> Selectable
  const readyToClearGroups = projectClearingGroups.filter(
    g => g.project.status === 'เสร็จสิ้น' && !g.isCleared
  );

  // In-Progress & Not Cleared -> Locked until project status is 'เสร็จสิ้น'
  const inProgressGroups = projectClearingGroups.filter(
    g => g.project.status !== 'เสร็จสิ้น' && g.project.status !== 'ยกเลิก' && !g.isCleared
  );

  // Already Cleared -> Tagged & Locked from re-clearing
  const alreadyClearedGroups = projectClearingGroups.filter(g => g.isCleared);

  const totalReadyToClearAmount = readyToClearGroups.reduce((s, g) => s + g.totalAmount, 0);
  const totalInProgressPendingAmount = inProgressGroups.reduce((s, g) => s + g.totalAmount, 0);

  const selectedGroups = readyToClearGroups.filter(g => selectedProjectIds.includes(g.project.id));
  const selectedClearingTotal = selectedGroups.reduce((s, g) => s + g.totalAmount, 0);

  // Breakdown by user across all selected projects
  const selectedUserBreakdown: {
    name: string;
    measureAmt: number;
    superviseAmt: number;
    amount: number;
    itemsCount: number;
    projects: string[];
    details: { projectName: string; stageName: string; detail: string; amount: number; actionDate: string }[];
  }[] = Object.values(
    selectedGroups.reduce((acc: any, group) => {
      group.items.forEach((item: any) => {
        const uName = item.ref_user_id || 'ไม่ระบุชื่อผู้รับผิดชอบ';
        if (!acc[uName]) {
          acc[uName] = {
            name: uName,
            measureAmt: 0,
            superviseAmt: 0,
            amount: 0,
            itemsCount: 0,
            projects: [],
            details: []
          };
        }
        const amt = Number(item.amount) || 0;
        if (item.stage_name?.includes('วัดหน้างาน')) acc[uName].measureAmt += amt;
        else acc[uName].superviseAmt += amt;
        acc[uName].amount += amt;
        acc[uName].itemsCount += 1;
        if (!acc[uName].projects.includes(group.project.name)) {
          acc[uName].projects.push(group.project.name);
        }
        acc[uName].details.push({
          projectName: group.project.name,
          stageName: item.stage_name,
          detail: item.detail || item.stage_name,
          amount: amt,
          actionDate: item.action_date
        });
      });
      return acc;
    }, {})
  );

  // ==================== PART 2 COMPUTATIONS: OVERALL BANK RECONCILIATION ====================
  const parsedBankBalance = actualBankBalance !== '' ? Number(actualBankBalance) : null;
  const driftAmount = parsedBankBalance !== null ? parsedBankBalance - allTimeNetBalance : 0;

  // ==================== PART 3 COMPUTATIONS: DIVIDEND SHARING (50,000++ RESERVE, 10,000 STEP) ====================
  const excessOverReserve = Math.max(0, allTimeNetBalance - MIN_RESERVE_BALANCE);
  // Round down to nearest 10,000 Baht as specified: "โดยจะแบ่งทุกๆ 1 หมื่น"
  const suggestedMaxDividend = Math.floor(excessOverReserve / 10000) * 10000;
  const activeDividendTotal = customDividendTotal !== null ? customDividendTotal : suggestedMaxDividend;
  const shareToeyOpor = activeDividendTotal / 2;
  const shareViewHam = activeDividendTotal / 2;
  const remainingAfterDividend = allTimeNetBalance - activeDividendTotal;

  // Latest history records per type
  const latestLaborClear = clearingHistory.find(h => h.sub_type === 'PROJECT_LABOR');
  const latestBankReconcile = clearingHistory.find(h => h.sub_type === 'BANK_RECONCILE' || h.actual_bank_balance !== undefined);
  const latestDividend = clearingHistory.find(h => h.sub_type === 'DIVIDEND_SHARE');

  // ==================== HANDLERS ====================
  const toggleSelectProject = (projectId: string) => {
    setSelectedProjectIds(prev =>
      prev.includes(projectId) ? prev.filter(id => id !== projectId) : [...prev, projectId]
    );
  };

  const toggleSelectAllReady = () => {
    if (selectedProjectIds.length === readyToClearGroups.length) {
      setSelectedProjectIds([]);
    } else {
      setSelectedProjectIds(readyToClearGroups.map(g => g.project.id));
    }
  };

  // Handler 1: Submit Project Labor Clearing (วัดหน้างาน & คุมงานติดตั้ง)
  const handleClearProjectLabor = async () => {
    if (selectedGroups.length === 0) {
      return Swal.fire('แจ้งเตือน', 'กรุณาเลือกโปรเจกต์ที่เสร็จสิ้นแล้วอย่างน้อย 1 โปรเจกต์', 'warning');
    }

    const userLinesHtml = selectedUserBreakdown
      .map(u => {
        const detailRows = u.details
          .map(
            d =>
              `<div class="flex justify-between text-xs text-slate-600 pl-4 py-0.5 border-l-2 border-blue-200 ml-1">
                <span>• <b>${d.projectName}</b> — <span class="text-blue-700 font-semibold">${d.detail || d.stageName}</span></span>
                <span class="font-bold text-slate-800 ml-2 shrink-0">฿${fmt(d.amount)}</span>
              </div>`
          )
          .join('');
        return `<div class="py-2 border-b border-slate-200 last:border-0">
          <div class="flex justify-between items-center mb-1">
            <span>👤 <b>${u.name}</b> <span class="text-xs text-slate-500">(วัดหน้างาน ฿${fmt(u.measureAmt)} + คุมงาน ฿${fmt(u.superviseAmt)})</span></span>
            <b class="text-blue-600 text-base">฿${fmt(u.amount)}</b>
          </div>
          <div class="space-y-0.5 mt-1">${detailRows}</div>
        </div>`;
      })
      .join('');

    const confirmRes = await Swal.fire({
      title: 'ยืนยันเคลียร์ค่าวัดหน้างาน & คุมงาน?',
      width: 600,
      html: `
        <div class="text-left text-sm space-y-2 bg-slate-50 p-4 rounded-xl border border-slate-200 mt-2 max-h-[60vh] overflow-y-auto">
          <div><b>วันที่เคลียร์:</b> ${formatDate(laborClearDate)}</div>
          <div><b>โปรเจกต์ที่เคลียร์ (${selectedGroups.length} โปรเจกต์):</b> ${selectedGroups.map(g => g.project.name).join(', ')}</div>
          <div class="pt-2"><b>สรุปยอดจ่ายรายบุคคล (แยกรายการโปรเจกต์ & ค่าแรง):</b></div>
          <div class="bg-white p-3 rounded-lg border border-slate-200">${userLinesHtml}</div>
          <div class="flex justify-between pt-2 text-base">
            <b>รวมยอดจ่ายทั้งหมด:</b>
            <b class="text-red-600">฿${fmt(selectedClearingTotal)}</b>
          </div>
        </div>
        <p class="text-xs text-slate-500 mt-3">*ระบบจะติดแท็กโปรเจกต์เหล่านี้ว่า "เคลียร์แล้ว (${formatDate(laborClearDate)})" และล็อกไม่ให้เคลียร์ซ้ำได้อีก</p>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'ยืนยันจ่ายและติดแท็กเคลียร์แล้ว',
      cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#2563eb'
    });

    if (!confirmRes.isConfirmed) return;

    setLoading(true);
    try {
      const clearingId = 'CLR_LB_' + Date.now();

      // 1. Insert Expense records into `accounts` for each pending item not yet in `accounts`
      const accountsToInsert: any[] = [];
      selectedGroups.forEach(group => {
        group.items.forEach((item: any, idx: number) => {
          if (!item.alreadyInAccounts && Number(item.amount) > 0) {
            accountsToInsert.push({
              id: `ACC_${clearingId}_${item.id || idx}`,
              transaction_date: laborClearDate,
              type: 'Expense',
              category: 'โครงการ',
              detail: `[เคลียร์วัดหน้างาน/คุมงาน] ${item.detail || item.stage_name}${item.ref_user_id ? ` - จ่าย: ${item.ref_user_id}` : ''} (${group.project.name})`,
              amount: Number(item.amount),
              evidence_url: item.evidence_url || '',
              project_id: group.project.id,
              created_by: user?.name || 'Admin'
            });
          }
        });
      });

      if (accountsToInsert.length > 0) {
        const { error: accErr } = await supabase.from('accounts').insert(accountsToInsert);
        if (accErr) throw accErr;
      }

      // 2. Save Clearing History in `app_logs`
      const record: ClearingHistoryItem = {
        id: clearingId,
        sub_type: 'PROJECT_LABOR',
        clear_date: laborClearDate,
        project_ids: selectedGroups.map(g => g.project.id),
        project_names: selectedGroups.map(g => g.project.name),
        total_clearing_amount: selectedClearingTotal,
        user_summary: selectedUserBreakdown.map(u => ({
          name: u.name,
          measureAmt: u.measureAmt,
          superviseAmt: u.superviseAmt,
          amount: u.amount,
          itemsCount: u.itemsCount,
          projects: u.projects,
          details: u.details
        })),
        note: laborClearNote.trim(),
        cleared_by: user?.name || 'Admin',
        created_at: new Date().toISOString()
      };

      const { error: logErr } = await supabase.from('app_logs').insert({
        action_by: user?.name || 'Admin',
        action_type: 'BILL_CLEARING',
        description: JSON.stringify(record),
        ref_id: clearingId
      });
      if (logErr) throw logErr;

      Swal.fire('สำเร็จ!', 'เคลียร์ค่าวัดหน้างาน/คุมงานติดตั้ง และติดแท็กโปรเจกต์เรียบร้อยแล้ว', 'success');
      setSelectedProjectIds([]);
      setLaborClearNote('');
      await loadData();
    } catch (err: any) {
      Swal.fire('ผิดพลาด', err.message || 'ไม่สามารถบันทึกการเคลียร์ได้', 'error');
    }
    setLoading(false);
  };

  // Handler 2: Submit Overall Bank Balance Reconciliation (Drift Check & Carry Forward)
  const handleReconcileBank = async () => {
    if (actualBankBalance === '' || isNaN(Number(actualBankBalance))) {
      return Swal.fire('แจ้งเตือน', 'กรุณากรอกยอดเงินในบัญชีที่มีตอนนี้ในแอปธนาคารจริง', 'warning');
    }
    if (driftAmount !== 0 && !acceptDrift) {
      return Swal.fire('แจ้งเตือน', 'ยอดในระบบไม่ตรงกับธนาคาร กรุณาติ๊กยอมรับยอดดริฟต์ (Drift) เพื่อปรับยอดตามบัญชีจริงและยกยอดไปต่อ', 'warning');
    }

    const bankVal = Number(actualBankBalance);
    const driftText =
      driftAmount === 0
        ? 'ตรงกันพอดี (ไม่มียอดดริฟต์ 0 บาท)'
        : driftAmount > 0
        ? `ดริฟต์ +฿${fmt(driftAmount)} (เงินในแอปธนาคารมากกว่าในระบบ)`
        : `ดริฟต์ -฿${fmt(Math.abs(driftAmount))} (เงินในแอปธนาคารน้อยกว่าในระบบ)`;

    const confirmRes = await Swal.fire({
      title: 'ยืนยันเคลียร์เงินภาพรวม & ยกยอดไปต่อ?',
      html: `
        <div class="text-left text-sm space-y-2 bg-slate-50 p-4 rounded-xl border border-slate-200 mt-2">
          <div><b>วันที่เคลียร์ยอด:</b> ${formatDate(reconcileDate)}</div>
          <div><b>ยอดคงเหลือในระบบก่อนปรับ:</b> ฿${fmt(allTimeNetBalance)}</div>
          <div><b>ยอดในแอปธนาคารจริง:</b> <span class="text-blue-600 font-bold">฿${fmt(bankVal)}</span></div>
          <div><b>ส่วนต่างดริฟต์ (Drift):</b> <span class="${driftAmount === 0 ? 'text-emerald-600' : driftAmount > 0 ? 'text-blue-600' : 'text-amber-600'} font-bold">${driftText}</span></div>
          <hr class="my-2 border-slate-200"/>
          <div class="text-emerald-700 font-bold">✅ ยอดที่จะยกไปต่อในระบบ: ฿${fmt(bankVal)}</div>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'ยืนยันบันทึกและยกยอดตามบัญชีจริง',
      cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#4f46e5'
    });

    if (!confirmRes.isConfirmed) return;

    setLoading(true);
    try {
      const clearingId = 'CLR_BK_' + Date.now();

      // If there is a drift, insert an adjustment transaction into `accounts` so system balance matches actual bank balance!
      if (driftAmount !== 0) {
        const adjType = driftAmount > 0 ? 'Income' : 'Expense';
        const adjAmount = Math.abs(driftAmount);
        const signStr = driftAmount > 0 ? `+${fmt(driftAmount)}` : `-${fmt(adjAmount)}`;
        const { error: accErr } = await supabase.from('accounts').insert({
          id: `ACC_${clearingId}`,
          transaction_date: reconcileDate,
          type: adjType,
          category: 'ปรับยอดเคลียร์บัญชี (Drift)',
          detail: `[เคลียร์เงินภาพรวม] ปรับยอดดริฟต์ (${signStr} บาท) ให้ตรงแอปธนาคารจริง (฿${fmt(bankVal)})${reconcileNote ? ` - ${reconcileNote}` : ''}`,
          amount: adjAmount,
          evidence_url: '',
          created_by: user?.name || 'Admin'
        });
        if (accErr) throw accErr;
      }

      const record: ClearingHistoryItem = {
        id: clearingId,
        sub_type: 'BANK_RECONCILE',
        clear_date: reconcileDate,
        system_balance_before: allTimeNetBalance,
        system_balance_after: bankVal,
        actual_bank_balance: bankVal,
        diff_amount: driftAmount,
        is_accepted: true,
        note: reconcileNote.trim(),
        cleared_by: user?.name || 'Admin',
        created_at: new Date().toISOString()
      };

      const { error: logErr } = await supabase.from('app_logs').insert({
        action_by: user?.name || 'Admin',
        action_type: 'BILL_CLEARING',
        description: JSON.stringify(record),
        ref_id: clearingId
      });
      if (logErr) throw logErr;

      Swal.fire('สำเร็จ!', `บันทึกยอดดริฟต์และปรับยอดคงเหลือในระบบเป็น ฿${fmt(bankVal)} ตามแอปธนาคารจริงเรียบร้อยแล้ว`, 'success');
      setActualBankBalance('');
      setAcceptDrift(false);
      setReconcileNote('');
      setCustomDividendTotal(null);
      await loadData();
    } catch (err: any) {
      Swal.fire('ผิดพลาด', err.message || 'ไม่สามารถบันทึกเคลียร์เงินภาพรวมได้', 'error');
    }
    setLoading(false);
  };

  // Handler 3: Submit Dividend Sharing (แบ่งเงินปันผล เก็บสำรอง 50,000++)
  const handleDistributeDividend = async () => {
    if (dividendMode === 'skip') {
      return Swal.fire('รับทราบ', 'เลือกยังไม่แบ่งเงินปันผลในรอบนี้ ยอดเงินจะคงเหลือสะสมในบัญชีต่อไปครับ', 'info');
    }
    if (activeDividendTotal <= 0) {
      return Swal.fire('แจ้งเตือน', 'กรุณาระบุยอดเงินปันผลที่ต้องการแบ่ง (มากกว่า 0 บาท)', 'warning');
    }
    if (activeDividendTotal > allTimeNetBalance) {
      return Swal.fire('แจ้งเตือน', 'ยอดปันผลมากกว่ายอดเงินคงเหลือในบัญชี', 'error');
    }

    const confirmRes = await Swal.fire({
      title: 'ยืนยันการแบ่งเงินปันผล?',
      html: `
        <div class="text-left text-sm space-y-2 bg-slate-50 p-4 rounded-xl border border-slate-200 mt-2">
          <div><b>วันที่แบ่งปันผล:</b> ${formatDate(dividendDate)}</div>
          <div><b>ยอดเงินในบัญชีก่อนแบ่ง:</b> ฿${fmt(allTimeNetBalance)}</div>
          <hr class="my-2 border-slate-200"/>
          <div class="flex justify-between text-blue-700">
            <span>👥 <b>ก้อนที่ 1: เต้ย + โอปอ (50%)</b></span>
            <b>฿${fmt(shareToeyOpor)}</b>
          </div>
          <div class="flex justify-between text-purple-700">
            <span>👥 <b>ก้อนที่ 2: พี่วิว + พี่แฮม (50%)</b></span>
            <b>฿${fmt(shareViewHam)}</b>
          </div>
          <div class="flex justify-between pt-1 border-t border-slate-200 font-bold text-red-600">
            <span>รวมตัดยอดปันผลทั้งหมด:</span>
            <span>-฿${fmt(activeDividendTotal)}</span>
          </div>
          <hr class="my-2 border-slate-200"/>
          <div class="flex justify-between text-base font-black text-emerald-700 bg-emerald-50 p-2.5 rounded-lg border border-emerald-200">
            <span>💰 เหลือเก็บในบัญชีจริง:</span>
            <span>฿${fmt(remainingAfterDividend)}</span>
          </div>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'ยืนยันแบ่งปันผลและตัดยอดบัญชี',
      cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#059669'
    });

    if (!confirmRes.isConfirmed) return;

    setLoading(true);
    try {
      const clearingId = 'CLR_DV_' + Date.now();

      // Insert 2 Expense entries into `accounts` so the system balance reduces to `remainingAfterDividend`
      const dividendAccounts = [
        {
          id: `ACC_${clearingId}_1`,
          transaction_date: dividendDate,
          type: 'Expense',
          category: 'แบ่งปันผล',
          detail: `[แบ่งเงินปันผล 50%] ก้อนที่ 1: เต้ย + โอปอ (จากยอดรวมปันผล ฿${fmt(activeDividendTotal)} เหลือติดบัญชี ฿${fmt(remainingAfterDividend)})${dividendNote ? ` - ${dividendNote}` : ''}`,
          amount: shareToeyOpor,
          evidence_url: '',
          created_by: user?.name || 'Admin'
        },
        {
          id: `ACC_${clearingId}_2`,
          transaction_date: dividendDate,
          type: 'Expense',
          category: 'แบ่งปันผล',
          detail: `[แบ่งเงินปันผล 50%] ก้อนที่ 2: พี่วิว + พี่แฮม (จากยอดรวมปันผล ฿${fmt(activeDividendTotal)} เหลือติดบัญชี ฿${fmt(remainingAfterDividend)})${dividendNote ? ` - ${dividendNote}` : ''}`,
          amount: shareViewHam,
          evidence_url: '',
          created_by: user?.name || 'Admin'
        }
      ];

      const { error: accErr } = await supabase.from('accounts').insert(dividendAccounts);
      if (accErr) throw accErr;

      const record: ClearingHistoryItem = {
        id: clearingId,
        sub_type: 'DIVIDEND_SHARE',
        clear_date: dividendDate,
        balance_before_dividend: allTimeNetBalance,
        total_dividend: activeDividendTotal,
        share_toey_opor: shareToeyOpor,
        share_view_ham: shareViewHam,
        balance_remaining: remainingAfterDividend,
        note: dividendNote.trim(),
        cleared_by: user?.name || 'Admin',
        created_at: new Date().toISOString()
      };

      const { error: logErr } = await supabase.from('app_logs').insert({
        action_by: user?.name || 'Admin',
        action_type: 'BILL_CLEARING',
        description: JSON.stringify(record),
        ref_id: clearingId
      });
      if (logErr) throw logErr;

      Swal.fire(
        'แบ่งปันผลสำเร็จ!',
        `ตัดยอดปันผลรวม ฿${fmt(activeDividendTotal)} (ก้อนละ ฿${fmt(shareToeyOpor)}) เหลือเงินติดบัญชีจริง ฿${fmt(remainingAfterDividend)} เรียบร้อยแล้ว`,
        'success'
      );
      setCustomDividendTotal(null);
      setDividendNote('');
      await loadData();
    } catch (err: any) {
      Swal.fire('ผิดพลาด', err.message || 'ไม่สามารถบันทึกการแบ่งปันผลได้', 'error');
    }
    setLoading(false);
  };

  const fmt = (num: number) => new Intl.NumberFormat('th-TH').format(num || 0);
  const formatDate = (dateString: string) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  // Enrich a PROJECT_LABOR record with reconstructed details if needed
  const enrichClearingRecord = (item: ClearingHistoryItem): ClearingHistoryItem => {
    if (item.sub_type !== 'PROJECT_LABOR' || !item.user_summary) return item;
    return {
      ...item,
      user_summary: item.user_summary.map(u => {
        const detailsList =
          u.details && u.details.length > 0
            ? u.details
            : pendingTrans
                .filter(
                  t =>
                    item.project_ids?.includes(t.project_id) &&
                    (t.ref_user_id || 'ไม่ระบุชื่อผู้รับผิดชอบ') === u.name
                )
                .map(t => {
                  const pObj = projects.find(p => p.id === t.project_id);
                  return {
                    projectName: pObj?.name || t.project_id,
                    stageName: t.stage_name,
                    detail: t.detail || t.stage_name,
                    amount: Number(t.amount) || 0,
                    actionDate: t.action_date
                  };
                });
        const measureAmt =
          u.measureAmt !== undefined
            ? u.measureAmt
            : detailsList
                .filter(d => d.stageName?.includes('วัดหน้างาน') || d.detail?.includes('วัดหน้างาน'))
                .reduce((s, d) => s + Number(d.amount), 0);
        const superviseAmt =
          u.superviseAmt !== undefined
            ? u.superviseAmt
            : detailsList
                .filter(d => !d.stageName?.includes('วัดหน้างาน') && !d.detail?.includes('วัดหน้างาน'))
                .reduce((s, d) => s + Number(d.amount), 0);
        return { ...u, measureAmt, superviseAmt, details: detailsList };
      })
    };
  };

  const downloadClearingPDF = async (rawRecord: ClearingHistoryItem) => {
    // @ts-ignore
    if (typeof window === 'undefined' || !window.jspdf || !window.domtoimage) {
      Swal.fire('รอสักครู่', 'ระบบกำลังโหลดโมดูลทำเอกสาร PDF กรุณารอสักครู่แล้วกดใหม่ครับ', 'warning');
      return;
    }
    const enriched = enrichClearingRecord(rawRecord);
    setPdfRecord(enriched);

    Swal.fire({ title: 'กำลังสร้างไฟล์ PDF...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });

    await new Promise(r => setTimeout(r, 400));

    try {
      const el = document.getElementById('clearing-pdf-template');
      if (!el) throw new Error('ไม่พบเทมเพลตเอกสาร');
      el.style.position = 'fixed';
      el.style.left = '0';
      el.style.top = '0';
      el.style.zIndex = '-1';
      el.style.opacity = '1';

      await new Promise(r => setTimeout(r, 300));

      // @ts-ignore
      const imgData = await window.domtoimage.toJpeg(el, {
        bgcolor: '#ffffff',
        quality: 0.98
      });

      const scrollH = el.scrollHeight || 1120;
      el.style.position = 'absolute';
      el.style.left = '-9999px';
      el.style.zIndex = '';
      el.style.opacity = '';

      // @ts-ignore
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF('p', 'mm', 'a4');
      const pageWidth = 210;
      const pageHeight = 297;
      const margin = 10;
      const contentWidth = pageWidth - margin * 2;
      const imgHeight = (scrollH * contentWidth) / 850;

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

      const fileName = `TomiFilm_Clearing_${enriched.clear_date || 'Report'}.pdf`;
      doc.save(fileName);
      Swal.fire({ title: 'ดาวน์โหลดสำเร็จ!', text: `บันทึกไฟล์ ${fileName} เรียบร้อยแล้ว`, icon: 'success', timer: 1800, showConfirmButton: false });
    } catch (e: any) {
      const el = document.getElementById('clearing-pdf-template');
      if (el) {
        el.style.position = 'absolute';
        el.style.left = '-9999px';
      }
      Swal.fire('ผิดพลาด', 'ไม่สามารถสร้าง PDF ได้: ' + (e.message || ''), 'error');
    }
  };

  const downloadDraftLaborPDF = () => {
    if (selectedGroups.length === 0) {
      Swal.fire('แจ้งเตือน', 'กรุณาเลือกโปรเจกต์อย่างน้อย 1 โปรเจกต์ก่อนดาวน์โหลด PDF', 'warning');
      return;
    }
    const draftRecord: ClearingHistoryItem = {
      id: 'DRAFT_' + Date.now(),
      sub_type: 'PROJECT_LABOR',
      clear_date: laborClearDate,
      project_ids: selectedGroups.map(g => g.project.id),
      project_names: selectedGroups.map(g => g.project.name),
      total_clearing_amount: selectedClearingTotal,
      user_summary: selectedUserBreakdown.map(u => ({
        name: u.name,
        measureAmt: u.measureAmt,
        superviseAmt: u.superviseAmt,
        amount: u.amount,
        itemsCount: u.itemsCount,
        projects: u.projects,
        details: u.details
      })),
      note: laborClearNote.trim(),
      cleared_by: user?.name || 'Admin',
      created_at: new Date().toISOString()
    };
    downloadClearingPDF(draftRecord);
  };

  const getShortDate = (dateString: string) => {
    if (!dateString) return { day: '', month: '' };
    const d = new Date(dateString);
    return {
      day: d.getDate(),
      month: d.toLocaleDateString('th-TH', { month: 'short' })
    };
  };

  const monthNames = ['', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

  const incomeCategories = ['ขายส่งฟิล์ม', 'งานติดตั้ง', 'ปรับยอดเคลียร์บัญชี (Drift)', 'อื่นๆ (รายรับ)'];
  const expenseCategories = ['โครงการ', 'ซื้อฟิล์มเพิ่มสต๊อก', 'ซื้อสินค้า (Stock)', 'อุปกรณ์ติดตั้ง', 'ยานพาหนะ', 'แบ่งปันผล', 'ปรับยอดเคลียร์บัญชี (Drift)', 'อื่นๆ (รายจ่าย)'];

  const filteredHistory =
    historyFilter === 'ALL'
      ? clearingHistory
      : clearingHistory.filter(h => h.sub_type === historyFilter);

  return (
    <div className="space-y-6 animate-in fade-in duration-500 max-w-5xl mx-auto">
      <Script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js" strategy="lazyOnload" />
      <Script src="https://cdnjs.cloudflare.com/ajax/libs/dom-to-image/2.6.0/dom-to-image.min.js" strategy="lazyOnload" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 no-print">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-purple-50 rounded-xl flex items-center justify-center border border-purple-100 shrink-0">
            <Wallet weight="fill" className="text-purple-500 text-2xl" />
          </div>
          <div>
            <h2 className="text-2xl md:text-3xl font-black text-slate-800 tracking-tight">บัญชี & ระบบเคลียร์บิล/ปันผล</h2>
            <p className="text-sm text-slate-400 mt-0.5 font-medium">
              จัดการเคลียร์วัดหน้างาน/คุมงาน • ปรับยอดตรงแอปธนาคารจริง • แบ่งเงินปันผล
            </p>
          </div>
        </div>
        <div className="flex gap-2 w-full sm:w-auto">
          <Link
            href={`/report?year=${filterYear}&month=${filterMonth}`}
            target="_blank"
            className="flex-1 sm:flex-none justify-center bg-slate-100 text-slate-600 border border-slate-200 py-2.5 px-4 rounded-xl font-bold shadow-sm flex items-center gap-2 hover:-translate-y-0.5 transition hover:bg-slate-200"
          >
            <Printer weight="bold" className="text-lg" /> รายงาน
          </Link>
          <button
            onClick={() => setShowAdd(true)}
            className="flex-1 sm:flex-none justify-center bg-blue-600 text-white py-2.5 px-5 rounded-xl font-bold shadow-lg shadow-blue-200 flex items-center gap-2 hover:-translate-y-0.5 transition hover:bg-blue-700 cursor-pointer"
          >
            <Plus weight="bold" className="text-lg" /> เพิ่มรายการบัญชี
          </button>
        </div>
      </div>

      {/* Top Overview Cards & Tab Switcher */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-sm border border-slate-200 no-print space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Summary 1: Labor Pending */}
          <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
                <Tag weight="fill" className="text-amber-600" /> 1. รอเคลียร์วัดหน้างาน/คุมงาน
              </span>
              <span className="text-[11px] font-black bg-amber-200/70 text-amber-900 px-2 py-0.5 rounded-full">
                {readyToClearGroups.length} โปรเจกต์เสร็จสิ้น
              </span>
            </div>
            <div className="text-2xl font-black text-amber-700 my-1">฿{fmt(totalReadyToClearAmount)}</div>
            <div className="text-[11px] text-amber-700/80 font-medium">
              {latestLaborClear
                ? `เคลียร์ล่าสุด: ${formatDate(latestLaborClear.clear_date)}`
                : 'ยังไม่มีประวัติเคลียร์ค่าแรง'}
            </div>
          </div>

          {/* Summary 2: System vs Bank Balance */}
          <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                <Bank weight="fill" className="text-indigo-600" /> 2. ยอดเงินคงเหลือในระบบปัจจุบัน
              </span>
              {latestBankReconcile && (
                <span className="text-[10px] font-bold bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full">
                  ดริฟต์ล่าสุด: {(latestBankReconcile.diff_amount || 0) > 0 ? '+' : ''}
                  {fmt(latestBankReconcile.diff_amount || 0)}฿
                </span>
              )}
            </div>
            <div className="text-2xl font-black text-indigo-700 my-1">฿{fmt(allTimeNetBalance)}</div>
            <div className="text-[11px] text-indigo-700/80 font-medium">
              {latestBankReconcile
                ? `เช็คธนาคารล่าสุด: ${formatDate(latestBankReconcile.clear_date)} (฿${fmt(latestBankReconcile.actual_bank_balance || 0)})`
                : 'ยังไม่ได้ปรับยอดตรงแอปธนาคาร'}
            </div>
          </div>

          {/* Summary 3: Dividend Available */}
          <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                <HandCoins weight="fill" className="text-emerald-600" /> 3. ยอดพร้อมปันผล (เก็บ 50,000++)
              </span>
              <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                แบ่งทุกๆ 1 หมื่น
              </span>
            </div>
            <div className="text-2xl font-black text-emerald-700 my-1">
              ฿{fmt(suggestedMaxDividend)}{' '}
              <span className="text-xs font-bold text-emerald-600">(ก้อนละ ฿{fmt(suggestedMaxDividend / 2)})</span>
            </div>
            <div className="text-[11px] text-emerald-700/80 font-medium">
              {latestDividend
                ? `ปันผลล่าสุด: ${formatDate(latestDividend.clear_date)} (รวม ฿${fmt(latestDividend.total_dividend || 0)})`
                : `เหลือเก็บติดบัญชี: ฿${fmt(allTimeNetBalance - suggestedMaxDividend)}`}
            </div>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-slate-100 p-1.5 rounded-2xl">
          <button
            onClick={() => setActiveTab('clearing')}
            className={`py-2.5 px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'clearing'
                ? 'bg-white text-slate-800 shadow-sm'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <Coins weight={activeTab === 'clearing' ? 'fill' : 'bold'} className="text-base sm:text-lg text-amber-500 shrink-0" />
            <span className="truncate">เคลียร์บิล & แบ่งปันผล (3 ขั้นตอน)</span>
            {readyToClearGroups.length > 0 && (
              <span className="bg-amber-500 text-white text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full font-black shrink-0">
                {readyToClearGroups.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('transactions')}
            className={`py-2.5 px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'transactions'
                ? 'bg-white text-slate-800 shadow-sm'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <Receipt weight={activeTab === 'transactions' ? 'fill' : 'bold'} className="text-base sm:text-lg text-blue-600 shrink-0" />
            <span className="truncate">รายการเดินบัญชี (รายรับ-รายจ่าย)</span>
          </button>
        </div>

        {/* Mobile Quick Jump Pills for 3-Step Clearing */}
        {activeTab === 'clearing' && (
          <div className="flex md:hidden items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
            <a
              href="#step-1-labor"
              className="shrink-0 bg-blue-50 text-blue-700 border border-blue-200 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 active:scale-95 transition"
            >
              1️⃣ เคลียร์วัด/คุมงาน
            </a>
            <a
              href="#step-2-bank"
              className="shrink-0 bg-indigo-50 text-indigo-700 border border-indigo-200 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 active:scale-95 transition"
            >
              2️⃣ เทียบยอดธนาคาร (Drift)
            </a>
            <a
              href="#step-3-dividend"
              className="shrink-0 bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 active:scale-95 transition"
            >
              3️⃣ แบ่งปันผล 50:50
            </a>
            <a
              href="#step-4-history"
              className="shrink-0 bg-purple-50 text-purple-700 border border-purple-200 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 active:scale-95 transition"
            >
              🕒 ประวัติ & PDF
            </a>
          </div>
        )}
      </div>

      {activeTab === 'clearing' ? (
        /* ==================== CLEARING & DIVIDEND WORKFLOW ==================== */
        <div className="space-y-5 sm:space-y-6 no-print">
          {/* ==================== SECTION 1: เคลียร์วัดหน้างาน & คุมงานติดตั้ง ==================== */}
          <div id="step-1-labor" className="bg-white rounded-3xl p-4 sm:p-6 shadow-sm border border-slate-200 scroll-mt-20">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 mb-5">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white font-black flex items-center justify-center shrink-0 text-lg shadow-sm">
                  1
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-800 flex items-center gap-2 flex-wrap">
                    เคลียร์ค่า &ldquo;วัดหน้างาน&rdquo; และ &ldquo;คุมงานติดตั้ง&rdquo;
                    <span className="text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                      เฉพาะโปรเจกต์ที่เสร็จสิ้นแล้ว & ยังไม่เคลียร์
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    เลือกโปรเจกต์ที่เสร็จสิ้นเพื่อรวมยอดวัดหน้างานและคุมงานจ่ายให้แต่ละคน พร้อมติดแท็กวันที่เคลียร์ (ห้ามเคลียร์ซ้ำ)
                  </p>
                </div>
              </div>

              {readyToClearGroups.length > 0 && (
                <button
                  onClick={toggleSelectAllReady}
                  className="text-xs font-bold px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 text-blue-600 hover:bg-blue-100 transition flex items-center gap-1.5 self-start sm:self-auto cursor-pointer shrink-0"
                >
                  {selectedProjectIds.length === readyToClearGroups.length ? (
                    <>
                      <CheckSquare weight="fill" className="text-base" /> ยกเลิกเลือกทั้งหมด
                    </>
                  ) : (
                    <>
                      <Square weight="bold" className="text-base" /> เลือกทั้งหมด ({readyToClearGroups.length} โปรเจกต์)
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="grid lg:grid-cols-12 gap-6">
              {/* Left 7 Cols: Selectable Completed Projects */}
              <div className="lg:col-span-7 space-y-3">
                {readyToClearGroups.length === 0 ? (
                  <div className="py-12 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                    <CheckCircle weight="duotone" className="text-5xl text-emerald-400 mx-auto mb-2" />
                    <p className="font-bold text-slate-600">ไม่มีโปรเจกต์ที่เสร็จสิ้นค้างเคลียร์ในขณะนี้</p>
                    <p className="text-xs text-slate-400 mt-1">
                      โปรเจกต์ที่เสร็จสิ้นแล้วถูกเคลียร์และติดแท็กครบทั้งหมดแล้ว
                    </p>
                  </div>
                ) : (
                  readyToClearGroups.map(group => {
                    const isSelected = selectedProjectIds.includes(group.project.id);
                    return (
                      <div
                        key={group.project.id}
                        onClick={() => toggleSelectProject(group.project.id)}
                        className={`p-4 rounded-2xl border-2 transition cursor-pointer ${
                          isSelected
                            ? 'border-blue-500 bg-blue-50/40 shadow-sm'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-3">
                          <div className="flex items-start gap-3">
                            <div className={`text-2xl mt-0.5 ${isSelected ? 'text-blue-600' : 'text-slate-300'}`}>
                              {isSelected ? <CheckSquare weight="fill" /> : <Square weight="bold" />}
                            </div>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-black text-slate-800 text-base">{group.project.name}</span>
                                <span className="text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">
                                  เสร็จสิ้น
                                </span>
                                <span className="text-[10px] font-bold bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full flex items-center gap-1">
                                  <Tag weight="fill" /> ยังไม่ได้เคลียร์
                                </span>
                              </div>
                              {group.project.customer_name && (
                                <p className="text-xs text-slate-400 mt-0.5">ลูกค้า: {group.project.customer_name}</p>
                              )}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="text-[10px] font-bold text-slate-400 block uppercase">รวมโปรเจกต์นี้</span>
                            <span className="text-lg font-black text-red-600">฿{fmt(group.totalAmount)}</span>
                          </div>
                        </div>

                        {/* Individual Items inside this Project */}
                        <div className="grid sm:grid-cols-2 gap-2 pl-0 sm:pl-9">
                          {group.items.map((item: any) => (
                            <div
                              key={item.id}
                              className="bg-white border border-slate-200/80 rounded-xl p-2.5 flex items-center justify-between text-xs"
                            >
                              <div>
                                <span className="font-bold text-slate-700 block">{item.detail || item.stage_name}</span>
                                <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                                  <span className="inline-flex items-center gap-1 text-blue-600 font-bold">
                                    <User weight="fill" /> {item.ref_user_id || 'ไม่ระบุ'}
                                  </span>
                                  <span>• {formatDate(item.action_date)}</span>
                                </div>
                              </div>
                              <span className="font-black text-slate-800 text-sm">฿{fmt(item.amount)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Right 5 Cols: Per-Person Payout Summary & Save Button */}
              <div className="lg:col-span-5 bg-slate-50 rounded-2xl p-4 sm:p-5 border border-slate-200 flex flex-col justify-between">
                <div>
                  <h4 className="font-black text-slate-800 text-sm flex items-center gap-2 pb-3 border-b border-slate-200 mb-3">
                    < User weight="fill" className="text-blue-600 text-lg" />
                    สรุปยอดจ่ายให้แต่ละคน (จากโปรเจกต์ที่เลือก)
                  </h4>

                  {selectedGroups.length === 0 ? (
                    <div className="py-8 text-center text-slate-400 text-xs bg-white rounded-xl border border-dashed border-slate-200">
                      ติ๊กเลือกโปรเจกต์ฝั่งซ้ายเพื่อคำนวณยอดจ่ายรายบุคคล
                    </div>
                  ) : (
                    <div className="space-y-2.5 mb-4">
                      {selectedUserBreakdown.map(u => (
                        <div key={u.name} className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-black text-slate-800 text-sm flex items-center gap-1.5">
                              <User weight="fill" className="text-blue-500" /> {u.name}
                            </span>
                            <span className="font-black text-blue-700 text-base">฿{fmt(u.amount)}</span>
                          </div>
                          <div className="flex flex-wrap gap-2 text-[11px] text-slate-500 mt-1">
                            {u.measureAmt > 0 && (
                              <span className="bg-slate-100 px-2 py-0.5 rounded font-medium">
                                วัดหน้างานรวม: ฿{fmt(u.measureAmt)}
                              </span>
                            )}
                            {u.superviseAmt > 0 && (
                              <span className="bg-slate-100 px-2 py-0.5 rounded font-medium">
                                คุมงานติดตั้งรวม: ฿{fmt(u.superviseAmt)}
                              </span>
                            )}
                          </div>
                          <div className="mt-2 pt-2 border-t border-slate-100 space-y-1">
                            {u.details.map((d, dIdx) => (
                              <div key={dIdx} className="flex items-center justify-between text-[11px] text-slate-600 pl-2 border-l-2 border-blue-200">
                                <span className="truncate pr-2">
                                  <b>{d.projectName}</b> — <span className="text-blue-600 font-semibold">{d.detail || d.stageName}</span>
                                </span>
                                <span className="font-bold text-slate-800 shrink-0">฿{fmt(d.amount)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-3 pt-3 border-t border-slate-200">
                  <div className="flex justify-between items-center bg-amber-50 border border-amber-200 px-3.5 py-2.5 rounded-xl">
                    <span className="text-xs font-bold text-amber-900">
                      รวมเคลียร์ ({selectedGroups.length} โปรเจกต์):
                    </span>
                    <span className="text-xl font-black text-red-600">฿{fmt(selectedClearingTotal)}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">บันทึกว่าเคลียร์วันที่</label>
                      <input
                        type="date"
                        value={laborClearDate}
                        onChange={e => setLaborClearDate(e.target.value)}
                        className="w-full border border-slate-200 bg-white rounded-xl px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">หมายเหตุ (ถ้ามี)</label>
                      <input
                        type="text"
                        value={laborClearNote}
                        onChange={e => setLaborClearNote(e.target.value)}
                        placeholder="เช่น โอนจ่ายครบแล้ว..."
                        className="w-full border border-slate-200 bg-white rounded-xl px-3 py-2 text-xs outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      disabled={loading || selectedGroups.length === 0}
                      onClick={downloadDraftLaborPDF}
                      className="py-3 px-4 bg-white border-2 border-blue-200 hover:bg-blue-50 disabled:bg-slate-100 disabled:border-slate-200 text-blue-700 disabled:text-slate-400 font-black rounded-xl transition text-xs sm:text-sm cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-1.5 shrink-0"
                    >
                      <FilePdf weight="fill" className="text-lg text-red-500" /> ดาวน์โหลด PDF
                    </button>
                    <button
                      disabled={loading || selectedGroups.length === 0}
                      onClick={handleClearProjectLabor}
                      className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-black rounded-xl shadow-md shadow-blue-200 transition text-sm cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      <Tag weight="fill" /> บันทึกเคลียร์โปรเจกต์ที่เลือก & ติดแท็ก
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Tagged Cleared Projects & In-Progress Projects */}
            <div className="grid md:grid-cols-2 gap-4 mt-5 pt-4 border-t border-slate-100">
              {/* Already Cleared Projects (Tagged with Cleared Date) */}
              <div className="bg-slate-50 rounded-2xl border border-slate-200 overflow-hidden">
                <button
                  onClick={() => setShowClearedProjects(!showClearedProjects)}
                  className="w-full p-3.5 flex items-center justify-between text-left hover:bg-slate-100/70 transition cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <LockKey weight="fill" className="text-emerald-600 text-lg" />
                    <span className="font-bold text-slate-700 text-xs sm:text-sm">
                      โปรเจกต์ที่เคลียร์ไปแล้ว ({alreadyClearedGroups.length}) — ติดแท็กห้ามเคลียร์ซ้ำ
                    </span>
                  </div>
                  {showClearedProjects ? <CaretUp weight="bold" /> : <CaretDown weight="bold" />}
                </button>
                {showClearedProjects && (
                  <div className="p-3.5 pt-0 space-y-2 max-h-60 overflow-y-auto">
                    {alreadyClearedGroups.length === 0 ? (
                      <p className="text-xs text-slate-400 italic py-2 text-center">ยังไม่มีโปรเจกต์ที่เคลียร์แล้ว</p>
                    ) : (
                      alreadyClearedGroups.map(g => (
                        <div
                          key={g.project.id}
                          className="p-3 rounded-xl bg-white border border-emerald-200 text-xs space-y-1.5"
                        >
                          <div className="flex justify-between items-start gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Link
                                href={`/projects/${g.project.id}`}
                                className="font-bold text-slate-800 hover:text-blue-600 underline"
                              >
                                {g.project.name}
                              </Link>
                              <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold inline-flex items-center gap-1">
                                <Tag weight="fill" /> เคลียร์แล้วเมื่อ {formatDate(g.clearedRecord?.clear_date || '')}
                              </span>
                            </div>
                            <span className="font-black text-emerald-700 shrink-0">฿{fmt(g.totalAmount)}</span>
                          </div>
                          <div className="space-y-0.5 pl-2 border-l-2 border-emerald-200 text-[11px] text-slate-600">
                            {g.items.map((it: any) => (
                              <div key={it.id} className="flex justify-between">
                                <span>
                                  • <b>{it.detail || it.stage_name}</b> ({it.ref_user_id || 'ไม่ระบุ'})
                                </span>
                                <span className="font-bold text-slate-700">฿{fmt(it.amount)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* In-Progress Projects (Waiting to finish) */}
              <div className="bg-slate-50 rounded-2xl border border-slate-200 overflow-hidden">
                <button
                  onClick={() => setShowInProgressProjects(!showInProgressProjects)}
                  className="w-full p-3.5 flex items-center justify-between text-left hover:bg-slate-100/70 transition cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <WarningCircle weight="fill" className="text-amber-500 text-lg" />
                    <span className="font-bold text-slate-700 text-xs sm:text-sm">
                      โปรเจกต์ที่ยังไม่เสร็จสิ้น ({inProgressGroups.length}) — รอจบงาน ฿{fmt(totalInProgressPendingAmount)}
                    </span>
                  </div>
                  {showInProgressProjects ? <CaretUp weight="bold" /> : <CaretDown weight="bold" />}
                </button>
                {showInProgressProjects && (
                  <div className="p-3.5 pt-0 space-y-2 max-h-60 overflow-y-auto">
                    {inProgressGroups.length === 0 ? (
                      <p className="text-xs text-slate-400 italic py-2 text-center">ไม่มีโปรเจกต์ที่กำลังดำเนินการค้างอยู่</p>
                    ) : (
                      inProgressGroups.map(g => (
                        <div
                          key={g.project.id}
                          className="p-3 rounded-xl bg-white border border-slate-200 text-xs flex justify-between items-center"
                        >
                          <div>
                            <Link
                              href={`/projects/${g.project.id}`}
                              className="font-bold text-slate-700 hover:text-blue-600 underline"
                            >
                              {g.project.name}
                            </Link>
                            <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-bold">
                              สถานะ: {g.project.status}
                            </span>
                            <div className="text-[11px] text-slate-400 mt-1">
                              {g.perUserList.map(u => `${u.name}: ฿${fmt(u.total)}`).join(' • ')}
                            </div>
                          </div>
                          <span className="font-black text-slate-600 shrink-0 ml-2">฿{fmt(g.totalAmount)}</span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ==================== SECTION 2 & SECTION 3 SIDE BY SIDE ==================== */}
          <div className="grid lg:grid-cols-2 gap-5 sm:gap-6">
            {/* ==================== SECTION 2: เคลียร์เงินภาพรวม (เช็คแอปธนาคาร & ปรับยอด Drift) ==================== */}
            <div id="step-2-bank" className="bg-white rounded-3xl p-4 sm:p-6 shadow-sm border border-slate-200 flex flex-col justify-between scroll-mt-20">
              <div>
                <div className="flex items-start gap-3 pb-4 border-b border-slate-100 mb-5">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white font-black flex items-center justify-center shrink-0 text-lg shadow-sm">
                    2
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-slate-800">
                      เคลียร์เงินภาพรวม (เทียบยอดแอปธนาคารจริง)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      ใส่ยอดในแอปธนาคารจริง คำนวณยอดดริฟต์ (Drift) และบันทึกปรับยอดตามบัญชีจริงเพื่อยกยอดไปต่อ
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="bg-gradient-to-br from-indigo-50/90 to-blue-50/60 border border-indigo-200/80 p-3.5 sm:p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="text-xs text-indigo-900 font-bold uppercase block">
                        ยอดคงเหลือที่คำนวณจากในระบบตอนนี้
                      </span>
                      <span className="text-[11px] text-slate-500 block">
                        (รายรับสะสม ฿{fmt(allTimeIncome)} - รายจ่ายสะสม ฿{fmt(allTimeExpense)})
                      </span>
                    </div>
                    <span className="text-2xl font-black text-indigo-700">฿{fmt(allTimeNetBalance)}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">วันที่เคลียร์ยอดธนาคาร</label>
                      <input
                        type="date"
                        value={reconcileDate}
                        onChange={e => setReconcileDate(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-700 outline-none focus:border-indigo-500 bg-slate-50"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">หมายเหตุ (ถ้ามี)</label>
                      <input
                        type="text"
                        value={reconcileNote}
                        onChange={e => setReconcileNote(e.target.value)}
                        placeholder="สาเหตุที่ดริฟต์ / รายละเอียด..."
                        className="w-full border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-indigo-900 uppercase tracking-wider mb-1">
                      ยอดในบัญชีที่มีตอนนี้ในแอปธนาคารจริง (บาท) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      value={actualBankBalance}
                      onChange={e => setActualBankBalance(e.target.value)}
                      placeholder="กรอกตัวเลขเงินในแอปธนาคารจริง..."
                      className="w-full border-2 border-indigo-200 rounded-2xl px-4 py-3 font-black text-xl sm:text-2xl text-indigo-950 outline-none focus:border-indigo-600 bg-indigo-50/30"
                    />
                  </div>

                  {parsedBankBalance !== null && (
                    <div
                      className={`p-3.5 sm:p-4 rounded-2xl border-2 space-y-2 ${
                        driftAmount === 0
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : driftAmount > 0
                          ? 'bg-blue-50 border-blue-200 text-blue-900'
                          : 'bg-amber-50 border-amber-300 text-amber-900'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1.5">
                        <div>
                          <span className="text-xs font-bold uppercase block opacity-80">
                            ผลต่าง / ยอดดริฟต์ (Drift = ธนาคารจริง - ระบบ)
                          </span>
                          <span className="text-xs font-semibold">
                            {driftAmount === 0
                              ? '✅ ยอดตรงกันเป๊ะ ไม่มียอดดริฟต์'
                              : driftAmount > 0
                              ? '📈 เงินในธนาคารจริง มากกว่า ในระบบ'
                              : '📉 เงินในธนาคารจริง น้อยกว่า ในระบบ'}
                          </span>
                        </div>
                        <div className="text-xl sm:text-2xl font-black">
                          {driftAmount > 0 ? '+' : ''}
                          {fmt(driftAmount)} ฿
                        </div>
                      </div>
                      <div className="pt-2 border-t border-black/10 flex justify-between items-center text-xs font-bold">
                        <span>ยอดที่จะบันทึกยกไปต่อตามบัญชีจริง:</span>
                        <span className="text-sm font-black underline">฿{fmt(parsedBankBalance)}</span>
                      </div>
                    </div>
                  )}

                  {parsedBankBalance !== null && driftAmount !== 0 && (
                    <label className="flex items-start gap-3 p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 cursor-pointer hover:bg-amber-100/60 transition">
                      <input
                        type="checkbox"
                        checked={acceptDrift}
                        onChange={e => setAcceptDrift(e.target.checked)}
                        className="w-5 h-5 mt-0.5 rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="text-xs sm:text-sm font-bold text-slate-800 leading-snug">
                        ยอมรับยอดที่ดริฟต์ ({driftAmount > 0 ? '+' : ''}
                        {fmt(driftAmount)} บาท) และให้ปรับยอดในระบบตามตัวเลขบัญชีจริง (฿{fmt(parsedBankBalance)}) เพื่อยกยอดไปต่อเลย
                      </span>
                    </label>
                  )}
                </div>
              </div>

              <button
                disabled={loading || actualBankBalance === ''}
                onClick={handleReconcileBank}
                className="mt-5 w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-black rounded-xl shadow-md shadow-indigo-200 transition text-sm cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                <ArrowsLeftRight weight="bold" className="text-lg" />
                บันทึกเคลียร์เงินภาพรวม & ยกยอดตามบัญชีจริง
              </button>
            </div>

            {/* ==================== SECTION 3: แบ่งเงินปันผล (เก็บสำรอง 50,000++ แบ่ง 2 ก้อน 50:50) ==================== */}
            <div id="step-3-dividend" className="bg-white rounded-3xl p-4 sm:p-6 shadow-sm border border-slate-200 flex flex-col justify-between scroll-mt-20">
              <div>
                <div className="flex items-start gap-3 pb-4 border-b border-slate-100 mb-5">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white font-black flex items-center justify-center shrink-0 text-lg shadow-sm">
                    3
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-slate-800">
                      แบ่งเงินปันผล (เก็บในบัญชี 50,000++ บาท)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      แบ่งทุกๆ 1 หมื่น เป็น 2 ก้อน: เต้ย+โอปอ (50%) และ พี่วิว+พี่แฮม (50%) หรือเลือกยังไม่แบ่งได้
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  {/* Mode Selector: Distribute vs Skip */}
                  <div className="flex gap-2 bg-slate-100 p-1 rounded-xl">
                    <button
                      onClick={() => setDividendMode('distribute')}
                      className={`flex-1 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                        dividendMode === 'distribute'
                          ? 'bg-white text-emerald-700 shadow-xs'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      💰 แบ่งเงินปันผลรอบนี้
                    </button>
                    <button
                      onClick={() => setDividendMode('skip')}
                      className={`flex-1 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                        dividendMode === 'skip'
                          ? 'bg-white text-slate-800 shadow-xs'
                          : 'text-slate-500 hover:text-slate-700'
                      }`}
                    >
                      ⏸️ เลือกยังไม่แบ่งปันผล
                    </button>
                  </div>

                  {dividendMode === 'skip' ? (
                    <div className="py-12 px-4 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-2">
                      <Clock weight="duotone" className="text-4xl text-slate-400 mx-auto" />
                      <p className="font-bold text-slate-700 text-sm">เลือกที่จะยังไม่แบ่งเงินปันผลในรอบนี้</p>
                      <p className="text-xs text-slate-500">
                        ยอดเงินคงเหลือในบัญชีปัจจุบัน <b>฿{fmt(allTimeNetBalance)}</b> จะถูกเก็บสะสมไว้ในบัญชีต่อไป
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Reserve Calculation Summary */}
                      <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 text-xs space-y-1.5">
                        <div className="flex justify-between">
                          <span className="text-slate-500 font-medium">ยอดเงินในบัญชีปัจจุบัน:</span>
                          <span className="font-black text-slate-800">฿{fmt(allTimeNetBalance)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500 font-medium">ขั้นต่ำที่ต้องเก็บไว้ในบัญชี:</span>
                          <span className="font-bold text-emerald-700">฿{fmt(MIN_RESERVE_BALANCE)}++ บาท</span>
                        </div>
                        <div className="flex flex-wrap justify-between gap-1 pt-1 border-t border-slate-200">
                          <span className="text-slate-700 font-bold">ยอดปันผลแนะนำ (ปัดทุกๆ 1 หมื่น):</span>
                          <button
                            onClick={() => setCustomDividendTotal(suggestedMaxDividend)}
                            className="font-black text-blue-600 hover:underline cursor-pointer"
                          >
                            ฿{fmt(suggestedMaxDividend)} (คลิกใช้ยอดนี้)
                          </button>
                        </div>
                      </div>

                      {/* Dividend Total Input & +/- 10,000 Stepper */}
                      <div>
                        <div className="flex flex-wrap justify-between items-center gap-1.5 mb-1.5">
                          <label className="text-xs font-bold text-slate-600 uppercase">
                            ระบุยอดรวมที่นำมาแบ่งปันผล (บาท)
                          </label>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => setCustomDividendTotal(Math.max(0, activeDividendTotal - 10000))}
                              className="text-xs font-bold bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 px-3 py-1.5 rounded-lg transition cursor-pointer"
                            >
                              -10,000
                            </button>
                            <button
                              type="button"
                              onClick={() => setCustomDividendTotal(activeDividendTotal + 10000)}
                              className="text-xs font-bold bg-emerald-50 hover:bg-emerald-100 active:scale-95 text-emerald-700 border border-emerald-200 px-3 py-1.5 rounded-lg transition cursor-pointer"
                            >
                              +10,000
                            </button>
                          </div>
                        </div>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="10000"
                          value={activeDividendTotal}
                          onChange={e => setCustomDividendTotal(Math.max(0, Number(e.target.value) || 0))}
                          className="w-full border-2 border-emerald-200 rounded-2xl px-4 py-2.5 font-black text-xl sm:text-2xl text-emerald-900 outline-none focus:border-emerald-600 bg-emerald-50/30"
                        />
                      </div>

                      {/* 2 Equal Shares Breakdown (50% / 50%) */}
                      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                        <div className="p-3 sm:p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200">
                          <div className="flex items-center gap-1 text-[11px] sm:text-xs font-bold text-blue-800 mb-1">
                            <UsersThree weight="fill" className="text-sm sm:text-base shrink-0" />
                            <span className="truncate">เต้ย + โอปอ (50%)</span>
                          </div>
                          <div className="text-lg sm:text-xl font-black text-blue-900">฿{fmt(shareToeyOpor)}</div>
                        </div>
                        <div className="p-3 sm:p-3.5 rounded-2xl bg-purple-50/70 border border-purple-200">
                          <div className="flex items-center gap-1 text-[11px] sm:text-xs font-bold text-purple-800 mb-1">
                            <UsersThree weight="fill" className="text-sm sm:text-base shrink-0" />
                            <span className="truncate">พี่วิว + พี่แฮม (50%)</span>
                          </div>
                          <div className="text-lg sm:text-xl font-black text-purple-900">฿{fmt(shareViewHam)}</div>
                        </div>
                      </div>

                      {/* Remaining Balance After Dividend */}
                      <div
                        className={`p-3.5 rounded-2xl border-2 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1.5 ${
                          remainingAfterDividend >= MIN_RESERVE_BALANCE
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-red-50 border-red-200 text-red-900'
                        }`}
                      >
                        <div>
                          <span className="text-xs font-bold block">ยอดคงเหลือไว้ในบัญชีจริง (หลังตัดปันผล)</span>
                          <span className="text-[11px] opacity-80">
                            {remainingAfterDividend >= MIN_RESERVE_BALANCE
                              ? '✅ เก็บสำรองในบัญชี 50,000++ บาท ตามเกณฑ์'
                              : '⚠️ ยอดคงเหลือต่ำกว่า 50,000 บาท'}
                          </span>
                        </div>
                        <span className="text-xl font-black">฿{fmt(remainingAfterDividend)}</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">วันที่แบ่งปันผล</label>
                          <input
                            type="date"
                            value={dividendDate}
                            onChange={e => setDividendDate(e.target.value)}
                            className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-500 mb-1">หมายเหตุ</label>
                          <input
                            type="text"
                            value={dividendNote}
                            onChange={e => setDividendNote(e.target.value)}
                            placeholder="เช่น ปันผลรอบเดือน..."
                            className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs outline-none"
                          />
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <button
                disabled={loading || (dividendMode === 'distribute' && activeDividendTotal <= 0)}
                onClick={handleDistributeDividend}
                className="mt-5 w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-black rounded-xl shadow-md shadow-emerald-200 transition text-xs sm:text-sm cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-2 px-3"
              >
                <HandCoins weight="fill" className="text-lg shrink-0" />
                <span className="truncate">
                  {dividendMode === 'skip'
                    ? 'ยืนยันยังไม่แบ่งปันผลในรอบนี้'
                    : `บันทึกแบ่งปันผล (ก้อนละ ฿${fmt(shareToeyOpor)})`}
                </span>
              </button>
            </div>
          </div>

          {/* ==================== SECTION 4: ประวัติการเคลียร์ทุกยอดบิล ==================== */}
          <div id="step-4-history" className="bg-white rounded-3xl p-4 sm:p-6 shadow-sm border border-slate-200 scroll-mt-20">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 mb-4">
              <h3 className="text-base sm:text-lg font-black text-slate-800 flex items-center gap-2">
                <Clock weight="fill" className="text-purple-600 text-xl shrink-0" />
                ประวัติการเคลียร์ทุกยอดบิล ({filteredHistory.length} รายการ)
              </h3>
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
                {[
                  { id: 'ALL', label: 'ทั้งหมด' },
                  { id: 'PROJECT_LABOR', label: '1. เคลียร์วัด/คุมงาน' },
                  { id: 'BANK_RECONCILE', label: '2. เทียบธนาคาร (Drift)' },
                  { id: 'DIVIDEND_SHARE', label: '3. แบ่งเงินปันผล' }
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setHistoryFilter(tab.id as any)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      historyFilter === tab.id
                        ? 'bg-slate-800 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredHistory.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-sm italic bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                ยังไม่มีประวัติในหมวดนี้
              </div>
            ) : (
              <div className="space-y-3">
                {filteredHistory.map(item => {
                  if (item.sub_type === 'PROJECT_LABOR') {
                    return (
                      <div key={item.id} className="p-4 rounded-2xl bg-blue-50/30 border border-blue-200/80 space-y-2.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-blue-100">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-black bg-blue-600 text-white px-2.5 py-1 rounded-lg">
                              1. เคลียร์วัดหน้างาน & คุมงาน
                            </span>
                            <span className="font-black text-slate-800 text-sm bg-white px-3 py-1 rounded-lg border border-slate-200">
                              📅 เคลียร์วันที่: {formatDate(item.clear_date)}
                            </span>
                            <span className="text-xs text-slate-500">โดย: {item.cleared_by}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-black text-red-600 bg-white px-3 py-1 rounded-lg border border-red-100">
                              รวมจ่าย: ฿{fmt(item.total_clearing_amount || 0)}
                            </span>
                            <button
                              type="button"
                              onClick={() => downloadClearingPDF(item)}
                              className="text-xs font-black bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 px-3 py-1 rounded-lg flex items-center gap-1 transition cursor-pointer shadow-2xs"
                            >
                              <FilePdf weight="fill" className="text-red-500 text-base" /> ดาวน์โหลด PDF
                            </button>
                          </div>
                        </div>
                        <div className="text-xs text-slate-700 flex flex-wrap items-center gap-1.5">
                          <strong className="mr-1">โปรเจกต์ที่เคลียร์ ({item.project_ids?.length || 0}):</strong>
                          {(item.project_names || item.project_ids || []).map((pName, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1 bg-white border border-blue-200 text-blue-800 px-2 py-0.5 rounded-full text-[11px] font-bold"
                            >
                              <Tag weight="fill" className="text-blue-500" /> {pName}
                            </span>
                          ))}
                        </div>
                        {item.user_summary && item.user_summary.length > 0 && (
                          <div className="grid sm:grid-cols-2 gap-2.5 pt-1">
                            {item.user_summary.map(u => {
                              // Fallback reconstruction of details for older logs if not directly stored
                              const detailsList =
                                u.details && u.details.length > 0
                                  ? u.details
                                  : pendingTrans
                                      .filter(
                                        t =>
                                          item.project_ids?.includes(t.project_id) &&
                                          (t.ref_user_id || 'ไม่ระบุชื่อผู้รับผิดชอบ') === u.name
                                      )
                                      .map(t => {
                                        const pObj = projects.find(p => p.id === t.project_id);
                                        return {
                                          projectName: pObj?.name || t.project_id,
                                          stageName: t.stage_name,
                                          detail: t.detail || t.stage_name,
                                          amount: Number(t.amount) || 0,
                                          actionDate: t.action_date
                                        };
                                      });

                              return (
                                <div
                                  key={u.name}
                                  className="text-xs bg-white border border-slate-200 p-3 rounded-xl text-slate-700 space-y-1.5"
                                >
                                  <div className="flex justify-between items-center font-black border-b border-slate-100 pb-1.5">
                                    <span>👤 {u.name}</span>
                                    <span className="text-blue-600 text-sm">฿{fmt(u.amount)}</span>
                                  </div>
                                  {detailsList.length > 0 && (
                                    <div className="space-y-1 text-[11px] text-slate-600">
                                      {detailsList.map((d, idx) => (
                                        <div key={idx} className="flex justify-between pl-2 border-l-2 border-blue-200">
                                          <span className="truncate pr-2">
                                            <b>{d.projectName}</b> — <span className="text-blue-700 font-semibold">{d.detail || d.stageName}</span>
                                          </span>
                                          <span className="font-bold text-slate-800 shrink-0">฿{fmt(d.amount)}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                        {item.note && <div className="text-xs text-slate-500 italic">📝 {item.note}</div>}
                      </div>
                    );
                  }

                  if (item.sub_type === 'BANK_RECONCILE') {
                    const diff = item.diff_amount || 0;
                    return (
                      <div key={item.id} className="p-4 rounded-2xl bg-indigo-50/30 border border-indigo-200/80 space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-indigo-100">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-black bg-indigo-600 text-white px-2.5 py-1 rounded-lg">
                              2. เคลียร์เงินภาพรวม (เช็คแอปธนาคาร)
                            </span>
                            <span className="font-black text-slate-800 text-sm bg-white px-3 py-1 rounded-lg border border-slate-200">
                              📅 วันที่: {formatDate(item.clear_date)}
                            </span>
                            <span className="text-xs text-slate-500">โดย: {item.cleared_by}</span>
                          </div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`text-xs font-black px-3 py-1 rounded-lg border ${
                                diff === 0
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                  : diff > 0
                                  ? 'bg-blue-50 border-blue-200 text-blue-700'
                                  : 'bg-amber-50 border-amber-200 text-amber-700'
                              }`}
                            >
                              ดริฟต์ (Drift): {diff > 0 ? '+' : ''}
                              {fmt(diff)} บาท (ยอมรับและปรับยอดแล้ว)
                            </span>
                            <button
                              type="button"
                              onClick={() => downloadClearingPDF(item)}
                              className="text-xs font-black bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 px-3 py-1 rounded-lg flex items-center gap-1 transition cursor-pointer shadow-2xs"
                            >
                              <FilePdf weight="fill" className="text-red-500 text-base" /> ดาวน์โหลด PDF
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                          <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                            <span className="text-slate-400 block">ยอดในระบบเดิม:</span>
                            <strong className="text-slate-700 text-sm">฿{fmt(item.system_balance_before || 0)}</strong>
                          </div>
                          <div className="bg-white p-2.5 rounded-xl border border-indigo-200">
                            <span className="text-indigo-500 font-bold block">ยอดในแอปธนาคารจริง (ยกไปต่อ):</span>
                            <strong className="text-indigo-700 text-sm">฿{fmt(item.actual_bank_balance || 0)}</strong>
                          </div>
                          <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                            <span className="text-slate-400 block">ส่วนต่างที่ดริฟต์:</span>
                            <strong className="text-slate-800 text-sm">
                              {diff > 0 ? '+' : ''}
                              {fmt(diff)} บาท
                            </strong>
                          </div>
                        </div>
                        {item.note && <div className="text-xs text-slate-500 italic">📝 {item.note}</div>}
                      </div>
                    );
                  }

                  // DIVIDEND_SHARE
                  return (
                    <div key={item.id} className="p-4 rounded-2xl bg-emerald-50/40 border border-emerald-200 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-emerald-100">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-black bg-emerald-600 text-white px-2.5 py-1 rounded-lg">
                            3. แบ่งเงินปันผล (50% : 50%)
                          </span>
                          <span className="font-black text-slate-800 text-sm bg-white px-3 py-1 rounded-lg border border-slate-200">
                            📅 วันที่: {formatDate(item.clear_date)}
                          </span>
                          <span className="text-xs text-slate-500">โดย: {item.cleared_by}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-emerald-800 bg-white px-3 py-1 rounded-lg border border-emerald-200">
                            ปันผลรวม: ฿{fmt(item.total_dividend || 0)}
                          </span>
                          <button
                            type="button"
                            onClick={() => downloadClearingPDF(item)}
                            className="text-xs font-black bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1 rounded-lg flex items-center gap-1 transition cursor-pointer shadow-2xs"
                          >
                            <FilePdf weight="fill" className="text-red-500 text-base" /> ดาวน์โหลด PDF
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                          <span className="text-slate-400 block">ยอดก่อนแบ่ง:</span>
                          <strong className="text-slate-700 text-sm">฿{fmt(item.balance_before_dividend || 0)}</strong>
                        </div>
                        <div className="bg-white p-2.5 rounded-xl border border-blue-200">
                          <span className="text-blue-600 font-bold block">เต้ย + โอปอ (50%):</span>
                          <strong className="text-blue-800 text-sm">฿{fmt(item.share_toey_opor || 0)}</strong>
                        </div>
                        <div className="bg-white p-2.5 rounded-xl border border-purple-200">
                          <span className="text-purple-600 font-bold block">พี่วิว + พี่แฮม (50%):</span>
                          <strong className="text-purple-800 text-sm">฿{fmt(item.share_view_ham || 0)}</strong>
                        </div>
                        <div className="bg-white p-2.5 rounded-xl border border-emerald-200">
                          <span className="text-emerald-600 font-bold block">เหลือไว้ในบัญชีจริง:</span>
                          <strong className="text-emerald-800 text-sm">฿{fmt(item.balance_remaining || 0)}</strong>
                        </div>
                      </div>
                      {item.note && <div className="text-xs text-slate-500 italic">📝 {item.note}</div>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ==================== TAB 1: TRANSACTIONS LIST ==================== */
        <>
          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl p-5 shadow-[0_8px_30px_rgba(0,0,0,0.04)] border border-slate-100 relative overflow-hidden group">
              <div className="absolute -right-4 -top-4 opacity-5 transform group-hover:scale-110 transition duration-500">
                <ChartLineUp weight="fill" className="text-green-500 text-9xl" />
              </div>
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 rounded-lg bg-green-50 text-green-500 flex items-center justify-center border border-green-100 group-hover:bg-green-100 transition">
                  <ChartLineUp weight="bold" />
                </div>
                <span className="font-bold text-slate-500 uppercase tracking-widest text-xs">รายรับทั้งหมด</span>
              </div>
              <div className="font-black text-3xl text-slate-800 break-all">
                <span className="text-green-500 text-xl font-bold mr-1">+</span>
                {fmt(sumIncome)}
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 shadow-[0_8px_30px_rgba(0,0,0,0.04)] border border-slate-100 relative overflow-hidden group">
              <div className="absolute -right-4 -top-4 opacity-5 transform group-hover:scale-110 transition duration-500">
                <ChartLineDown weight="fill" className="text-red-500 text-9xl" />
              </div>
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 rounded-lg bg-red-50 text-red-500 flex items-center justify-center border border-red-100 group-hover:bg-red-100 transition">
                  <ChartLineDown weight="bold" />
                </div>
                <span className="font-bold text-slate-500 uppercase tracking-widest text-xs">รายจ่ายทั้งหมด</span>
              </div>
              <div className="font-black text-3xl text-slate-800 break-all">
                <span className="text-red-500 text-xl font-bold mr-1">-</span>
                {fmt(sumExpense)}
              </div>
            </div>

            <div
              className={`rounded-2xl p-6 shadow-[0_8px_30px_rgba(0,0,0,0.1)] relative overflow-hidden group transition ${
                net >= 0
                  ? 'bg-gradient-to-br from-indigo-600 to-blue-700 text-white'
                  : 'bg-gradient-to-br from-red-600 to-rose-700 text-white'
              }`}
            >
              <div className="absolute -right-4 -top-4 opacity-10 transform group-hover:scale-110 transition duration-500">
                <Scales weight="fill" className="text-white text-9xl" />
              </div>
              <div className="absolute -left-10 -bottom-10 w-32 h-32 bg-white/10 rounded-full blur-2xl"></div>
              <div className="flex items-center gap-2 mb-2 relative z-10">
                <div className="w-8 h-8 rounded-lg bg-white/20 text-white flex items-center justify-center border border-white/20 backdrop-blur-sm">
                  <Scales weight="bold" />
                </div>
                <span className="font-bold text-white/80 uppercase tracking-widest text-xs">ยอดคงเหลือสุทธิ (ตามตัวกรอง)</span>
              </div>
              <div className="font-black text-[34px] leading-tight break-all relative z-10 flex items-baseline gap-1 mt-1">
                <span className="text-xl font-bold opacity-80">{net >= 0 ? '' : '-'}</span>
                ฿{fmt(Math.abs(net))}
              </div>
            </div>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap gap-3 items-center bg-white p-3.5 rounded-2xl shadow-sm border border-slate-200 no-print">
            <label className="text-xs font-bold text-slate-400 flex items-center gap-1.5 uppercase tracking-wider ml-1">
              <CalendarBlank weight="fill" className="text-blue-500 text-base" /> รอบบัญชี:
            </label>
            <select
              value={filterYear}
              onChange={e => setFilterYear(e.target.value)}
              className="min-w-[110px] border border-slate-200 rounded-xl py-2 px-3.5 text-sm outline-none focus:border-blue-600 bg-slate-50 font-bold text-slate-700 cursor-pointer hover:bg-slate-100 transition"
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
              className="min-w-[120px] border border-slate-200 rounded-xl py-2 px-3.5 text-sm outline-none focus:border-blue-600 bg-slate-50 font-bold text-slate-700 cursor-pointer hover:bg-slate-100 transition"
            >
              <option value="">ทุกเดือน</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map(m => (
                <option key={m} value={m}>
                  {monthNames[m]}
                </option>
              ))}
            </select>
            {(filterYear || filterMonth) && (
              <button
                onClick={() => {
                  setFilterYear('');
                  setFilterMonth('');
                }}
                className="text-[11px] font-bold text-blue-500 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-3 py-2 rounded-xl transition cursor-pointer"
              >
                แสดงทั้งหมด (ดูยอดรวมสะสม)
              </button>
            )}
          </div>

          {/* List */}
          <div className="bg-white rounded-[24px] shadow-sm border border-slate-200 overflow-hidden text-sm no-print">
            {loading ? (
              <div className="py-20 text-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
              </div>
            ) : filtered.length === 0 ? (
              <div className="py-24 text-center">
                <Receipt className="text-7xl mx-auto mb-4 text-slate-200" weight="thin" />
                <p className="text-slate-400 font-bold text-lg">ไม่พบรายการบัญชี</p>
                <p className="text-slate-400 text-sm mt-1">ในรอบบัญชีที่เลือก หรือระบบยังไม่มีข้อมูล</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filtered.map(acc => {
                  const dateInfo = getShortDate(acc.transaction_date);
                  const isIncome = acc.type === 'Income';
                  return (
                    <div
                      key={acc.id}
                      className="flex flex-col md:flex-row md:items-center p-4 hover:bg-slate-50 transition-colors group relative border-l-4"
                      style={{ borderLeftColor: isIncome ? '#22c55e' : '#ef4444' }}
                    >
                      {/* Date Block */}
                      <div className="flex items-center gap-3 md:w-32 shrink-0 mb-3 md:mb-0">
                        <div className="w-12 h-14 bg-slate-100 rounded-xl border border-slate-200 flex flex-col items-center justify-center">
                          <span className="font-black text-slate-800 text-lg leading-none">{dateInfo.day}</span>
                          <span className="text-[10px] font-bold text-slate-400 uppercase mt-0.5">{dateInfo.month}</span>
                        </div>
                        <div className="flex md:hidden flex-col">
                          <span className={`font-black text-xl ${isIncome ? 'text-green-600' : 'text-slate-800'}`}>
                            {isIncome ? '+' : '-'}
                            {fmt(acc.amount)}
                          </span>
                          <div className="text-[10px] font-medium text-slate-400 uppercase">
                            {formatDate(acc.transaction_date)}
                          </div>
                        </div>
                      </div>

                      {/* Detail Content */}
                      <div className="flex-1 min-w-0 pr-4">
                        <p className="font-bold text-slate-800 text-base leading-tight mb-1">{acc.detail || '-'}</p>
                        <div className="flex flex-wrap items-center gap-2 mt-2">
                          {acc.projects?.name && (
                            <span className="inline-flex items-center gap-1 text-[10px] bg-blue-50 text-blue-600 px-2 py-0.5 rounded-md font-bold border border-blue-100 truncate max-w-[200px]">
                              <Briefcase weight="fill" /> {acc.projects.name}
                            </span>
                          )}
                          <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-md font-bold border border-slate-200">
                            {acc.category}
                          </span>
                          <span className="text-[10px] text-slate-400 flex items-center gap-1 font-medium bg-white px-2 py-0.5 rounded-md border border-slate-100">
                            <PencilSimple weight="fill" /> {acc.created_by}
                          </span>
                        </div>
                      </div>

                      {/* Actions & Amount */}
                      <div className="flex md:flex-col items-center md:items-end justify-between mt-4 md:mt-0 pt-3 md:pt-0 border-t md:border-0 border-slate-100 gap-3">
                        <div className="hidden md:block font-black text-xl text-right whitespace-nowrap mb-2">
                          <span className={isIncome ? 'text-green-600' : 'text-slate-800'}>
                            {isIncome ? '+' : '-'}
                            {fmt(acc.amount)}
                          </span>
                        </div>

                        <div className="flex gap-2 w-full md:w-auto justify-end">
                          {acc.evidence_url ? (
                            <a
                              href={acc.evidence_url}
                              target="_blank"
                              className="flex-1 md:flex-none justify-center inline-flex gap-1.5 items-center text-[11px] text-blue-600 bg-blue-50 hover:bg-blue-100 px-3 py-2 md:py-1.5 rounded-lg transition font-bold border border-blue-100"
                            >
                              <ImageIcon weight="fill" className="text-sm" /> หลักฐาน
                            </a>
                          ) : (
                            <button
                              onClick={() => setUploadModal({ open: true, id: acc.id })}
                              className="flex-1 md:flex-none justify-center inline-flex gap-1.5 items-center text-[11px] text-slate-500 bg-white border border-slate-200 shadow-sm hover:bg-slate-50 px-3 py-2 md:py-1.5 rounded-lg transition font-bold cursor-pointer"
                            >
                              <Plus weight="bold" /> อัปโหลดรูป
                            </button>
                          )}
                          <button
                            onClick={() => deleteAccount(acc.id, acc.detail)}
                            className="inline-flex justify-center items-center text-[11px] text-red-500 bg-red-50 hover:bg-red-100 px-3 py-2 md:py-1.5 rounded-lg transition font-bold border border-red-100 cursor-pointer"
                          >
                            <Trash weight="bold" className="text-sm" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* Add Modal */}
      {showAdd && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center sm:p-4 animate-in fade-in duration-200"
          onClick={() => setShowAdd(false)}
        >
          <div
            className="bg-white w-full max-w-md rounded-t-[32px] sm:rounded-3xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto animate-in slide-in-from-bottom-5 sm:zoom-in-95 duration-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center border border-blue-100">
                <Receipt weight="fill" className="text-blue-600" />
              </div>
              <div>
                <h3 className="font-bold text-xl text-slate-800">เพิ่มรายการบัญชี</h3>
                <p className="text-xs text-slate-400 font-medium">บันทึกรายรับหรือรายจ่าย</p>
              </div>
            </div>

            <div className="bg-slate-50 p-1.5 rounded-2xl flex gap-1 mb-5 border border-slate-200">
              <button
                onClick={() => setForm({ ...form, type: 'Income', category: incomeCategories[0] })}
                className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2 ${
                  form.type === 'Income'
                    ? 'bg-white text-green-600 shadow border border-slate-200/60'
                    : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <ChartLineUp weight="bold" /> รายรับ
              </button>
              <button
                onClick={() => setForm({ ...form, type: 'Expense', category: expenseCategories[0] })}
                className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition-all flex items-center justify-center gap-2 ${
                  form.type === 'Expense'
                    ? 'bg-white text-red-600 shadow border border-slate-200/60'
                    : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <ChartLineDown weight="bold" /> รายจ่าย
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">วันที่</label>
                <input
                  type="date"
                  value={form.date}
                  onChange={e => setForm({ ...form, date: e.target.value })}
                  className="w-full border border-slate-200 rounded-xl px-4 py-2.5 outline-none bg-white focus:ring-2 focus:ring-blue-100 focus:border-blue-400 transition"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  หมวดหมู่ <span className="text-red-500">*</span>
                </label>
                <select
                  value={form.category}
                  onChange={e => setForm({ ...form, category: e.target.value })}
                  className="w-full border border-slate-200 bg-white rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-400 transition font-bold text-slate-700"
                >
                  <option value="">- เลือกหมวดหมู่ -</option>
                  {(form.type === 'Income' ? incomeCategories : expenseCategories).map(c => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  รายละเอียด <span className="text-red-500">*</span>
                </label>
                <input
                  value={form.detail}
                  onChange={e => setForm({ ...form, detail: e.target.value })}
                  placeholder="ระบุสิ่งที่รับเงิน/จ่ายเงิน..."
                  className="w-full border border-slate-200 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-400 transition font-medium"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  จำนวนเงิน (บาท) <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none">
                    <span className={`font-black text-xl ${form.type === 'Income' ? 'text-green-500' : 'text-slate-400'}`}>
                      {form.type === 'Income' ? '+' : '฿'}
                    </span>
                  </div>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={form.amount}
                    onChange={e => setForm({ ...form, amount: e.target.value })}
                    placeholder="0.00"
                    className={`w-full border border-slate-200 rounded-2xl pl-10 pr-5 py-3.5 sm:py-4 outline-none font-black text-2xl sm:text-3xl focus:ring-2 focus:ring-blue-100 focus:border-blue-400 transition ${
                      form.type === 'Income' ? 'text-green-600 bg-green-50/30' : 'text-slate-800 bg-slate-50'
                    }`}
                  />
                </div>
              </div>

              <div className="pt-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1">
                  <ImageIcon weight="fill" /> อัปโหลดหลักฐาน / สลิป (ถ้ามี)
                </label>
                <label className="flex flex-col items-center justify-center w-full min-h-[90px] border-2 border-dashed border-slate-300 rounded-2xl cursor-pointer bg-slate-50 hover:bg-blue-50 hover:border-blue-400 transition p-4">
                  <span className="flex flex-col items-center gap-2 text-slate-500 font-medium text-xs">
                    {fileRaw ? (
                      <>
                        <ImageIcon weight="fill" className="text-3xl text-blue-500" />{' '}
                        <span className="text-blue-600 font-bold">{fileRaw.name}</span>
                      </>
                    ) : (
                      <>
                        <Plus weight="bold" className="text-2xl text-slate-400" /> <span>แตะเพื่อเลือกรูปภาพสลิป</span>
                      </>
                    )}
                  </span>
                  <input
                    type="file"
                    className="hidden"
                    accept="image/*"
                    onChange={e => e.target.files && setFileRaw(e.target.files[0])}
                  />
                </label>
              </div>
            </div>

            <div className="flex gap-3 mt-8 pt-4 border-t border-slate-100">
              <button
                onClick={() => setShowAdd(false)}
                className="flex-1 font-bold py-3.5 bg-slate-100 text-slate-600 rounded-xl hover:bg-slate-200 transition"
              >
                ยกเลิก
              </button>
              <button
                disabled={loading}
                onClick={submitAdd}
                className="flex-1 font-bold py-3.5 bg-blue-600 text-white rounded-xl shadow-lg shadow-blue-200 disabled:opacity-50 hover:bg-blue-700 transition"
              >
                บันทึกข้อมูล
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Photo Modal */}
      {uploadModal.open && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center sm:p-4 animate-in fade-in duration-200"
          onClick={() => setUploadModal({ open: false, id: null })}
        >
          <div
            className="bg-white w-full max-w-sm rounded-t-[32px] sm:rounded-3xl p-6 shadow-2xl animate-in slide-in-from-bottom-5 sm:zoom-in-95 duration-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center border border-blue-100">
                <ImageIcon weight="fill" className="text-blue-600" />
              </div>
              <div>
                <h3 className="font-bold text-xl text-slate-800">อัปเดตหลักฐาน</h3>
                <p className="text-xs text-slate-400 font-medium">แนบสลิปโอนเงินใหม่</p>
              </div>
            </div>

            <label className="flex flex-col items-center justify-center w-full min-h-[140px] border-2 border-dashed border-slate-300 rounded-2xl cursor-pointer bg-slate-50 hover:bg-blue-50 hover:border-blue-400 transition p-4 mb-6 text-center">
              <span className="flex flex-col items-center gap-3 text-slate-600 font-medium text-sm">
                <ImageIcon weight="duotone" className={`text-5xl ${fileRaw ? 'text-blue-500' : 'text-slate-300'}`} />
                {fileRaw ? <span className="font-bold text-blue-600">{fileRaw.name}</span> : 'แตะเพื่อเลือกไฟล์รูปภาพ'}
              </span>
              <input
                type="file"
                className="hidden"
                accept="image/*"
                onChange={e => e.target.files && setFileRaw(e.target.files[0])}
              />
            </label>

            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setUploadModal({ open: false, id: null })}
                className="flex-1 font-bold py-3.5 bg-slate-100 text-slate-600 rounded-xl hover:bg-slate-200 transition"
              >
                ยกเลิก
              </button>
              <button
                disabled={loading || !fileRaw}
                onClick={savePhoto}
                className="flex-1 font-bold py-3.5 bg-blue-600 text-white rounded-xl disabled:opacity-50 hover:bg-blue-700 transition shadow-md shadow-blue-200"
              >
                อัปโหลด
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== HIDDEN A4 PDF TEMPLATE FOR CLEARING DOCUMENTS ==================== */}
      <div
        id="clearing-pdf-template"
        className="bg-white text-black p-10 w-[850px] absolute left-[-9999px] font-sans"
      >
        {pdfRecord && (
          <div>
            {/* Document Header */}
            <div className="flex justify-between items-start border-b-4 border-black pb-5 mb-6">
              <div>
                <h1 className="text-3xl font-black tracking-tight text-black mb-1">
                  {pdfRecord.sub_type === 'PROJECT_LABOR'
                    ? 'ใบสรุปการเคลียร์ค่าวัดหน้างานและคุมงานติดตั้ง'
                    : pdfRecord.sub_type === 'BANK_RECONCILE'
                    ? 'ใบสรุปการเคลียร์เงินภาพรวม (เทียบยอดธนาคารจริง)'
                    : 'ใบสรุปการแบ่งเงินปันผล'}
                </h1>
                <p className="text-sm font-bold text-slate-600">
                  วันที่ทำรายการ: <span className="text-black">{formatDate(pdfRecord.clear_date)}</span>
                  &nbsp;&nbsp;|&nbsp;&nbsp;ผู้บันทึก: <span className="text-black">{pdfRecord.cleared_by}</span>
                </p>
                {pdfRecord.note && (
                  <p className="text-xs text-slate-600 mt-1">หมายเหตุ: {pdfRecord.note}</p>
                )}
              </div>
              <div className="text-right">
                <div className="text-2xl font-black tracking-widest text-blue-950">TOMI FILM</div>
                <div className="text-xs text-slate-500 font-bold">เอกสารสรุปบัญชีภายใน</div>
              </div>
            </div>

            {/* Body for PROJECT_LABOR */}
            {pdfRecord.sub_type === 'PROJECT_LABOR' && (
              <div className="space-y-6">
                <div className="bg-slate-100 p-4 rounded-xl border border-slate-300 text-sm">
                  <div className="font-bold text-black mb-1">
                    โปรเจกต์ที่เคลียร์ในรอบนี้ ({pdfRecord.project_ids?.length || 0} โปรเจกต์):
                  </div>
                  <div className="text-xs text-slate-700 leading-relaxed">
                    {(pdfRecord.project_names || pdfRecord.project_ids || []).join('  •  ')}
                  </div>
                </div>

                {/* Per-person detailed tables */}
                <div className="space-y-6">
                  {(pdfRecord.user_summary || []).map((u, uIdx) => (
                    <div key={u.name + uIdx} className="border-2 border-black rounded-xl overflow-hidden">
                      <div className="bg-slate-800 text-white px-4 py-2.5 flex justify-between items-center">
                        <div className="font-black text-base">
                          {uIdx + 1}. ผู้รับเงิน: {u.name}
                        </div>
                        <div className="text-sm font-bold">
                          รวมรับสุทธิ: <span className="text-amber-300 text-lg font-black">฿{fmt(u.amount)}</span> บาท
                        </div>
                      </div>
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-100 border-b border-black text-black font-bold">
                            <th className="p-2.5 border-r border-slate-300 text-center w-12">ลำดับ</th>
                            <th className="p-2.5 border-r border-slate-300 text-left">ชื่อโปรเจกต์ (เคลียร์ที่ไหน)</th>
                            <th className="p-2.5 border-r border-slate-300 text-left w-48">รายการค่าแรง (ค่าอะไร)</th>
                            <th className="p-2.5 border-r border-slate-300 text-center w-28">วันที่งาน</th>
                            <th className="p-2.5 text-right w-28">จำนวนเงิน (บาท)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(u.details || []).map((d, dIdx) => (
                            <tr key={dIdx} className="border-b border-slate-200">
                              <td className="p-2 border-r border-slate-200 text-center">{dIdx + 1}</td>
                              <td className="p-2 border-r border-slate-200 font-bold text-slate-800">{d.projectName}</td>
                              <td className="p-2 border-r border-slate-200 font-semibold text-blue-800">
                                {d.detail || d.stageName}
                              </td>
                              <td className="p-2 border-r border-slate-200 text-center text-slate-600">
                                {d.actionDate ? formatDate(d.actionDate) : '-'}
                              </td>
                              <td className="p-2 text-right font-bold text-black">฿{fmt(d.amount)}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-slate-50 border-t-2 border-black font-bold text-xs">
                            <td colSpan={4} className="p-2.5 text-right border-r border-slate-300">
                              รวมยอดของ {u.name} (วัดหน้างาน ฿{fmt(u.measureAmt || 0)} + คุมงานติดตั้ง ฿{fmt(u.superviseAmt || 0)})
                            </td>
                            <td className="p-2.5 text-right font-black text-blue-800 text-sm">฿{fmt(u.amount)}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  ))}
                </div>

                {/* Grand Total Box */}
                <div className="bg-slate-900 text-white p-5 rounded-xl flex justify-between items-center border-2 border-black">
                  <div>
                    <div className="text-sm font-bold text-slate-300">รวมยอดจ่ายเคลียร์ค่าวัดหน้างานและคุมงานทั้งสิ้น</div>
                    <div className="text-xs text-slate-400">
                      จากทั้งหมด {pdfRecord.project_ids?.length || 0} โปรเจกต์ ({pdfRecord.user_summary?.length || 0} ผู้รับผิดชอบ)
                    </div>
                  </div>
                  <div className="text-3xl font-black text-amber-400">
                    ฿{fmt(pdfRecord.total_clearing_amount || 0)} บาท
                  </div>
                </div>
              </div>
            )}

            {/* Body for BANK_RECONCILE */}
            {pdfRecord.sub_type === 'BANK_RECONCILE' && (
              <div className="space-y-4">
                <table className="w-full text-sm border-collapse border-2 border-black">
                  <tbody>
                    <tr className="border-b border-slate-300">
                      <td className="p-4 font-bold bg-slate-50 w-1/2 border-r border-black">ยอดคงเหลือในระบบก่อนปรับ</td>
                      <td className="p-4 text-right font-bold text-lg">฿{fmt(pdfRecord.system_balance_before || 0)} บาท</td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="p-4 font-bold bg-slate-50 border-r border-black">ยอดเงินในแอปธนาคารจริง</td>
                      <td className="p-4 text-right font-black text-xl text-blue-700">
                        ฿{fmt(pdfRecord.actual_bank_balance || 0)} บาท
                      </td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="p-4 font-bold bg-slate-50 border-r border-black">ส่วนต่าง / ยอดดริฟต์ (Drift)</td>
                      <td className="p-4 text-right font-black text-lg">
                        {(pdfRecord.diff_amount || 0) > 0 ? '+' : ''}
                        {fmt(pdfRecord.diff_amount || 0)} บาท
                      </td>
                    </tr>
                    <tr className="bg-emerald-50 border-t-2 border-black">
                      <td className="p-4 font-black text-emerald-900 border-r border-black">ยอดยกไปต่อตามบัญชีธนาคารจริง</td>
                      <td className="p-4 text-right font-black text-2xl text-emerald-700">
                        ฿{fmt(pdfRecord.actual_bank_balance || 0)} บาท
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            {/* Body for DIVIDEND_SHARE */}
            {pdfRecord.sub_type === 'DIVIDEND_SHARE' && (
              <div className="space-y-4">
                <table className="w-full text-sm border-collapse border-2 border-black">
                  <tbody>
                    <tr className="border-b border-slate-300">
                      <td className="p-4 font-bold bg-slate-50 w-1/2 border-r border-black">ยอดเงินคงเหลือในบัญชีก่อนแบ่งปันผล</td>
                      <td className="p-4 text-right font-bold text-lg">฿{fmt(pdfRecord.balance_before_dividend || 0)} บาท</td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="p-4 font-bold bg-blue-50 border-r border-black">ก้อนที่ 1: เต้ย + โอปอ (50%)</td>
                      <td className="p-4 text-right font-black text-xl text-blue-800">
                        ฿{fmt(pdfRecord.share_toey_opor || 0)} บาท
                      </td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="p-4 font-bold bg-purple-50 border-r border-black">ก้อนที่ 2: พี่วิว + พี่แฮม (50%)</td>
                      <td className="p-4 text-right font-black text-xl text-purple-800">
                        ฿{fmt(pdfRecord.share_view_ham || 0)} บาท
                      </td>
                    </tr>
                    <tr className="border-b border-slate-300">
                      <td className="p-4 font-bold bg-slate-50 border-r border-black">รวมยอดตัดแบ่งปันผลทั้งหมด</td>
                      <td className="p-4 text-right font-black text-lg text-red-600">
                        -฿{fmt(pdfRecord.total_dividend || 0)} บาท
                      </td>
                    </tr>
                    <tr className="bg-emerald-50 border-t-2 border-black">
                      <td className="p-4 font-black text-emerald-900 border-r border-black">
                        ยอดเงินคงเหลือเก็บไว้ในบัญชีจริง (50,000++)
                      </td>
                      <td className="p-4 text-right font-black text-2xl text-emerald-700">
                        ฿{fmt(pdfRecord.balance_remaining || 0)} บาท
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            {/* Signatures Footer */}
            <div className="mt-14 pt-6 grid grid-cols-2 gap-12 text-center text-xs">
              <div>
                <div className="border-b border-black w-56 mx-auto h-10 mb-2"></div>
                <div className="font-bold text-black">ผู้จัดทำ / ผู้โอนจ่าย</div>
                <div className="text-slate-500 mt-0.5">วันที่: {formatDate(pdfRecord.clear_date)}</div>
              </div>
              <div>
                <div className="border-b border-black w-56 mx-auto h-10 mb-2"></div>
                <div className="font-bold text-black">ผู้ตรวจสอบ / รับทราบยอด</div>
                <div className="text-slate-500 mt-0.5">พิมพ์เมื่อ: {new Date().toLocaleDateString('th-TH')}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
