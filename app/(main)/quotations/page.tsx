'use client';

import { useState, useEffect } from 'react';
import {
  Plus,
  Receipt,
  Trash,
  Eye,
  MagnifyingGlass,
  ChartBar,
  CurrencyDollar,
  Clock,
  CheckCircle,
  XCircle,
  Briefcase,
  Scissors
} from '@phosphor-icons/react';
import { supabase } from '@/lib/supabase';
import Swal from 'sweetalert2';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/AuthProvider';

export default function QuotationsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [quotations, setQuotations] = useState<any[]>([]);
  const [projectLinkMap, setProjectLinkMap] = useState<Record<string, { project_id: string; project_name: string }>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    fetchQuotations();
  }, []);

  const fetchQuotations = async () => {
    setLoading(true);
    const [{ data, error }, { data: logData }] = await Promise.all([
      supabase.from('film_quotations').select('*').order('created_at', { ascending: false }),
      supabase.from('app_logs').select('*').eq('action_type', 'QUOTE_TO_PROJECT').order('created_at', { ascending: false })
    ]);
    if (!error && data) setQuotations(data);

    const pMap: Record<string, { project_id: string; project_name: string }> = {};
    if (logData) {
      logData.forEach((row: any) => {
        try {
          const parsed = JSON.parse(row.description || '{}');
          const qid = parsed.quote_id || row.ref_id;
          if (qid && parsed.project_id && !pMap[qid]) {
            pMap[qid] = { project_id: parsed.project_id, project_name: parsed.project_name || 'ดูโปรเจกต์' };
          }
        } catch {}
      });
    }
    setProjectLinkMap(pMap);
    setLoading(false);
  };

  const deleteQuotation = async (id: string) => {
    const result = await Swal.fire({
      title: 'ลบใบเสนอราคานี้?',
      text: 'จะไม่สามารถกู้คืนได้',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'ลบเลย',
      cancelButtonText: 'ยกเลิก'
    });
    if (result.isConfirmed) {
      await supabase.from('film_quotations').delete().eq('id', id);
      setQuotations(prev => prev.filter(q => q.id !== id));
      Swal.fire('ลบแล้ว', '', 'success');
    }
  };

  const handleConvertToProject = async (q: any) => {
    const { value: formValues } = await Swal.fire({
      title: '🚀 ลูกค้าตกลงทำ (สร้างโปรเจกต์ติดตั้ง)',
      html: `
        <div class="text-left space-y-3 mt-2 text-sm">
          <div>
            <label class="block text-xs font-bold text-slate-600 mb-1">ชื่อโปรเจกต์ / ลูกค้า *</label>
            <input id="swal-proj-name" class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 font-bold" value="${q.customer_name || ''}" placeholder="ระบุชื่อโปรเจกต์..." />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-600 mb-1">เบอร์โทรลูกค้า</label>
            <input id="swal-proj-tel" class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5" placeholder="08x-xxx-xxxx" />
          </div>
          <div class="bg-emerald-50 p-3 rounded-xl border border-emerald-200 text-xs text-emerald-900 space-y-1">
            <div><b>ใบเสนอราคา:</b> #${q.id}</div>
            <div><b>ฟิล์ม:</b> ${q.film_name || '-'}</div>
            <div><b>ยอดใบเสนอราคา:</b> <b class="text-emerald-700 text-sm">฿${(q.grand_total || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}</b></div>
            <div class="text-[11px] text-emerald-700 pt-1">*ระบบจะสร้างโปรเจกต์ใหม่และบันทึกยอดใบเสนอราคานี้เข้าในขั้นตอนที่ 3 (ใบเสนอราคา) ของโปรเจกต์ให้อัตโนมัติ</div>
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
    const noteText = `ฟิล์ม: ${q.film_name || '-'} | จากใบเสนอราคา #${q.id} (ยอด ฿${(q.grand_total || 0).toLocaleString('th-TH')})${q.customer_address ? ` | ที่อยู่: ${q.customer_address}` : ''}`;

    const { error } = await supabase.from('projects').insert({
      id: projId,
      name: formValues.name,
      customer_name: q.customer_name || formValues.name,
      tel: formValues.tel,
      note: noteText,
      status: 'เสนอราคา'
    });

    if (error) {
      Swal.fire('ผิดพลาด', error.message, 'error');
      return;
    }

    const todayStr = new Date().toISOString().split('T')[0];

    // Insert Step 3: ใบเสนอราคา into project_transactions
    await supabase.from('project_transactions').insert({
      id: 'TR' + Date.now(),
      project_id: projId,
      stage_name: 'ใบเสนอราคา',
      detail: `ใบเสนอราคา #${q.id}${q.film_name ? ` (${q.film_name})` : ''}`,
      amount: Number(q.grand_total) || 0,
      type: '',
      is_cost: false,
      created_by: user?.name || 'Admin',
      action_date: q.quote_date || todayStr
    });

    // Update quotation status to 'ส่งแล้ว'
    await supabase.from('film_quotations').update({ status: 'ส่งแล้ว', updated_at: new Date().toISOString() }).eq('id', q.id);

    // Log quotation -> project link
    await supabase.from('app_logs').insert({
      action_by: user?.name || 'Admin',
      action_type: 'QUOTE_TO_PROJECT',
      description: JSON.stringify({ quote_id: q.id, project_id: projId, project_name: formValues.name }),
      ref_id: q.id
    });

    await Swal.fire({
      title: 'สร้างโปรเจกต์สำเร็จ!',
      text: `สร้างโปรเจกต์ "${formValues.name}" พร้อมเชื่อมข้อมูลใบเสนอราคาเรียบร้อยแล้ว`,
      icon: 'success',
      timer: 1800,
      showConfirmButton: false
    });
    router.push(`/projects/${projId}`);
  };

  const statusColor = (s: string) => {
    if (s === 'ส่งแล้ว') return 'bg-emerald-100 text-emerald-700 border-emerald-200';
    if (s === 'ยกเลิก') return 'bg-red-100 text-red-600 border-red-200';
    return 'bg-amber-100 text-amber-700 border-amber-200';
  };

  const statusIcon = (s: string) => {
    if (s === 'ส่งแล้ว') return <CheckCircle weight="fill" className="text-emerald-500 text-sm" />;
    if (s === 'ยกเลิก') return <XCircle weight="fill" className="text-red-500 text-sm" />;
    return <Clock weight="fill" className="text-amber-500 text-sm" />;
  };

  const filtered = quotations.filter(
    q =>
      (q.customer_name || '').toLowerCase().includes(search.toLowerCase()) ||
      (q.film_name || '').toLowerCase().includes(search.toLowerCase()) ||
      (q.id || '').toLowerCase().includes(search.toLowerCase())
  );

  const totalValue = quotations.reduce((sum, q) => sum + (q.grand_total || 0), 0);
  const sentCount = quotations.filter(q => q.status === 'ส่งแล้ว').length;

  return (
    <div className="max-w-5xl mx-auto font-sans animate-in fade-in duration-500">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-blue-50 rounded-xl flex items-center justify-center border border-blue-100">
            <Receipt weight="fill" className="text-blue-500 text-2xl" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-black text-slate-800 tracking-tight">ใบเสนอราคา</h1>
            <p className="text-sm text-slate-400 mt-0.5 font-medium">
              จัดการใบเสนอราคาฟิล์มอาคาร • เมื่อลูกค้าตกลงสามารถกดสร้างโปรเจกต์ได้ทันที
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <Link
            href="/calculator"
            className="flex-1 sm:flex-none justify-center bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold py-2.5 px-4 rounded-xl transition flex items-center gap-1.5 text-xs sm:text-sm"
          >
            <Scissors weight="bold" /> สร้างจากประวัติคำนวณฟิล์ม
          </Link>
          <Link
            href="/quotations/create"
            className="flex-1 sm:flex-none justify-center bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-5 rounded-xl shadow-lg shadow-blue-600/20 transition flex items-center gap-2 text-xs sm:text-sm hover:-translate-y-0.5"
          >
            <Plus weight="bold" /> สร้างใบเสนอราคาใหม่
          </Link>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3 mb-6">
        <div className="bg-white rounded-xl p-3.5 sm:p-4 shadow-sm border border-slate-100 flex items-center gap-2.5 sm:gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 bg-blue-50 rounded-xl flex items-center justify-center border border-blue-100 shrink-0">
            <ChartBar weight="duotone" className="text-blue-500" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate">ทั้งหมด</div>
            <div className="text-base sm:text-lg font-black text-slate-800 leading-none mt-0.5">{quotations.length}</div>
          </div>
        </div>
        <div className="bg-white rounded-xl p-3.5 sm:p-4 shadow-sm border border-slate-100 flex items-center gap-2.5 sm:gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 bg-emerald-50 rounded-xl flex items-center justify-center border border-emerald-100 shrink-0">
            <CheckCircle weight="duotone" className="text-emerald-500" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate">ส่งแล้ว / อนุมัติ</div>
            <div className="text-base sm:text-lg font-black text-emerald-600 leading-none mt-0.5">{sentCount}</div>
          </div>
        </div>
        <div className="col-span-2 sm:col-span-1 bg-white rounded-xl p-3.5 sm:p-4 shadow-sm border border-slate-100 flex items-center gap-2.5 sm:gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 bg-purple-50 rounded-xl flex items-center justify-center border border-purple-100 shrink-0">
            <CurrencyDollar weight="duotone" className="text-purple-500" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider truncate">มูลค่ารวม</div>
            <div className="text-base sm:text-lg font-black text-slate-800 leading-none mt-0.5 truncate">
              ฿{new Intl.NumberFormat('th-TH').format(totalValue)}
            </div>
          </div>
        </div>
      </div>

      {/* SEARCH */}
      <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 mb-6">
        <div className="relative">
          <MagnifyingGlass className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-11 pr-4 py-3 rounded-xl border border-slate-200 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100 text-sm transition"
            placeholder="ค้นหาชื่อลูกค้า, ชื่อฟิล์ม, เลขที่ใบเสนอราคา..."
          />
        </div>
      </div>

      {/* LIST */}
      {loading ? (
        <div className="text-center py-20">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-3"></div>
          <span className="text-slate-400 font-bold">กำลังโหลด...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-3xl border border-slate-200 shadow-sm">
          <Receipt weight="thin" className="text-7xl text-slate-200 mx-auto mb-4" />
          <p className="text-slate-400 font-bold text-lg">ยังไม่มีใบเสนอราคา</p>
          <p className="text-slate-300 text-sm mt-1">กดปุ่ม &ldquo;สร้างใบเสนอราคาใหม่&rdquo; เพื่อเริ่มต้น</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(q => {
            const linkedProj = projectLinkMap[q.id];
            return (
              <div
                key={q.id}
                className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 hover:shadow-md hover:border-blue-200 transition-all flex flex-col sm:flex-row sm:items-center gap-4 group"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                    <span className="text-xs font-mono text-slate-400 bg-slate-50 px-2 py-0.5 rounded-md border border-slate-100">
                      {q.id}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border flex items-center gap-1 ${statusColor(
                        q.status
                      )}`}
                    >
                      {statusIcon(q.status)} {q.status}
                    </span>
                    {linkedProj && (
                      <Link
                        href={`/projects/${linkedProj.project_id}`}
                        className="text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-0.5 rounded-full flex items-center gap-1 hover:bg-blue-100 transition"
                      >
                        <Briefcase weight="fill" /> ดูโปรเจกต์ ({linkedProj.project_name}) →
                      </Link>
                    )}
                  </div>
                  <h3 className="font-bold text-slate-800 truncate text-base group-hover:text-blue-600 transition">
                    {q.customer_name || '(ไม่ระบุชื่อ)'}
                  </h3>
                  <p className="text-sm text-slate-400 truncate mt-0.5 flex items-center gap-1.5">
                    <span className="text-blue-600 bg-blue-50 px-2 py-0.5 rounded text-[11px] font-semibold">
                      {q.film_name || '-'}
                    </span>
                    <span className="text-slate-300">•</span>
                    <span className="flex items-center gap-1 text-xs">
                      <Clock className="text-[11px]" />
                      {q.quote_date
                        ? new Date(q.quote_date).toLocaleDateString('th-TH', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric'
                          })
                        : '-'}
                    </span>
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mb-0.5">ยอดรวม</p>
                  <p className="text-xl font-black text-slate-800">
                    ฿{(q.grand_total || 0).toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  <button
                    onClick={() => handleConvertToProject(q)}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2.5 rounded-xl transition font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs"
                    title="ลูกค้าตกลงทำ — สร้างโปรเจกต์จากใบเสนอราคานี้"
                  >
                    <Briefcase weight="fill" className="text-sm" /> สร้างโปรเจกต์
                  </button>
                  <Link
                    href={`/quotations/create?id=${q.id}`}
                    className="bg-blue-50 hover:bg-blue-100 text-blue-600 p-2.5 rounded-xl transition border border-blue-100 hover:border-blue-200 flex items-center justify-center"
                    title="ดู/แก้ไข"
                  >
                    <Eye weight="bold" />
                  </Link>
                  <button
                    onClick={() => deleteQuotation(q.id)}
                    className="bg-red-50 hover:bg-red-100 text-red-500 p-2.5 rounded-xl transition border border-red-100 hover:border-red-200 cursor-pointer flex items-center justify-center"
                    title="ลบ"
                  >
                    <Trash weight="bold" />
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
