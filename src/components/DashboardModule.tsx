// src/components/DashboardModule.tsx
'use client';

import React, { useState, useEffect } from 'react';
import { 
  Layout, FileCheck, Plus, Search, X, ChevronDown, 
  CheckCircle, Car, Share2, Check, Calendar, Building2
} from 'lucide-react';
import { 
  Vehicle, DatabaseEntry, SystemSettings, Payment, CrossBorderTask 
} from '@/types';
import { Firestore, doc, updateDoc } from 'firebase/firestore';

import SmartNewsTicker from '@/components/SmartNewsTicker';
import SmartNotificationCenter from '@/components/SmartNotificationCenter';

// --- 財務精度與輔助格式化工具 ---
// ★ 消除 JavaScript IEEE-754 浮點數加減誤差（精確至小數點後兩位）
const roundMoney = (val: number) => Math.round(((val || 0) + Number.EPSILON) * 100) / 100;

const formatCurrency = (amount: number) => 
  new Intl.NumberFormat('zh-HK', { style: 'currency', currency: 'HKD', maximumFractionDigits: 0 }).format(roundMoney(amount || 0));

const getDaysRemaining = (targetDate?: string) => {
  if (!targetDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(targetDate);
  const diffTime = target.getTime() - today.getTime();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
};

// ============================================================================
// ★ 單車應收 / 應付統一計算引擎（與 VehicleFormModal.tsx 邏輯 100% 對齊）
// ============================================================================
const calcVehicleFinancials = (car: any) => {
  const basePrice = roundMoney(Number(car.price) || 0);
  const vipDiscount = roundMoney(Number(car.vipDiscount) || 0);
  const netDisplayPrice = Math.max(0, roundMoney(basePrice - vipDiscount));

  // 1. 對客附加收費（排除贈送項目 isFree）
  const salesAddonsTotal = roundMoney(
    (car.salesAddons || []).reduce((sum: number, a: any) => sum + (a.isFree ? 0 : (Number(a.amount) || 0)), 0)
  );

  // 2. 售後維修對客未收費
  const unpaidMaintCharge = roundMoney(
    (car.maintenanceRecords || []).reduce((sum: number, m: any) => sum + (m.chargeStatus !== 'Paid' ? (Number(m.charge) || 0) : 0), 0)
  );

  // 3. 車款已收總額（排除綁定中港代辦項目的專款，避免與中港待收重複抵扣）
  const carPaymentsReceived = roundMoney(
    (car.payments || [])
      .filter((p: any) => !p.relatedTaskId)
      .reduce((acc: number, p: any) => acc + (Number(p.amount) || 0), 0)
  );

  // ★ 車款待收：僅在「已訂 Reserved」或「已售 Sold」時計算，並扣除 VIP 折扣
  const isSoldOrReserved = car.status === 'Sold' || car.status === 'Reserved';
  const totalCarReceivable = roundMoney(netDisplayPrice + salesAddonsTotal + unpaidMaintCharge);
  const carReceivableBalance = isSoldOrReserved
    ? Math.max(0, roundMoney(totalCarReceivable - carPaymentsReceived))
    : 0;

  // 4. 中港代辦待收款
  const pendingCbTasks = (car.crossBorder?.tasks || []).filter(
    (t: any) => (Number(t.fee) > 0) && !(car.payments || []).some((p: any) => p.relatedTaskId === t.id)
  );
  const pendingCbTotal = roundMoney(
    pendingCbTasks.reduce((sum: number, t: any) => sum + (Number(t.fee) || 0), 0)
  );

  // 5. 進貨應付車價（欠車價）：costPrice 本身即為純買車本金，不可減去維修雜費 expenses
  const costPrice = roundMoney(Number(car.costPrice) || 0);
  const acqPaid = roundMoney(
    (car.acquisition?.payments || []).reduce((sum: number, p: any) => sum + (Number(p.amount) || 0), 0)
  );
  const acqOffset = roundMoney(Number(car.acquisition?.offsetAmount) || 0);
  const isAcqSettled = car.status === 'Withdrawn' || car.acquisition?.paymentStatus === 'Paid';
  const acqPayableBalance = isAcqSettled
    ? 0
    : Math.max(0, roundMoney(costPrice - acqPaid - acqOffset));

 
  // 6. 未付維修與雜費成本 vs 已轉行家總帳成本
  const unpaidExpsAmt = car.status === 'Withdrawn' ? 0 : roundMoney(
    (car.expenses || []).reduce((sum: number, e: any) => {
      const isUnpaid = e.status === 'Unpaid' && !e.isIncludedInPrice && e.paymentMethod !== 'Included';
      return sum + (isUnpaid ? (Number(e.amount) || 0) : 0);
    }, 0)
  );
  // ★ 新增：追蹤「已轉行家總帳 (Transferred)」的金額，避免儀表板與車輛內頁對不上
  const transferredExpsAmt = car.status === 'Withdrawn' ? 0 : roundMoney(
    (car.expenses || []).reduce((sum: number, e: any) => {
      const isTransferred = e.status === 'Transferred' && !e.isIncludedInPrice && e.paymentMethod !== 'Included';
      return sum + (isTransferred ? (Number(e.amount) || 0) : 0);
    }, 0)
  );
  const unpaidMaintCostAmt = car.status === 'Withdrawn' ? 0 : roundMoney(
    (car.maintenanceRecords || []).reduce((sum: number, m: any) => {
      return sum + (m.costStatus === 'Unpaid' ? (Number(m.cost) || 0) : 0);
    }, 0)
  );
  const totalUnpaidCost = roundMoney(unpaidExpsAmt + unpaidMaintCostAmt);

  return {
    basePrice,
    vipDiscount,
    netDisplayPrice,
    carPaymentsReceived,
    carReceivableBalance, // 對應「車款待收」
    pendingCbTotal,       // 對應「中港待收」
    acqPayableBalance,    // 對應「欠車價」
    totalUnpaidCost,      // 對應「未付成本」
    transferredExpsAmt    // ★ 新增：對應「已轉總帳」
  };
};

// ★ 核心修復 1：iOS/折疊屏終極防塌陷 Hook
// 旋轉螢幕時，瀏覽器的動畫會有 200-300ms 的過渡期。
// 我們透過連續的三次觸發，強制瀏覽器在動畫結束後，重新計算正確的 100% 寬高與 Safe Area。
function useViewportSync() {
  useEffect(() => {
    const syncViewport = () => {
      const vh = window.innerHeight * 0.01;
      document.documentElement.style.setProperty('--vh', `${vh}px`);
      document.body.style.minHeight = '100.01%';
      setTimeout(() => { document.body.style.minHeight = '100%'; }, 50);
    };

    const handleOrientationChange = () => {
      setTimeout(syncViewport, 10);
      setTimeout(syncViewport, 150);
      setTimeout(syncViewport, 350);
    };

    syncViewport();
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', handleOrientationChange);

    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', handleOrientationChange);
    };
  }, []);
}

export interface DashboardModuleProps {
  inventory: Vehicle[];
  dbEntries: DatabaseEntry[];
  settings: SystemSettings;
  staffId: string;
  currentUser: any;
  stats: {
    totalStockValue: number;
    totalReceivable: number;
    totalPayable: number;
    totalSoldThisMonth: number;
  };
  primaryImages: Record<string, string>;
  unpaidCompanyExpenses: any[];
  loopReminders: any[];
  databaseReminders: { expired: any[], soon: any[] }; 
  setActiveTab: (tab: any) => void;
  setEditingVehicle: (v: Vehicle | null) => void;
  setActiveCbVehicleId: (id: string | null) => void;
  setEditingEntry: (e: DatabaseEntry | null) => void;
  setIsDbEditing: (edit: boolean) => void;
  setShareVehicle: (v: Vehicle | null) => void;
  setShareCleanMode: (clean: boolean) => void;
  deleteVehicle: (id: string) => void;
  db: Firestore | null;
  appId: string;
  triggerSmartPrint: (htmlContent: string, title?: string) => void;
}

export default function DashboardModule({
  inventory,
  dbEntries,
  settings,
  staffId,
  currentUser,
  stats,
  primaryImages,
  unpaidCompanyExpenses,
  loopReminders,
  databaseReminders, 
  setActiveTab,
  setEditingVehicle,
  setActiveCbVehicleId,
  setEditingEntry,
  setIsDbEditing,
  setShareVehicle,
  setShareCleanMode,
  deleteVehicle,
  db,
  appId,
  triggerSmartPrint,
}: DashboardModuleProps) {
  
  // ★ 啟動防塌陷同步
  useViewportSync();

  const [isAlertExpanded, setIsAlertExpanded] = useState(false);
  const [dashMobileTab, setDashMobileTab] = useState<'instock' | 'action'>('instock');
  const [dashSearchInStock, setDashSearchInStock] = useState('');
  const [dashSearchAction, setDashSearchAction] = useState('');
  const [alertSearchTerm, setAlertSearchTerm] = useState('');

  // ============================================================================
  // 1. 戰情警報數據過濾
  // ============================================================================
  const docAlerts: any[] = [];
  
  inventory.forEach(v => {
    const anyV = v as any;
    if (anyV.licenseExpiry && anyV.licenseReminderEnabled !== false) {
      const days = getDaysRemaining(anyV.licenseExpiry);
      if (days !== null && days <= 30) {
        docAlerts.push({ id: anyV.id + '_lic', title: anyV.regMark || '未出牌', desc: '牌費到期', date: anyV.licenseExpiry, days, status: days < 0 ? 'expired' : 'soon', raw: anyV, source: 'vehicle' });
      }
    }
    if (anyV.insuranceExpiry && anyV.insuranceReminderEnabled !== false) {
      const days = getDaysRemaining(anyV.insuranceExpiry);
      if (days !== null && days <= 30) {
        docAlerts.push({ id: anyV.id + '_ins', title: anyV.regMark || '未出牌', desc: '保險到期', date: anyV.insuranceExpiry, days, status: days < 0 ? 'expired' : 'soon', raw: anyV, source: 'vehicle' });
      }
    }
    if (anyV.logistics?.inspectionPassedDate && !anyV.logistics?.registeredDate) {
      const passedDate = new Date(anyV.logistics.inspectionPassedDate);
      if (!isNaN(passedDate.getTime())) {
        const expiryDate = new Date(passedDate.setMonth(passedDate.getMonth() + 4));
        const expiryDateStr = expiryDate.toISOString().split('T')[0];
        const days = getDaysRemaining(expiryDateStr);
        if (days !== null && days <= 30) {
          docAlerts.push({ id: anyV.id + '_insp', title: anyV.regMark || '未出牌', desc: '驗車紙過期警告', date: expiryDateStr, days, status: days < 0 ? 'expired' : 'soon', raw: anyV, source: 'vehicle' });
        }
      }
    }
  });

  unpaidCompanyExpenses.forEach(exp => {
    if (exp.dueDate && exp.flow === 'OUT') {
      const days = getDaysRemaining(exp.dueDate);
      if (days !== null && days <= 30) {
        docAlerts.push({ id: exp.id, title: exp.title || '日常營運開支', desc: `[財務] ${exp.category}`, date: exp.dueDate, days, status: days < 0 ? 'expired' : 'soon', raw: exp, source: 'ledger' });
      }
    }
  });

  const cbAlerts: any[] = [];
  const cbDateFields = { 
    dateHkInsurance: '香港保險', dateReservedPlate: '留牌紙', dateBr: '商業登記 (BR)', 
    dateLicenseFee: '香港牌費', dateMainlandJqx: '內地交強險', dateMainlandSyx: '內地商業險', 
    dateClosedRoad: '禁區紙', dateApproval: '批文卡', dateMainlandLicense: '內地行駛證', 
    dateHkInspection: '香港驗車' 
  };

  inventory.forEach(v => {
    const cb = v.crossBorder;
    if (!cb) return;
    Object.entries(cbDateFields).forEach(([field, label]) => {
      const dateStr = (cb as any)?.[field];
      const reminderKey = field.replace('date', 'cb_remind_');
      const isRemind = (cb as any)?.[reminderKey] !== false;
      if (dateStr && isRemind) {
        const days = getDaysRemaining(dateStr);
        if (days !== null && days <= 30) {
          cbAlerts.push({ id: v.id + field, vehicleId: v.id, title: v.regMark || '未出牌', desc: label, date: dateStr, days, status: days < 0 ? 'expired' : 'soon', raw: v });
        }
      }
    });
  });
  cbAlerts.sort((a, b) => a.days - b.days);

  const formatDbAlert = (i: any, status: string) => {
    const raw = dbEntries.find(e => e.id === i.vid) || {} as any;
    const plate = raw.plateNoHK || raw.plateNoCN || '';
    const name = raw.name || raw.hkCompany || raw.mainlandCompany || '未命名紀錄';
    const docType = i.item.includes('-') ? i.item.split('-').pop().trim() : (raw.docType || '文件');
    
    const title = plate ? plate : name;
    const desc = plate ? `${name} (${docType})` : docType;
    return { id: i.id, title, desc, date: i.date, days: i.days, status, source: 'database', raw };
  };

  const dbAlertsToMerge = [
    ...(databaseReminders?.expired || []).map(i => formatDbAlert(i, 'expired')),
    ...(databaseReminders?.soon || []).map(i => formatDbAlert(i, 'soon'))
  ];

  const combinedDocAlerts = [...docAlerts, ...dbAlertsToMerge].sort((a,b) => a.days - b.days);

  const cbExpiredCount = cbAlerts.filter(a => a.status === 'expired').length;
  const cbSoonCount = cbAlerts.filter(a => a.status === 'soon').length;
  const docExpiredCount = combinedDocAlerts.filter(a => a.status === 'expired').length;
  const docSoonCount = combinedDocAlerts.filter(a => a.status === 'soon').length;
  const totalUrgentAlerts = cbExpiredCount + docExpiredCount + loopReminders.length;
  const totalSoonAlerts = cbSoonCount + docSoonCount;

  const alertSearchLower = alertSearchTerm.toLowerCase();
  const filteredLoop = loopReminders.filter((car: any) => !alertSearchLower || (car.regMark || '').toLowerCase().includes(alertSearchLower));
  const filteredCb = cbAlerts.filter((item: any) => !alertSearchLower || (item.title || '').toLowerCase().includes(alertSearchLower) || (item.desc || '').toLowerCase().includes(alertSearchLower));
  const filteredDoc = combinedDocAlerts.filter((item: any) => !alertSearchLower || (item.title || '').toLowerCase().includes(alertSearchLower) || (item.desc || '').toLowerCase().includes(alertSearchLower));

  // ============================================================================
  // 2. 雙欄車輛列表篩選與過濾（採用與卡片一致的 VIP 折扣與進貨本金邏輯）
  // ============================================================================
  const sortedList = [...inventory].sort((a, b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));

  const inStockCars = sortedList.filter(c => c.status === 'In Stock');
  const actionCars = sortedList.filter(c => {
    if (c.status === 'Reserved') return true;
    if (c.status === 'Sold') {
      const fin = calcVehicleFinancials(c);
      return (
        fin.carReceivableBalance > 1 ||
        fin.totalUnpaidCost > 1 ||
        fin.pendingCbTotal > 1 ||
        fin.acqPayableBalance > 1
      );
    }
    return false;
  });

  const filteredInStockCars = inStockCars.filter(car =>
    !dashSearchInStock ||
    (car.regMark || '').toLowerCase().includes(dashSearchInStock.toLowerCase()) ||
    (car.make || '').toLowerCase().includes(dashSearchInStock.toLowerCase()) ||
    (car.model || '').toLowerCase().includes(dashSearchInStock.toLowerCase())
  );

  const filteredActionCars = actionCars.filter(car =>
    !dashSearchAction ||
    (car.regMark || '').toLowerCase().includes(dashSearchAction.toLowerCase()) ||
    (car.make || '').toLowerCase().includes(dashSearchAction.toLowerCase()) ||
    (car.model || '').toLowerCase().includes(dashSearchAction.toLowerCase())
  );

  // ============================================================================
  // 3. 卡片渲染邏輯 
  // ============================================================================
  const getInventoryAging = (car: any) => {
    if (!car.stockInDate) return null;
    const start = new Date(car.stockInDate).getTime();
    let end = new Date().getTime();
    let prefix = car.status === 'Sold' ? '售出耗時' : '在庫';
    if (car.status === 'Sold') {
      if (!car.stockOutDate) return null;
      end = new Date(car.stockOutDate).getTime();
    }
    const days = Math.floor((end - start) / (1000 * 60 * 60 * 24));
    if (days < 30) return null;
    if (days >= 365) return { label: `${prefix} 1年+`, style: 'bg-black text-red-500 animate-pulse' };
    if (days >= 270) return { label: `${prefix} 9個月+`, style: 'bg-red-800 text-white' };
    if (days >= 180) return { label: `${prefix} 6個月+`, style: 'bg-red-600 text-white' };
    if (days >= 90) return { label: `${prefix} 3個月+`, style: 'bg-orange-500 text-white' };
    if (days >= 30) return { label: `${prefix} 1個月+`, style: 'bg-yellow-500 text-white' };
    return null;
  };

  const renderDashboardCard = (car: any) => {
    const getLicenseFeeText = (expiryDateStr: string | null | undefined) => {
        if (!expiryDateStr) return '無牌費';
        const today = new Date();
        today.setHours(0, 0, 0, 0); 
        const expDate = new Date(expiryDateStr);
        expDate.setHours(0, 0, 0, 0);
        const diffTime = expDate.getTime() - today.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        if (diffDays < 0) return '無牌費';
        if (diffDays === 0) return '今日到期';
        const months = Math.ceil(diffDays / 30);
        return `牌費 ${months} 個月`;
    };

    const getLogisticsBadge = (vehicleData: any) => {
      const log = vehicleData.logistics || {};
      if (log.registeredDate) return null;
      if (log.inspectionPassedDate) {
        const passed = new Date(log.inspectionPassedDate);
        const expiry = new Date(passed.setMonth(passed.getMonth() + 4));
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        expiry.setHours(0, 0, 0, 0);
        const diffDays = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        const expiryStr = expiry.toISOString().split('T')[0];
        if (diffDays < 0) return { text: `驗車已過期`, color: 'bg-red-50 text-red-600 border-red-300 animate-pulse' };
        if (diffDays <= 30) return { text: `出牌期限: ${expiryStr}`, color: 'bg-orange-50 text-orange-600 border-orange-300' };
        return { text: `可於 ${expiryStr} 前出牌`, color: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
      }
      if (log.emissionsClearDate) return { text: '待驗車', color: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
      const arrivalStr = log.arrivalDate || vehicleData.acquisition?.eta || vehicleData.eta;
      if (arrivalStr) {
        const arr = new Date(arrivalStr);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        arr.setHours(0, 0, 0, 0);
        const diffDays = Math.ceil((arr.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays > 0) return { text: `🚢 剩 ${diffDays} 天到港`, color: 'bg-blue-50 text-blue-600 border-blue-200' };
        return { text: '🚢 已到港 (待驗環保)', color: 'bg-blue-100 text-blue-700 border-blue-300' };
      }
      return null;
    };

    const logisticsBadge = getLogisticsBadge(car);
    // ★ 統一呼叫對齊後的單車財務計算引擎
    const fin = calcVehicleFinancials(car);

    const baseThumbUrl = primaryImages[car.id] || (car.photos && car.photos.length > 0 ? car.photos[0] : null);
    const isOneForOne = (car as any).acquisition?.vendor?.includes('一換一');
    const oneForOnePlaceholder = "data:image/svg+xml;charset=UTF-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='400' viewBox='0 0 600 400'%3E%3Crect width='600' height='400' fill='%231e3a8a'/%3E%3Ctext x='50%25' y='40%25' dominant-baseline='middle' text-anchor='middle' font-family='sans-serif' font-size='48' font-weight='bold' fill='%23ffffff'%3E一換一 QUOTA%3C/text%3E%3Ctext x='50%25' y='60%25' dominant-baseline='middle' text-anchor='middle' font-family='sans-serif' font-size='24' fill='%2393c5fd'%3EEV Replacement Scheme%3C/text%3E%3C/svg%3E";
    const thumbUrl = baseThumbUrl || (isOneForOne ? oneForOnePlaceholder : null);
    const aging = getInventoryAging(car);

    let statusText = '在庫';
    let dotColor = "bg-green-500";
    if (car.status === 'Reserved') { statusText = '已訂'; dotColor = "bg-yellow-500"; }
    else if (car.status === 'Sold') { statusText = '已售'; dotColor = "bg-blue-600"; }

    const cbTags: { label: string; color: string }[] = [];
    const ports = car.crossBorder?.ports || [];
    if (car.crossBorder?.isEnabled || car.crossBorder?.mainlandPlate) {
      if (ports.some((p: string) => ['皇崗', '深圳灣', '蓮塘', '沙頭角', '文錦渡', '港珠澳大橋(港)'].includes(p))) cbTags.push({ label: '粵港', color: 'bg-indigo-600' });
      if (ports.some((p: string) => ['港珠澳大橋(澳)', '關閘(拱北)', '橫琴', '青茂'].includes(p))) cbTags.push({ label: '粵澳', color: 'bg-emerald-600' });
      if (cbTags.length === 0) cbTags.push({ label: '中港', color: 'bg-slate-700' });
    }

    const specs: string[] = [];
    if (car.previousOwners !== undefined && car.previousOwners !== '') specs.push(`${car.previousOwners}手`);
    if (car.seating) specs.push(`${car.seating}座`);
    if (car.transmission) specs.push(car.transmission === 'Manual' ? '手波' : '自動波');
    if (car.engineSize) specs.push(`${car.engineSize}${car.fuelType === 'Electric' ? 'Kw' : 'cc'}`);
    if (car.colorExt) specs.push(car.colorExt.split(' ')[0].replace(/[()]/g, ''));
    if (car.mileage) specs.push(`${Number(car.mileage).toLocaleString()}km`);
    specs.push(getLicenseFeeText(car.licenseExpiry));

    return (
      <div 
        key={car.id} 
        onClick={() => setEditingVehicle(car)} 
        className="flex items-center w-full box-border overflow-hidden bg-white/60 backdrop-blur-md p-2.5 md:p-3 rounded-2xl border border-white/80 shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:bg-white/90 hover:shadow-[0_8px_24px_rgba(59,130,246,0.08)] hover:border-blue-300/50 cursor-pointer transition-all duration-300 group relative active:scale-[0.98] h-[110px] md:h-[124px]"
      >
        <div className="h-full aspect-[4/3] rounded-lg overflow-hidden relative flex-shrink-0 bg-slate-100 border border-slate-200/50 shadow-inner flex items-center justify-center">
          {thumbUrl ? (
            <img src={thumbUrl} className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" alt="Car" loading="lazy" />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 bg-slate-50"><Car size={20}/><span className="text-[8px] mt-1">No Img</span></div>
          )}
          <div className="absolute top-1.5 left-1.5 z-20 flex flex-col gap-1">
            <div className="flex items-center gap-1.5 bg-white/90 backdrop-blur-md px-1.5 py-0.5 rounded-md shadow-sm border border-white/50 w-fit">
              <span className={`w-1.5 h-1.5 rounded-full ${dotColor} shadow-[0_0_4px_currentColor]`} />
              <span className="text-[9px] font-black text-slate-800 leading-none pt-px">{statusText}</span>
            </div>
            {aging && <span className={`px-1.5 py-0.5 rounded text-[8px] font-bold shadow-sm ${aging.style}`}>{aging.label}</span>}
          </div>
        </div>

        <div className="ml-2.5 flex-1 min-w-0 flex flex-col h-full justify-between py-0.5 relative">
          <button 
            onClick={(e) => { e.stopPropagation(); setShareCleanMode(false); setShareVehicle(car); }} 
            className="absolute -top-1 -right-1 p-2 text-slate-300 hover:text-blue-600 hover:bg-blue-50 rounded-full transition-all z-10 bg-white/50"
            title="產生對客推介單"
          >
            <Share2 size={14}/>
          </button>

          <div className="w-full pr-6 flex flex-col gap-1">
            <div className="font-bold text-[13px] md:text-sm text-slate-800 leading-tight truncate w-full">
              {car.year} {car.make} {car.model}
            </div>
            
            <div className="flex items-center gap-1.5 w-full overflow-x-auto scrollbar-hide flex-nowrap">
              <span className="bg-[#FFD600] text-black border border-black font-black font-mono text-[9px] px-1.5 py-0.5 rounded-[2px] shadow-sm leading-none flex-shrink-0">
                {car.regMark || '未出牌'}
              </span>
              {car.crossBorder?.mainlandPlate && (
                <span className={`${car.crossBorder.mainlandPlate.startsWith('粵Z') ? 'bg-black text-white border-white' : 'bg-[#003399] text-white border-white'} border font-bold font-mono text-[8px] px-1.5 py-0.5 rounded-[2px] shadow-sm leading-none flex-shrink-0`}>
                  {car.crossBorder.mainlandPlate}
                </span>
              )}
              {cbTags.map((t: any, i: number) => (
                <span key={i} className={`text-[8px] text-white px-1 py-[1px] rounded-[2px] shadow-sm font-bold leading-none flex-shrink-0 ${t.color}`}>{t.label}</span>
              ))}
            </div>

            {specs.length > 0 && (
              <div className="text-[9px] text-slate-500 font-medium leading-none truncate w-full">
                {specs.join(' • ')}
              </div>
            )}
          </div>

          <div className="flex justify-between items-end w-full gap-2 border-t border-slate-50 pt-1.5 mt-auto">
            <div className="flex items-baseline gap-1.5 whitespace-nowrap leading-none pb-0.5 shrink-0">
              <span className="font-black text-[15px] md:text-base text-slate-800 tracking-tight">
                {formatCurrency(fin.netDisplayPrice)}
              </span>
              {fin.vipDiscount > 0 && (
                <span
                  className="text-[8px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1 py-[1px] rounded"
                  title={`原價 ${formatCurrency(fin.basePrice)}，已扣 VIP 折扣 ${formatCurrency(fin.vipDiscount)}`}
                >
                  已扣VIP
                </span>
              )}
            </div>
            
            <div className="flex items-center justify-end min-w-0 overflow-x-auto scrollbar-hide flex-nowrap gap-1 pb-0.5 ml-auto">
                {(() => {
                  const badges = [];
                  if (fin.carPaymentsReceived > 0 && fin.carReceivableBalance > 1) {
                    badges.push(
                      <span key="dep" className="text-[8px] text-emerald-600 bg-emerald-50 border border-emerald-200 px-1.5 py-[2px] rounded-[3px] leading-none font-bold shrink-0 whitespace-nowrap">
                        有訂 / 部份已付
                      </span>
                    );
                  }
                  if (logisticsBadge) {
                    badges.push(
                      <span key="log" className={`text-[9px] px-1.5 py-[2px] rounded-[3px] leading-none flex items-center shadow-sm border whitespace-nowrap font-bold shrink-0 ${logisticsBadge.color}`}>
                        {logisticsBadge.text}
                      </span>
                    );
                  }
                  
                  if (fin.acqPayableBalance > 1) {
                    badges.push(
                      <span key="acq" className="text-[9px] text-red-600 bg-red-50 border border-red-200 px-1.5 py-[2px] rounded-[3px] leading-none flex items-center shadow-sm whitespace-nowrap font-bold shrink-0">
                        欠車價 <span className="font-mono ml-1">{formatCurrency(fin.acqPayableBalance)}</span>
                      </span>
                    );
                  }
                  if (fin.totalUnpaidCost > 1) {
                    badges.push(
                      <span key="unpaid" className="text-[10px] text-orange-600 bg-orange-50 border border-orange-200 px-1.5 py-[2px] rounded-[3px] leading-none flex items-center shadow-sm whitespace-nowrap font-bold shrink-0">
                        <span className="mr-1 opacity-80 text-[8px] font-sans">未付成本</span><span className="font-mono">{formatCurrency(fin.totalUnpaidCost)}</span>
                      </span>
                    );
                  }
                  if (fin.pendingCbTotal > 1) {
                    badges.push(
                      <span key="cb" className="text-[10px] text-purple-600 bg-purple-50 border border-purple-200 px-1.5 py-[2px] rounded-[3px] leading-none flex items-center shadow-sm whitespace-nowrap font-bold shrink-0">
                        <span className="mr-1 opacity-80 text-[8px] font-sans">中港待收</span><span className="font-mono">{formatCurrency(fin.pendingCbTotal)}</span>
                      </span>
                    );
                  }
                  if (fin.carReceivableBalance > 1) {
                    badges.push(
                      <span key="bal" className="text-[10px] text-blue-600 bg-blue-50 border border-blue-200 px-1.5 py-[2px] rounded-[3px] leading-none flex items-center shadow-sm whitespace-nowrap font-bold shrink-0">
                        <span className="mr-1 opacity-80 text-[8px] font-sans">車款待收</span><span className="font-mono">{formatCurrency(fin.carReceivableBalance)}</span>
                      </span>
                    );
                  }
                  // ★ 新增 1：顯示已轉入行家總帳的金額（解釋內頁的 2 萬差額）
                  if (fin.transferredExpsAmt > 1) {
                    badges.push(
                      <span key="transferred" className="text-[10px] text-indigo-600 bg-indigo-50 border border-indigo-200 px-1.5 py-[2px] rounded-[3px] leading-none flex items-center shadow-sm whitespace-nowrap font-bold shrink-0">
                        <span className="mr-1 opacity-80 text-[8px] font-sans">已轉總帳</span><span className="font-mono">{formatCurrency(fin.transferredExpsAmt)}</span>
                      </span>
                    );
                  }
                  // ★ 新增 2：若款項已全清，但狀態仍停在「已訂 Reserved」，明確提示切換為「已售」以完成歸檔
                  if (
                    car.status === 'Reserved' &&
                    fin.carReceivableBalance <= 1 &&
                    fin.acqPayableBalance <= 1 &&
                    fin.totalUnpaidCost <= 1 &&
                    fin.pendingCbTotal <= 1
                  ) {
                    badges.push(
                      <span key="ready_sold" className="text-[9px] text-emerald-700 bg-emerald-100 border border-emerald-300 px-1.5 py-[2px] rounded-[3px] leading-none flex items-center shadow-sm whitespace-nowrap font-black shrink-0 animate-pulse">
                        ✅ 款項已清 · 待轉已售
                      </span>
                    );
                  }
                  return badges;
                })()}
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // 4. 主渲染 (Render Module Layout)
  // ============================================================================
  return (
    <div className="flex flex-col flex-1 h-full overflow-y-auto overflow-x-hidden md:overflow-hidden space-y-3 animate-fade-in relative pb-[calc(env(safe-area-inset-bottom)+12px)] md:pb-0 scrollbar-thin min-w-0 w-full">
      {/* ★ 核心修復 2：移除所有強硬的高度限制與寫死的 pb-20，改為依賴環境變數與 flex-1，確保容器在任意旋轉下都能 100% 填滿且不溢出 */}
      
      {/* 頂部 Header 與最新通告 / 通知鈴鐺 */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 md:gap-4 flex-none">
        <h2 className="text-2xl font-bold text-slate-800 whitespace-nowrap">業務儀表板</h2>
        <div className="flex-1 w-full min-w-0 px-0 md:px-4">
          <SmartNewsTicker dbEntries={dbEntries} inventory={inventory} staffId={staffId} currentUser={currentUser} />
        </div>
        <div className="hidden md:block">
          <SmartNotificationCenter 
              inventory={inventory} 
              settings={settings} 
              triggerSmartPrint={triggerSmartPrint} 
              currentUser={currentUser} 
              databaseReminders={databaseReminders} 
              dbEntries={dbEntries}
              setActiveTab={setActiveTab}
              setEditingVehicle={setEditingVehicle}
              setEditingEntry={setEditingEntry}
              setIsDbEditing={setIsDbEditing}
              setActiveCbVehicleId={setActiveCbVehicleId}
          />
        </div>
      </div>

      {/* 🚨 整合式戰情通報橫幅 */}
      {(totalUrgentAlerts > 0 || totalSoonAlerts > 0) && (
        <div className="w-full bg-slate-900 text-white rounded-2xl border border-slate-800 overflow-hidden shadow-sm flex-none transition-all duration-300">
          <div 
            onClick={() => setIsAlertExpanded(!isAlertExpanded)}
            className="flex items-center justify-between px-4 py-2.5 cursor-pointer hover:bg-slate-800/80 transition-colors"
          >
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="flex items-center gap-1.5 bg-red-500/20 text-red-400 px-2.5 py-0.5 rounded-full border border-red-500/30 font-bold text-xs shrink-0">
                <span>🚨 待辦預警</span>
                <span className="bg-red-600 text-white px-1.5 py-0.2 rounded-full text-[10px]">
                  {totalUrgentAlerts + totalSoonAlerts}
                </span>
              </div>
              <div className="hidden md:flex items-center gap-2 text-xs font-medium truncate">
                {loopReminders.length > 0 && (
                  <span className="text-amber-400 font-bold bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                    🔄 兜圈死線 ({loopReminders.length})
                  </span>
                )}
                {(cbExpiredCount > 0 || cbSoonCount > 0) && (
                  <span className="bg-white/5 px-2 py-0.5 rounded border border-white/10 flex items-center gap-1.5">
                    <span className="text-slate-300">🌐 中港:</span>
                    {cbExpiredCount > 0 && <span className="text-red-400 font-bold">過期 {cbExpiredCount}</span>}
                    {cbSoonCount > 0 && <span className="text-amber-400">臨期 {cbSoonCount}</span>}
                  </span>
                )}
                {(docExpiredCount > 0 || docSoonCount > 0) && (
                  <span className="bg-white/5 px-2 py-0.5 rounded border border-white/10 flex items-center gap-1.5">
                    <span className="text-slate-300">📄 牌費/文件:</span>
                    {docExpiredCount > 0 && <span className="text-red-400 font-bold">過期 {docExpiredCount}</span>}
                    {docSoonCount > 0 && <span className="text-amber-400">臨期 {docSoonCount}</span>}
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400 shrink-0 font-bold">
              <span>{isAlertExpanded ? '收起詳情' : '點擊展開管理'}</span>
              <ChevronDown className={`w-4 h-4 transition-transform duration-300 ${isAlertExpanded ? 'rotate-180' : ''}`} />
            </div>
          </div>

          {isAlertExpanded && (
            <div className="p-4 bg-slate-950/80 border-t border-slate-800 flex flex-col gap-4">
              <div className="relative w-full md:w-[350px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input 
                  type="text" 
                  placeholder="🔍 搜尋車牌、項目關鍵字..." 
                  value={alertSearchTerm} 
                  onChange={(e) => setAlertSearchTerm(e.target.value)} 
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-8 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-blue-500 transition-colors" 
                />
                {alertSearchTerm && <button onClick={() => setAlertSearchTerm('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"><X size={14}/></button>}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="flex flex-col bg-slate-900/50 rounded-xl border border-white/5 p-2">
                  <div className="text-xs font-bold text-amber-400 flex items-center justify-between border-b border-white/10 pb-2 mb-1.5 px-1">
                    <span>🔄 粵港車兜圈死線</span>
                    <span className="font-mono bg-amber-500/10 px-1.5 py-0.5 rounded text-[10px]">{filteredLoop.length} 台</span>
                  </div>
                  <div className="space-y-1.5 max-h-[220px] overflow-y-auto scrollbar-thin scrollbar-thumb-white/10 pr-1">
                    {filteredLoop.map((car: any) => (
                      <div key={car.id} className="flex justify-between items-center text-xs p-2 rounded bg-white/5 hover:bg-white/10 transition-colors">
                        <span className="font-bold text-white truncate pr-2">{car.regMark || '未出牌'}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-amber-400 font-mono text-[11px]">剩 {car.diffDays} 天</span>
                          <button 
                            onClick={async (e) => {
                              e.stopPropagation();
                              if (!confirm(`確定 [${car.regMark || '未出牌'}] 已成功回港打卡嗎？`)) return;
                              try {
                                await updateDoc(doc(db!, 'artifacts', appId, 'staff', 'CHARLES_data', 'inventory', car.id), { lastOutboundDate: '' });
                                alert('✅ 已重置兜圈時間。');
                              } catch { alert('更新失敗'); }
                            }}
                            className="p-1 bg-white/10 hover:bg-emerald-600/50 text-emerald-400 rounded transition-colors"
                            title="標記為已回港"
                          >
                            <Check size={12}/>
                          </button>
                        </div>
                      </div>
                    ))}
                    {filteredLoop.length === 0 && <p className="text-slate-500 text-xs text-center py-6">無相符項目</p>}
                  </div>
                </div>

                <div className="flex flex-col bg-slate-900/50 rounded-xl border border-white/5 p-2">
                  <div className="text-xs font-bold text-blue-400 flex items-center justify-between border-b border-white/10 pb-2 mb-1.5 px-1">
                    <span>🌐 中港業務到期</span>
                    <div className="flex gap-1 text-[10px] font-mono">
                      {cbExpiredCount > 0 && <span className="bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded">過期 {cbExpiredCount}</span>}
                      {cbSoonCount > 0 && <span className="bg-amber-500/20 text-amber-400 px-1.5 py-0.5 rounded">臨期 {cbSoonCount}</span>}
                    </div>
                  </div>
                  <div className="space-y-1.5 max-h-[220px] overflow-y-auto scrollbar-thin scrollbar-thumb-white/10 pr-1">
                    {filteredCb.map((item: any, idx: number) => (
                      <div 
                        key={idx} 
                        onClick={() => { setActiveTab('cross_border'); setActiveCbVehicleId(item.vehicleId || item.raw?.id); }}
                        className={`flex justify-between items-center text-xs p-2 rounded cursor-pointer transition-colors border-l-2 ${
                          item.status === 'expired' 
                            ? 'bg-red-500/10 hover:bg-red-500/20 border-red-500' 
                            : 'bg-white/5 hover:bg-white/10 border-amber-400'
                        }`}
                      >
                        <div className="truncate pr-2">
                          <span className="font-bold text-white">{item.title}</span>
                          <span className="text-slate-400 text-[10px] ml-1">({item.desc})</span>
                        </div>
                        <span className={`shrink-0 font-mono text-[11px] ${item.status === 'expired' ? 'text-red-400 font-bold' : 'text-amber-400'}`}>
                          {item.status === 'expired' ? `過期 ${Math.abs(item.days)}天` : `剩 ${item.days}天`}
                        </span>
                      </div>
                    ))}
                    {filteredCb.length === 0 && <p className="text-slate-500 text-xs text-center py-6">無相符項目</p>}
                  </div>
                </div>

                <div className="flex flex-col bg-slate-900/50 rounded-xl border border-white/5 p-2">
                  <div className="text-xs font-bold text-emerald-400 flex items-center justify-between border-b border-white/10 pb-2 mb-1.5 px-1">
                    <span>📄 牌費 & 文件到期</span>
                    <div className="flex gap-1 text-[10px] font-mono">
                      {docExpiredCount > 0 && <span className="bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded">過期 {docExpiredCount}</span>}
                      {docSoonCount > 0 && <span className="bg-amber-500/20 text-amber-400 px-1.5 py-0.5 rounded">臨期 {docSoonCount}</span>}
                    </div>
                  </div>
                  <div className="space-y-1.5 max-h-[220px] overflow-y-auto scrollbar-thin scrollbar-thumb-white/10 pr-1">
                    {filteredDoc.map((item: any, idx: number) => (
                      <div 
                        key={idx}
                        onClick={() => {
                          if (item.source === 'vehicle') { setActiveTab('inventory'); setEditingVehicle(item.raw); }
                          else if (item.source === 'ledger') { setActiveTab('company_ledger'); }
                          else { setActiveTab('database'); setEditingEntry(item.raw); setIsDbEditing(true); }
                        }}
                        className={`flex justify-between items-center text-xs p-2 rounded cursor-pointer transition-colors border-l-2 ${
                          item.status === 'expired' 
                            ? 'bg-red-500/10 hover:bg-red-500/20 border-red-500' 
                            : 'bg-white/5 hover:bg-white/10 border-amber-400'
                        }`}
                      >
                        <div className="truncate pr-2">
                          <span className="font-bold text-white">{item.title}</span>
                          <span className="text-slate-400 text-[10px] ml-1">({item.desc})</span>
                        </div>
                        <span className={`shrink-0 font-mono text-[11px] ${item.status === 'expired' ? 'text-red-400 font-bold' : 'text-amber-400'}`}>
                          {item.status === 'expired' ? `過期 ${Math.abs(item.days)}天` : `剩 ${item.days}天`}
                        </span>
                      </div>
                    ))}
                    {filteredDoc.length === 0 && <p className="text-slate-500 text-xs text-center py-6">無相符項目</p>}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4 格扁平 KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3 flex-none">
        <div className="bg-white/70 backdrop-blur-md p-2 md:p-3 rounded-lg md:rounded-xl border border-white/80 shadow-sm relative overflow-hidden flex flex-col justify-center transition-all hover:bg-white/90">
          <div className="absolute top-0 left-0 w-1 h-full bg-yellow-500" />
          <div className="flex items-center justify-between mb-0.5 md:mb-1">
             <span className="text-[9px] md:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">庫存總值</span>
             <Car size={12} className="text-yellow-500/50 hidden sm:block" />
          </div>
          <span className="text-sm sm:text-base md:text-lg lg:text-xl font-black text-slate-800 font-mono truncate tracking-tight">
            {formatCurrency(stats.totalStockValue)}
          </span>
        </div>
        
        <div className="bg-white/70 backdrop-blur-md p-2 md:p-3 rounded-lg md:rounded-xl border border-white/80 shadow-sm relative overflow-hidden flex flex-col justify-center transition-all hover:bg-white/90">
          <div className="absolute top-0 left-0 w-1 h-full bg-red-500" />
          <div className="flex items-center justify-between mb-0.5 md:mb-1">
             <span className="text-[9px] md:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">未付費用</span>
             <FileCheck size={12} className="text-red-500/50 hidden sm:block" />
          </div>
          <span className="text-sm sm:text-base md:text-lg lg:text-xl font-black text-red-600 font-mono truncate tracking-tight">
            {formatCurrency(stats.totalPayable)}
          </span>
        </div>
        
        <div className="bg-white/70 backdrop-blur-md p-2 md:p-3 rounded-lg md:rounded-xl border border-white/80 shadow-sm relative overflow-hidden flex flex-col justify-center transition-all hover:bg-white/90">
          <div className="absolute top-0 left-0 w-1 h-full bg-blue-500" />
          <div className="flex items-center justify-between mb-0.5 md:mb-1">
             <span className="text-[9px] md:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">應收尾數</span>
             <Building2 size={12} className="text-blue-500/50 hidden sm:block" />
          </div>
          <span className="text-sm sm:text-base md:text-lg lg:text-xl font-black text-blue-600 font-mono truncate tracking-tight">
            {formatCurrency(stats.totalReceivable)}
          </span>
        </div>
        
        <div className="bg-white/70 backdrop-blur-md p-2 md:p-3 rounded-lg md:rounded-xl border border-white/80 shadow-sm relative overflow-hidden flex flex-col justify-center transition-all hover:bg-white/90">
          <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500" />
          <div className="flex items-center justify-between mb-0.5 md:mb-1">
             <span className="text-[9px] md:text-[11px] font-bold text-slate-500 uppercase tracking-wider truncate">本月銷售額</span>
             <Calendar size={12} className="text-emerald-500/50 hidden sm:block" />
          </div>
          <span className="text-sm sm:text-base md:text-lg lg:text-xl font-black text-emerald-600 font-mono truncate tracking-tight">
            {formatCurrency(stats.totalSoldThisMonth)}
          </span>
        </div>
      </div>

      <div className="md:hidden sticky top-0 z-40 flex p-1.5 bg-slate-200/90 backdrop-blur-xl rounded-xl mx-1 mt-1 mb-2 shrink-0 shadow-sm border border-white/50">
        <button 
          onClick={() => setDashMobileTab('instock')}
          className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex justify-center items-center gap-1.5 ${dashMobileTab === 'instock' ? 'bg-white text-green-700 shadow-sm' : 'text-slate-500'}`}
        >
          在庫待售
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${dashMobileTab === 'instock' ? 'bg-green-100 text-green-700' : 'bg-slate-300 text-slate-500'}`}>{inStockCars.length}</span>
        </button>
        <button 
          onClick={() => setDashMobileTab('action')}
          className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex justify-center items-center gap-1.5 ${dashMobileTab === 'action' ? 'bg-white text-amber-700 shadow-sm' : 'text-slate-500'}`}
        >
          已訂/待結清
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${dashMobileTab === 'action' ? 'bg-amber-100 text-amber-700' : 'bg-slate-300 text-slate-500'}`}>{actionCars.length}</span>
        </button>
      </div>

      {/* ★ 核心修復 3：w-full 與 min-w-0 是確保 Flex 子元素不會因為內容過長撐爆父容器的鐵律 */}
      <div className="flex flex-col md:flex-row gap-3 md:gap-4 flex-1 shrink-0 overflow-visible md:overflow-hidden min-h-0 mt-1 pb-1 w-full min-w-0 max-w-full">
        
        {/* ==================== 在庫待售看板 ==================== */}
        <div className={`flex-1 min-w-0 w-full md:w-1/2 flex flex-col bg-white/40 backdrop-blur-xl rounded-2xl border border-white/60 shadow-sm overflow-visible md:overflow-hidden shrink-0 ${dashMobileTab === 'instock' ? 'flex' : 'hidden md:flex'}`}>
          <div className="flex-1 overflow-visible md:overflow-y-auto scrollbar-thin relative pb-4 md:pb-2">
            
            <div className="sticky top-[52px] md:top-0 z-30 flex items-center justify-between p-3 border-b border-slate-200/50 bg-white/60 backdrop-blur-xl shadow-sm gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="font-bold text-slate-800 text-sm flex items-center whitespace-nowrap shrink-0">
                  <Layout className="w-4 h-4 mr-1.5 text-green-600 shrink-0" /> 在庫待售
                </h3>
                <span className="bg-green-100 text-green-800 font-mono text-xs px-2 py-0.5 rounded-full font-bold shrink-0">
                  {filteredInStockCars.length}
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-1 min-w-0 justify-end">
                <div className="relative w-full max-w-[200px] min-w-0">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input type="text" placeholder="搜尋庫存車..." value={dashSearchInStock} onChange={(e) => setDashSearchInStock(e.target.value)} className="w-full bg-white/80 border border-slate-200/80 rounded-lg pl-8 pr-6 py-1 text-xs font-medium outline-none focus:border-green-500 focus:bg-white transition-all min-w-0"/>
                  {dashSearchInStock && <button onClick={() => setDashSearchInStock('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400"><X className="w-3 h-3" /></button>}
                </div>
                <button onClick={() => { setEditingVehicle({} as any); setActiveTab('inventory_add'); }} className="bg-slate-900 hover:bg-slate-800 text-white p-1 rounded-lg shrink-0 transition-colors" title="新增入庫"><Plus className="w-4 h-4" /></button>
              </div>
            </div>

            <div className="p-2.5 space-y-2.5 w-full min-w-0">
              {filteredInStockCars.map(car => renderDashboardCard(car))}
              {filteredInStockCars.length === 0 && (
                <div className="text-center py-10 text-slate-400 text-xs">
                  {dashSearchInStock ? '找不到符合的車輛' : '目前無在庫車輛'}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ==================== 已訂與待結清看板 ==================== */}
        <div className={`flex-1 min-w-0 w-full md:w-1/2 flex flex-col bg-white/40 backdrop-blur-xl rounded-2xl border border-white/60 shadow-sm overflow-visible md:overflow-hidden shrink-0 ${dashMobileTab === 'action' ? 'flex' : 'hidden md:flex'}`}>
          <div className="flex-1 overflow-visible md:overflow-y-auto scrollbar-thin relative pb-4 md:pb-2">
            
            <div className="sticky top-[52px] md:top-0 z-30 flex items-center justify-between p-3 border-b border-slate-200/50 bg-white/60 backdrop-blur-xl shadow-sm gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="font-bold text-slate-800 text-sm flex items-center whitespace-nowrap shrink-0">
                  <FileCheck className="w-4 h-4 mr-1.5 text-amber-600 shrink-0" /> 已訂 / 待結清
                </h3>
                <span className="bg-amber-100 text-amber-800 font-mono text-xs px-2 py-0.5 rounded-full font-bold shrink-0">
                  {filteredActionCars.length}
                </span>
              </div>
              <div className="relative flex-1 min-w-0 max-w-[200px] ml-auto">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input type="text" placeholder="搜尋交易車..." value={dashSearchAction} onChange={(e) => setDashSearchAction(e.target.value)} className="w-full bg-white/80 border border-slate-200/80 rounded-lg pl-8 pr-6 py-1 text-xs font-medium outline-none focus:border-amber-500 focus:bg-white transition-all min-w-0" />
                {dashSearchAction && <button onClick={() => setDashSearchAction('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400"><X className="w-3 h-3" /></button>}
              </div>
            </div>

            <div className="p-2.5 space-y-2.5 w-full min-w-0">
              {filteredActionCars.map(car => renderDashboardCard(car))}
              {filteredActionCars.length === 0 && (
                <div className="text-center py-10 text-slate-400 text-xs flex flex-col items-center">
                  {dashSearchAction ? (
                    <span className="mt-2">找不到符合的車輛</span>
                  ) : (
                    <>
                      <CheckCircle size={32} className="mb-2 text-green-400 opacity-50" />
                      <span className="mt-2">所有交易皆已完美結清</span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
