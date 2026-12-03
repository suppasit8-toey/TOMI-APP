'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import {
  Plus,
  Calculator,
  Trash,
  Clock,
  Receipt,
  Briefcase,
  Scissors,
  MagnifyingGlass,
  Tag,
  CheckCircle
} from '@phosphor-icons/react';
import Swal from 'sweetalert2';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';

export default function CalculatorIndexPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [history, setHistory] = useState<any[]>([]);
  const [projectLinkMap, setProjectLinkMap] = useState<Record<string, { project_id: string; project_name: string }>>({});
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const computeMetricsFromLocations = (locations: any[], unit: string, rollWidth = 60, canRotate = true) => {
    let totalPanes = 0;
    let totalSqFt = 0;
    let rawItems: any[] = [];
    (locations || []).forEach(loc => {
      (loc.items || []).forEach((item: any) => {
        const inputW = parseFloat(item.w) || 0;
        const inputH = parseFloat(item.h) || 0;
        const qty = parseInt(item.qty) || 1;
        const w = unit === 'cm' ? inputW / 2.54 : inputW;
        const h = unit === 'cm' ? inputH / 2.54 : inputH;
        if (w > 0 && h > 0) {
          totalPanes += qty;
          totalSqFt += Math.ceil((w * h) / 144) * qty;
          for (let i = 0; i < qty; i++) rawItems.push({ w, h });
        }
      });
    });

    // Also compute actual pull area (พื้นที่ดึงรวม) & used area (ใช้จริง)
    let processedItems: any[] = [];
    const rW = Number(rollWidth) || 60;
    rawItems.forEach(item => {
      const w = item.w;
      const h = item.h;
      if (!canRotate) {
        if (w <= rW) processedItems.push({ finalW: w, finalH: h });
        else {
          const parts = Math.ceil(w / rW);
          let rem = w;
          for (let k = 1; k <= parts; k++) {
            const tw = rem >= rW ? rW : rem;
            processedItems.push({ finalW: tw, finalH: h });
            rem -= tw;
          }
        }
      } else {
        const minD = Math.min(w, h);
        const maxD = Math.max(w, h);
        if (minD > rW - 10 && minD <= rW && maxD > rW) processedItems.push({ finalW: minD, finalH: maxD });
        else if (maxD > rW - 10 && maxD <= rW) processedItems.push({ finalW: maxD, finalH: minD });
        else if (minD <= rW) {
          if (maxD > rW || minD * 2 <= rW) processedItems.push({ finalW: minD, finalH: maxD });
          else processedItems.push({ finalW: maxD, finalH: minD });
        } else {
          const parts = Math.ceil(minD / rW);
          let rem = minD;
          for (let k = 1; k <= parts; k++) {
            const tw = rem >= rW ? rW : rem;
            processedItems.push({ finalW: tw, finalH: maxD });
            rem -= tw;
          }
        }
      }
    });

    processedItems.sort((a, b) => (b.finalH !== a.finalH ? b.finalH - a.finalH : b.finalW - a.finalW));
    let shelves: any[] = [];
    processedItems.forEach(item => {
      let bestShelfIdx = -1;
      let minWaste = 9999;
      let isStacked = false;
      for (let i = 0; i < shelves.length; i++) {
        const shelf = shelves[i];
        for (let c = 0; c < shelf.columns.length; c++) {
          const col = shelf.columns[c];
          if (Math.abs(col.w - item.finalW) < 0.1 && col.remainH >= item.finalH) {
            col.items.push(item);
            col.remainH -= item.finalH;
            isStacked = true;
            break;
          }
        }
        if (isStacked) break;
      }
      if (!isStacked) {
        for (let i = 0; i < shelves.length; i++) {
          const shelf = shelves[i];
          if (rW - shelf.usedWidth >= item.finalW) {
            const waste = rW - shelf.usedWidth - item.finalW;
            const diffRatio = (shelf.height - item.finalH) / shelf.height;
            if (waste < minWaste) {
              minWaste = diffRatio <= 0.2 ? waste - 1000 : waste;
              bestShelfIdx = i;
            }
          }
        }
        if (bestShelfIdx !== -1) {
          shelves[bestShelfIdx].columns.push({
            w: item.finalW,
            remainH: shelves[bestShelfIdx].height - item.finalH,
            items: [item]
          });
          shelves[bestShelfIdx].usedWidth += item.finalW;
        } else {
          shelves.push({
            height: item.finalH,
            usedWidth: item.finalW,
            columns: [{ w: item.finalW, remainH: 0, items: [item] }]
          });
        }
      }
    });

    let pullAreaSqFt = 0;
    let usedAreaSqFt = 0;
    shelves.forEach(shelf => {
      const pullLen = Math.ceil(shelf.height);
      pullAreaSqFt += (pullLen * rW) / 144;
      shelf.columns.forEach((col: any) => {
        col.items.forEach((it: any) => {
          usedAreaSqFt += (it.finalW * it.finalH) / 144;
        });
      });
    });

    return {
      totalPanes,
      totalSqFt,
      pullAreaSqFt: Math.ceil(pullAreaSqFt),
      usedAreaSqFt: Math.ceil(usedAreaSqFt),
      locationCount: (locations || []).length
    };
  };

  const loadData = async () => {
    setLoading(true);
    const [csRes, logRes, projLinkRes] = await Promise.all([
      supabase.from('calculator_sessions').select('*').order('updated_at', { ascending: false }),
      supabase.from('app_logs').select('*').eq('action_type', 'CALC_SESSION').order('created_at', { ascending: false }),
      supabase.from('app_logs').select('*').eq('action_type', 'CALC_TO_PROJECT').order('created_at', { ascending: false })
    ]);

    const mergedMap = new Map<string, any>();

    if (csRes.data) {
      csRes.data.forEach((row: any) => {
        const m = computeMetricsFromLocations(row.locations, row.unit || 'inch', row.roll_width || 60, row.can_rotate !== false);
        mergedMap.set(row.id, {
          ...row,
          total_panes: m.totalPanes,
          total_sqft: m.totalSqFt,
          pull_sqft: m.pullAreaSqFt,
          used_sqft: m.usedAreaSqFt,
          location_count: m.locationCount,
          sort_date: row.updated_at || row.created_at
        });
      });
    }

    if (logRes.data) {
      logRes.data.forEach((row: any) => {
        try {
          const parsed = JSON.parse(row.description || '{}');
          const sid = parsed.id || row.ref_id;
          if (sid && !mergedMap.has(sid)) {
            const m = computeMetricsFromLocations(parsed.locations, parsed.unit || 'inch', parsed.roll_width || 60, parsed.can_rotate !== false);
            mergedMap.set(sid, {
              ...parsed,
              id: sid,
              total_panes: m.totalPanes,
              total_sqft: m.totalSqFt,
              pull_sqft: m.pullAreaSqFt,
              used_sqft: m.usedAreaSqFt,
              location_count: m.locationCount,
              sort_date: parsed.updated_at || parsed.created_at || row.created_at
            });
          }
        } catch {}
      });
    }

    const pMap: Record<string, { project_id: string; project_name: string }> = {};
    if (projLinkRes.data) {
      projLinkRes.data.forEach((row: any) => {
        try {
          const parsed = JSON.parse(row.description || '{}');
          const cid = parsed.calc_id || row.ref_id;
          if (cid && parsed.project_id && !pMap[cid]) {
            pMap[cid] = { project_id: parsed.project_id, project_name: parsed.project_name || 'ดูโปรเจกต์' };
          }
        } catch {}
      });
    }

    const list = Array.from(mergedMap.values()).sort(
      (a, b) => new Date(b.sort_date || 0).getTime() - new Date(a.sort_date || 0).getTime()
    );

    setProjectLinkMap(pMap);
    setHistory(list);
    setLoading(false);
  };

  const deleteItem = async (id: string, name: string) => {
    const res = await Swal.fire({
      title: 'ลบประวัติการคำนวณ?',
      text: `ต้องการลบรายการ "${name || 'รายการนี้'}" ใช่หรือไม่?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonText: 'ยกเลิก',
      confirmButtonText: 'ลบทิ้ง'
    });
    if (res.isConfirmed) {
      await Promise.all([
        supabase.from('calculator_sessions').delete().eq('id', id),
        supabase.from('app_logs').delete().eq('action_type', 'CALC_SESSION').eq('ref_id', id)
      ]);
      Swal.fire('ลบแล้ว!', '', 'success');
      loadData();
    }
  };

  const handleCreateProject = async (item: any) => {
    const { value: formValues } = await Swal.fire({
      title: '🚀 ลูกค้าตกลงทำ (สร้างโปรเจกต์ติดตั้ง)',
      html: `
        <div class="text-left space-y-3 mt-2 text-sm">
          <div>
            <label class="block text-xs font-bold text-slate-600 mb-1">ชื่อโปรเจกต์ / ลูกค้า *</label>
            <input id="swal-proj-name" class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 font-bold" value="${item.name || ''}" placeholder="ระบุชื่อโปรเจกต์..." />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-600 mb-1">เบอร์โทรลูกค้า</label>
            <input id="swal-proj-tel" class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5" placeholder="08x-xxx-xxxx" />
          </div>
          <div class="bg-blue-50 p-3 rounded-xl border border-blue-200 text-xs text-blue-900 space-y-1">
            <div><b>ฟิล์ม:</b> ${item.film_code || 'ไม่ระบุ'} (หน้าม้วน ${item.roll_width || 60}")</div>
            <div><b>จำนวนกระจก:</b> ${item.total_panes} บาน (${item.location_count} ตำแหน่ง) | <b>พื้นที่รวม:</b> ${item.total_sqft} ตร.ฟุต</div>
            <div class="text-[11px] text-blue-600 pt-1">*ระบบจะบันทึกข้อมูลใบตัดฟิล์มเข้าในขั้นตอนที่ 2 ของโปรเจกต์ให้อัตโนมัติ</div>
          </div>
        </div>
      `,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: 'ยืนยันสร้างโปรเจกต์',
      cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#059669',
      preConfirm: () => {
        const nameEl = document.getElementById('swal-proj-name') as HTMLInputElement;
        const telEl = document.getElementById('swal-proj-tel') as HTMLInputElement;
        if (!nameEl?.value.trim()) {
          Swal.showValidationMessage('กรุณาระบุชื่อโปรเจกต์');
          return false;
        }
        return {
          name: nameEl.value.trim(),
          tel: telEl?.value.trim() || ''
        };
      }
    });

    if (!formValues) return;

    const projId = 'PJ' + Date.now();
    const noteText = `ฟิล์ม: ${item.film_code || '-'} | กระจก ${item.total_panes} บาน (${item.total_sqft} ตร.ฟุต) | จากแผนตัดฟิล์ม #${item.id}`;
    const { error } = await supabase.from('projects').insert({
      id: projId,
      name: formValues.name,
      customer_name: formValues.name,
      tel: formValues.tel,
      note: noteText,
      status: 'นัดวัด'
    });

    if (error) {
      Swal.fire('ผิดพลาด', error.message, 'error');
      return;
    }

    // Record Step 2: ใบตัดฟิล์ม in project_transactions
    await supabase.from('project_transactions').insert({
      id: 'TR' + Date.now(),
      project_id: projId,
      stage_name: 'ใบตัดฟิล์ม',
      detail: `ใบตัดฟิล์ม ${item.film_code || ''} (${item.total_panes} บาน / ${item.total_sqft} ตร.ฟุต)`,
      amount: 0,
      type: '',
      is_cost: false,
      created_by: user?.name || 'Admin',
      action_date: new Date().toISOString().split('T')[0]
    });

    await supabase.from('app_logs').insert({
      action_by: user?.name || 'Admin',
      action_type: 'CALC_TO_PROJECT',
      description: JSON.stringify({ calc_id: item.id, project_id: projId, project_name: formValues.name }),
      ref_id: item.id
    });

    await Swal.fire({
      title: 'สร้างโปรเจกต์สำเร็จ!',
      text: `สร้างโปรเจกต์ "${formValues.name}" เรียบร้อยแล้ว`,
      icon: 'success',
      timer: 1600,
      showConfirmButton: false
    });
    router.push(`/projects/${projId}`);
  };

  const filtered = history.filter(
    h =>
      !search ||
      (h.name || '').toLowerCase().includes(search.toLowerCase()) ||
      (h.film_code || '').toLowerCase().includes(search.toLowerCase()) ||
      (h.id || '').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 animate-in fade-in duration-500 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 no-print">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-amber-50 rounded-xl flex items-center justify-center border border-amber-100 shrink-0 shadow-sm">
            <Calculator weight="fill" className="text-amber-500 text-2xl" />
          </div>
          <div>
            <h2 className="text-2xl md:text-3xl font-black text-slate-800 tracking-tight">ประวัติการคำนวณตัดฟิล์ม</h2>
            <p className="text-sm text-slate-400 mt-0.5 font-medium flex items-center gap-1.5 flex-wrap">
              บันทึกขนาดกระจกและแผนตัดฟิล์ม เพื่อนำไปออกใบเสนอราคาและสร้างโปรเจกต์ต่อได้ทันที
              <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-bold">
                {history.length} รายการ
              </span>
            </p>
          </div>
        </div>
        <Link
          href="/calculator/new"
          className="bg-blue-600 text-white py-2.5 px-6 rounded-xl font-bold shadow-lg shadow-blue-600/20 gap-2 flex items-center hover:-translate-y-0.5 transition hover:bg-blue-700 w-full md:w-auto justify-center"
        >
          <Plus weight="bold" /> เริ่มคำนวณตัดฟิล์มใหม่
        </Link>
      </div>

      {/* Search Bar */}
      <div className="bg-white p-3.5 rounded-2xl shadow-sm border border-slate-200 no-print">
        <div className="relative">
          <MagnifyingGlass className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-lg" />
          <input
            type="text"
            placeholder="ค้นหาชื่อลูกค้า, ชื่องาน, รหัสฟิล์ม..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-11 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:border-blue-500 text-sm font-medium"
          />
        </div>
      </div>

      {loading ? (
        <div className="text-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-24 text-center bg-white rounded-3xl border border-dashed border-slate-200 shadow-sm">
          <Calculator className="text-7xl mx-auto mb-4 text-slate-200" weight="thin" />
          <p className="font-black text-slate-400 text-xl">ยังไม่มีประวัติการคำนวณตัดฟิล์ม</p>
          <p className="text-slate-400 text-sm mt-1">
            กด &ldquo;เริ่มคำนวณตัดฟิล์มใหม่&rdquo; ด้านบน แล้วกดบันทึกประวัติเพื่อนำไปทำใบเสนอราคาหรือสร้างโปรเจกต์
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {filtered.map(item => {
            const dateStr = item.sort_date
              ? new Date(item.sort_date).toLocaleDateString('th-TH', {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit'
                })
              : '-';
            const linkedProj = projectLinkMap[item.id];

            return (
              <div
                key={item.id}
                className="bg-white p-5 rounded-3xl shadow-sm border border-slate-200 hover:border-blue-300 hover:shadow-md transition-all flex flex-col justify-between relative overflow-hidden"
              >
                <div>
                  <div className="flex justify-between items-start gap-2 mb-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-mono text-slate-400 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-100">
                        #{item.id}
                      </span>
                      {item.film_code && (
                        <span className="text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                          <Tag weight="fill" /> {item.film_code}
                        </span>
                      )}
                      {linkedProj && (
                        <Link
                          href={`/projects/${linkedProj.project_id}`}
                          className="text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full flex items-center gap-1 hover:bg-emerald-100 transition"
                        >
                          <CheckCircle weight="fill" /> สร้างโปรเจกต์แล้ว →
                        </Link>
                      )}
                    </div>
                    <button
                      onClick={() => deleteItem(item.id, item.name)}
                      className="text-red-400 hover:text-white bg-red-50 hover:bg-red-500 p-2 rounded-xl transition border border-red-100 hover:border-red-500 cursor-pointer shrink-0"
                      title="ลบข้อมูล"
                    >
                      <Trash weight="bold" />
                    </button>
                  </div>

                  <div className="mb-3.5">
                    <h3
                      onClick={() => router.push(`/calculator/new?id=${item.id}`)}
                      className="font-black text-lg sm:text-xl text-slate-800 leading-tight hover:text-blue-600 transition mb-1 cursor-pointer"
                    >
                      {item.name || '(ไม่ระบุชื่อลูกค้า/งาน)'}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 font-medium">
                      <span className="flex items-center gap-1">
                        <Clock className="text-xs" /> {dateStr}
                      </span>
                      <span>•</span>
                      <span>หน้าม้วน {item.roll_width || 60}&quot;</span>
                      <span>•</span>
                      <span>หน่วยวัด: {item.unit === 'cm' ? 'ซม.' : 'นิ้ว'}</span>
                    </div>
                  </div>

                  {/* Metrics Grid */}
                  <div className="grid grid-cols-3 gap-1.5 sm:gap-2 text-xs mb-3.5">
                    <div className="bg-slate-50 border border-slate-100 rounded-xl p-2 sm:p-2.5 text-center">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block truncate">จำนวนกระจก</span>
                      <span className="font-black text-slate-700 text-sm sm:text-base">
                        {item.total_panes || 0} บาน
                      </span>
                      <span className="text-[10px] text-slate-400 block">({item.location_count || 0} ห้อง)</span>
                    </div>
                    <div className="bg-blue-50/70 border border-blue-100 rounded-xl p-2 sm:p-2.5 text-center">
                      <span className="text-[10px] font-bold text-blue-600 uppercase block truncate">พื้นที่ดึงรวม</span>
                      <span className="font-black text-blue-700 text-sm sm:text-base">
                        {item.pull_sqft || item.total_sqft || 0} <span className="text-[10px]">ตร.ฟุต</span>
                      </span>
                      <span className="text-[10px] text-blue-500 block">+0% จากแผนตัด</span>
                    </div>
                    <div className="bg-emerald-50/70 border border-emerald-100 rounded-xl p-2 sm:p-2.5 text-center">
                      <span className="text-[10px] font-bold text-emerald-600 uppercase block truncate">พื้นที่ใช้จริง</span>
                      <span className="font-black text-emerald-700 text-sm sm:text-base">
                        {item.used_sqft || 0} <span className="text-[10px]">ตร.ฟุต</span>
                      </span>
                      <span className="text-[10px] text-emerald-500 block">เฉพาะตัวกระจก</span>
                    </div>
                  </div>
                </div>

                {/* 3 Workflow Action Buttons (Mobile Friendly) */}
                <div className="pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <Link
                    href={`/calculator/new?id=${item.id}`}
                    className="py-2.5 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition text-center"
                  >
                    <Scissors weight="bold" className="text-sm shrink-0" />
                    <span className="truncate">ดูแผนตัดฟิล์ม</span>
                  </Link>
                  <Link
                    href={`/quotations/create?from_calc=${item.id}`}
                    className="py-2.5 px-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 active:scale-95 text-amber-800 border border-amber-200 font-bold text-xs flex items-center justify-center gap-1.5 transition text-center"
                  >
                    <Receipt weight="fill" className="text-sm shrink-0 text-amber-600" />
                    <span className="truncate">ทำใบเสนอราคา</span>
                  </Link>
                  <button
                    onClick={() => handleCreateProject(item)}
                    className="col-span-2 sm:col-span-1 py-2.5 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs text-center"
                  >
                    <Briefcase weight="fill" className="text-sm shrink-0" />
                    <span className="truncate">ลูกค้าตกลง (สร้างโปรเจกต์)</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
