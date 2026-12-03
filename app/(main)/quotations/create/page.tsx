'use client';
import React, { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Script from 'next/script';
import {
  ArrowLeft,
  Plus,
  Trash,
  DownloadSimple,
  FloppyDisk,
  Receipt,
  Scissors,
  Briefcase,
  CurrencyDollar,
  ArrowsInLineVertical,
  ListBullets,
  X
} from '@phosphor-icons/react';
import { supabase } from '@/lib/supabase';
import Swal from 'sweetalert2';
import Link from 'next/link';
import { useAuth } from '@/components/AuthProvider';

interface QuoteItem {
  id: string;
  description: string;
  unit: string;
  qty: number;
  unit_price: number;
  amount: number;
}

interface FilmGroup {
  id: string;
  filmName: string;
  items: QuoteItem[];
  quickPrice?: string;
}

type AreaBasis = 'pull_0' | 'pull_10' | 'pull_15' | 'pull_20' | 'used' | 'pane_ceil';
type UnitDisplayMode = 'sqft' | '1_job';

interface CalcAreaMetrics {
  totalPanes: number;
  totalLocations: number;
  totalPullLengthInch: number;
  totalPullAreaSqFt: number;
  usedAreaSqFt: number;
  paneCeilSqFt: number;
}

const computeCalcAreaMetrics = (session: any): CalcAreaMetrics => {
  const rollWidth = Number(session?.roll_width) || 60;
  const canRotate = session?.can_rotate !== false;
  const isCm = session?.unit === 'cm';

  let rawItems: any[] = [];
  let totalPanes = 0;
  let paneCeilSqFt = 0;
  let rawItemIdx = 0;

  (session?.locations || []).forEach((loc: any) => {
    const locName = loc.name || 'ไม่ระบุ';
    (loc.items || []).forEach((item: any) => {
      const name = item.name || 'กระจก';
      const inputW = parseFloat(item.w) || 0;
      const inputH = parseFloat(item.h) || 0;
      const qty = parseInt(item.qty) || 1;
      const w = isCm ? inputW / 2.54 : inputW;
      const h = isCm ? inputH / 2.54 : inputH;
      if (w > 0 && h > 0) {
        paneCeilSqFt += Math.ceil((w * h) / 144) * qty;
        const fullName = `${locName}: ${name}`;
        for (let i = 0; i < qty; i++) {
          rawItems.push({
            name: qty > 1 ? `${fullName} (#${i + 1})` : fullName,
            w,
            h,
            inputW,
            inputH,
            id: `raw_${rawItemIdx++}`
          });
        }
        totalPanes += qty;
      }
    });
  });

  if (rawItems.length === 0) {
    return {
      totalPanes: 0,
      totalLocations: (session?.locations || []).length,
      totalPullLengthInch: 0,
      totalPullAreaSqFt: 0,
      usedAreaSqFt: 0,
      paneCeilSqFt: 0
    };
  }

  let processedItems: any[] = [];
  rawItems.forEach(item => {
    const w = item.w;
    const h = item.h;
    if (!canRotate) {
      if (w <= rollWidth) processedItems.push({ ...item, finalW: w, finalH: h });
      else {
        const parts = Math.ceil(w / rollWidth);
        let rem = w;
        for (let k = 1; k <= parts; k++) {
          const tw = rem >= rollWidth ? rollWidth : rem;
          processedItems.push({ ...item, name: item.name + ` (ส่วน ${k}/${parts})`, finalW: tw, finalH: h });
          rem -= tw;
        }
      }
    } else {
      const minD = Math.min(w, h);
      const maxD = Math.max(w, h);
      if (minD > rollWidth - 10 && minD <= rollWidth && maxD > rollWidth)
        processedItems.push({ ...item, finalW: minD, finalH: maxD });
      else if (maxD > rollWidth - 10 && maxD <= rollWidth)
        processedItems.push({ ...item, finalW: maxD, finalH: minD });
      else if (minD <= rollWidth) {
        if (maxD > rollWidth || minD * 2 <= rollWidth) processedItems.push({ ...item, finalW: minD, finalH: maxD });
        else processedItems.push({ ...item, finalW: maxD, finalH: minD });
      } else {
        const parts = Math.ceil(minD / rollWidth);
        let rem = minD;
        for (let k = 1; k <= parts; k++) {
          const tw = rem >= rollWidth ? rollWidth : rem;
          processedItems.push({ ...item, name: item.name + ` (ส่วน ${k}/${parts})`, finalW: tw, finalH: maxD });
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
        if (rollWidth - shelf.usedWidth >= item.finalW) {
          const waste = rollWidth - shelf.usedWidth - item.finalW;
          const diffRatio = (shelf.height - item.finalH) / shelf.height;
          if (waste < minWaste) {
            if (diffRatio <= 0.2) {
              minWaste = waste - 1000;
              bestShelfIdx = i;
            } else {
              minWaste = waste;
              bestShelfIdx = i;
            }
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

  let totalPullLengthInch = 0;
  let totalPullAreaSqFt = 0;
  let usedAreaSqFt = 0;
  shelves.forEach(shelf => {
    const pullLength = Math.ceil(shelf.height);
    totalPullLengthInch += pullLength;
    totalPullAreaSqFt += (pullLength * rollWidth) / 144;
    shelf.columns.forEach((col: any) => {
      col.items.forEach((item: any) => {
        usedAreaSqFt += (item.finalW * item.finalH) / 144;
      });
    });
  });

  return {
    totalPanes,
    totalLocations: (session?.locations || []).length,
    totalPullLengthInch,
    totalPullAreaSqFt,
    usedAreaSqFt,
    paneCeilSqFt
  };
};

const getCalculatedSqFtByBasis = (metrics: CalcAreaMetrics, basis: AreaBasis): number => {
  switch (basis) {
    case 'pull_0':
      return Math.ceil(metrics.totalPullAreaSqFt);
    case 'pull_10':
      return Math.ceil(metrics.totalPullAreaSqFt * 1.1);
    case 'pull_15':
      return Math.ceil(metrics.totalPullAreaSqFt * 1.15);
    case 'pull_20':
      return Math.ceil(metrics.totalPullAreaSqFt * 1.2);
    case 'used':
      return Math.ceil(metrics.usedAreaSqFt);
    case 'pane_ceil':
      return Math.ceil(metrics.paneCeilSqFt);
    default:
      return Math.ceil(metrics.totalPullAreaSqFt);
  }
};

const genId = () => 'Q' + Date.now() + Math.random().toString(36).slice(2, 6);

const toThaiBahtText = (number: number) => {
  if (number === 0) return 'ศูนย์บาทถ้วน';
  let s = number.toFixed(2).split('.');
  let baht = s[0];
  let satang = s[1];
  const n = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
  const v = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน', 'ล้าน'];
  const readSegment = (str: string) => {
    let res = '';
    for (let i = 0; i < str.length; i++) {
      let ch = parseInt(str[i]);
      let p = str.length - i - 1;
      if (ch === 0) continue;
      if (ch === 1 && p === 0 && str.length > 1) res += 'เอ็ด';
      else if (ch === 1 && p === 1) res += '';
      else if (ch === 2 && p === 1) res += 'ยี่';
      else res += n[ch];
      res += v[p];
    }
    return res;
  };
  let res = readSegment(baht) + 'บาท';
  if (satang === '00') res += 'ถ้วน';
  else res += readSegment(satang) + 'สตางค์';
  return res;
};

export default function QuotationCreatePage() {
  const router = useRouter();
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const editId = searchParams.get('id');
  const fromCalcId = searchParams.get('from_calc');

  const [custName, setCustName] = useState('');
  const [custAddr, setCustAddr] = useState('');
  const [taxId, setTaxId] = useState('');
  const [quoteDate, setQuoteDate] = useState(new Date().toISOString().split('T')[0]);
  const [installFee, setInstallFee] = useState<number>(0);
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('ร่าง');
  const [saving, setSaving] = useState(false);

  // Linked Calculator Session Info (for detailed vs combined toggle & project linking)
  const [linkedCalcSession, setLinkedCalcSession] = useState<any>(null);
  const [calcGroupingMode, setCalcGroupingMode] = useState<'detailed' | 'combined'>('detailed');
  const [calcAreaBasis, setCalcAreaBasis] = useState<AreaBasis>('pull_0');
  const [calcUnitDisplayMode, setCalcUnitDisplayMode] = useState<UnitDisplayMode>('sqft');
  const [calcBaseRatePerSqFt, setCalcBaseRatePerSqFt] = useState<number>(0);
  const [showCalcPicker, setShowCalcPicker] = useState(false);
  const [savedCalcList, setSavedCalcList] = useState<any[]>([]);

  const [groups, setGroups] = useState<FilmGroup[]>([
    {
      id: genId(),
      filmName: '',
      items: [{ id: genId(), description: '', unit: 'ตร.ฟุต', qty: 0, unit_price: 0, amount: 0 }],
      quickPrice: ''
    }
  ]);

  useEffect(() => {
    if (editId) {
      loadQuotation(editId);
    } else if (fromCalcId) {
      loadFromCalculatorSession(fromCalcId);
    }
  }, [editId, fromCalcId]);

  const loadQuotation = async (id: string) => {
    const { data: q } = await supabase.from('film_quotations').select('*').eq('id', id).single();
    if (q) {
      setCustName(q.customer_name || '');
      setCustAddr(q.customer_address || '');
      setTaxId(q.tax_id || '');
      setQuoteDate(q.quote_date || new Date().toISOString().split('T')[0]);
      setInstallFee(q.install_fee || 0);
      setNote(q.note || '');
      setStatus(q.status || 'ร่าง');
    }
    const { data: its } = await supabase
      .from('film_quotation_items')
      .select('*')
      .eq('quotation_id', id)
      .order('item_order', { ascending: true });
    if (its && its.length > 0) {
      const groupMap = new Map<string, FilmGroup>();
      its.forEach(it => {
        const gName = it.group_name || '';
        if (!groupMap.has(gName)) {
          groupMap.set(gName, { id: genId(), filmName: gName, items: [], quickPrice: '' });
        }
        groupMap.get(gName)!.items.push({
          id: it.id,
          description: it.description,
          unit: it.unit,
          qty: it.qty,
          unit_price: it.unit_price,
          amount: it.amount
        });
      });
      const loadedGroups = Array.from(groupMap.values());
      if (loadedGroups.length > 0) setGroups(loadedGroups);
    }
  };

  // Convert a calculator session object into quote items (with area basis & unit display mode)
  const buildQuoteItemsFromCalcSession = (
    session: any,
    mode: 'detailed' | 'combined',
    ratePerSqFt = 0,
    areaBasis: AreaBasis = 'pull_0',
    unitMode: UnitDisplayMode = 'sqft'
  ): QuoteItem[] => {
    const unitLabel = session.unit === 'cm' ? 'ซม.' : 'นิ้ว';
    const metrics = computeCalcAreaMetrics(session);
    const targetTotalSqFt = getCalculatedSqFtByBasis(metrics, areaBasis);

    interface RawPaneRow {
      description: string;
      rawAreaSqFt: number;
      paneCeilAreaSqFt: number;
    }

    const rawRows: RawPaneRow[] = [];
    let sumRawArea = 0;

    (session.locations || []).forEach((loc: any) => {
      const locName = loc.name || 'ไม่ระบุตำแหน่ง';
      (loc.items || []).forEach((item: any) => {
        const inputW = parseFloat(item.w) || 0;
        const inputH = parseFloat(item.h) || 0;
        const qty = parseInt(item.qty) || 1;
        const wInch = session.unit === 'cm' ? inputW / 2.54 : inputW;
        const hInch = session.unit === 'cm' ? inputH / 2.54 : inputH;
        if (wInch > 0 && hInch > 0) {
          const rawArea = ((wInch * hInch) / 144) * qty;
          const paneCeil = Math.ceil((wInch * hInch) / 144) * qty;
          sumRawArea += rawArea;
          rawRows.push({
            description: `${locName} - ${item.name || 'กระจก'} (ขนาด ${inputW} x ${inputH} ${unitLabel} จำนวน ${qty} บาน)`,
            rawAreaSqFt: rawArea,
            paneCeilAreaSqFt: paneCeil
          });
        }
      });
    });

    if (rawRows.length === 0) {
      return [{ id: genId(), description: '', unit: unitMode === '1_job' ? 'งาน' : 'ตร.ฟุต', qty: unitMode === '1_job' ? 1 : 0, unit_price: 0, amount: 0 }];
    }

    if (mode === 'combined') {
      const sqFt = targetTotalSqFt;
      const totalAmount = sqFt * ratePerSqFt;
      if (unitMode === '1_job') {
        return [
          {
            id: genId(),
            description: `งานติดตั้งฟิล์มกรองแสง (${metrics.totalPanes} บาน / ${metrics.totalLocations} ตำแหน่ง)`,
            unit: 'งาน',
            qty: 1,
            unit_price: totalAmount,
            amount: totalAmount
          }
        ];
      }
      return [
        {
          id: genId(),
          description: `งานติดตั้งฟิล์มกรองแสง (${metrics.totalPanes} บาน / ${metrics.totalLocations} ตำแหน่ง)`,
          unit: 'ตร.ฟุต',
          qty: sqFt,
          unit_price: ratePerSqFt,
          amount: totalAmount
        }
      ];
    }

    // Detailed mode: distribute targetTotalSqFt across rows (or use paneCeil directly if basis === 'pane_ceil')
    let remainingSqFt = targetTotalSqFt;
    return rawRows.map((row, idx) => {
      let rowSqFt = row.paneCeilAreaSqFt;
      if (areaBasis !== 'pane_ceil' && sumRawArea > 0) {
        if (idx === rawRows.length - 1) {
          rowSqFt = Math.max(1, remainingSqFt);
        } else {
          rowSqFt = Math.max(1, Math.round((row.rawAreaSqFt / sumRawArea) * targetTotalSqFt));
          remainingSqFt -= rowSqFt;
        }
      }
      const rowAmount = rowSqFt * ratePerSqFt;
      if (unitMode === '1_job') {
        return {
          id: genId(),
          description: row.description,
          unit: 'งาน',
          qty: 1,
          unit_price: rowAmount,
          amount: rowAmount
        };
      }
      return {
        id: genId(),
        description: row.description,
        unit: 'ตร.ฟุต',
        qty: rowSqFt,
        unit_price: ratePerSqFt,
        amount: rowAmount
      };
    });
  };

  const applyCalcSessionToForm = (session: any) => {
    setLinkedCalcSession(session);
    if (!custName.trim() && session.name) {
      setCustName(session.name);
    }
    const defaultMode: 'detailed' | 'combined' = 'combined';
    const defaultBasis: AreaBasis = 'pull_0';
    const defaultUnitMode: UnitDisplayMode = 'sqft';
    setCalcGroupingMode(defaultMode);
    setCalcAreaBasis(defaultBasis);
    setCalcUnitDisplayMode(defaultUnitMode);
    setCalcBaseRatePerSqFt(0);

    const items = buildQuoteItemsFromCalcSession(session, defaultMode, 0, defaultBasis, defaultUnitMode);
    setGroups([
      {
        id: genId(),
        filmName: session.film_code ? `ติดตั้งฟิล์มกรองแสง รุ่น ${session.film_code}` : '',
        items,
        quickPrice: ''
      }
    ]);
  };

  const loadFromCalculatorSession = async (calcId: string) => {
    // 1. Try calculator_sessions
    const { data: session } = await supabase.from('calculator_sessions').select('*').eq('id', calcId).maybeSingle();
    if (session) {
      applyCalcSessionToForm(session);
      return;
    }

    // 2. Fallback: Try app_logs
    const { data: logData } = await supabase
      .from('app_logs')
      .select('*')
      .eq('action_type', 'CALC_SESSION')
      .eq('ref_id', calcId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (logData && logData.description) {
      try {
        const parsed = JSON.parse(logData.description);
        applyCalcSessionToForm(parsed);
      } catch {}
    }
  };

  const openCalcSessionPicker = async () => {
    const [csRes, logRes] = await Promise.all([
      supabase.from('calculator_sessions').select('*').order('updated_at', { ascending: false }),
      supabase.from('app_logs').select('*').eq('action_type', 'CALC_SESSION').order('created_at', { ascending: false })
    ]);
    const merged = new Map<string, any>();
    (csRes.data || []).forEach((r: any) => merged.set(r.id, r));
    (logRes.data || []).forEach((r: any) => {
      try {
        const parsed = JSON.parse(r.description || '{}');
        const sid = parsed.id || r.ref_id;
        if (sid && !merged.has(sid)) merged.set(sid, { ...parsed, id: sid });
      } catch {}
    });
    setSavedCalcList(Array.from(merged.values()));
    setShowCalcPicker(true);
  };

  // GROUP OPERATIONS
  const addGroup = () => {
    setGroups([
      ...groups,
      {
        id: genId(),
        filmName: '',
        items: [{ id: genId(), description: '', unit: 'ตร.ฟุต', qty: 0, unit_price: 0, amount: 0 }],
        quickPrice: ''
      }
    ]);
  };

  const removeGroup = (gId: string) => {
    if (groups.length <= 1) return;
    setGroups(groups.filter(g => g.id !== gId));
  };

  const updateGroupFilmName = (gId: string, val: string) => {
    setGroups(groups.map(g => (g.id === gId ? { ...g, filmName: val } : g)));
  };

  const applyQuickPriceToGroup = (gId: string, priceVal: number) => {
    const isLinkedFirstGroup = Boolean(linkedCalcSession && groups[0]?.id === gId);
    if (isLinkedFirstGroup) {
      setCalcBaseRatePerSqFt(priceVal);
      const newItems = buildQuoteItemsFromCalcSession(
        linkedCalcSession,
        calcGroupingMode,
        priceVal,
        calcAreaBasis,
        calcUnitDisplayMode
      );
      setGroups(prev => prev.map((g, idx) => (idx === 0 ? { ...g, items: newItems } : g)));
      return;
    }

    setGroups(
      groups.map(g => {
        if (g.id !== gId) return g;
        return {
          ...g,
          items: g.items.map(it => ({
            ...it,
            unit_price: priceVal,
            amount: (it.qty || 0) * priceVal
          }))
        };
      })
    );
  };

  const updateLinkedCalcOptions = (
    nextMode: 'detailed' | 'combined',
    nextBasis: AreaBasis,
    nextUnitMode: UnitDisplayMode
  ) => {
    setCalcGroupingMode(nextMode);
    setCalcAreaBasis(nextBasis);
    setCalcUnitDisplayMode(nextUnitMode);

    if (!linkedCalcSession) {
      // Even without a linked calc session, allow toggling unit display mode for existing rows
      setGroups(prev =>
        prev.map(g => ({
          ...g,
          items: g.items.map(it => {
            if (nextUnitMode === '1_job') {
              const currentTotal = (it.qty || 0) * (it.unit_price || 0);
              return {
                ...it,
                unit: 'งาน',
                qty: 1,
                unit_price: currentTotal || it.unit_price || 0,
                amount: currentTotal || it.unit_price || 0
              };
            }
            return {
              ...it,
              unit: it.unit === 'งาน' ? 'ตร.ฟุต' : it.unit
            };
          })
        }))
      );
      return;
    }

    const rate =
      calcBaseRatePerSqFt ||
      parseFloat(groups[0]?.quickPrice || '0') ||
      (calcUnitDisplayMode === 'sqft' ? groups[0]?.items[0]?.unit_price || 0 : 0);

    const newItems = buildQuoteItemsFromCalcSession(linkedCalcSession, nextMode, rate, nextBasis, nextUnitMode);
    setGroups(prev => prev.map((g, idx) => (idx === 0 ? { ...g, items: newItems } : g)));
  };

  const setGroupUnitDisplayMode = (gId: string, targetUnitMode: UnitDisplayMode) => {
    if (linkedCalcSession && groups[0]?.id === gId) {
      updateLinkedCalcOptions(calcGroupingMode, calcAreaBasis, targetUnitMode);
      return;
    }
    setGroups(prev =>
      prev.map(g => {
        if (g.id !== gId) return g;
        return {
          ...g,
          items: g.items.map(it => {
            if (targetUnitMode === '1_job') {
              const currentAmount = (it.qty || 0) * (it.unit_price || 0);
              return {
                ...it,
                unit: 'งาน',
                qty: 1,
                unit_price: currentAmount || it.unit_price || 0,
                amount: currentAmount || it.unit_price || 0
              };
            }
            const qPrice = parseFloat(g.quickPrice || '0') || 0;
            const currentAmount = it.amount || 0;
            const inferredQty = qPrice > 0 && currentAmount > 0 ? Math.round(currentAmount / qPrice) : it.qty || 0;
            const nextPrice = qPrice > 0 ? qPrice : it.unit_price || 0;
            return {
              ...it,
              unit: 'ตร.ฟุต',
              qty: inferredQty,
              unit_price: nextPrice,
              amount: inferredQty * nextPrice
            };
          })
        };
      })
    );
  };

  // ITEM OPERATIONS
  const addItem = (gId: string) => {
    setGroups(
      groups.map(g =>
        g.id === gId
          ? {
              ...g,
              items: [...g.items, { id: genId(), description: '', unit: 'ตร.ฟุต', qty: 0, unit_price: 0, amount: 0 }]
            }
          : g
      )
    );
  };

  const removeItem = (gId: string, iId: string) => {
    setGroups(
      groups.map(g => {
        if (g.id !== gId) return g;
        if (g.items.length <= 1) return g;
        return { ...g, items: g.items.filter(i => i.id !== iId) };
      })
    );
  };

  const updateItem = (gId: string, iId: string, field: keyof QuoteItem, value: any) => {
    setGroups(
      groups.map(g => {
        if (g.id !== gId) return g;
        return {
          ...g,
          items: g.items.map(i => {
            if (i.id !== iId) return i;
            const updated = { ...i, [field]: value };
            if (field === 'qty' || field === 'unit_price') {
              updated.amount = (updated.qty || 0) * (updated.unit_price || 0);
            }
            return updated;
          })
        };
      })
    );
  };

  const allItems = groups.flatMap(g => g.items);
  const subtotal = allItems.reduce((s, i) => s + (i.amount || 0), 0);
  const grandTotal = subtotal + (installFee || 0);

  const persistQuotation = async (overrideStatus?: string): Promise<string | null> => {
    if (!custName.trim()) {
      Swal.fire('กรุณากรอกชื่อลูกค้า', '', 'warning');
      return null;
    }
    setSaving(true);
    const qId = editId || 'QT' + Date.now();
    const quotationData = {
      id: qId,
      customer_name: custName,
      customer_address: custAddr,
      tax_id: taxId,
      film_name: groups
        .map(g => g.filmName)
        .filter(Boolean)
        .join(', '),
      quote_date: quoteDate,
      install_fee: installFee,
      grand_total: grandTotal,
      note: note,
      status: overrideStatus || status,
      updated_at: new Date().toISOString()
    };

    if (editId) {
      await supabase.from('film_quotations').update(quotationData).eq('id', editId);
      await supabase.from('film_quotation_items').delete().eq('quotation_id', editId);
    } else {
      await supabase.from('film_quotations').insert({ ...quotationData, created_at: new Date().toISOString() });
    }

    let order = 1;
    const itemsToInsert: any[] = [];
    groups.forEach(g => {
      g.items.forEach(it => {
        itemsToInsert.push({
          quotation_id: qId,
          item_order: order++,
          group_name: g.filmName,
          description: it.description,
          unit: it.unit,
          qty: it.qty,
          unit_price: it.unit_price,
          amount: it.amount
        });
      });
    });
    await supabase.from('film_quotation_items').insert(itemsToInsert);
    setSaving(false);
    return qId;
  };

  const saveQuotation = async () => {
    const qId = await persistQuotation();
    if (!qId) return;
    Swal.fire('บันทึกสำเร็จ!', '', 'success');
    if (!editId) router.push(`/quotations/create?id=${qId}`);
  };

  const handleConvertToProject = async () => {
    const qId = await persistQuotation('ส่งแล้ว');
    if (!qId) return;

    const filmDesc = groups
      .map(g => g.filmName)
      .filter(Boolean)
      .join(', ');

    const { value: formValues } = await Swal.fire({
      title: '🚀 ลูกค้าตกลงทำ (สร้างโปรเจกต์ติดตั้ง)',
      html: `
        <div class="text-left space-y-3 mt-2 text-sm">
          <div>
            <label class="block text-xs font-bold text-slate-600 mb-1">ชื่อโปรเจกต์ / ลูกค้า *</label>
            <input id="swal-proj-name" class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 font-bold" value="${custName}" placeholder="ระบุชื่อโปรเจกต์..." />
          </div>
          <div>
            <label class="block text-xs font-bold text-slate-600 mb-1">เบอร์โทรลูกค้า</label>
            <input id="swal-proj-tel" class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5" placeholder="08x-xxx-xxxx" />
          </div>
          <div class="bg-emerald-50 p-3 rounded-xl border border-emerald-200 text-xs text-emerald-900 space-y-1">
            <div><b>ใบเสนอราคา:</b> #${qId}</div>
            <div><b>รายการฟิล์ม:</b> ${filmDesc || '-'}</div>
            <div><b>ยอดใบเสนอราคารวม:</b> <b class="text-emerald-700 text-sm">฿${grandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</b></div>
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
    const noteText = `ฟิล์ม: ${filmDesc || '-'} | จากใบเสนอราคา #${qId} (ยอด ฿${grandTotal.toLocaleString('th-TH')})${custAddr ? ` | ที่อยู่: ${custAddr}` : ''}`;

    const { error } = await supabase.from('projects').insert({
      id: projId,
      name: formValues.name,
      customer_name: custName,
      tel: formValues.tel,
      note: noteText,
      status: 'เสนอราคา'
    });

    if (error) {
      Swal.fire('ผิดพลาด', error.message, 'error');
      return;
    }

    const todayStr = new Date().toISOString().split('T')[0];

    // If linked to a calculator session, also insert Step 2: ใบตัดฟิล์ม
    if (linkedCalcSession) {
      await supabase.from('project_transactions').insert({
        id: 'TR' + Date.now() + '_CUT',
        project_id: projId,
        stage_name: 'ใบตัดฟิล์ม',
        detail: `ใบตัดฟิล์ม ${linkedCalcSession.film_code || filmDesc || ''} (#${linkedCalcSession.id})`,
        amount: 0,
        type: '',
        is_cost: false,
        created_by: user?.name || 'Admin',
        action_date: todayStr
      });
    }

    // Insert Step 3: ใบเสนอราคา into project_transactions
    await supabase.from('project_transactions').insert({
      id: 'TR' + (Date.now() + 1),
      project_id: projId,
      stage_name: 'ใบเสนอราคา',
      detail: `ใบเสนอราคา #${qId}${filmDesc ? ` (${filmDesc})` : ''}`,
      amount: grandTotal,
      type: '',
      is_cost: false,
      created_by: user?.name || 'Admin',
      action_date: quoteDate || todayStr
    });

    // Log quotation -> project link
    await supabase.from('app_logs').insert({
      action_by: user?.name || 'Admin',
      action_type: 'QUOTE_TO_PROJECT',
      description: JSON.stringify({ quote_id: qId, project_id: projId, project_name: formValues.name }),
      ref_id: qId
    });

    setStatus('ส่งแล้ว');

    await Swal.fire({
      title: 'สร้างโปรเจกต์สำเร็จ!',
      text: `สร้างโปรเจกต์ "${formValues.name}" พร้อมเชื่อมข้อมูลใบเสนอราคาเรียบร้อยแล้ว`,
      icon: 'success',
      timer: 1800,
      showConfirmButton: false
    });
    router.push(`/projects/${projId}`);
  };

  const generateQuote = async () => {
    // @ts-ignore
    if (typeof window === 'undefined' || !window.domtoimage) {
      Swal.fire('รอสักครู่', 'ระบบกำลังโหลดโมดูลทำเอกสาร กรุณารอสักครู่แล้วกดใหม่ครับ', 'warning');
      return;
    }
    Swal.fire({ title: 'กำลังเตรียมเอกสาร...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    try {
      const el = document.getElementById('quote-print-template');
      if (!el) throw new Error('Template not found');
      el.style.position = 'fixed';
      el.style.left = '0';
      el.style.top = '0';
      el.style.zIndex = '-1';
      el.style.opacity = '1';

      el.style.transform = 'scale(2)';
      el.style.transformOrigin = 'top left';

      await new Promise(r => setTimeout(r, 500));
      // @ts-ignore
      const iData = await window.domtoimage.toJpeg(el, {
        bgcolor: '#ffffff',
        quality: 1.0,
        width: 850 * 2,
        height: el.scrollHeight * 2
      });
      el.style.transform = '';
      el.style.position = 'absolute';
      el.style.left = '-9999px';
      el.style.zIndex = '';
      el.style.opacity = '';

      setPreviewImg(iData);
      Swal.close();
    } catch (e: any) {
      console.error(e);
      const el = document.getElementById('quote-print-template');
      if (el) {
        el.style.position = 'absolute';
        el.style.left = '-9999px';
        el.style.transform = '';
      }
      Swal.fire('ผิดพลาด', 'ไม่สามารถสร้างเอกสารได้: ' + (e.message || ''), 'error');
    }
  };

  const downloadAsPDF = () => {
    if (!previewImg) return;
    // @ts-ignore
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('p', 'mm', 'a4');
    const el = document.getElementById('quote-print-template');
    const iH = ((el?.scrollHeight || 1100) * 190) / 850;
    doc.addImage(previewImg, 'JPEG', 10, 10, 190, iH);
    doc.save(`Quotation_${custName || 'Draft'}.pdf`);
    Swal.fire({
      title: 'ดาวน์โหลดสำเร็จ',
      text: 'ระบบกำลังดาวน์โหลดไฟล์ PDF...',
      icon: 'success',
      timer: 2000,
      showConfirmButton: false
    });
  };

  const [previewImg, setPreviewImg] = useState<string | null>(null);

  let printLineNo = 0;

  return (
    <div className="max-w-4xl mx-auto font-sans pb-32">
      <Script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js" strategy="lazyOnload" />
      <Script src="https://cdnjs.cloudflare.com/ajax/libs/dom-to-image/2.6.0/dom-to-image.min.js" strategy="lazyOnload" />

      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-4">
          <Link href="/quotations" className="bg-white border border-slate-200 hover:bg-slate-50 p-3 rounded-xl transition shadow-sm">
            <ArrowLeft weight="bold" className="text-xl text-slate-600" />
          </Link>
          <div>
            <h1 className="text-2xl font-black text-slate-800">{editId ? 'แก้ไขใบเสนอราคา' : 'สร้างใบเสนอราคาใหม่'}</h1>
            {editId && <p className="text-xs text-slate-400 font-mono">{editId}</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={openCalcSessionPicker}
            className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold px-3.5 py-2.5 rounded-xl text-xs sm:text-sm flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
          >
            <Scissors weight="bold" className="text-amber-600 text-base" /> ดึงข้อมูลจากประวัติคำนวณตัดฟิล์ม
          </button>
          <button
            type="button"
            onClick={handleConvertToProject}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2.5 rounded-xl text-xs sm:text-sm flex items-center gap-1.5 transition cursor-pointer shadow-sm"
          >
            <Briefcase weight="fill" className="text-base" /> ลูกค้าตกลง (สร้างโปรเจกต์)
          </button>
        </div>
      </div>

      {/* LINKED CALCULATOR SESSION BANNER */}
      {linkedCalcSession && (() => {
        const metrics = computeCalcAreaMetrics(linkedCalcSession);
        const currentSqFt = getCalculatedSqFtByBasis(metrics, calcAreaBasis);
        const basisOptions: { key: AreaBasis; label: string; sub: string; sqft: number }[] = [
          { key: 'pull_0', label: 'พื้นที่ดึงรวม +0%', sub: `${metrics.totalPullAreaSqFt.toFixed(1)} ตร.ฟุต`, sqft: Math.ceil(metrics.totalPullAreaSqFt) },
          { key: 'pull_10', label: 'พื้นที่ดึงรวม +10%', sub: 'เผื่อ 10%', sqft: Math.ceil(metrics.totalPullAreaSqFt * 1.1) },
          { key: 'pull_15', label: 'พื้นที่ดึงรวม +15%', sub: 'เผื่อ 15%', sqft: Math.ceil(metrics.totalPullAreaSqFt * 1.15) },
          { key: 'pull_20', label: 'พื้นที่ดึงรวม +20%', sub: 'เผื่อ 20%', sqft: Math.ceil(metrics.totalPullAreaSqFt * 1.2) },
          { key: 'used', label: 'พื้นที่ใช้จริง', sub: `${metrics.usedAreaSqFt.toFixed(1)} ตร.ฟุต`, sqft: Math.ceil(metrics.usedAreaSqFt) }
        ];

        return (
          <div className="bg-blue-50/90 border border-blue-200 rounded-3xl p-5 mb-6 space-y-4 shadow-2xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-sm font-black text-blue-900 flex items-center gap-1.5">
                  <Scissors weight="fill" className="text-blue-600 text-base" /> ดึงข้อมูลขนาดกระจกจากแผนตัดฟิล์ม:{' '}
                  <span className="underline">{linkedCalcSession.name}</span> ({linkedCalcSession.film_code || 'ไม่ระบุรหัส'})
                </div>
                <p className="text-xs text-blue-700 mt-1">
                  หน้ากว้างม้วน {linkedCalcSession.roll_width || 60}&quot; • กระจกทั้งหมด <b>{metrics.totalPanes} บาน</b> • พื้นที่ดึงรวม{' '}
                  <b>{metrics.totalPullAreaSqFt.toFixed(1)} ตร.ฟุต</b> • ใช้จริง <b>{metrics.usedAreaSqFt.toFixed(1)} ตร.ฟุต</b>
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => updateLinkedCalcOptions('combined', calcAreaBasis, calcUnitDisplayMode)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition cursor-pointer border ${
                    calcGroupingMode === 'combined'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-white hover:bg-blue-100 text-blue-700 border-blue-200'
                  }`}
                >
                  <ArrowsInLineVertical weight="bold" /> รวมเป็น 1 แถว
                </button>
                <button
                  type="button"
                  onClick={() => updateLinkedCalcOptions('detailed', calcAreaBasis, calcUnitDisplayMode)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition cursor-pointer border ${
                    calcGroupingMode === 'detailed'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-white hover:bg-blue-100 text-blue-700 border-blue-200'
                  }`}
                >
                  <ListBullets weight="bold" /> แยกตามห้อง/รายการ
                </button>
              </div>
            </div>

            {/* STEP 1: AREA BASIS SELECTOR */}
            <div className="bg-white/90 rounded-2xl p-3.5 border border-blue-100">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <span className="text-xs font-black text-slate-700">
                  1️⃣ เลือกฐานตารางฟุตที่ใช้คิดราคา (ปัดขึ้นเป็นจำนวนเต็ม):
                </span>
                <span className="text-xs font-black text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-lg">
                  พื้นที่คิดราคา: {currentSqFt.toLocaleString('th-TH')} ตร.ฟุต
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {basisOptions.map(opt => {
                  const active = calcAreaBasis === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => updateLinkedCalcOptions(calcGroupingMode, opt.key, calcUnitDisplayMode)}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                        active
                          ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                          : 'bg-slate-50 hover:bg-blue-50/60 text-slate-700 border-slate-200'
                      }`}
                    >
                      <div className="text-xs font-black leading-tight">{opt.label}</div>
                      <div className="mt-1 flex items-baseline justify-between gap-1">
                        <span className={`text-[10px] ${active ? 'text-blue-100' : 'text-slate-400'}`}>{opt.sub}</span>
                        <span className={`text-sm font-black ${active ? 'text-white' : 'text-blue-600'}`}>
                          {opt.sqft} <span className="text-[10px] font-bold">ตร.ฟุต</span>
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* STEP 2: UNIT DISPLAY MODE (ตร.ฟุต vs 1 งาน) */}
            <div className="bg-white/90 rounded-2xl p-3.5 border border-blue-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-black text-slate-700">
                  2️⃣ รูปแบบหน่วยที่แสดงในใบเสนอราคา:
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  เลือกได้ว่าจะแสดงจำนวน <b>ตร.ฟุต</b> ให้ลูกค้าเห็น หรือซ่อนตารางฟุตแล้วแสดงเป็น <b>1 งาน</b> (แต่ยังคำนวณยอดเงินจาก {currentSqFt} ตร.ฟุต)
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => updateLinkedCalcOptions(calcGroupingMode, calcAreaBasis, 'sqft')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black border transition cursor-pointer ${
                    calcUnitDisplayMode === 'sqft'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-slate-50 hover:bg-emerald-50 text-slate-700 border-slate-200'
                  }`}
                >
                  แสดงเป็น ตร.ฟุต ({currentSqFt} ตร.ฟุต)
                </button>
                <button
                  type="button"
                  onClick={() => updateLinkedCalcOptions(calcGroupingMode, calcAreaBasis, '1_job')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-black border transition cursor-pointer ${
                    calcUnitDisplayMode === '1_job'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-slate-50 hover:bg-emerald-50 text-slate-700 border-slate-200'
                  }`}
                >
                  ไม่ใส่ ตร.ฟุต (ใช้คำว่า 1 งาน)
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* CUSTOMER INFO */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 mb-6">
        <h3 className="text-lg font-bold text-slate-800 border-l-4 border-blue-500 pl-3 mb-5">ข้อมูลลูกค้า</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-bold text-slate-500 block mb-1">
              ชื่อลูกค้า / บริษัท <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={custName}
              onChange={e => setCustName(e.target.value)}
              className="w-full border border-slate-200 p-3 rounded-xl outline-none focus:border-blue-400"
              placeholder="บจก. เอบีซี"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-500 block mb-1">วันที่</label>
            <input
              type="date"
              value={quoteDate}
              onChange={e => setQuoteDate(e.target.value)}
              className="w-full border border-slate-200 p-3 rounded-xl outline-none focus:border-blue-400"
            />
          </div>
          <div className="md:col-span-2">
            <label className="text-xs font-bold text-slate-500 block mb-1">ที่อยู่</label>
            <input
              type="text"
              value={custAddr}
              onChange={e => setCustAddr(e.target.value)}
              className="w-full border border-slate-200 p-3 rounded-xl outline-none focus:border-blue-400"
              placeholder="99/99 ถ.สุขุมวิท..."
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-500 block mb-1">เลขประจำตัวผู้เสียภาษี</label>
            <input
              type="text"
              value={taxId}
              onChange={e => setTaxId(e.target.value)}
              className="w-full border border-slate-200 p-3 rounded-xl outline-none focus:border-blue-400"
              placeholder="0125564012932"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-500 block mb-1">สถานะ</label>
            <select
              value={status}
              onChange={e => setStatus(e.target.value)}
              className="w-full border border-slate-200 p-3 rounded-xl outline-none focus:border-blue-400 bg-white"
            >
              <option value="ร่าง">ร่าง</option>
              <option value="ส่งแล้ว">ส่งแล้ว</option>
              <option value="ยกเลิก">ยกเลิก</option>
            </select>
          </div>
        </div>
      </div>

      {/* NOTE */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 mb-6">
        <h3 className="text-lg font-bold text-slate-800 border-l-4 border-emerald-500 pl-3 mb-5">หมายเหตุ</h3>
        <textarea
          value={note}
          onChange={e => setNote(e.target.value)}
          className="w-full border border-slate-200 p-3 rounded-xl outline-none focus:border-blue-400 h-20 resize-none"
          placeholder="1. มัดจำ 50%&#10;2. ระยะเวลาดำเนินการ 7-14 วัน"
        />
      </div>

      {/* FILM GROUPS */}
      {groups.map((group, gIdx) => {
        const isAllOneJob = group.items.length > 0 && group.items.every(it => it.unit === 'งาน' && it.qty === 1);
        const isLinkedGroup = Boolean(linkedCalcSession && gIdx === 0);
        return (
        <div key={group.id} className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 mb-6">
          <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
            <h3 className="text-lg font-bold text-slate-800 border-l-4 border-amber-500 pl-3">รายการที่ {gIdx + 1}</h3>
            <div className="flex items-center gap-2">
              <div className="bg-slate-100 p-1 rounded-xl flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setGroupUnitDisplayMode(group.id, 'sqft')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    !isAllOneJob ? 'bg-white text-blue-700 shadow-2xs' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  ใส่เป็น ตร.ฟุต
                </button>
                <button
                  type="button"
                  onClick={() => setGroupUnitDisplayMode(group.id, '1_job')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                    isAllOneJob ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  ไม่ใส่ ตร.ฟุต (ใช้ 1 งาน)
                </button>
              </div>
              {groups.length > 1 && (
                <button
                  onClick={() => removeGroup(group.id)}
                  className="text-red-400 hover:text-red-600 hover:bg-red-50 p-2 rounded-xl transition text-sm flex items-center gap-1"
                  title="ลบกลุ่มนี้"
                >
                  <Trash weight="bold" /> ลบกลุ่ม
                </button>
              )}
            </div>
          </div>

          {/* Film Name & Quick Price Setter for this group */}
          <div className="mb-4 bg-blue-50/50 p-4 rounded-xl border border-blue-100 grid md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-8">
              <label className="text-xs font-bold text-slate-500 block mb-1">🏷️ ชื่อฟิล์ม / รายละเอียดงาน</label>
              <input
                type="text"
                value={group.filmName}
                onChange={e => updateGroupFilmName(group.id, e.target.value)}
                className="w-full border border-blue-200 p-2.5 rounded-xl outline-none focus:border-blue-400 bg-white font-bold text-blue-900 text-sm"
                placeholder="เช่น ฟิล์มอาคาร Wintech Film รุ่น White Matte (ตัดลาย)"
              />
            </div>
            <div className="md:col-span-4">
              <label className="text-xs font-bold text-slate-500 block mb-1">
                {isLinkedGroup
                  ? '⚡ ตั้งราคาต่อ ตร.ฟุต (คำนวณยอดตามพื้นที่ที่เลือก)'
                  : '⚡ ตั้งราคา/หน่วย ทุกแถวในกลุ่มนี้'}
              </label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  value={group.quickPrice || ''}
                  onChange={e =>
                    setGroups(groups.map(g => (g.id === group.id ? { ...g, quickPrice: e.target.value } : g)))
                  }
                  placeholder={isLinkedGroup ? 'บาท/ตร.ฟุต' : 'บาท/หน่วย'}
                  className="w-full border border-blue-200 p-2.5 rounded-xl outline-none focus:border-blue-400 bg-white font-bold text-sm text-right"
                />
                <button
                  type="button"
                  onClick={() => applyQuickPriceToGroup(group.id, parseFloat(group.quickPrice || '0') || 0)}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-3 rounded-xl text-xs whitespace-nowrap transition cursor-pointer"
                >
                  ใช้ราคานี้
                </button>
              </div>
            </div>
          </div>

          {/* Table Header */}
          <div className="hidden md:grid grid-cols-12 gap-2 text-xs font-bold text-slate-500 px-2 mb-2">
            <div className="col-span-1 text-center">#</div>
            <div className="col-span-4">รายละเอียด</div>
            <div className="col-span-2 text-center">หน่วย</div>
            <div className="col-span-1 text-center">จำนวน</div>
            <div className="col-span-2 text-center">ราคา/หน่วย</div>
            <div className="col-span-1 text-right">รวม</div>
            <div className="col-span-1"></div>
          </div>

          {/* Items */}
          <div className="space-y-3 md:space-y-2">
            {group.items.map((item, idx) => (
              <div
                key={item.id}
                className="grid grid-cols-1 md:grid-cols-12 gap-2.5 md:gap-2 bg-slate-50 rounded-2xl md:rounded-xl p-3.5 md:p-3 border border-slate-200/80 md:border-slate-100 items-center"
              >
                {/* Mobile header row inside item card */}
                <div className="flex md:hidden items-center justify-between pb-1.5 border-b border-slate-200/70">
                  <span className="text-xs font-black text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-lg border border-blue-100">
                    แถวที่ #{idx + 1}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-bold text-slate-500">
                      รวม:{' '}
                      <b className="text-sm font-black text-emerald-700">
                        ฿{item.amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                      </b>
                    </span>
                    <button
                      type="button"
                      onClick={() => removeItem(group.id, item.id)}
                      className="text-red-500 bg-red-50 hover:bg-red-100 p-1.5 rounded-lg transition disabled:opacity-30"
                      disabled={group.items.length <= 1}
                    >
                      <Trash weight="bold" className="text-sm" />
                    </button>
                  </div>
                </div>

                <div className="col-span-1 text-center font-bold text-slate-400 hidden md:block">{idx + 1}</div>
                <div className="col-span-4">
                  <label className="block md:hidden text-[11px] font-bold text-slate-400 mb-1">รายละเอียด</label>
                  <input
                    type="text"
                    value={item.description}
                    onChange={e => updateItem(group.id, item.id, 'description', e.target.value)}
                    className="w-full border border-slate-200 p-2.5 md:p-2 rounded-xl md:rounded-lg text-sm outline-none focus:border-blue-400 bg-white font-medium"
                    placeholder="เช่น ห้อง COO ขนาด 2.80 x 0.75 เมตร"
                  />
                </div>

                {/* Mobile 3-col subgrid for Unit, Qty, Unit Price */}
                <div className="grid grid-cols-3 gap-2 md:contents">
                  <div className="md:col-span-2">
                    <label className="block md:hidden text-[11px] font-bold text-slate-400 mb-1">หน่วย</label>
                    <select
                      value={item.unit}
                      onChange={e => updateItem(group.id, item.id, 'unit', e.target.value)}
                      className="w-full border border-slate-200 p-2.5 md:p-2 rounded-xl md:rounded-lg text-sm outline-none focus:border-blue-400 bg-white text-center font-bold"
                    >
                      <option value="ตร.ฟุต">ตร.ฟุต</option>
                      <option value="ตร.เมตร">ตร.เมตร</option>
                      <option value="เมตร">เมตร</option>
                      <option value="ชิ้น">ชิ้น</option>
                      <option value="บาน">บาน</option>
                      <option value="งาน">งาน</option>
                    </select>
                  </div>
                  <div className="md:col-span-1">
                    <label className="block md:hidden text-[11px] font-bold text-slate-400 mb-1">จำนวน</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      value={item.qty || ''}
                      onChange={e => updateItem(group.id, item.id, 'qty', parseFloat(e.target.value) || 0)}
                      className="w-full border border-slate-200 p-2.5 md:p-2 rounded-xl md:rounded-lg text-sm outline-none focus:border-blue-400 bg-white text-center font-bold"
                      placeholder="0"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block md:hidden text-[11px] font-bold text-slate-400 mb-1">ราคา/หน่วย</label>
                    <input
                      type="number"
                      inputMode="decimal"
                      value={item.unit_price || ''}
                      onChange={e => updateItem(group.id, item.id, 'unit_price', parseFloat(e.target.value) || 0)}
                      className="w-full border border-slate-200 p-2.5 md:p-2 rounded-xl md:rounded-lg text-sm outline-none focus:border-blue-400 bg-white text-right font-bold"
                      placeholder="0.00"
                    />
                  </div>
                </div>

                <div className="col-span-1 text-right font-bold text-slate-700 text-sm hidden md:block">
                  {item.amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                </div>
                <div className="col-span-1 hidden md:flex justify-center">
                  <button
                    type="button"
                    onClick={() => removeItem(group.id, item.id)}
                    className="text-red-400 hover:text-red-600 hover:bg-red-50 p-1.5 rounded-lg transition"
                    disabled={group.items.length <= 1}
                  >
                    <Trash weight="bold" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <button
            onClick={() => addItem(group.id)}
            className="mt-3 bg-blue-50 hover:bg-blue-100 text-blue-600 font-bold py-2 px-4 rounded-xl transition text-sm flex items-center gap-1"
          >
            <Plus weight="bold" /> เพิ่มแถว
          </button>
        </div>
        );
      })}

      {/* ADD GROUP BUTTON */}
      <button
        onClick={addGroup}
        className="w-full bg-amber-50 hover:bg-amber-100 border-2 border-dashed border-amber-300 text-amber-700 font-bold py-4 rounded-2xl transition text-base flex items-center justify-center gap-2 mb-6"
      >
        <Plus weight="bold" className="text-xl" /> เพิ่มกลุ่มฟิล์ม / รายการใหม่
      </button>

      {/* TOTALS */}
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 mb-6">
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-sm text-slate-500">รวมค่าสินค้า/บริการ</span>
            <span className="font-bold text-slate-700">
              {subtotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
            </span>
          </div>
          <div className="flex justify-between items-center gap-4">
            <label className="text-sm text-slate-500 whitespace-nowrap">ค่าแรงติดตั้ง (บาท)</label>
            <input
              type="number"
              value={installFee || ''}
              onChange={e => setInstallFee(parseFloat(e.target.value) || 0)}
              className="border border-slate-200 p-2 rounded-lg text-sm outline-none focus:border-blue-400 w-40 text-right"
              placeholder="0"
            />
          </div>
          <div className="flex justify-between items-center bg-emerald-50 p-4 rounded-xl border border-emerald-200">
            <span className="font-black text-emerald-800 text-lg">รวมราคาทั้งสิ้น</span>
            <span className="font-black text-emerald-800 text-2xl">
              ฿{grandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
            </span>
          </div>
          <p className="text-center text-sm text-slate-500 italic">({toThaiBahtText(grandTotal)})</p>
        </div>
      </div>

      {/* ACTION BUTTONS (BOTTOM BAR — iPhone Safe Area Ready) */}
      <div
        className="fixed md:bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md p-2.5 md:p-4 grid grid-cols-3 md:flex md:flex-wrap md:justify-center items-center gap-1.5 md:gap-3 z-40 border-t border-slate-200 shadow-[0_-8px_30px_rgba(15,23,42,0.08)] md:pl-72"
        style={{ bottom: 'calc(68px + env(safe-area-inset-bottom, 0px))' }}
      >
        <button
          onClick={saveQuotation}
          disabled={saving}
          className="bg-blue-600 hover:bg-blue-700 active:scale-95 text-white px-2.5 md:px-5 py-2.5 md:py-3 rounded-xl font-bold shadow-md shadow-blue-200 transition flex justify-center items-center gap-1.5 text-xs sm:text-sm disabled:opacity-50 cursor-pointer"
        >
          <FloppyDisk weight="bold" className="text-base shrink-0" />
          <span className="truncate">{saving ? 'บันทึก...' : 'บันทึก'}</span>
        </button>
        <button
          onClick={generateQuote}
          className="bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white px-2.5 md:px-5 py-2.5 md:py-3 rounded-xl font-bold shadow-md shadow-indigo-200 transition flex justify-center items-center gap-1.5 text-xs sm:text-sm cursor-pointer"
        >
          <DownloadSimple weight="bold" className="text-base shrink-0" />
          <span className="truncate">สร้าง PDF/รูป</span>
        </button>
        <button
          onClick={handleConvertToProject}
          disabled={saving}
          className="bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white px-2.5 md:px-5 py-2.5 md:py-3 rounded-xl font-bold shadow-md shadow-emerald-200 transition flex justify-center items-center gap-1.5 text-xs sm:text-sm cursor-pointer"
        >
          <Briefcase weight="fill" className="text-base shrink-0" />
          <span className="truncate">สร้างโปรเจกต์</span>
        </button>
      </div>

      {/* ==================== MODAL: PICK FROM SAVED CALCULATOR SESSIONS ==================== */}
      {showCalcPicker && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[90] flex items-center justify-center p-4"
          onClick={() => setShowCalcPicker(false)}
        >
          <div
            className="bg-white w-full max-w-lg rounded-3xl p-6 shadow-2xl max-h-[85vh] flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex justify-between items-center pb-4 border-b border-slate-100 mb-4">
              <h3 className="font-black text-lg text-slate-800 flex items-center gap-2">
                <Scissors weight="fill" className="text-amber-500" /> เลือกดึงข้อมูลจากประวัติคำนวณตัดฟิล์ม
              </h3>
              <button
                onClick={() => setShowCalcPicker(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500"
              >
                <X weight="bold" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {savedCalcList.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-sm">
                  ยังไม่มีประวัติการคำนวณตัดฟิล์มที่บันทึกไว้
                </div>
              ) : (
                savedCalcList.map(cs => {
                  const m = computeCalcAreaMetrics(cs);
                  return (
                    <div
                      key={cs.id}
                      onClick={() => {
                        applyCalcSessionToForm(cs);
                        setShowCalcPicker(false);
                        Swal.fire({
                          title: 'ดึงข้อมูลสำเร็จ!',
                          text: `นำเข้าข้อมูลขนาดกระจกจาก "${cs.name}" เรียบร้อยแล้ว`,
                          icon: 'success',
                          timer: 1400,
                          showConfirmButton: false
                        });
                      }}
                      className="p-3.5 rounded-2xl border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 transition cursor-pointer flex justify-between items-center gap-3"
                    >
                      <div>
                        <div className="font-bold text-slate-800 text-sm">{cs.name || '(ไม่ระบุชื่อ)'}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          ฟิล์ม: <span className="text-blue-600 font-semibold">{cs.film_code || '-'}</span> •{' '}
                          {m.totalPanes} บาน ({m.totalLocations} ตำแหน่ง)
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap gap-2">
                          <span className="bg-blue-50 text-blue-700 font-bold px-2 py-0.5 rounded-md border border-blue-100">
                            ดึงรวม: {m.totalPullAreaSqFt.toFixed(1)} ตร.ฟุต
                          </span>
                          <span className="bg-emerald-50 text-emerald-700 font-bold px-2 py-0.5 rounded-md border border-emerald-100">
                            ใช้จริง: {m.usedAreaSqFt.toFixed(1)} ตร.ฟุต
                          </span>
                        </div>
                      </div>
                      <span className="text-xs font-bold bg-blue-600 text-white px-3 py-1.5 rounded-xl shrink-0">เลือกใช้ →</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== HIDDEN A4 PRINT TEMPLATE ==================== */}
      <div id="quote-print-template" className="bg-white p-10 w-[850px] absolute left-[-9999px] font-sans">
        <div className="text-right mb-6">
          <h2 className="text-3xl font-black mb-1">TOMI FILM</h2>
          <p className="text-sm">95/120 ถนนปัญญาอินทรา แขวงบางชัน เขตคลองสามวา กทม. 10510</p>
          <p className="text-sm">Mobile: 064-1792417</p>
        </div>
        <h1 className="text-xl font-bold underline mb-4">ใบเสนอราคา</h1>
        <table className="w-full border-collapse border border-black text-sm mb-6">
          <tbody>
            <tr>
              <td className="border border-black p-2 w-[12%] font-bold">ลูกค้า:</td>
              <td className="border border-black p-2 w-[58%]">{custName}</td>
              <td className="border border-black p-2 w-[30%] text-center font-bold">
                วันที่ {quoteDate ? new Date(quoteDate).toLocaleDateString('th-TH') : '-'}
              </td>
            </tr>
            <tr>
              <td className="border border-black p-2 font-bold">ที่อยู่:</td>
              <td colSpan={2} className="border border-black p-2">
                {custAddr}
              </td>
            </tr>
            {taxId && (
              <tr>
                <td className="border border-black p-2 font-bold whitespace-nowrap">เลขผู้เสียภาษี:</td>
                <td colSpan={2} className="border border-black p-2">
                  {taxId}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <table className="w-full border-collapse border border-black text-sm text-center mb-6">
          <thead>
            <tr className="font-bold border-b border-black">
              <th className="border border-black p-2 w-[8%]">
                ลำดับ
                <br />
                NO.
              </th>
              <th className="border border-black p-2 w-[42%]">
                ชื่อสินค้า/บริการ
                <br />
                DESCRIPTION
              </th>
              <th className="border border-black p-2 w-[10%]">
                หน่วย
                <br />
                UOM
              </th>
              <th className="border border-black p-2 w-[10%]">
                จำนวน
                <br />
                QTY.
              </th>
              <th className="border border-black p-2 w-[15%]">
                ราคา/หน่วย
                <br />
                UNIT PRICE
              </th>
              <th className="border border-black p-2 w-[15%]">
                จำนวนเงิน
                <br />
                AMOUNT/THB
              </th>
            </tr>
          </thead>
          <tbody>
            {(() => {
              printLineNo = 0;
              return groups.map(g => (
                <React.Fragment key={g.id}>
                  {g.filmName && (
                    <tr>
                      <td colSpan={6} className="border border-black p-2 text-left font-bold bg-slate-50">
                        {g.filmName}
                      </td>
                    </tr>
                  )}
                  {g.items.map(item => {
                    printLineNo++;
                    return (
                      <tr key={item.id}>
                        <td className="border border-black p-2">{printLineNo}</td>
                        <td className="border border-black p-2 text-left">{item.description}</td>
                        <td className="border border-black p-2">{item.unit}</td>
                        <td className="border border-black p-2">{item.qty}</td>
                        <td className="border border-black p-2">
                          {item.unit_price.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="border border-black p-2 text-right">
                          {item.amount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })}
                </React.Fragment>
              ));
            })()}
            {installFee > 0 && (
              <tr>
                <td className="border border-black p-2">{printLineNo + 1}</td>
                <td className="border border-black p-2 text-left">ค่าแรงติดตั้ง</td>
                <td className="border border-black p-2">งาน</td>
                <td className="border border-black p-2">1</td>
                <td className="border border-black p-2">
                  {installFee.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                </td>
                <td className="border border-black p-2 text-right">
                  {installFee.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                </td>
              </tr>
            )}
            <tr className="font-bold bg-slate-50">
              <td colSpan={4} className="border border-black p-3 text-center">
                {toThaiBahtText(grandTotal)}
              </td>
              <td className="border border-black p-3 text-center">รวมราคาทั้งสิ้น</td>
              <td className="border border-black p-3 text-right underline">
                {grandTotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
              </td>
            </tr>
          </tbody>
        </table>
        <div className="text-sm mb-16 whitespace-pre-line">
          {note ? (
            `หมายเหตุ: ${note}`
          ) : (
            <>
              <p>หมายเหตุ: 1. มัดจำ 50% (ชำระยอดที่เหลือวันติดตั้ง)</p>
              <p>
                &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;2.
                ระยะเวลาในการดำเนินการ 7-14 วัน ระยะเวลาในการติดตั้งขึ้นอยู่กับปริมาณงาน
              </p>
            </>
          )}
        </div>
        <div className="flex justify-end pr-10">
          <div className="text-center font-bold">
            <div className="border-b-2 border-slate-400 border-dashed w-48 mb-2"></div>
            <p>ผู้เสนอราคา</p>
          </div>
        </div>
      </div>

      {/* IMAGE PREVIEW MODAL */}
      {previewImg && (
        <div
          className="fixed inset-0 bg-black/90 z-[100] flex flex-col items-center justify-center p-4 animate-in fade-in duration-300"
          onClick={() => setPreviewImg(null)}
        >
          <div className="max-w-4xl w-full h-full flex flex-col gap-4" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center text-white">
              <h3 className="font-bold text-lg">ตัวอย่างรูปภาพ (กดค้างที่รูปเพื่อบันทึก)</h3>
              <button
                onClick={() => setPreviewImg(null)}
                className="bg-white/20 hover:bg-white/30 px-4 py-2 rounded-xl transition"
              >
                ปิด
              </button>
            </div>
            <div className="flex-1 overflow-auto bg-white rounded-2xl flex justify-center p-2 shadow-2xl no-scrollbar">
              <img src={previewImg} alt="Preview" className="max-w-none w-full h-auto object-contain" />
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={() => setPreviewImg(null)}
                className="flex-1 bg-white/10 text-white font-bold py-3 rounded-xl hover:bg-white/20 transition"
              >
                ยกเลิก
              </button>
              <button
                onClick={downloadAsPDF}
                className="flex-1 bg-red-600 text-white font-bold py-3 rounded-xl hover:bg-red-500 transition text-center flex items-center justify-center gap-2"
              >
                <Receipt weight="bold" /> ดาวน์โหลด PDF
              </button>
              <a
                href={previewImg}
                download={`Quotation_${custName || 'Draft'}.jpg`}
                className="flex-1 bg-blue-600 text-white font-bold py-3 rounded-xl hover:bg-blue-500 transition text-center flex items-center justify-center gap-2"
              >
                <DownloadSimple weight="bold" /> ดาวน์โหลด รูปภาพ
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
