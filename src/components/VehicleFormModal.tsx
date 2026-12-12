// src/components/VehicleFormModal.tsx
'use client';
 
import React, { useState, useEffect, useMemo } from 'react';
import { 
    ChevronLeft, Car, X, FileText, DollarSign, DownloadCloud, Wrench, Globe, 
    Database, Search, Link, Bell, Eye, Share2, Trash2, User as UserIcon, Check, 
    CalendarDays, MapPin, Loader2, Image as ImageIcon, Edit, ShieldCheck, ArrowRight, UserCircle, History, 
    ChevronDown, ChevronUp, Save, Calculator, AlertTriangle, Building2, Ship, 
    Star, ArrowRightLeft, Printer, CheckCircle
} from 'lucide-react';
import { query, collection, where, onSnapshot, getDocs, updateDoc, doc } from "firebase/firestore";

import { COMPANY_INFO, ALL_CB_PORTS, PORTS_HK_GD, PORTS_MO_GD } from '@/config/constants';
import { Vehicle, CrossBorderData, Payment, Expense } from '@/types';
import { calculateAutoLoan, calculateRuleOf78Settlement, DEFAULT_OCBC_TABLES, getLeaseAdvanceMonths } from '@/utils/LoanCalculator';
import TouchComboInput from '@/components/TouchComboInput';

// ★ 防範列印視窗 DOM XSS 注入
const escapeHtml = (unsafe: any) =>
    String(unsafe ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');

const EQUIPMENT_DB: Record<string, string[]> = {
    'Toyota': ['行貨', '雙側電門', '雙天窗', '中排大班椅', '360泊車鏡頭', 'JBL高級音響', 'HUD投射錶板', '電尾門', '防撞系統', '原廠大包圍', '七座有通道'],
    'Honda': ['行貨', '雙側電門', 'Honda Sensing', 'WakuWaku尾門', '七座', '八座', '後排冷氣'],
    'BMW': ['M-Sport包圍', '全景天窗', 'Harmon Kardon音響', '氣氛燈', '雷射大燈', 'M-Sport軚盤', 'Head-up Display', '記憶皮座'],
    'Mercedes-Benz': ['AMG包圍', 'Burmester柏林之聲', '全景天窗', '64色氣氛燈', '360鏡頭', '氣壓避震', 'Keyless-Go'],
    'Porsche': ['PDLS+矩陣大燈', 'Sport Chrono組件', '跑車排氣系統', 'BOSE音響', '全景天窗', 'PASM懸掛', '14向電動記憶座椅', '全真皮內飾'],
    'Tesla': ['EAP增強版自動輔助駕駛', 'FSD全自動駕駛', '白內飾', '20吋輪圈', '全景玻璃車頂', 'AMD Ryzen處理器'],
    'General': ['0手', '1手', '行貨', '水貨', '原廠保養', '牌費長', '直版任驗', '剛做大保養', '新車一樣', '無中港紀錄', '全原裝', '家庭車']
};

const roundMoney = (val: number) => Math.round(((val || 0) + Number.EPSILON) * 100) / 100;
const formatCurrency = (amount: number) => new Intl.NumberFormat('zh-HK', { style: 'currency', currency: 'HKD', maximumFractionDigits: 0 }).format(amount || 0);

const formatNumberInput = (value: string) => {
  let cleanVal = value.replace(/[^0-9.-]/g, '');
  const isNegative = cleanVal.startsWith('-');
  cleanVal = cleanVal.replace(/-/g, ''); 
  const parts = cleanVal.split('.');
  if (parts.length > 2) cleanVal = parts[0] + '.' + parts.slice(1).join('');
  if (!cleanVal) return isNegative ? '-' : '';
  const [integer, decimal] = cleanVal.split('.');
  const formattedInteger = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return isNegative ? '-' + (decimal !== undefined ? formattedInteger + '.' + decimal : formattedInteger) : (decimal !== undefined ? formattedInteger + '.' + decimal : formattedInteger);
};

const calculateLicenseFee = (fuelType: 'Petrol' | 'Diesel' | 'Electric', engineSize: number) => {
  if (!engineSize) return 0;
  if (fuelType === 'Petrol') {
    if (engineSize <= 1500) return 5074; if (engineSize <= 2500) return 7498;
    if (engineSize <= 3500) return 9929; if (engineSize <= 4500) return 12360; return 14694;
  }
  if (fuelType === 'Diesel') {
    if (engineSize <= 1500) return 6972; if (engineSize <= 2500) return 9396;
    if (engineSize <= 3500) return 11827; if (engineSize <= 4500) return 14258; return 16592;
  }
  if (fuelType === 'Electric') {
    if (engineSize <= 75) return 1614; if (engineSize <= 125) return 2114;
    if (engineSize <= 175) return 2614; if (engineSize <= 225) return 3114; return 5114;
  }
  return 0;
};

const calculateFRT = (prpPrice: number) => {
    let frt = 0;
    if (prpPrice > 0) {
        if (prpPrice <= 150000) { frt = prpPrice * 0.46; }
        else if (prpPrice <= 300000) { frt = 150000 * 0.46 + (prpPrice - 150000) * 0.86; }
        else if (prpPrice <= 500000) { frt = 150000 * 0.46 + 150000 * 0.86 + (prpPrice - 300000) * 1.15; }
        else { frt = 150000 * 0.46 + 150000 * 0.86 + 200000 * 1.15 + (prpPrice - 500000) * 1.32; }
    }
    return Math.round(frt);
};

const getColorHex = (colorName: string) => {
    if (!colorName) return '#e2e8f0'; 
    const lower = colorName.toLowerCase();
    if (lower.includes('white') || lower.includes('白')) return '#ffffff';
    if (lower.includes('black') || lower.includes('黑')) return '#000000';
    if (lower.includes('silver') || lower.includes('銀')) return '#c0c0c0';
    if (lower.includes('grey') || lower.includes('gray') || lower.includes('灰')) return '#808080';
    if (lower.includes('blue') || lower.includes('藍')) return '#3b82f6';
    if (lower.includes('red') || lower.includes('紅')) return '#ef4444';
    if (lower.includes('gold') || lower.includes('金')) return '#eab308';
    if (lower.includes('green') || lower.includes('綠')) return '#22c55e';
    return '#94a3b8'; 
};

// ============================================================================
// 👇👇👇 新增：統一定義緊湊型現代輸入框樣式，減少視覺雜訊與垂直佔用
// ============================================================================
const COMPACT_CARD = "bg-white rounded-2xl xl:rounded-xl border border-slate-200/90 shadow-xs overflow-hidden mb-4 xl:mb-5";
const COMPACT_CARD_HEADER = "px-3.5 xl:px-4 py-2.5 bg-slate-50/90 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2";
const COMPACT_LABEL = "block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1 xl:mb-0.5 truncate";
// ★ 核心：INPUT_BASE 不含 w-full，觸控端 44px 高、桌面端 xl 維持 32px (h-8)
const INPUT_BASE = "h-11 xl:h-8 px-3 xl:px-2.5 bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 rounded-xl xl:rounded-lg text-[15px] xl:text-xs font-bold text-slate-800 outline-none transition-all";
const COMPACT_INPUT = `w-full ${INPUT_BASE}`;

const VehicleFormModal = ({ 
    db, staffId, appId, clients, settings, editingVehicle, setEditingVehicle, activeTab, setActiveTab, saveVehicle, addPayment, deletePayment, addExpense, deleteExpense,
    updateExpenseStatus, addSystemLog, allSalesDocs, onJumpToDoc,
    addSalesAddon = () => {}, deleteSalesAddon = () => {},
    updateSettings, systemUsers, currentUser, updateSubItem, inventory
}: any) => {
    if (!editingVehicle && activeTab !== 'inventory_add') return null; 
    
    const v = editingVehicle || {} as Partial<Vehicle>;
    const isNew = !v.id; 
    
    const [selectedMake, setSelectedMake] = useState(v.make || '');
    const [currentStatus, setCurrentStatus] = useState<'Pending' | 'In Stock' | 'Reserved' | 'Sold' | 'Withdrawn'>(v.status || 'In Stock');
    const [showVrdOverlay, setShowVrdOverlay] = useState(false);

    const [showTransferModal, setShowTransferModal] = useState(false);
    const [transferSearch, setTransferSearch] = useState('');
    const [transferResults, setTransferResults] = useState<any[]>([]);
    const [searchingTransfer, setSearchingTransfer] = useState(false);

    const [showClientDropdown, setShowClientDropdown] = useState(false);
    const [clientInput, setClientInput] = useState(v.customerName || '');
    const [clientPhone, setClientPhone] = useState(v.customerPhone || '');
    const [clientID, setClientID] = useState(v.customerID || '');
    const [clientAddress, setClientAddress] = useState(v.customerAddress || '');

    const handleRepurchase = async (type: 'own' | 'consignment') => {
        if (!confirm(`確定要以「${type === 'own' ? '收回收購' : '客人寄賣'}」方式重新入庫嗎？\n\n系統將保留當前的歷史銷售紀錄，並為這台車建立一個【全新】的進銷存檔案，圖片庫將自動無縫連動！`)) return;

        try {
            const { collection, addDoc, serverTimestamp, query, where, getDocs, writeBatch, doc: firestoreDoc } = await import('firebase/firestore');

            const newLifecycleVehicle: any = {
                status: 'Pending', 
                sourceType: type,
                purchaseType: type === 'consignment' ? 'Consignment' : 'Used',
                regMark: v.regMark || '', make: v.make || '', model: v.model || '', year: v.year || '',
                chassisNo: v.chassisNo || '', engineNo: v.engineNo || '', engineSize: v.engineSize || 0,
                seating: v.seating || 0, fuelType: v.fuelType || 'Petrol', transmission: v.transmission || 'Automatic',
                colorExt: v.colorExt || '', colorInt: v.colorInt || '',
                priceA1: v.priceA1 || 0, priceTax: v.priceTax || 0,
                previousOwners: String((Number(v.previousOwners) || 0) + 1),
                acquisition: {
                    type: 'Local',
                    vendor: v.customerName || '',
                    vendorPhone: v.customerPhone || '',
                    vendorID: v.customerID || '',
                    paymentStatus: 'Unpaid'
                },
                customerName: '', customerPhone: '', customerID: '', customerAddress: '',
                price: 0, costPrice: 0,
                payments: [], expenses: [], salesAddons: [], maintenanceRecords: [],
                photos: v.photos || [],
                ...(v.crossBorder?.isEnabled ? { crossBorder: { ...v.crossBorder, tasks: [] } } : {}), 
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
                managedBy: staffId
            };

            const newDocRef = await addDoc(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'inventory'), newLifecycleVehicle);

            if (v.id) {
                const mediaQ = query(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'media_library'), where('relatedVehicleId', '==', v.id));
                const mediaSnap = await getDocs(mediaQ);
                
                if (!mediaSnap.empty) {
                    const batch = writeBatch(db);
                    mediaSnap.forEach(mDoc => {
                        const newMediaRef = firestoreDoc(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'media_library'));
                        batch.set(newMediaRef, {
                            ...mDoc.data(),
                            relatedVehicleId: newDocRef.id, 
                            createdAt: serverTimestamp(),
                            updatedAt: serverTimestamp()
                        });
                    });
                    await batch.commit();
                }
            }

            setEditingVehicle({ ...newLifecycleVehicle, id: newDocRef.id });
            setRightTab('cost');
            alert('✨ 已成功建立全新生命週期並自動建檔！\n\n新車已出現在庫存清單中。請繼續填寫「收車成本與進貨細節」，完成後點擊右下角儲存。');
            
        } catch (err) {
            console.error("回購建檔失敗:", err);
            alert("建立失敗，請檢查網路連線。");
        }
    };

    const handleSearchTransfer = async () => {
        if (!transferSearch || !db) return;
        setSearchingTransfer(true);
        try {
            const q = query(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'inventory'));
            const snap = await getDocs(q);
            const term = transferSearch.toLowerCase().replace(/[\s-]/g, ''); 
            
            const res = snap.docs.map(d => ({id: d.id, ...d.data()}))
                .filter((c: any) => 
                    c.id !== v.id && 
                    (c.status === 'In Stock' || c.status === 'Reserved' || c.status === 'Sold') && 
                    (
                        (c.regMark || '').toLowerCase().replace(/[\s-]/g, '').includes(term) || 
                        (c.chassisNo || '').toLowerCase().replace(/[\s-]/g, '').includes(term) ||
                        (c.make || '').toLowerCase().includes(term) ||
                        (c.model || '').toLowerCase().includes(term)
                    )
                );
            setTransferResults(res);
        } catch(e) { console.error(e); }
        setSearchingTransfer(false);
    };

    const executeTransfer = async (targetVehicle: any) => {
        const hasExistingQuota = targetVehicle.crossBorder?.quotaNumber || targetVehicle.crossBorder?.mainlandPlate;
        if (hasExistingQuota) {
            if (!confirm(`⚠️ 警告：目標車輛 [${targetVehicle.regMark || '未出牌'}] 目前已經綁定了其他中港指標 (${targetVehicle.crossBorder.quotaNumber || targetVehicle.crossBorder.mainlandPlate})！\n\n如果繼續轉移，該新車原本的指標資料將會被【直接覆蓋遺失】。\n\n您確定要強制轉移並覆蓋嗎？`)) return;
        } else {
            if (!confirm(`確定要將中港指標轉移給 [${targetVehicle.regMark || '未出牌'}] 嗎？\n\n⚠️ 舊車的中港「財務及收費紀錄」將會保留，但「所有提醒日期、指標號、內地車牌、司機及公司資料」都會轉移至新車並從舊車中清空。`)) return;
        }

        try {
            const getVal = (name: string) => (document.querySelector(`[name="${name}"]`) as HTMLInputElement)?.value || '';
            const cbDateKeys = ['HkInsurance', 'ReservedPlate', 'Br', 'LicenseFee', 'MainlandJqx', 'MainlandSyx', 'ClosedRoad', 'Approval', 'MainlandLicense', 'HkInspection'];
            const { tasks: oldTasks, ...oldCbData } = (v.crossBorder || {}) as any;

            const cbDataToTransfer: any = {
                ...oldCbData, 
                isEnabled: true,
                mainlandPlate: getVal('cb_mainlandPlate') || oldCbData.mainlandPlate || '',
                quotaNumber: getVal('cb_quotaNumber') || oldCbData.quotaNumber || '',
                hkCompany: getVal('cb_hkCompany') || oldCbData.hkCompany || '',
                mainlandCompany: getVal('cb_mainlandCompany') || oldCbData.mainlandCompany || '',
                driver1: getVal('cb_driver1') || oldCbData.driver1 || '',
                driver2: getVal('cb_driver2') || oldCbData.driver2 || '',
                driver3: getVal('cb_driver3') || oldCbData.driver3 || '',
                insuranceAgent: getVal('cb_insuranceAgent') || oldCbData.insuranceAgent || '',
                ports: ALL_CB_PORTS.filter(p => {
                    const el = document.querySelector(`[name="cb_port_${p}"]`) as HTMLInputElement;
                    return el ? el.checked : (oldCbData.ports || []).includes(p);
                })
            };

            cbDateKeys.forEach(key => {
                const dateVal = getVal(`cb_${key}`);
                if (dateVal) cbDataToTransfer[key] = dateVal;
            });

            const targetDocRef = doc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'inventory', targetVehicle.id);
            await updateDoc(targetDocRef, {
                crossBorder: { ...(targetVehicle.crossBorder || {}), ...cbDataToTransfer }
            });

            const fieldsToClear = [
                'cb_mainlandPlate', 'cb_quotaNumber', 'cb_hkCompany', 'cb_mainlandCompany', 
                'cb_driver1', 'cb_driver2', 'cb_driver3', 'cb_insuranceAgent', 
                ...cbDateKeys.map(k => `cb_${k}`)
            ];
            fieldsToClear.forEach(name => {
                const el = document.querySelector(`[name="${name}"]`) as HTMLInputElement;
                if (el) {
                    if (el.type === 'checkbox' || el.type === 'radio') el.checked = false;
                    else el.value = '';
                }
            });

            ALL_CB_PORTS.forEach(p => {
                const el = document.querySelector(`[name="cb_port_${p}"]`) as HTMLInputElement;
                if (el) el.checked = false;
            });

            if (v.id) {
                const currentDocRef = doc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'inventory', v.id);
                await updateDoc(currentDocRef, { crossBorder: { isEnabled: false, tasks: oldTasks || [] } });
            }

            setEditingVehicle((prev: any) => prev ? { ...prev, crossBorder: { isEnabled: false, tasks: oldTasks || [] } } : prev);
            setCbEnabled(false);
            setShowTransferModal(false);

            if (addSystemLog) {
                addSystemLog('Quota Transfer', `Transferred Quota ${cbDataToTransfer.quotaNumber} & all reminder dates from ${v.regMark} to ${targetVehicle.regMark} (Overwrite: ${hasExistingQuota ? 'Yes' : 'No'})`);
            }
            alert('✅ 指標及所有提醒日期轉移成功！\n\n新車已完整繼承中港牌與到期日。\n舊車的指標資料已清空，但【財務及收費紀錄】已為您完美保留！');
        } catch(e) {
            alert('轉移失敗: ' + e);
        }
    };
 
    const [statusDates, setStatusDates] = useState({
        'Pending': (v as any).pendingDate || new Date().toISOString().split('T')[0], 
        'In Stock': v.stockInDate || '',
        'Reserved': (v as any).reservedDate || '',
        'Sold': v.stockOutDate || '',
        'Withdrawn': (v as any).withdrawnDate || ''
    });

    useEffect(() => {
        if (v.id && v.payments && v.payments.length > 0) {
            const sorted = [...v.payments].sort((a,b) => new Date(a.date).getTime() - new Date(b.date).getTime());
            setStatusDates(prev => ({
                ...prev,
                'Reserved': prev['Reserved'] || sorted[0].date, 
                'Sold': prev['Sold'] || sorted[sorted.length - 1].date 
            }));
        }
    }, [v.id, v.payments]);

    const [rightTab, setRightTab] = useState<'vrd' | 'sales' | 'cost' | 'cb' | 'service' | 'finance'>(() => {
        if (typeof window !== 'undefined') return (sessionStorage.getItem('gla_veh_tab') as any) || 'vrd';
        return 'vrd';
    });

    useEffect(() => {
        if (typeof window !== 'undefined') sessionStorage.setItem('gla_veh_tab', rightTab);
    }, [rightTab]);
    
    const [financeMonths, setFinanceMonths] = useState<number>((v as any).financeMonths || 48);
    const [financeRate, setFinanceRate] = useState<number>((v as any).financeRate || 3.5); 
    const [financeType, setFinanceType] = useState<'HP' | 'Lease'>((v as any).financeType || 'HP'); 
    const [financeAdvanceMonths, setFinanceAdvanceMonths] = useState<number>((v as any).financeAdvanceMonths || 5);
    // ★ 新增：銀行方案條件（全保/三保、加擔保人、翻按）
    const [financeIsThirdParty, setFinanceIsThirdParty] = useState<boolean>(false);
    const [financeHasGuarantor, setFinanceHasGuarantor] = useState<boolean>(false);
    const [financeIsRefinance, setFinanceIsRefinance] = useState<boolean>(false);

    // ★ 動態取得當前銀行方案的「合法期數」與「合法平息清單」
    const isUsedCarForLoan = v.purchaseType === 'Used' || v.purchaseType === 'Consignment';

    const { allowedFinanceMonths, availableFinanceRates } = useMemo(() => {
        const monthsList = financeIsRefinance
            ? [24, 36]
            : financeIsThirdParty
                ? [24, 36, 48]
                : [24, 36, 48, 60];

        let tableKey = 'OCBC_NEW_HP';
        if (financeIsRefinance) {
            tableKey = financeHasGuarantor ? 'OCBC_REFINANCE_HP_GUARANTOR' : 'OCBC_REFINANCE_HP';
        } else if (financeIsThirdParty) {
            tableKey = financeType === 'Lease'
                ? (financeHasGuarantor ? 'OCBC_TP_LEASE_GUARANTOR' : 'OCBC_TP_LEASE')
                : (financeHasGuarantor ? 'OCBC_TP_HP_GUARANTOR' : 'OCBC_TP_HP');
        } else if (isUsedCarForLoan) {
            tableKey = financeType === 'Lease'
                ? (financeHasGuarantor ? 'OCBC_USED_LEASE_GUARANTOR' : 'OCBC_USED_LEASE')
                : (financeHasGuarantor ? 'OCBC_USED_HP_GUARANTOR' : 'OCBC_USED_HP');
        } else {
            tableKey = financeType === 'Lease'
                ? (financeHasGuarantor ? 'OCBC_NEW_LEASE_GUARANTOR' : 'OCBC_NEW_LEASE')
                : (financeHasGuarantor ? 'OCBC_NEW_HP_GUARANTOR' : 'OCBC_NEW_HP');
        }

        const tables = settings?.commissionTables || DEFAULT_OCBC_TABLES;
        const activeTable = tables[tableKey] || (DEFAULT_OCBC_TABLES as any)[tableKey] || {};
        const rates = Object.keys(activeTable)
            .map(r => Number(r))
            .filter(r => !isNaN(r))
            .sort((a, b) => a - b);

        return { allowedFinanceMonths: monthsList, availableFinanceRates: rates };
    }, [financeType, financeIsThirdParty, financeHasGuarantor, financeIsRefinance, isUsedCarForLoan, settings?.commissionTables]);

    // ★ 切換方案時，自動修正期數、Lease 預繳期數、及預設平息（防止選到無效數值）
    useEffect(() => {
        if (financeIsRefinance && financeType !== 'HP') {
            setFinanceType('HP');
        }
        if (!allowedFinanceMonths.includes(financeMonths)) {
            setFinanceMonths(allowedFinanceMonths[allowedFinanceMonths.length - 1]);
        }
    }, [allowedFinanceMonths, financeMonths, financeIsRefinance, financeType]);

    useEffect(() => {
        if (financeType === 'Lease') {
            setFinanceAdvanceMonths(getLeaseAdvanceMonths(financeMonths));
        }
    }, [financeType, financeMonths]);

    useEffect(() => {
        if (availableFinanceRates.length > 0 && !availableFinanceRates.some(r => Math.abs(r - financeRate) < 0.001)) {
            setFinanceRate(availableFinanceRates[0]);
        }
    }, [availableFinanceRates, financeRate]);
    const [financeStatus, setFinanceStatus] = useState<'Pending' | 'Confirmed'>((v as any).financeStatus || 'Pending');
    const [financeStartDate, setFinanceStartDate] = useState((v as any).financeStartDate || new Date().toISOString().split('T')[0]);
    const [cbEnabled, setCbEnabled] = useState(!!(v.crossBorder?.isEnabled));
    const [isPublic, setIsPublic] = useState(!!v.isPublic); 

    const [financePriceInput, setFinancePriceInput] = useState((v as any).financePrice ? formatNumberInput(String((v as any).financePrice)) : '');
    const [financeDepositInput, setFinanceDepositInput] = useState((v as any).financeDeposit ? formatNumberInput(String((v as any).financeDeposit)) : '');
    const [financeCommOverride, setFinanceCommOverride] = useState((v as any).financeCommOverride ? String((v as any).financeCommOverride) : '');
    const [settleMonthsPaid, setSettledMonthsPaid] = useState(12);
 
    const [showLogisticsTracker, setShowLogisticsTracker] = useState((v as any).acquisition?.type === 'Import' || !!v.logistics?.arrivalDate || !!v.logistics?.inspectionPassedDate);
    const [logistics, setLogistics] = useState({
        arrivalDate: v.logistics?.arrivalDate || '',
        emissionsSubmitDate: v.logistics?.emissionsSubmitDate || '',
        emissionsClearDate: v.logistics?.emissionsClearDate || '',
        inspectionScheduleDate: v.logistics?.inspectionScheduleDate || '',
        inspectionPassedDate: v.logistics?.inspectionPassedDate || '',
        registeredDate: v.logistics?.registeredDate || ''
    });

    const updateLogistics = (field: string, value: string) => { setLogistics(prev => ({ ...prev, [field]: value })); };

    const getInspectionExpiry = (dateStr: string) => {
        if (!dateStr) return '';
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return '';
        d.setMonth(d.getMonth() + 4);
        return d.toISOString().split('T')[0];
    };

    const [acqVendor, setAcqVendor] = useState((v as any).acquisition?.vendor || '');
    const [acqType, setAcqType] = useState<'Local' | 'Import'>((v as any).acquisition?.type || 'Local');
    const [sourceType, setSourceType] = useState<'own' | 'consignment' | 'partner'>(v.sourceType || 'own');
    const [acqForeignPrice, setAcqForeignPrice] = useState(formatNumberInput(String((v as any).acquisition?.foreignPrice || '')));
    const [acqExchangeRate, setAcqExchangeRate] = useState(String((v as any).acquisition?.exchangeRate || '1.0'));
    const [acqLocalChargesForeign, setAcqLocalChargesForeign] = useState(formatNumberInput(String((v as any).acquisition?.localChargesForeign || '')));
    const [acqPortFee, setAcqPortFee] = useState(formatNumberInput(String((v as any).acquisition?.portFee || '')));
    const [acqA1Price, setAcqA1Price] = useState(formatNumberInput(String((v as any).acquisition?.a1Price || '')));
    const [acqFrtTax, setAcqFrtTax] = useState(formatNumberInput(String((v as any).acquisition?.frtTax || '')));
    const [acqCostExclTax, setAcqCostExclTax] = useState('0'); 
    const [acqOffsetStr, setAcqOffsetStr] = useState(formatNumberInput(String((v as any).acquisition?.offsetAmount || '')));
    const [acqAdvanceStr, setAcqAdvanceStr] = useState(formatNumberInput(String((v as any).acquisition?.advanceFee || '')));
    const [acqOffsetDocId, setAcqOffsetDocId] = useState((v as any).acquisition?.offsetDocId || '');
    const [acqAdvanceDocId, setAcqAdvanceDocId] = useState((v as any).acquisition?.advanceDocId || '');
    
    const [acqPayments, setAcqPayments] = useState<any[]>((v as any).acquisition?.payments || []);
    const [newAcqPayment, setNewAcqPayment] = useState({ date: new Date().toISOString().split('T')[0], method: 'Transfer', amount: '', note: '' });

    const [priceStr, setPriceStr] = useState(formatNumberInput(String(v.price || '')));
    // ★ 新增：VIP 折扣狀態
    const [vipDiscountStr, setVipDiscountStr] = useState(formatNumberInput(String((v as any).vipDiscount || '')));
    const [costStr, setCostStr] = useState(formatNumberInput(String(v.costPrice || '')));
    const [mileageStr, setMileageStr] = useState(formatNumberInput(String(v.mileage || '')));
    const [priceA1Str, setPriceA1Str] = useState(formatNumberInput(String(v.priceA1 || '')));
    const [priceTaxStr, setPriceTaxStr] = useState(formatNumberInput(String(v.priceTax || '')));
    const [engineSizeStr, setEngineSizeStr] = useState(formatNumberInput(String(v.engineSize || '')));
    const [fuelType, setFuelType] = useState<'Petrol'|'Diesel'|'Electric'>(v.fuelType || 'Petrol');
    const [transmission, setTransmission] = useState<'Automatic'|'Manual'>(v.transmission || 'Automatic');
    const [autoLicenseFee, setAutoLicenseFee] = useState(v.licenseFee || 0);

    const [carPhotos, setCarPhotos] = useState<any[]>(v.photos || []);
    const [previewImage, setPreviewImage] = useState<string | null>(null);
    const [dragPhotoIdx, setDragPhotoIdx] = useState<number | null>(null);

    const [vrdSearch, setVrdSearch] = useState('');
    const [vrdResults, setVrdResults] = useState<any[]>([]);
    const [searching, setSearching] = useState(false);
    const [vrdOwnerRaw, setVrdOwnerRaw] = useState(''); 

    const cbDateMap: Record<string, string> = { 'HkInsurance': '香港保險', 'ReservedPlate': '留牌紙', 'Br': '商業登記 (BR)', 'LicenseFee': '香港牌費', 'MainlandJqx': '內地交強險', 'MainlandSyx': '內地商業險', 'ClosedRoad': '禁區紙', 'Approval': '批文卡', 'MainlandLicense': '內地行駛證', 'HkInspection': '香港驗車(中港)' };
    const HK_PORTS = ['皇崗', '深圳灣', '蓮塘', '沙頭角', '文錦渡', '港珠澳大橋(港)'];
    const MO_PORTS = ['港珠澳大橋(澳)', '關閘(拱北)', '橫琴', '青茂'];

    const cbFees = roundMoney((v.crossBorder?.tasks || []).reduce((sum: number, t: any) => sum + (Number(t.fee) || 0), 0));
    const totalReceived = roundMoney((v.payments || []).reduce((sum: number, p: any) => sum + (Number(p.amount) || 0), 0));
    const totalExpenses = roundMoney((v.expenses || []).reduce((sum: number, e: any) => sum + ((e.isIncludedInPrice || e.paymentMethod === 'Included') ? 0 : (Number(e.amount) || 0)), 0));
    const salesAddonsTotal = roundMoney(((v as any).salesAddons || []).reduce((sum: number, a: any) => sum + (a.isFree ? 0 : (Number(a.amount) || 0)), 0));
    const currentRealTimePrice = roundMoney(Number(priceStr.replace(/,/g, '')) || 0);
    const vipDiscountAmt = roundMoney(Number(vipDiscountStr.replace(/,/g, '')) || 0);
    // ★ 總應收 = 目標售價 - VIP 折扣 + 附加費
    const totalRevenue = roundMoney(currentRealTimePrice - vipDiscountAmt + salesAddonsTotal);
    const balance = roundMoney(totalRevenue - totalReceived);

    const pendingCbTasks = (v.crossBorder?.tasks || []).filter((t: any) => (t.fee !== 0) && !(v.payments || []).some((p: any) => p.relatedTaskId === t.id));

    const [newExpense, setNewExpense] = useState({ date: new Date().toISOString().split('T')[0], type: '', company: '', amount: '', status: 'Unpaid', paymentMethod: 'Cash', invoiceNo: '' });
    const [newPayment, setNewPayment] = useState({ date: new Date().toISOString().split('T')[0], type: settings.paymentTypes?.[0] || 'Deposit', amount: '', method: 'Cash', note: '', relatedTaskId: '' , tradeInVehicleId: ''});
    const [newAddon, setNewAddon] = useState({ name: '文件費', amount: '' });

    const [newCbExpense, setNewCbExpense] = useState({ 
        date: new Date().toISOString().split('T')[0], 
        type: '指標租金', 
        company: '', 
        amount: '', 
        status: 'Unpaid', 
        paymentMethod: 'Transfer', 
        isCrossBorder: true 
    });
    
    const [showCbPartnerSearch, setShowCbPartnerSearch] = useState(false);
    const [cbPartnerSearchResults, setCbPartnerSearchResults] = useState<string[]>([]);

    const handleSearchRelatedCbPartners = () => {
        const possiblePartners = new Set<string>();
        if (v.acquisition?.vendor) possiblePartners.add(v.acquisition.vendor);
        if (v.crossBorder?.insuranceAgent) possiblePartners.add(v.crossBorder.insuranceAgent);
        (v.crossBorder?.tasks || []).forEach((t:any) => { if (t.remark || t.note) possiblePartners.add(t.remark || t.note); });
        (v.expenses || []).filter((e:any) => e.isCrossBorder).forEach((e:any) => { if (e.company) possiblePartners.add(e.company); });

        const results = Array.from(possiblePartners).filter(Boolean);
        if (results.length > 0) {
            setCbPartnerSearchResults(results);
            setShowCbPartnerSearch(true);
        } else {
            alert('這台車目前沒有關聯任何行家或對象紀錄。');
        }
    };

    const handleAddCbExpenseClick = async () => {
        const amt = Number(newCbExpense.amount.replace(/,/g, ''));
        if (amt > 0) {
            let finalStatus = 'Unpaid';
            let finalMethod = newCbExpense.paymentMethod;

            if (finalMethod === 'Staff_Advance') {
                finalStatus = 'Paid';
                if (db && appId && staffId) {
                    if (!confirm(`確定要以「員工代墊」記錄這筆 ${newCbExpense.type} $${amt} 嗎？\n\n系統將自動標記此單為已付，並將款項加入您的「員工往來帳」中。`)) return;

                    try {
                        const { collection, addDoc, serverTimestamp } = await import('firebase/firestore');
                        await addDoc(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'staff_ledgers'), {
                            staffId: staffId,
                            date: newCbExpense.date || new Date().toISOString().split('T')[0],
                            type: 'payable', 
                            amount: amt,
                            note: `[中港代墊] ${v.regMark || '未出牌'} - ${newCbExpense.type} ${newCbExpense.company ? `(${newCbExpense.company})` : ''}`,
                            relatedEntryId: `entry_${Date.now()}`,
                            createdAt: serverTimestamp()
                        });
                        alert('✅ 代墊紀錄已成功拋轉至【財務總覽 -> 員工報銷】！');
                    } catch (err) { console.error("寫入員工帳戶失敗", err); }
                }
            } else {
                const isPaid = finalMethod && finalMethod !== 'Unpaid';
                finalStatus = isPaid ? 'Paid' : 'Unpaid';
                finalMethod = isPaid ? finalMethod : '';

                if (finalStatus === 'Unpaid' && newCbExpense.company && db && appId && staffId) {
                    if (confirm(`是否將此筆中港費用 [${newCbExpense.type} $${amt}] 轉入【行家來往】總帳，與「${newCbExpense.company}」統一對數結算？`)) {
                        try {
                            const { collection, addDoc, serverTimestamp } = await import('firebase/firestore');
                            await addDoc(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'partner_ledgers'), { 
                                partner: newCbExpense.company, 
                                date: newCbExpense.date || new Date().toISOString().split('T')[0], 
                                type: 'payable', 
                                amount: amt, 
                                note: `[中港費用] ${v.regMark || '未出牌'} - ${newCbExpense.type}`,
                                sourceModule: 'vehicle_expense', 
                                vehicleId: v.id || 'new_vehicle',
                                createdAt: serverTimestamp(), 
                                createdBy: staffId 
                            });
                            finalStatus = 'Transferred'; 
                            alert(`✅ 已成功轉入【財務總覽 -> 行家來往】！`);
                        } catch (err) { console.error("轉帳失敗", err); }
                    }
                }
            }

            const obj = { id: Date.now().toString(), ...newCbExpense, amount: amt, status: finalStatus, paymentMethod: finalMethod };
            if (v.id) addExpense(v.id, obj as any);
            else setEditingVehicle((prev: any) => ({ ...prev, expenses: [...(prev.expenses || []), obj] }));
            
            if (newCbExpense.company && !(settings.expenseCompanies || []).includes(newCbExpense.company)) {
                updateSettings('expenseCompanies', [...(settings.expenseCompanies || []), newCbExpense.company]);
            }

            setNewCbExpense({ ...newCbExpense, amount: '', paymentMethod: 'Unpaid', company: '' }); 
        }
    };

    const [newMaintenance, setNewMaintenance] = useState({ date: new Date().toISOString().split('T')[0], item: '', vendor: '', cost: '', costStatus: 'Unpaid', charge: '', chargeStatus: 'Unpaid', note: '' });
    const [expandedMaintId, setExpandedMaintId] = useState<string | null>(null);
 
    const [newFinancing, setNewFinancing] = useState({ 
        startDate: new Date().toISOString().split('T')[0], 
        lenderName: '', 
        principal: '', 
        annualRate: '', 
        status: 'Active' 
    });

    const safeUpdateFinancing = async (newRecords: any[]) => {
        setEditingVehicle((prev: any) => prev ? { ...prev, financingRecords: newRecords } : null);
        if (v.id && db) {
            try {
                const { updateDoc, doc } = await import('firebase/firestore');
                await updateDoc(doc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'inventory', v.id), {
                    financingRecords: newRecords
                });
            } catch (e) { console.error("更新墊資記錄失敗", e); }
        }
    };

    const handleUpdateFinancingField = (id: string, field: string, value: any) => {
        const newRecords = (v.financingRecords || []).map((f: any) => f.id === id ? { ...f, [field]: value } : f);
        safeUpdateFinancing(newRecords);
    };
 
    const handleAddFinancing = () => {
        const prin = Number(newFinancing.principal.replace(/,/g, ''));
        const rate = Number(newFinancing.annualRate);
        if (newFinancing.lenderName && prin > 0) {
            const obj = { id: Date.now().toString(), ...newFinancing, principal: prin, annualRate: rate };
            safeUpdateFinancing([...(v.financingRecords || []), obj]);
            setNewFinancing({ startDate: new Date().toISOString().split('T')[0], lenderName: '', principal: '', annualRate: '', status: 'Active' });
        } else {
            alert('請填寫墊資方名稱與本金！');
        }
    };

   

   // ★ 修正 1：刪除墊資時，同時精準刪除總帳中的連動紀錄
    const handleDeleteFinancing = async (id: string) => {
        if(!confirm("確定刪除此筆墊資記錄？\n⚠️ 若已結算，系統將同步刪除【財務總覽】中的連動帳目。")) return;
        
        safeUpdateFinancing((v.financingRecords || []).filter((f: any) => f.id !== id));

        // 執行連動刪除 (透過確定的文件 ID)
        if (db && appId) {
            try {
                const { doc, deleteDoc } = await import('firebase/firestore');
                const ledgerRef = collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'partner_ledgers');
                await deleteDoc(doc(ledgerRef, `fin_int_${id}`)); // 刪除利息帳
                await deleteDoc(doc(ledgerRef, `fin_prp_${id}`)); // 刪除本金帳
            } catch (e) {
                console.error("連動刪除總帳失敗", e);
            }
        }
    };

    // ★ 修正 2：結算利息時，改用 setDoc 實現冪等操作 (Idempotent Write)，防止重複產生帳目
    const handleSettleFinancing = async (f: any) => {
        const endDate = new Date().toISOString().split('T')[0]; 
        const start = new Date(f.startDate);
        const end = new Date(endDate);
        
        const diffDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
        const actualDays = diffDays > 0 ? diffDays : 1; 

        let calculatedInterest = 0;
        let billingDesc = "";
        const threeMonthsInDays = 90;

        if (actualDays <= threeMonthsInDays) {
            calculatedInterest = Math.round(f.principal * (f.annualRate / 100) * (3 / 12));
            billingDesc = "首期 3 個月";
        } else {
            const remainingDays = actualDays - threeMonthsInDays;
            if (remainingDays <= 30) {
                const baseInterest = f.principal * (f.annualRate / 100) * (3 / 12);
                const dailyInterest = (f.principal * (f.annualRate / 100)) / 365 * remainingDays;
                calculatedInterest = Math.round(baseInterest + dailyInterest);
                billingDesc = `首期 3 個月 + 按天計息 (${remainingDays}天)`;
            } else {
                calculatedInterest = Math.round(f.principal * (f.annualRate / 100) * (6 / 12));
                billingDesc = "滿 3 個月且逾期超 30 天，以 6 個月計";
            }
        }

        const updated = { 
            ...f, status: 'Settled', endDate: endDate, 
            actualInterest: calculatedInterest, actualDays: actualDays, billedMonths: billingDesc 
        };
        safeUpdateFinancing((v.financingRecords || []).map((x: any) => x.id === f.id ? updated : x));
        
        if (db && appId && staffId) {
            try {
                const { doc, setDoc, serverTimestamp, collection } = await import('firebase/firestore');
                const ledgerRef = collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'partner_ledgers');
                
                // 使用確定的 ID：`fin_int_${f.id}` 與 `fin_prp_${f.id}`
                // { merge: true } 確保重複點擊時只會覆蓋/更新，絕對不會產生多筆重複紀錄
                if (calculatedInterest > 0) {
                    await setDoc(doc(ledgerRef, `fin_int_${f.id}`), { 
                        partner: f.lenderName, date: endDate, type: 'payable', amount: calculatedInterest, 
                        note: `[系統結算] ${v.regMark || '未出牌'} 融資利息 (${billingDesc})`, sourceModule: 'vehicle_finance',
                        vehicleId: v.id, createdAt: serverTimestamp(), createdBy: staffId 
                    }, { merge: true });
                }
                await setDoc(doc(ledgerRef, `fin_prp_${f.id}`), { 
                    partner: f.lenderName, date: endDate, type: 'payable', amount: f.principal, 
                    note: `[系統結算] ${v.regMark || '未出牌'} 融資本金歸還`, sourceModule: 'vehicle_finance',
                    vehicleId: v.id, createdAt: serverTimestamp(), createdBy: staffId 
                }, { merge: true });

                alert(`✅ 結息完成！\n\n實際經過: ${actualDays} 天\n計費模式: ${billingDesc}\n產生利息: $${calculatedInterest.toLocaleString()}\n\n系統已自動將本金與利息同步至【財務總覽】！`);
            } catch (err) {
                console.error("連動寫入總帳失敗", err);
                alert(`結息成功，但連動寫入財務總帳失敗，請手動補登。`);
            }
        } else {
            alert(`✅ 結息完成！\n產生利息: $${calculatedInterest.toLocaleString()}`);
        }
    };

    const executeLoanAgreementPrint = (e: React.MouseEvent, f: any) => {
        e.preventDefault();
        
        const reportTitle = `Loan_Agreement_${escapeHtml(f.lenderName)}_${v.regMark || 'TBC'}`;
        const currentDate = new Date().toLocaleDateString('zh-HK');
        
        const htmlContent = `
            <div style="padding: 40px; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #1e293b;">
                <div style="text-align: center; margin-bottom: 30px; border-bottom: 2px solid #1e293b; padding-bottom: 20px;">
                    <h1 style="margin: 0 0 5px 0; font-size: 26px; font-weight: 900; letter-spacing: 2px;">GOLD LAND AUTO</h1>
                    <h2 style="margin: 0 0 10px 0; font-size: 16px; color: #475569; letter-spacing: 5px;">金田汽車</h2>
                    <p style="margin: 0; font-size: 16px; font-weight: bold; background: #f3e8ff; color: #6b21a8; display: inline-block; padding: 4px 12px; border-radius: 4px; border: 1px solid #d8b4fe;">車輛墊資借貸協議 (VEHICLE FINANCING AGREEMENT)</p>
                </div>

                <div style="display: flex; justify-content: space-between; margin-bottom: 25px; font-size: 13px;">
                    <table style="width: 48%; border-collapse: collapse;">
                        <tr><td style="font-weight: bold; color: #64748b; padding-bottom: 8px; width: 120px;">借款方 (Borrower):</td><td style="font-weight: bold; font-size: 14px; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px;">GOLD LAND AUTO (金田汽車)</td></tr>
                        <tr><td style="font-weight: bold; color: #64748b; padding-top: 8px; padding-bottom: 8px;">貸款方 (Lender):</td><td style="font-weight: bold; font-size: 14px; border-bottom: 1px solid #e2e8f0; padding-top: 8px; padding-bottom: 8px; color: #7e22ce;">${escapeHtml(f.lenderName)}</td></tr>
                        <tr><td style="font-weight: bold; color: #64748b; padding-top: 8px;">簽署日期 (Date):</td><td style="padding-top: 8px; font-family: monospace;">${currentDate}</td></tr>
                    </table>
                    <table style="width: 48%; border-collapse: collapse;">
                        <tr><td style="font-weight: bold; color: #64748b; padding-bottom: 8px; width: 120px;">融資本金 (Principal):</td><td style="font-weight: 900; font-size: 18px; border-bottom: 1px solid #e2e8f0; padding-bottom: 8px; font-family: monospace; color: #b91c1c;">${formatCurrency(f.principal)}</td></tr>
                        <tr><td style="font-weight: bold; color: #64748b; padding-top: 8px; padding-bottom: 8px;">雙方議定年利率:</td><td style="padding-top: 8px; padding-bottom: 8px; font-family: monospace; font-weight: bold; border-bottom: 1px solid #e2e8f0;">${f.annualRate}% (P.A.)</td></tr>
                        <tr><td style="font-weight: bold; color: #64748b; padding-top: 8px;">起息日 (Start Date):</td><td style="padding-top: 8px; font-family: monospace; font-weight: bold;">${f.startDate}</td></tr>
                    </table>
                </div>

                <h3 style="font-size: 14px; color: #334155; border-bottom: 2px solid #e2e8f0; padding-bottom: 5px; margin-bottom: 15px; margin-top: 30px;">1. 抵押/標的車輛資料 (Vehicle Particulars)</h3>
                <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 30px; text-align: left;">
                    <tr style="background-color: #f8fafc;">
                        <th style="padding: 10px; border: 1px solid #cbd5e1; width: 25%;">車牌號碼 (Reg Mark)</th>
                        <th style="padding: 10px; border: 1px solid #cbd5e1; width: 25%;">廠牌及型號 (Make & Model)</th>
                        <th style="padding: 10px; border: 1px solid #cbd5e1; width: 15%;">年份 (Year)</th>
                        <th style="padding: 10px; border: 1px solid #cbd5e1; width: 35%;">底盤號碼 (Chassis No.)</th>
                    </tr>
                    <tr>
                        <td style="padding: 10px; border: 1px solid #e2e8f0; font-weight: bold; font-family: monospace;">${v.regMark || 'TBC (未出牌)'}</td>
                        <td style="padding: 10px; border: 1px solid #e2e8f0; font-weight: bold;">${v.make || ''} ${v.model || ''}</td>
                        <td style="padding: 10px; border: 1px solid #e2e8f0; text-align: center;">${v.year || '-'}</td>
                        <td style="padding: 10px; border: 1px solid #e2e8f0; font-family: monospace; font-weight: bold;">${v.chassisNo || 'TBC'}</td>
                    </tr>
                </table>

                <h3 style="font-size: 14px; color: #334155; border-bottom: 2px solid #e2e8f0; padding-bottom: 5px; margin-bottom: 15px;">2. 借貸條款與細則 (Terms & Conditions)</h3>
                <div style="font-size: 12px; line-height: 1.8; color: #475569; background-color: #f8fafc; padding: 15px; border: 1px solid #e2e8f0; border-radius: 8px;">
                    <ol style="margin: 0; padding-left: 20px;">
                        <li style="margin-bottom: 8px;"><b>借款目的：</b>本筆墊資款項專用於上述標的車輛之進貨或營運周轉。</li>
                        <li style="margin-bottom: 8px;"><b>利息計算與週期：</b>利息自「起息日」起算，按雙方議定之年利率 <b>${f.annualRate}%</b> 計算。利息結算首期以三個月為一期 (不足三個月按三個月計算)。若到期後 30 天內結算，超出之天數則按天數比例計息；若超出 30 天仍未結清，則自動進入下一期，累計以六個月計息 (或按雙方另行書面約定辦理)。</li>
                        <li style="margin-bottom: 8px;"><b>本息償還：</b>借款方須於標的車輛成功售出並收到客戶尾數後，或於貸款方要求之合理期限內，將融資本金及已產生之利息全數歸還予貸款方。</li>
                        <li style="margin-bottom: 8px;"><b>資產擔保：</b>於本金及利息全數結清前，上述標的車輛之處分權及相關權益受本協議約束，作為本筆債務之參考擔保。</li>
                        <li><b>爭議解決：</b>本協議受香港特別行政區法律管轄。雙方如有爭議，應本著誠信原則協商解決。</li>
                    </ol>
                </div>

                <div style="margin-top: 80px; display: flex; justify-content: space-between;">
                    <div style="width: 40%; border-top: 1px solid #94a3b8; text-align: center; padding-top: 10px; font-size: 12px; color: #475569;">
                        <b>借款方 (Borrower)</b><br/>
                        GOLD LAND AUTO<br/>
                        Authorized Signature & Chop
                    </div>
                    <div style="width: 40%; border-top: 1px solid #94a3b8; text-align: center; padding-top: 10px; font-size: 12px; color: #475569;">
                        <b>貸款方 (Lender)</b><br/>
                        ${escapeHtml(f.lenderName)}<br/>
                        Authorized Signature
                    </div>
                </div>
            </div>
        `;

        const globalPrintFn = (window as any).triggerSmartPrint || (window as any).triggerDocumentPrint;
        if (typeof globalPrintFn === 'function') {
            globalPrintFn(htmlContent, reportTitle);
        } else {
            const printWin = window.open('', '_blank');
            if (printWin) {
                printWin.document.write(`<html><head><title>${reportTitle}</title><style>@page { size: A4; margin: 15mm; } body { margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }</style></head><body>${htmlContent}</body></html>`);
                printWin.document.close();
                printWin.focus();
                printWin.onafterprint = () => printWin.close();
                setTimeout(() => { printWin.print(); printWin.close(); }, 250);
            } else {
                alert("⚠️ 瀏覽器阻擋了彈出視窗，請允許彈出視窗以進行列印！");
            }
        }
    };
 
    const [editingMaintenanceId, setEditingMaintenanceId] = useState<string | null>(null);
    const [editMaintenanceForm, setEditMaintenanceForm] = useState<any>({});

    const safeUpdateMaintenance = async (newRecords: any[]) => {
        setEditingVehicle((prev: any) => prev ? { ...prev, maintenanceRecords: newRecords } : null);
        
        if (v.id && db) {
            try {
                const { updateDoc, doc } = await import('firebase/firestore');
                await updateDoc(doc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'inventory', v.id), {
                    maintenanceRecords: newRecords
                });
            } catch (e) { console.error("更新失敗", e); }
        }
    };

    const handleAddMaintenance = () => {
        const cst = Number(newMaintenance.cost.replace(/,/g, ''));
        const chg = Number(newMaintenance.charge.replace(/,/g, ''));
        if (newMaintenance.item) {
            const obj = { id: Date.now().toString(), ...newMaintenance, cost: cst, charge: chg };
            
            safeUpdateMaintenance([...(v.maintenanceRecords || []), obj]);
            
            if (newMaintenance.item && !settings.expenseTypes.some((t:any) => typeof t === 'string' ? t === newMaintenance.item : t.name === newMaintenance.item)) {
                updateSettings('expenseTypes', [...settings.expenseTypes, newMaintenance.item]);
            }
            if (newMaintenance.vendor && !settings.expenseCompanies.includes(newMaintenance.vendor)) {
                updateSettings('expenseCompanies', [...settings.expenseCompanies, newMaintenance.vendor]);
            }

            setNewMaintenance({ date: new Date().toISOString().split('T')[0], item: '', vendor: '', cost: '', costStatus: 'Unpaid', charge: '', chargeStatus: 'Unpaid', note: '' });
        }
    };
    
    const handleDeleteMaintenance = (id: string) => {
        safeUpdateMaintenance((v.maintenanceRecords || []).filter((m: any) => m.id !== id));
    };
    
    const toggleMaintenanceStatus = (m: any, type: 'costStatus' | 'chargeStatus') => {
        const isCurrentlyPaid = m[type] === 'Paid';
        const newStatus = isCurrentlyPaid ? 'Unpaid' : 'Paid';
        const prefix = type === 'costStatus' ? 'cost' : 'charge';

        const updated = { ...m, [type]: newStatus };
        if (!isCurrentlyPaid) {
            updated[`${prefix}Method`] = 'Transfer';
            updated[`${prefix}Date`] = new Date().toISOString().split('T')[0];
        } else {
            updated[`${prefix}Method`] = '';
            updated[`${prefix}Date`] = '';
            updated[`${prefix}Remark`] = '';
        }
        
        safeUpdateMaintenance((v.maintenanceRecords || []).map((x: any) => x.id === m.id ? updated : x));
    };

    const updateMaintDetail = (id: string, field: string, value: string) => {
        safeUpdateMaintenance((v.maintenanceRecords || []).map((x: any) => x.id === id ? { ...x, [field]: value } : x));
    };
    const startEditMaintenance = (m: any) => {
        setEditingMaintenanceId(m.id);
        setEditMaintenanceForm({ ...m, cost: m.cost?.toString() || '0', charge: m.charge?.toString() || '0' });
    };

    const saveEditMaintenance = () => {
        const cst = Number(editMaintenanceForm.cost.replace(/,/g, ''));
        const chg = Number(editMaintenanceForm.charge.replace(/,/g, ''));
        const updated = { ...editMaintenanceForm, cost: cst, charge: chg };
        safeUpdateMaintenance((v.maintenanceRecords || []).map((x: any) => x.id === editingMaintenanceId ? updated : x));
        setEditingMaintenanceId(null);
    };

    const handleUpdateAddon = (id: string, field: string, value: any) => {
        const newAddons = ((v as any).salesAddons || []).map((a: any) => a.id === id ? { ...a, [field]: value } : a);
        if (v.id) updateSubItem(v.id, 'salesAddons', newAddons);
        else setEditingVehicle((prev: any) => prev ? { ...prev, salesAddons: newAddons } : null);
    };

    const handleUpdatePayment = (id: string, field: string, value: any) => {
        const newPayments = (v.payments || []).map((p: any) => p.id === id ? { ...p, [field]: value } : p);
        if (v.id) updateSubItem(v.id, 'payments', newPayments);
        else setEditingVehicle((prev: any) => prev ? { ...prev, payments: newPayments } : null);
    };

    const handleUpdateAcqPayment = (id: string, field: string, value: any) => {
        const newAcqPayments = acqPayments.map(p => p.id === id ? { ...p, [field]: value } : p);
        setAcqPayments(newAcqPayments);
    };
    
    const handleAddPaymentClick = () => {
        const amt = roundMoney(Number(newPayment.amount.replace(/,/g, '')));
        if (amt > 0) {
            const obj = { id: Date.now().toString(), ...newPayment, amount: amt };
            if (v.id) { addPayment(v.id, obj as any); } 
            else { setEditingVehicle((prev: any) => ({ ...prev, payments: [...(prev.payments || []), obj] })); }

            // ★ 智能交收檢測：若本次收款後應收尾數已清零，且狀態仍為「在庫/已訂」，自動詢問切換為「已售」
            const nextBalance = roundMoney(balance - amt);
            if (nextBalance <= 0 && (currentStatus === 'Reserved' || currentStatus === 'In Stock')) {
                if (confirm('🎉 此車應收尾數已全數收齊！\n\n是否同步將車輛狀態由「' + (currentStatus === 'Reserved' ? '已訂' : '在庫') + '」切換為「已售 (Sold)」？（切換並儲存後將自動從待結清看板歸檔）')) {
                    setCurrentStatus('Sold');
                    setStatusDates(prev => ({ ...prev, 'Sold': prev['Sold'] || newPayment.date || new Date().toISOString().split('T')[0] }));
                }
            }

            setNewPayment({ ...newPayment, amount: '', note: '', relatedTaskId: '', method: 'Cash', tradeInVehicleId: '' }); 
        }
    };

    const handleTagClick = (tag: string) => {
        const textarea = document.querySelector('textarea[name="salesRemarks"]') as HTMLTextAreaElement;
        if (textarea) {
            let currentVal = textarea.value.trim();
            if (currentVal && !currentVal.endsWith(',')) {
                currentVal += ', ';
            } else if (currentVal && currentVal.endsWith(',')) {
                currentVal += ' ';
            }
            
            if (!textarea.value.includes(tag)) {
                textarea.value = currentVal + tag;
                textarea.dispatchEvent(new Event('change', { bubbles: true }));
            }
        }
    };

    const recommendedTags = useMemo(() => {
        const similarCars = inventory?.filter((c: any) => c.make === selectedMake && c.model === v.model) || [];
        const wordsFreq: Record<string, number> = {};
        
        similarCars.forEach((c: any) => {
            if (c.salesRemarks) {
                c.salesRemarks.split(',').map((s: string) => s.replace(/^[-\s]+/, '').trim()).filter(Boolean).forEach((w: string) => {
                    wordsFreq[w] = (wordsFreq[w] || 0) + 1;
                });
            }
        });
        
        const topUsedByModel = Object.entries(wordsFreq).sort((a, b) => b[1] - a[1]).slice(0, 6).map(e => e[0]);

        const dbTags = settings?.equipmentTags?.[selectedMake] || EQUIPMENT_DB[selectedMake] || [];
        const generalTags = settings?.equipmentTags?.['General'] || EQUIPMENT_DB['General'] || [];

        return {
            smart: Array.from(new Set([...topUsedByModel, ...dbTags])),
            general: generalTags
        };
    }, [selectedMake, v.model, inventory, settings?.equipmentTags]);
    
    const handleDeletePaymentClick = (pid: string) => {
        if (v.id) deletePayment(v.id, pid);
        else setEditingVehicle((prev: any) => ({ ...prev, payments: (prev.payments || []).filter((p: any) => p.id !== pid) }));
    };

    const handleAddAddonClick = () => {
        const amt = Number(newAddon.amount.replace(/,/g, ''));
        if (amt > 0) {
            const obj = { id: Date.now().toString(), name: newAddon.name, amount: amt };
            if (v.id) addSalesAddon(v.id, obj);
            else setEditingVehicle((prev: any) => ({ ...prev, salesAddons: [...(prev.salesAddons || []), obj] }));
            
            const currentAddons = settings.salesAddonItems || [];
            if (newAddon.name && !currentAddons.includes(newAddon.name)) {
                updateSettings('salesAddonItems', [...currentAddons, newAddon.name]);
            }

            setNewAddon({ name: '', amount: '' }); 
        }
    };

    const handleDeleteAddonClick = (aid: string) => {
        if (v.id) deleteSalesAddon(v.id, aid);
        else setEditingVehicle((prev: any) => ({ ...prev, salesAddons: (prev.salesAddons || []).filter((a: any) => a.id !== aid) }));
    };

    const handleAddExpenseClick = async () => {
        const amt = Number(newExpense.amount.replace(/,/g, ''));
        if (amt > 0) {
            let finalStatus = 'Unpaid';
            let finalMethod = newExpense.paymentMethod;

            if (finalMethod === 'Staff_Advance') {
                finalStatus = 'Paid'; 
                if (db && appId && staffId) {
                    const confirmAdvance = confirm(`確定要以「員工代墊」記錄這筆 ${newExpense.type} $${amt} 嗎？\n\n系統將自動標記此單為已付，並將款項加入您的「員工往來帳」中。`);
                    if (!confirmAdvance) return;

                    try {
                        const { collection, addDoc, serverTimestamp } = await import('firebase/firestore');
                        await addDoc(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'staff_ledgers'), {
                            staffId: staffId,
                            date: newExpense.date || new Date().toISOString().split('T')[0],
                            type: 'payable', 
                            amount: amt,
                            note: `[車輛代墊] ${v.regMark || '未出牌'} - ${newExpense.type} ${newExpense.company ? `(${newExpense.company})` : ''}`,
                            relatedEntryId: `entry_${Date.now()}`,
                            createdAt: serverTimestamp()
                        });
                        alert('✅ 代墊紀錄已成功拋轉至【財務總覽 -> 員工報銷】！');
                    } catch (err) {
                        console.error("寫入員工帳戶失敗", err);
                    }
                }
            } else {
                const isPaid = finalMethod && finalMethod !== 'Unpaid';
                finalStatus = isPaid ? 'Paid' : 'Unpaid';
                finalMethod = isPaid ? finalMethod : '';

                if (finalStatus === 'Unpaid' && newExpense.company && db && appId && staffId) {
                    const transfer = confirm(`是否將此筆費用 [${newExpense.type} $${amt}] 轉入【行家來往】總帳，與「${newExpense.company}」統一對數結算？`);
                    if (transfer) {
                        try {
                            const { collection, addDoc, serverTimestamp } = await import('firebase/firestore');
                            await addDoc(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'partner_ledgers'), { 
                                partner: newExpense.company, 
                                date: newExpense.date || new Date().toISOString().split('T')[0], 
                                type: 'payable', 
                                amount: amt, 
                                note: `[車輛費用] ${v.regMark || '未出牌'} - ${newExpense.type}`,
                                sourceModule: 'vehicle_expense',
                                vehicleId: v.id || 'new_vehicle',
                                createdAt: serverTimestamp(), 
                                createdBy: staffId 
                            });
                            finalStatus = 'Transferred'; 
                            alert(`✅ 已成功轉入【財務總覽 -> 行家來往】！日後請在總帳中與 ${newExpense.company} 統一結算。`);
                        } catch (err) {
                            console.error("轉帳失敗", err);
                        }
                    }
                }
            }

            const obj = { id: Date.now().toString(), ...newExpense, amount: amt, status: finalStatus, paymentMethod: finalMethod };
            if (v.id) addExpense(v.id, obj as any);
            else setEditingVehicle((prev: any) => ({ ...prev, expenses: [...(prev.expenses || []), obj] }));
            
            if (newExpense.type && !settings.expenseTypes.some((t:any) => typeof t === 'string' ? t === newExpense.type : t.name === newExpense.type)) {
                updateSettings('expenseTypes', [...settings.expenseTypes, { name: newExpense.type, defaultCompany: newExpense.company, defaultAmount: amt, defaultDays: '0' }]);
            }
            if (newExpense.company && !(settings.expenseCompanies || []).includes(newExpense.company)) {
                updateSettings('expenseCompanies', [...(settings.expenseCompanies || []), newExpense.company]);
            }

            setNewExpense({ ...newExpense, amount: '', paymentMethod: 'Unpaid' }); 
        }
    };

    const handleDeleteExpenseClick = (eid: string) => {
        if (v.id) deleteExpense(v.id, eid);
        else setEditingVehicle((prev: any) => ({ ...prev, expenses: (prev.expenses || []).filter((e: any) => e.id !== eid) }));
    };

   const handleToggleExpenseStatus = async (exp: any) => {
        if (exp.status === 'Transferred') {
            const revert = confirm('確定要解除鎖定，退回「未付」狀態嗎？\n\n⚠️ 系統將會【自動刪除】總帳中對應的應付紀錄！');
            if (revert) {
                if (v.id && db && appId) {
                    try {
                        const { collection, query, where, getDocs, deleteDoc, doc } = await import('firebase/firestore');
                        const q = query(
                            collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'partner_ledgers'), 
                            where('vehicleId', '==', v.id),
                            where('sourceModule', '==', 'vehicle_expense'),
                            where('amount', '==', exp.amount)
                        );
                        const snap = await getDocs(q);
                        snap.forEach(async (d) => {
                            await deleteDoc(doc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'partner_ledgers', d.id));
                        });
                        alert('✅ 已撤回總帳連動紀錄，狀態恢復為未付！');
                    } catch (err) {
                        console.error("刪除總帳連動紀錄失敗", err);
                    }
                }
                if (v.id) updateExpenseStatus(v.id, exp.id, 'Unpaid');
                else setEditingVehicle((prev: any) => ({ ...prev, expenses: (prev.expenses || []).map((e: any) => e.id === exp.id ? { ...e, status: 'Unpaid' } : e) }));
            }
            return;
        }

        const newStatus = exp.status === 'Paid' ? 'Unpaid' : 'Paid';
        
        if (newStatus === 'Unpaid' && db && appId && staffId && exp.company) {
             const transfer = confirm(`是否將此筆費用 [${exp.type} $${exp.amount}] 轉入【行家來往】總帳，與「${exp.company}」統一對數結算？`);
             if (transfer) {
                 try {
                     const { collection, addDoc, serverTimestamp } = await import('firebase/firestore');
                     await addDoc(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'partner_ledgers'), { 
                         partner: exp.company, 
                         date: new Date().toISOString().split('T')[0], 
                         type: 'payable', 
                         amount: exp.amount, 
                         note: `[車輛費用] ${v.regMark || '未出牌'} - ${exp.type}`,
                         sourceModule: 'vehicle_expense',
                         vehicleId: v.id,
                         createdAt: serverTimestamp(), 
                         createdBy: staffId 
                     });
                     
                     if (v.id) updateExpenseStatus(v.id, exp.id, 'Transferred');
                     else setEditingVehicle((prev: any) => ({ ...prev, expenses: (prev.expenses || []).map((e: any) => e.id === exp.id ? { ...e, status: 'Transferred' } : e) }));
                     alert(`✅ 已成功轉入！`);
                     return; 
                 } catch (err) {
                     console.error(err);
                 }
             }
        }

        if (v.id) updateExpenseStatus(v.id, exp.id, newStatus);
        else setEditingVehicle((prev: any) => ({ ...prev, expenses: (prev.expenses || []).map((e: any) => e.id === exp.id ? { ...e, status: newStatus } : e) }));
    };

    useEffect(() => {
        if (acqType === 'Import') {
            const fp = Number(acqForeignPrice.replace(/,/g, ''));
            const localCharges = Number(acqLocalChargesForeign.replace(/,/g, ''));
            const er = Number(acqExchangeRate);
            const port = Number(acqPortFee.replace(/,/g, ''));
            const a1 = Number(acqA1Price.replace(/,/g, ''));

            const costExcl = Math.round((fp + localCharges) * er) + port;
            setAcqCostExclTax(formatNumberInput(String(costExcl)));

            let frt = 0;
            if (a1 > 0) {
                if (a1 <= 150000) { frt = a1 * 0.46; }
                else if (a1 <= 300000) { frt = 150000 * 0.46 + (a1 - 150000) * 0.86; }
                else if (a1 <= 500000) { frt = 150000 * 0.46 + 150000 * 0.86 + (a1 - 300000) * 1.15; }
                else { frt = 150000 * 0.46 + 150000 * 0.86 + 200000 * 1.15 + (a1 - 500000) * 1.32; }
            }
            setAcqFrtTax(formatNumberInput(String(Math.round(frt))));
            setCostStr(formatNumberInput(String(costExcl + Math.round(frt))));
        }
    }, [acqForeignPrice, acqLocalChargesForeign, acqExchangeRate, acqPortFee, acqA1Price, acqType]);

    const totalAcqPaid = acqPayments.reduce((sum, p) => sum + Number(p.amount), 0);
    const acqOffsetAmount = acqType === 'Local' ? Number(acqOffsetStr.replace(/,/g, '')) : 0;
    
    const baseCost = roundMoney(Number(costStr.replace(/,/g, '')) || 0);
    const totalExpensesPaid = roundMoney(
        (v.expenses || [])
            .filter((e: any) => e.status === 'Paid' && !e.isIncludedInPrice && e.paymentMethod !== 'Included')
            .reduce((sum: number, e: any) => sum + (Number(e.amount) || 0), 0)
    );
    // ★ 已拋轉至【行家來往】總帳結算的費用（本車不再重複列為直接欠款）
    const totalExpensesTransferred = roundMoney(
        (v.expenses || [])
            .filter((e: any) => e.status === 'Transferred' && !e.isIncludedInPrice && e.paymentMethod !== 'Included')
            .reduce((sum: number, e: any) => sum + (Number(e.amount) || 0), 0)
    );
 
    // ★ 智能計算 1：動態計算墊資總利息 (包含進行中與已結算)
    const totalFinancingInterest = (v.financingRecords || []).reduce((sum: number, f: any) => {
        if (f.status === 'Settled') {
            return sum + (f.actualInterest || 0);
        } else if (f.status === 'Active') {
            // 對齊進階計息邏輯：首3個月為一期，之後30天內按天，超過30天進位為一期
            const start = new Date(f.startDate);
            const today = new Date();
            const diffDays = Math.ceil((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
            const actualDays = diffDays > 0 ? diffDays : 1;
            
            let calculatedInterest = 0;
            const threeMonthsInDays = 90;
            
            if (actualDays <= threeMonthsInDays) {
                // 首 3 個月內，直接收取 3 個月利息
                calculatedInterest = Math.round(f.principal * (f.annualRate / 100) * (3 / 12));
            } else {
                // 超過 3 個月
                const remainingDays = actualDays - threeMonthsInDays;
                if (remainingDays <= 30) {
                    // 多出的天數在 30 天內，按天計算 (首期3個月利息 + 按天利息)
                    const baseInterest = f.principal * (f.annualRate / 100) * (3 / 12);
                    const dailyInterest = (f.principal * (f.annualRate / 100)) / 365 * remainingDays;
                    calculatedInterest = Math.round(baseInterest + dailyInterest);
                } else {
                    // 超過 30 天，視為進入下一個 3 個月週期 (共收 6 個月利息)
                    calculatedInterest = Math.round(f.principal * (f.annualRate / 100) * (6 / 12));
                }
            }
            return sum + calculatedInterest;
        }
        return sum;
    }, 0);

    // ★ 核心修復：總成本必須包含「維修雜費」與「借貸墊資利息」
    const totalCostAll = Math.round(baseCost + totalExpenses + totalFinancingInterest);

    const hasFullAccess = staffId === 'BOSS' || currentUser?.modules?.includes('all') || currentUser?.dataAccess === 'all';
    
    // ★ 核心修復：利潤 = 總應收 - 總成本 (已包含利息)
    const netProfit = Math.round(totalRevenue - totalCostAll);
 
    const totalPaidAll = roundMoney(totalAcqPaid + acqOffsetAmount + totalExpensesPaid);
    // ★ 扣除已轉總帳金額，只顯示本車真正尚未處理的欠款
    const acqBalance = Math.max(0, roundMoney(totalCostAll - totalPaidAll - totalExpensesTransferred));
    
    const handleAddAcqPayment = () => {
        const amt = Number(newAcqPayment.amount.replace(/,/g, ''));
        if (amt > 0) {
            setAcqPayments([...acqPayments, { id: Date.now().toString(), ...newAcqPayment, amount: amt }]);
            if (newAcqPayment.note && !(settings.expenseCompanies || []).includes(newAcqPayment.note)) {
                updateSettings('expenseCompanies', [...(settings.expenseCompanies || []), newAcqPayment.note]);
            }
            setNewAcqPayment({ ...newAcqPayment, amount: '', note: '' });
        }
    };
    const handleDeleteAcqPayment = (id: string) => { setAcqPayments(acqPayments.filter(p => p.id !== id)); };

    const [showReconModal, setShowReconModal] = useState(false);
    const [reconVendor, setReconVendor] = useState('');
    const [reconItems, setReconItems] = useState<any[]>([]);

    const handleOpenReconModal = () => {
        const vendorName = acqVendor || '未指定供應商';
        const offsetAmt = Number(acqOffsetStr.replace(/,/g, '')) || 0;
        const advAmt = Number(acqAdvanceStr.replace(/,/g, '')) || 0;
        
        const items = [];

        if (acqType === 'Import') {
            const fp = Number(acqForeignPrice.replace(/,/g, '')) || 0;
            const localCharges = Number(acqLocalChargesForeign.replace(/,/g, '')) || 0;
            const er = Number(acqExchangeRate) || 1;
            const arrivalPrice = Math.round((fp + localCharges) * er * 100) / 100;
            const port = Number(acqPortFee.replace(/,/g, '')) || 0;
            const frt = Number(acqFrtTax.replace(/,/g, '')) || 0;

            if (arrivalPrice > 0) items.push({ id: 'arr', desc: '車輛到港價 (外幣車價+當地費用)', amount: arrivalPrice, type: 'payable' });
            if (port > 0) items.push({ id: 'port', desc: '本地費用 / 到港雜費 (Port Fee)', amount: port, type: 'payable' });
            if (frt > 0) items.push({ id: 'frt', desc: '入口稅 (FRT)', amount: frt, type: 'payable' });
        } else {
            const baseCost = Number(costStr.replace(/,/g, '')) || 0;
            if (baseCost > 0) items.push({ id: 'base', desc: '進貨本金 (Purchase Price)', amount: baseCost, type: 'payable' });
        }

        if (totalExpenses > 0) {
            items.push({ id: 'exp', desc: '車輛維修與其他雜費 (Maintenance & Expenses)', amount: totalExpenses, type: 'payable' });
        }

        if (advAmt > 0) items.push({ id: 'adv', desc: '代支費用 (Advance Fee)', amount: advAmt, type: 'payable' });
        
        acqPayments.forEach(p => {
            items.push({ id: p.id, desc: `[付款] ${p.date} - ${p.method} ${p.note ? `(${p.note})` : ''}`, amount: Number(p.amount) || 0, type: 'paid' });
        });
        if (offsetAmt > 0) items.push({ id: 'offset', desc: '對數抵銷 (Trade-in / 關聯單)', amount: offsetAmt, type: 'paid' });

        setReconVendor(vendorName);
        setReconItems(items);
        setShowReconModal(true);
    };

    const executeReconPrint = (e: React.MouseEvent) => {
        e.preventDefault();
        // ★ 財務精度保護：統一使用 roundMoney 消除 IEEE-754 浮點數累加與相減誤差
        const totalPayable = roundMoney(reconItems.filter(i => i.type === 'payable').reduce((sum, i) => sum + (Number(i.amount) || 0), 0));
        const totalPaid = roundMoney(reconItems.filter(i => i.type === 'paid').reduce((sum, i) => sum + (Number(i.amount) || 0), 0));
        const netBalance = roundMoney(totalPayable - totalPaid);
        const isReceivable = netBalance < 0;
        const absBalance = roundMoney(Math.abs(netBalance));

        setShowReconModal(false);

        const rawTitle = `Reconciliation_${v.year || ''} ${v.make || ''} ${v.model || ''}`.replace(/\s+/g, ' ').trim() || `Reconciliation_${v.regMark || 'Vehicle'}`;
        const safeReportTitle = escapeHtml(rawTitle);

        setTimeout(() => {
            const htmlContent = `
                <div style="padding: 40px; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #1e293b;">
                    <div style="text-align: center; margin-bottom: 30px; border-bottom: 2px solid #1e293b; padding-bottom: 20px;">
                        <h1 style="margin: 0 0 5px 0; font-size: 26px; font-weight: 900; letter-spacing: 2px;">GOLD LAND AUTO</h1>
                        <h2 style="margin: 0 0 10px 0; font-size: 16px; color: #475569; letter-spacing: 5px;">金田汽車</h2>
                        <p style="margin: 0; font-size: 16px; font-weight: bold; background: #f1f5f9; display: inline-block; padding: 4px 12px; border-radius: 4px; border: 1px solid #cbd5e1;">進貨對數單 (RECONCILIATION STATEMENT)</p>
                    </div>

                    <div style="display: flex; justify-content: space-between; margin-bottom: 30px; font-size: 12px;">
                        <table style="width: 48%; border-collapse: collapse;">
                            <tr><td style="font-weight: bold; color: #64748b; padding-bottom: 5px; white-space: nowrap; width: 100px;">代訂方/行家:</td><td style="font-weight: bold; font-size: 14px; border-bottom: 1px solid #e2e8f0; padding-bottom: 5px;">${escapeHtml(reconVendor)}</td></tr>
                            <tr><td style="font-weight: bold; color: #64748b; padding-top: 5px; white-space: nowrap;">結算日期:</td><td style="padding-top: 5px; font-family: monospace;">${escapeHtml(new Date().toLocaleDateString('zh-HK'))}</td></tr>
                        </table>
                        <table style="width: 48%; border-collapse: collapse;">
                            <tr><td style="font-weight: bold; color: #64748b; padding-bottom: 5px; white-space: nowrap; width: 80px;">車型:</td><td style="font-weight: bold; border-bottom: 1px solid #e2e8f0; padding-bottom: 5px;">${escapeHtml(v.make || '')} ${escapeHtml(v.model || '')} (${escapeHtml(v.year || '')})</td></tr>
                            <tr><td style="font-weight: bold; color: #64748b; padding-top: 5px; white-space: nowrap;">車身號碼:</td><td style="padding-top: 5px; font-family: monospace; font-weight: bold;">${escapeHtml(v.chassisNo || v.regMark || 'TBC')}</td></tr>
                        </table>
                    </div>

                    <h3 style="font-size: 14px; color: #b91c1c; border-bottom: 1px solid #fca5a5; padding-bottom: 5px; margin-bottom: 15px;">A. 應付款項 (Payables / Costs)</h3>
                    <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 30px;">
                        <tr style="background-color: #fef2f2; text-align: left;">
                            <th style="padding: 8px; border: 1px solid #fca5a5;">項目描述</th>
                            <th style="padding: 8px; border: 1px solid #fca5a5; text-align: right; width: 150px;">金額 (HKD)</th>
                        </tr>
                        ${reconItems.filter(i => i.type === 'payable').map(i => `
                        <tr>
                            <td style="padding: 8px; border: 1px solid #e2e8f0;">${escapeHtml(i.desc)}</td>
                            <td style="padding: 8px; border: 1px solid #e2e8f0; text-align: right; font-family: monospace;">${formatCurrency(i.amount)}</td>
                        </tr>
                        `).join('')}
                        <tr style="background-color: #f8fafc; font-weight: bold;">
                            <td style="padding: 10px 8px; border: 1px solid #e2e8f0; text-align: right;">應付總計 (Total Payable):</td>
                            <td style="padding: 10px 8px; border: 1px solid #e2e8f0; text-align: right; font-family: monospace; color: #b91c1c; font-size: 14px;">${formatCurrency(totalPayable)}</td>
                        </tr>
                    </table>

                    <h3 style="font-size: 14px; color: #1d4ed8; border-bottom: 1px solid #93c5fd; padding-bottom: 5px; margin-bottom: 15px;">B. 已付/抵銷紀錄 (Payments & Offsets)</h3>
                    <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 30px;">
                        <tr style="background-color: #eff6ff; text-align: left;">
                            <th style="padding: 8px; border: 1px solid #93c5fd;">項目描述</th>
                            <th style="padding: 8px; border: 1px solid #93c5fd; text-align: right; width: 150px;">金額 (HKD)</th>
                        </tr>
                        ${reconItems.filter(i => i.type === 'paid').map(i => `
                        <tr>
                            <td style="padding: 8px; border: 1px solid #e2e8f0;">${escapeHtml(i.desc)}</td>
                            <td style="padding: 8px; border: 1px solid #e2e8f0; text-align: right; font-family: monospace; color: #1d4ed8;">${formatCurrency(i.amount)}</td>
                        </tr>
                        `).join('')}
                        ${reconItems.filter(i => i.type === 'paid').length === 0 ? `<tr><td colspan="2" style="padding: 15px; border: 1px solid #e2e8f0; text-align: center; color: #94a3b8;">尚無紀錄</td></tr>` : ''}
                        <tr style="background-color: #f8fafc; font-weight: bold;">
                            <td style="padding: 10px 8px; border: 1px solid #e2e8f0; text-align: right;">已付總計 (Total Paid):</td>
                            <td style="padding: 10px 8px; border: 1px solid #e2e8f0; text-align: right; font-family: monospace; color: #1d4ed8; font-size: 14px;">${formatCurrency(totalPaid)}</td>
                        </tr>
                    </table>

                    <div style="background-color: ${isReceivable ? '#f0fdf4' : (netBalance === 0 ? '#f8fafc' : '#fef2f2')}; border: 2px solid ${isReceivable ? '#86efac' : (netBalance === 0 ? '#cbd5e1' : '#fca5a5')}; border-radius: 8px; padding: 20px; text-align: right;">
                        <span style="font-size: 14px; font-weight: bold; color: #334155; margin-right: 15px;">
                            ${isReceivable ? '最終應收帳款 (Net Receivable):' : (netBalance === 0 ? '已結清 (Settled):' : '最終應付尾數 (Net Payable):')}
                        </span>
                        <span style="font-size: 24px; font-weight: 900; font-family: monospace; color: ${isReceivable ? '#16a34a' : (netBalance === 0 ? '#475559' : '#dc2626')};">
                            ${formatCurrency(absBalance)}
                        </span>
                    </div>
                    
                    <div style="margin-top: 60px; display: flex; justify-content: space-between;">
                        <div style="width: 40%; border-top: 1px solid #94a3b8; text-align: center; padding-top: 10px; font-size: 12px; color: #475569;">
                            Prepared By (經手人)<br/><b>${escapeHtml(staffId)}</b>
                        </div>
                        <div style="width: 40%; border-top: 1px solid #94a3b8; text-align: center; padding-top: 10px; font-size: 12px; color: #475569;">
                            Vendor Signature (代訂方簽署)
                        </div>
                    </div>
                </div>
            `;

            const globalPrintFn = (window as any).triggerSmartPrint || (window as any).triggerDocumentPrint;
            
            if (typeof globalPrintFn === 'function') {
                globalPrintFn(htmlContent, rawTitle);
            } else {
                const printWin = window.open('', '_blank');
                if (printWin) {
                    printWin.document.write(`<html><head><title>${safeReportTitle}</title><style>@page { size: A4; margin: 10mm; } body { margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }</style></head><body>${htmlContent}</body></html>`);
                    printWin.document.close();
                    printWin.focus();
                    printWin.onafterprint = () => printWin.close();
                    setTimeout(() => {
                        printWin.print();
                        printWin.close();
                    }, 250);
                } else {
                    alert("⚠️ 瀏覽器阻擋了彈出視窗，請允許彈出視窗以進行列印！");
                }
            }
        }, 150); 
    };

    useEffect(() => {
    const size = Number(engineSizeStr.replace(/,/g, '')) || 0;
    const fee = calculateLicenseFee(fuelType, size);
    setAutoLicenseFee(fee);

    // 若待新增的收費欄正處於「牌費」項目，修改 CC 數或能源類型時即時同步金額
    if (newAddon.name && newAddon.name.includes('牌費') && fee > 0) {
        const extra = newAddon.name.includes('首次登記') ? 100 : 0;
        setNewAddon(prev => ({ ...prev, amount: formatNumberInput(String(roundMoney(fee + extra))) }));
    }
}, [fuelType, engineSizeStr]);
    const calcRegisteredPrice = () => { const a1 = Number(priceA1Str.replace(/,/g, '')) || 0; const tax = Number(priceTaxStr.replace(/,/g, '')) || 0; return formatNumberInput(String(a1 + tax)); };

    useEffect(() => {
        if (!v.id || !db || !staffId) return;
        let currentMediaItems: any[] = [];
        let currentDbItems: any[] = [];
        
        const updateMergedPhotos = () => {
            const fullItems: any[] = [];
            let primaryItem: any = null;
            currentMediaItems.forEach(data => { if (data.isPrimary) primaryItem = data; else fullItems.push(data); });
            currentDbItems.forEach(data => {
                if (data.attachments && Array.isArray(data.attachments)) {
                    data.attachments.forEach((url: string) => {
                        fullItems.push({ url, mediaType: 'document', tags: ['文件', data.docType || '資料庫文件'], source: 'database', dbEntryId: data.id });
                    });
                }
            });
            if (primaryItem) fullItems.unshift(primaryItem);
            
            const uniqueUrls = new Set();
            const uniqueItems = fullItems.filter(item => {
                const url = typeof item === 'string' ? item : item.url;
                if (uniqueUrls.has(url)) return false;
                uniqueUrls.add(url); return true;
            });
            setCarPhotos(uniqueItems);
        };

        const unsubMedia = onSnapshot(query(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'media_library'), where('status', '==', 'linked'), where('relatedVehicleId', '==', v.id)), (snapshot) => {
            currentMediaItems = snapshot.docs.map(doc => doc.data());
            updateMergedPhotos();
        });

        const unsubDb = onSnapshot(query(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'database'), where('category', '==', 'Vehicle')), (snapshot) => {
            const targetPlate = (v.regMark || '').toUpperCase().trim();
            const targetChassis = (v.chassisNo || '').toUpperCase().trim();
            currentDbItems = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as any)).filter((data: any) => {
                const dbPlate = (data.plateNoHK || '').toUpperCase().trim();
                const dbChassis = (data.chassisNo || '').toUpperCase().trim();
                const isPlateMatch = targetPlate && targetPlate !== '未出牌' && (dbPlate === targetPlate || (data.relatedPlateNo && data.relatedPlateNo.toUpperCase().includes(targetPlate)));
                const isChassisMatch = targetChassis && dbChassis === targetChassis;
                return isPlateMatch || isChassisMatch;
            });
            updateMergedPhotos();
        });

        return () => { unsubMedia(); unsubDb(); };
    }, [v.id, v.regMark, v.chassisNo, db, staffId, appId]);

    const handleGoToMediaLibrary = () => { setEditingVehicle(null); setActiveTab('media_center'); };
    const setFieldValue = (name: string, val: string) => { const el = document.querySelector(`[name="${name}"]`) as HTMLInputElement | HTMLSelectElement; if(el) el.value = val; };

    // ★ 智能識別收費名稱：只要包含「牌費」，自動根據當前 CC/kW 與燃油類型計算運輸署年繳金額
    const resolveAutoLicenseAmount = (itemName: string): number => {
        if (!itemName || !itemName.includes('牌費')) return 0;
        const size = Number((engineSizeStr || '').replace(/,/g, '')) || 0;
        const baseFee = calculateLicenseFee(fuelType, size);
        if (baseFee <= 0) return 0;

        // 若項目名稱同時包含「首次登記」（例如：牌費+首次登記費），自動加上運輸署汽車登記費 HK$100
        const firstRegFee = itemName.includes('首次登記') ? 100 : 0;
        return roundMoney(baseFee + firstRegFee);
    };

    const handleExpenseTypeChange = (val: string) => {
        const selectedType = val;
        const setting = settings.expenseTypes.find((item: any) => (typeof item === 'string' ? item === selectedType : item.name === selectedType));
        let defaultComp = newExpense.company; 
        let defaultAmt = newExpense.amount; 
        let targetDate = newExpense.date;

        if (setting && typeof setting !== 'string') {
            if (setting.defaultCompany) defaultComp = setting.defaultCompany;
            if (setting.defaultAmount) defaultAmt = formatNumberInput(setting.defaultAmount.toString());
            if (setting.defaultDays && Number(setting.defaultDays) > 0) {
                const d = new Date();
                d.setDate(d.getDate() + Number(setting.defaultDays));
                targetDate = d.toISOString().split('T')[0];
            }
        }

        // ★ 若費用項目包含「牌費」，優先根據車輛 CC 數 / kW 自動輸出年繳牌費
        const autoLicAmt = resolveAutoLicenseAmount(selectedType);
        if (autoLicAmt > 0) {
            defaultAmt = formatNumberInput(String(autoLicAmt));
            if (!defaultComp) defaultComp = '運輸署';
        }

        setNewExpense({ ...newExpense, type: selectedType, company: defaultComp, amount: defaultAmt, date: targetDate });
    };

    const handleSearchVRD = async () => {
        if (!vrdSearch || !db) return;
        setSearching(true); setVrdResults([]); 
        try {
            const q = query(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'database'), where('category', '==', 'Vehicle')); 
            const snapshot = await getDocs(q);
            const searchKey = vrdSearch.toUpperCase().trim();
            
            const uniqueMap = new Map();
            let duplicateCount = 0;

            snapshot.forEach(doc => { 
                const data = doc.data(); 
                if ((data.plateNoHK||'').toUpperCase().includes(searchKey) || (data.chassisNo||'').toUpperCase().includes(searchKey)) {
                    const key = data.plateNoHK || data.chassisNo || doc.id;
                    if (uniqueMap.has(key)) {
                        duplicateCount++;
                        const existing = uniqueMap.get(key);
                        const existingTime = existing.updatedAt?.seconds || 0;
                        const newTime = data.updatedAt?.seconds || 0;
                        if (newTime > existingTime) {
                            uniqueMap.set(key, { id: doc.id, ...data });
                        }
                    } else {
                        uniqueMap.set(key, { id: doc.id, ...data });
                    }
                } 
            });

            const matches = Array.from(uniqueMap.values());

            if (duplicateCount > 0) {
                alert(`⚠️ 系統提示：資料庫中發現 ${duplicateCount} 筆重複或不完整的舊 VRD 紀錄！\n系統已自動為您過濾，提取「最新」的一筆完美資料。請放心導入！\n(日後可至「資料庫中心」清理舊檔案)`);
            }

            if (matches.length > 0) setVrdResults(matches); 
            else alert("資料庫中心找不到相符的車輛");
        } catch (e) { alert("搜尋錯誤"); } finally { setSearching(false); }
    };

    const applyVrdData = (vrdData: any) => {
        if (!vrdData) return;

        if (vrdData.engineSize !== undefined && vrdData.engineSize !== null) setEngineSizeStr(formatNumberInput(vrdData.engineSize.toString()));
        if (vrdData.priceA1 !== undefined && vrdData.priceA1 !== null) setPriceA1Str(formatNumberInput(vrdData.priceA1.toString()));
        if (vrdData.priceTax !== undefined && vrdData.priceTax !== null) setPriceTaxStr(formatNumberInput(vrdData.priceTax.toString()));

        if (vrdData.seating) {
            const seatInput = document.querySelector('input[name="seating"]') as HTMLInputElement;
            if (seatInput) seatInput.value = vrdData.seating.toString();
        }
        if (vrdData.prevOwners !== undefined) {
            const prevOwnerInput = document.querySelector('input[name="previousOwners"]') as HTMLInputElement;
            if (prevOwnerInput) prevOwnerInput.value = vrdData.prevOwners.toString();
        }

        const rawMake = vrdData.make || vrdData.brand || ''; 
        let matchedMake = rawMake;
        if (rawMake) {
            matchedMake = settings.makes.find((m: string) => m.toLowerCase() === rawMake.toLowerCase()) || 
                          settings.makes.find((m: string) => rawMake.toLowerCase().includes(m.toLowerCase()) || m.toLowerCase().includes(rawMake.toLowerCase())) || rawMake;
            setSelectedMake(matchedMake);
        }
        
        let alertMessage = "✅ VRD 基礎車輛數據導入成功";
        
        const ownerName = vrdData.registeredOwnerName || vrdData.owner || '';
        const matchedClient = ownerName ? clients.find((c: any) => c.name === ownerName) : null;
        const cName = ownerName;
        const cPhone = matchedClient ? (matchedClient.phone || '') : '';
        const cID = matchedClient ? (matchedClient.idNumber || matchedClient.hkid || '') : (vrdData.registeredOwnerId || '');
        const cAddress = matchedClient ? (matchedClient.address || '') : '';

        const isCarSold = currentStatus === 'Sold' || currentStatus === 'Reserved';

        if (ownerName) {
            if (!isCarSold) {
                setAcqVendor(ownerName);
                
                setEditingVehicle((prev: any) => {
                    if (!prev) return prev;
                    return {
                        ...prev,
                        acquisition: {
                            ...prev.acquisition,
                            vendor: ownerName,
                            vendorPhone: cPhone,
                            vendorID: cID,
                            vendorAddress: cAddress
                        }
                    };
                });
                alertMessage = `📥 【收車進貨連動】已將 VRD 登記車主 [${ownerName}] 載入為「前手/舊車主」資料。`;
            } else {
                setEditingVehicle((prev: any) => {
                    if (!prev) return prev;
                    return {
                        ...prev,
                        customerName: cName,
                        customerPhone: cPhone,
                        customerID: cID,
                        customerAddress: cAddress
                    };
                });
                alertMessage = `💰 【銷售過戶連動】已將新過戶 VRD 車主 [${ownerName}] 載入為「本車買家」合約資料。`;
            }
        }

        setEditingVehicle((prev: any) => {
            if (!prev) return prev;
            return {
                ...prev,
                regMark: vrdData.plateNoHK || vrdData.regNo || prev.regMark,
                make: matchedMake,
                model: vrdData.model || prev.model,
                year: vrdData.manufactureYear || vrdData.year || prev.year,
                chassisNo: vrdData.chassisNo || prev.chassisNo,
                engineNo: vrdData.engineNo || prev.engineNo,
                engineSize: vrdData.engineSize || prev.engineSize,
                priceA1: vrdData.priceA1 || prev.priceA1,
                priceTax: vrdData.priceTax || prev.priceTax,
                seating: vrdData.seating || prev.seating, 
                colorExt: vrdData.vehicleColor || vrdData.color || prev.colorExt,
                previousOwners: vrdData.prevOwners !== undefined ? vrdData.prevOwners.toString() : prev.previousOwners,
                registeredOwnerDate: vrdData.registeredOwnerDate || prev.registeredOwnerDate,
                licenseExpiry: vrdData.licenseExpiry || prev.licenseExpiry
            };
        });

        setVrdResults([]); 
        setVrdSearch(''); 
        setShowVrdOverlay(false);
        setTimeout(() => alert(alertMessage), 150);
    };
    const handleSaveWrapper = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        
        const appendHidden = (name: string, value: string) => {
            if (!e.currentTarget.querySelector(`[name="${name}"]`)) {
                const hidden = document.createElement('input');
                hidden.type = 'hidden';
                hidden.name = name;
                hidden.value = value;
                e.currentTarget.appendChild(hidden);
            }
        };

        appendHidden('isPublic_hidden', isPublic ? 'true' : 'false');
        appendHidden('cb_isEnabled_hidden', cbEnabled ? 'true' : 'false');
        appendHidden('logistics_hidden', JSON.stringify(logistics));
        appendHidden('financePrice', (financePriceInput || '').replace(/,/g, ''));
        appendHidden('financeDeposit', (financeDepositInput || '').replace(/,/g, ''));
        appendHidden('financeMonths', String(financeMonths));
        appendHidden('financeRate', String(financeRate));
        appendHidden('financeType', financeType);
        appendHidden('financeAdvanceMonths', String(financeAdvanceMonths));
        appendHidden('financeCommOverride', financeCommOverride);
        appendHidden('financeStatus', financeStatus);
        appendHidden('financeStartDate', financeStartDate);

        const formData = new FormData(e.currentTarget);
        if(!formData.has('mileage')) { 
            appendHidden('mileage', (mileageStr || '').replace(/,/g, ''));
        }
        
        if(editingVehicle) {
            editingVehicle.photos = carPhotos;
            (editingVehicle as any).acqPayments = acqPayments; 
        }
        
        const st = formData.get('sourceType') as string;
        const vendorName = formData.get('acq_vendor') as string;
        if (st === 'partner' && vendorName && db) {
            const currentPartners = settings?.partners || [];
            if (!currentPartners.includes(vendorName)) {
                try {
                    const { doc, updateDoc, setDoc, arrayUnion } = await import('firebase/firestore');
                    const settingsRef = doc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'system', 'settings');
                    await updateDoc(settingsRef, { partners: arrayUnion(vendorName) }).catch(async () => {
                        await setDoc(settingsRef, { partners: arrayUnion(vendorName) }, { merge: true });
                    });
                    if (settings.partners) settings.partners.push(vendorName); else settings.partners = [vendorName];
                } catch (err) {
                    console.warn('更新行家字典失敗 (但不影響車輛儲存):', err);
                }
            }
        }

        try { 
            await saveVehicle(e); 
            
            const currentRemarks = formData.get('salesRemarks') as string;
            const currentMake = formData.get('make') as string;
            if (currentRemarks && currentMake && db) {
                const newTags = currentRemarks.split(',').map(s => s.replace(/^[-\s]+/, '').trim()).filter(Boolean);
                const currentEquipDB = settings?.equipmentTags || EQUIPMENT_DB;
                const existingBrandTags = currentEquipDB[currentMake] || [];
                const existingGeneralTags = currentEquipDB['General'] || [];
                const tagsToLearn = newTags.filter(t => !existingBrandTags.includes(t) && !existingGeneralTags.includes(t));

                if (tagsToLearn.length > 0) {
                    const updatedMakeTags = [...existingBrandTags, ...tagsToLearn];
                    updateSettings('equipmentTags', { ...currentEquipDB, [currentMake]: updatedMakeTags });
                }
            }
            
            if (db && staffId) {
                const { collection, getDocs, updateDoc, addDoc, serverTimestamp, doc } = await import('firebase/firestore');
                const dbRef = collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'database');
                const regMark = formData.get('regMark') as string || '';

                const syncPerson = async (name: string, phone: string, idNum: string, address: string, role: string, extraData?: any) => {
                    if (!name || name.trim() === '') return;
                    const cleanName = name.replace(/\s+/g, ' ').trim();
                    const cleanPhone = (phone || '').trim();
                    const cleanId = (idNum || '').trim();
                    const snap = await getDocs(dbRef);

                    let matchedDoc: any = null;
                    let existingData: any = null;

                    for (const d of snap.docs) {
                        const data = d.data();
                        if (data.category !== 'Person' && data.category !== 'Company') continue;
                        const dbName = (data.name || '').replace(/\s+/g, ' ').trim().toLowerCase();
                        const dbPhone = (data.phone || '').trim();
                        const dbId = (data.idNumber || '').trim();

                        const nameMatch = dbName === cleanName.toLowerCase();
                        const phoneMatch = cleanPhone && dbPhone === cleanPhone;
                        const idMatch = cleanId && dbId === cleanId;
                        if (nameMatch || phoneMatch || idMatch) { matchedDoc = d; existingData = data; break; }
                    }

                    if (matchedDoc && existingData) {
                        const updatedFields: any = { updatedAt: serverTimestamp() };
                        if (!existingData.phone && cleanPhone) updatedFields.phone = cleanPhone;
                        if (!existingData.idNumber && cleanId) updatedFields.idNumber = cleanId;
                        if (!existingData.address && address) updatedFields.address = address;
                        if (cleanName.length > (existingData.name || '').length || (cleanName.toLowerCase() === existingData.name.toLowerCase() && cleanName !== existingData.name)) {
                            updatedFields.name = cleanName;
                        }
                        if (regMark) {
                            const currentPlates = existingData.relatedPlateNo ? existingData.relatedPlateNo.split(',').map((p:string)=>p.trim()) : [];
                            if (!currentPlates.includes(regMark)) {
                                currentPlates.push(regMark);
                                updatedFields.relatedPlateNo = currentPlates.join(', ');
                            }
                        }
                        if (extraData?.mainlandPlate) {
                            const cnPlates = existingData.plateNoCN ? existingData.plateNoCN.split(',').map((p:string)=>p.trim()) : [];
                            if (!cnPlates.includes(extraData.mainlandPlate)) {
                                cnPlates.push(extraData.mainlandPlate);
                                updatedFields.plateNoCN = cnPlates.join(', ');
                            }
                        }
                        const currentRoles = existingData.roles || [];
                        if (!currentRoles.includes(role)) updatedFields.roles = [...currentRoles, role];
                        const currentTags = existingData.tags || [];
                        if (!currentTags.includes(role)) updatedFields.tags = [...currentTags, role];

                        if (Object.keys(updatedFields).length > 1) await updateDoc(doc(dbRef, matchedDoc.id), updatedFields);
                    } else {
                        const isCompany = cleanId.toUpperCase().includes('BR') || cleanName.toUpperCase().includes('LIMITED') || cleanName.includes('公司');
                        await addDoc(dbRef, {
                            name: cleanName, category: isCompany ? 'Company' : 'Person', roles: [role], tags: [role], 
                            phone: cleanPhone, idNumber: cleanId, address: address || '', relatedPlateNo: regMark || '',
                            plateNoCN: extraData?.mainlandPlate || '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), managedBy: staffId
                        });
                    }
                };

                const formVendorName = formData.get('acq_vendor') as string;
                const formVendorPhone = formData.get('acq_vendorPhone') as string;
                const formVendorID = formData.get('acq_vendorID') as string;
                await syncPerson(formVendorName, formVendorPhone, formVendorID, '', '前車主/行家');

                const formCustName = formData.get('customerName') as string;
                const formCustPhone = formData.get('customerPhone') as string;
                const formCustID = formData.get('customerID') as string;
                const formCustAddress = formData.get('customerAddress') as string;
                await syncPerson(formCustName, formCustPhone, formCustID, formCustAddress, '買家');

                const isCbActive = formData.get('cb_isEnabled_hidden') === 'true'; 
                if (isCbActive) {
                    const mPlate = formData.get('cb_mainlandPlate') as string;
                    const d1 = formData.get('cb_driver1') as string;
                    const d2 = formData.get('cb_driver2') as string;
                    const d3 = formData.get('cb_driver3') as string;
                    if (d1) await syncPerson(d1, '', '', '', '司機', { mainlandPlate: mPlate });
                    if (d2) await syncPerson(d2, '', '', '', '司機', { mainlandPlate: mPlate });
                    if (d3) await syncPerson(d3, '', '', '', '司機', { mainlandPlate: mPlate });
                }
            }
        } catch (err) { alert(`儲存失敗: ${err}`); }
    };

    const handleClose = () => { setEditingVehicle(null); if(activeTab === 'inventory_add') setActiveTab('inventory'); };

    const isOneForOne = acqVendor.includes('一換一');
    const oneForOnePlaceholder = "data:image/svg+xml;charset=UTF-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='400' viewBox='0 0 600 400'%3E%3Crect width='600' height='400' fill='%231e3a8a'/%3E%3Ctext x='50%25' y='40%25' dominant-baseline='middle' text-anchor='middle' font-family='sans-serif' font-size='48' font-weight='bold' fill='%23ffffff'%3E一換一 QUOTA%3C/text%3E%3Ctext x='50%25' y='60%25' dominant-baseline='middle' text-anchor='middle' font-family='sans-serif' font-size='24' fill='%2393c5fd'%3EEV Replacement Scheme%3C/text%3E%3C/svg%3E";
    const displayPhotos = (isOneForOne && carPhotos.length === 0) ? [oneForOnePlaceholder] : carPhotos;


    return (
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-0 md:p-4 overflow-hidden w-full">
        <div className="bg-[#F2F4F8] xl:bg-slate-100 md:rounded-2xl shadow-2xl w-full max-w-[100vw] overflow-hidden md:max-w-[98vw] xl:max-w-[1500px] h-full md:h-[92vh] flex flex-col border-0 md:border border-slate-600 relative">
          
          {/* ★ 頂部深色 Header：自動避開右上角時間/電量圓環，邊角返回與關閉鍵升級 44x44px 獨立熱區 */}
          <div className="bg-slate-900 text-white pt-[max(0.65rem,env(safe-area-inset-top))] pb-3 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.85rem,env(safe-area-inset-right))] xl:px-5 xl:py-3.5 flex justify-between items-center flex-none shadow-md z-20 w-full">
            <div className="flex items-center gap-2.5 min-w-0">
                <button
                    type="button"
                    onClick={handleClose}
                    className="md:hidden w-11 h-11 flex items-center justify-center rounded-xl bg-white/10 active:bg-white/20 text-white shrink-0 touch-manipulation"
                    aria-label="返回"
                >
                    <ChevronLeft size={26} />
                </button>
                {isNew ? (
                    <div className="flex items-center gap-2">
                        <div className="p-2 bg-yellow-500 rounded-lg text-black"><Car size={22} /></div>
                        <h2 className="text-lg md:text-xl font-bold">車輛入庫</h2>
                    </div>
                ) : (
                    <div className="flex items-center gap-2.5 md:gap-4 flex-wrap">
                        <div className="flex flex-col items-start">
                            <span className="text-[10px] text-slate-400 uppercase tracking-widest font-bold mb-0.5 hidden xl:block">Registration</span>
                            <span className="bg-[#FFD600] text-black border-[3px] border-black font-black font-mono text-lg md:text-2xl px-2.5 py-0.5 rounded-[4px] shadow-sm transform -skew-x-3 leading-tight">{v.regMark || '未出牌'}</span>
                        </div>
                        {v.crossBorder?.mainlandPlate && (
                            <div className="flex flex-col items-start">
                                <span className="text-[10px] text-slate-400 uppercase tracking-widest font-bold mb-0.5 hidden xl:block">Mainland</span>
                                <span className={`${v.crossBorder.mainlandPlate.startsWith('粵Z') ? 'bg-black text-white border-white' : 'bg-[#003399] text-white border-white'} border-2 font-bold font-mono text-sm md:text-lg px-2 py-0.5 rounded-[3px] shadow-sm leading-tight`}>{v.crossBorder.mainlandPlate}</span>
                            </div>
                        )}
                    </div>
                )}
            </div>

            <div className="flex items-center gap-2 md:gap-3 shrink-0">
                {!isNew && (currentStatus === 'Sold' || currentStatus === 'Reserved') && (
                    <div className="hidden sm:flex bg-slate-800 rounded-xl p-1 border border-slate-700 shadow-inner">
                        <button type="button" onClick={() => handleRepurchase('own')} className="px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:text-white hover:bg-slate-700 rounded-lg transition-colors flex items-center touch-manipulation">
                            ♻️ 收回
                        </button>
                        <div className="w-px bg-slate-700 mx-1"></div>
                        <button type="button" onClick={() => handleRepurchase('consignment')} className="px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:text-white hover:bg-slate-700 rounded-lg transition-colors flex items-center touch-manipulation">
                            🤝 寄賣
                        </button>
                    </div>
                )}

                {/* 手機版頂部快捷儲存鍵（在「基本/VRD」分頁免切換即可一鍵存檔） */}
                <button
                    type="submit"
                    form="vehicle-edit-form"
                    className="md:hidden h-10 px-3.5 bg-blue-600 active:bg-blue-700 text-white rounded-xl text-xs font-black flex items-center gap-1 shadow-sm touch-manipulation"
                >
                    <Save size={15} /> 儲存
                </button>

                <button
                    type="button"
                    onClick={handleClose}
                    className="hidden md:flex w-11 h-11 xl:w-9 xl:h-9 items-center justify-center bg-white/10 hover:bg-slate-700 active:bg-slate-600 rounded-xl xl:rounded-full transition-colors touch-manipulation"
                    aria-label="關閉視窗"
                >
                    <X size={22} />
                </button>
            </div>
          </div>

          {/* ★ 移除原本寫死的 pb-[80px] 懸空死白，改為 min-h-0 內部獨立滾動 */}
          <form 
            id="vehicle-edit-form"
            onSubmit={handleSaveWrapper} 
            onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'TEXTAREA') {
                    e.preventDefault();
                }
            }}
            className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden relative w-full bg-[#F2F4F8] xl:bg-slate-50"
          >
           
            {/* 手機版頂部 6 分頁網格：40px 觸控熱區，免左右盲滑 */}
            <div className="md:hidden grid grid-cols-3 sm:grid-cols-6 gap-1 p-1.5 flex-none bg-white border-b border-slate-200 z-30 w-full shadow-2xs">
                <button type="button" onClick={() => setRightTab('vrd')} className={`min-h-[40px] px-2 rounded-xl text-xs font-black flex items-center justify-center gap-1 transition-all touch-manipulation ${rightTab === 'vrd' ? 'bg-blue-600 text-white shadow-xs' : 'bg-slate-100/80 text-slate-600'}`}><FileText size={14}/>基本/VRD</button>
                <button type="button" onClick={() => setRightTab('sales')} className={`min-h-[40px] px-2 rounded-xl text-xs font-black flex items-center justify-center gap-1 transition-all touch-manipulation ${rightTab === 'sales' ? 'bg-emerald-600 text-white shadow-xs' : 'bg-slate-100/80 text-slate-600'}`}><DollarSign size={14}/>銷售/收款</button>
                <button type="button" onClick={() => setRightTab('cost')} className={`min-h-[40px] px-2 rounded-xl text-xs font-black flex items-center justify-center gap-1 transition-all touch-manipulation ${rightTab === 'cost' ? 'bg-red-600 text-white shadow-xs' : 'bg-slate-100/80 text-slate-600'}`}><DownloadCloud size={14}/>進貨/成本</button>
                <button type="button" onClick={() => setRightTab('service')} className={`min-h-[40px] px-2 rounded-xl text-xs font-black flex items-center justify-center gap-1 transition-all touch-manipulation ${rightTab === 'service' ? 'bg-orange-500 text-white shadow-xs' : 'bg-slate-100/80 text-slate-600'}`}><Wrench size={14}/>維修/保養</button>
                <button type="button" onClick={() => setRightTab('cb')} className={`min-h-[40px] px-2 rounded-xl text-xs font-black flex items-center justify-center gap-1 transition-all touch-manipulation ${rightTab === 'cb' ? 'bg-purple-600 text-white shadow-xs' : 'bg-slate-100/80 text-slate-600'}`}><Globe size={14}/>中港管家</button>
                <button type="button" onClick={() => setRightTab('finance')} className={`min-h-[40px] px-2 rounded-xl text-xs font-black flex items-center justify-center gap-1 transition-all touch-manipulation ${rightTab === 'finance' ? 'bg-cyan-600 text-white shadow-xs' : 'bg-slate-100/80 text-slate-600'}`}><Calculator size={14}/>上會計數</button>
            </div>

            {/* ★ 左欄：將 max-w-[400px] 限定在 md: 以上，確保手機直立模式 100% 滿寬無黑灰邊 */}
            <div className={`w-full md:w-[34%] lg:w-[30%] md:min-w-[300px] md:max-w-[400px] bg-[#F2F4F8] xl:bg-slate-200/50 md:border-r border-slate-300 flex-col flex-1 md:flex-none min-h-0 overflow-hidden relative order-1 ${rightTab === 'vrd' ? 'flex' : 'hidden md:flex'}`}> {showVrdOverlay && (
                    <div className="absolute inset-0 z-30 bg-white/95 backdrop-blur-sm flex flex-col p-4 md:p-6 animate-in fade-in duration-200">
                        <div className="flex justify-between items-center mb-6 border-b pb-2"><h3 className="font-bold text-lg text-blue-800 flex items-center"><Database size={20} className="mr-2"/> 連動資料庫</h3><button type="button" onClick={() => setShowVrdOverlay(false)} className="p-2 bg-gray-100 rounded-full hover:bg-gray-200"><X size={20}/></button></div>
                        <div className="flex flex-col h-full overflow-hidden pb-10">
                            <div className="flex gap-2 mb-4 flex-none">
                                <input 
                                    value={vrdSearch} 
                                    onChange={e => setVrdSearch(e.target.value.toUpperCase())} 
                                    placeholder="車牌或底盤號" 
                                    className="flex-1 p-3 border-2 border-blue-200 rounded-lg font-mono uppercase focus:border-blue-500 outline-none w-full min-w-0" 
                                    autoFocus 
                                    onKeyDown={e => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault(); 
                                            if (vrdResults && vrdResults.length > 0) applyVrdData(vrdResults[0]);
                                            else if (vrdSearch.trim() !== '') handleSearchVRD(); 
                                        }
                                    }} 
                                />
                                <button type="button" onClick={handleSearchVRD} disabled={searching} className="bg-blue-600 text-white px-6 rounded-lg font-bold hover:bg-blue-700 flex-none">
                                    {searching ? <Loader2 className="animate-spin"/> : '搜尋'}
                                </button>
                            </div>
                            <div className="flex-1 overflow-y-auto space-y-2">{vrdResults.map((res, idx) => (<div key={idx} className="bg-blue-50 border border-blue-200 p-3 rounded-xl flex justify-between items-center hover:bg-blue-100"><div><div className="font-bold text-lg text-slate-800">{res.plateNoHK || res.regNo}</div><div className="text-xs text-slate-600">{res.manufactureYear} {res.make} {res.model}</div></div><button type="button" onClick={() => applyVrdData(res)} className="bg-green-500 text-white px-4 py-2 rounded-lg font-bold text-xs flex-none">導入</button></div>))}</div>
                        </div>
                    </div>
                 )}

                 <div className="flex-1 overflow-y-auto p-3 md:p-4 space-y-4 scrollbar-thin">

                    <div className="bg-white rounded-xl shadow-sm border border-blue-200 overflow-hidden mb-4">
                        <div 
                            className="p-3 bg-blue-50/80 border-b border-blue-100 flex justify-between items-center cursor-pointer hover:bg-blue-100 transition-colors"
                            onClick={() => setShowLogisticsTracker(!showLogisticsTracker)}
                        >
                            <h3 className="font-bold text-blue-800 text-sm flex items-center">
                                <Ship size={16} className="mr-2"/> 行政進度與出牌追蹤
                            </h3>
                            <div className="flex items-center gap-2">
                                {(logistics.arrivalDate && !logistics.registeredDate) && <span className="text-[9px] bg-blue-600 text-white px-1.5 py-0.5 rounded shadow-sm animate-pulse">進行中</span>}
                                {showLogisticsTracker ? <ChevronUp size={16} className="text-blue-500"/> : <ChevronDown size={16} className="text-blue-500"/>}
                            </div>
                        </div>
                        
                        {showLogisticsTracker && (
                            <div className="p-3 bg-white grid grid-cols-2 lg:grid-cols-4 gap-3 border-t border-blue-100">
                                <div>
                                    <label className="text-[10px] font-bold text-slate-500 mb-1 block">1. 船運到港</label>
                                    <input type="date" value={logistics.arrivalDate} onChange={(e) => updateLogistics('arrivalDate', e.target.value)} className="w-full text-xs p-1.5 border border-slate-300 rounded outline-none font-mono bg-slate-50 focus:bg-white focus:border-blue-400 text-slate-700 font-bold tracking-tighter"/>
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-purple-600 mb-1 block">2. 環保信日期</label>
                                    <input type="date" value={logistics.emissionsClearDate} onChange={(e) => updateLogistics('emissionsClearDate', e.target.value)} className="w-full text-xs p-1.5 border border-purple-200 rounded outline-none font-mono bg-purple-50 focus:bg-white focus:border-purple-400 text-slate-700 font-bold tracking-tighter"/>
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-amber-600 mb-1 block">3. 驗車合格日</label>
                                    <input type="date" value={logistics.inspectionPassedDate} onChange={(e) => updateLogistics('inspectionPassedDate', e.target.value)} className="w-full text-xs p-1.5 border border-amber-200 rounded outline-none font-mono bg-amber-50 focus:bg-white focus:border-amber-400 text-slate-700 font-bold tracking-tighter"/>
                                    {logistics.inspectionPassedDate && !logistics.registeredDate && (
                                        <div className="mt-1 text-[9px] font-bold text-red-500 tracking-tight leading-tight">
                                            期限: {getInspectionExpiry(logistics.inspectionPassedDate)}
                                        </div>
                                    )}
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold text-emerald-600 mb-1 block">4. 實際出牌日</label>
                                    <input type="date" value={logistics.registeredDate} onChange={(e) => {
                                        updateLogistics('registeredDate', e.target.value);
                                        const regInput = document.querySelector('input[name="registeredOwnerDate"]') as HTMLInputElement;
                                        if (regInput && e.target.value) regInput.value = e.target.value;
                                    }} className="w-full text-xs p-1.5 border border-emerald-300 rounded outline-none font-mono bg-emerald-50 focus:bg-white focus:border-emerald-500 font-bold text-emerald-800 tracking-tighter"/>
                                </div>
                            </div>
                        )}
                    </div>
                  
                    <div className="bg-[#fff9f0] rounded-xl shadow-md border border-slate-300 overflow-hidden relative group">
                        
                        <div className="absolute top-0 left-0 w-full h-1.5 bg-red-600"></div>
                        <div className="absolute top-4 left-4 text-4xl opacity-[0.03] text-red-900 pointer-events-none select-none -rotate-12 font-serif font-black">VRD</div>
                        
                        <div className="p-4 pt-5">
                            <div className="flex justify-between items-center mb-4">
                                <h3 className="font-bold text-red-800 text-sm flex items-center">
                                    <FileText size={14} className="mr-1.5"/> 登記文件 (VRD)
                                </h3>
                                <div className="flex items-center gap-1.5">
                                    <button 
                                        type="button" 
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            const plateInput = document.querySelector('input[name="regMark"]') as HTMLInputElement;
                                            const currentPlate = plateInput ? plateInput.value : (v.regMark || '');
                                            const dateInput = document.querySelector('input[name="registeredOwnerDate"]') as HTMLInputElement;
                                            const ownerDate = dateInput ? dateInput.value : (v.registeredOwnerDate || '');
                                            
                                            let tdFormatDate = '未填寫日期';
                                            if (ownerDate && ownerDate.includes('-')) {
                                                const parts = ownerDate.split('-');
                                                if (parts.length === 3) tdFormatDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
                                            }

                                            const w = 500; const h = 750; 
                                            const left = (window.screen.width / 2) - (w / 2);
                                            const top = (window.screen.height / 2) - (h / 2);
                                            window.open('https://vehiclelicence2.td.gov.hk/evlweb/eVehicleLicence', 'TD_License_Check', `popup=yes,width=${w},height=${h},top=${top},left=${left},toolbar=no,location=no,status=no,menubar=no,scrollbars=yes,resizable=yes`);

                                            if (currentPlate && currentPlate !== '未出牌') navigator.clipboard.writeText(currentPlate);
                                            alert(`✅ 已自動複製車牌：${currentPlate}\n\n📆 車主登記日期為：\n👉👉   ${tdFormatDate}   👈👈`);
                                        }} 
                                        className="text-[9px] bg-amber-100 text-amber-800 border border-amber-300 px-2 py-1 rounded-full hover:bg-amber-200 flex items-center shadow-sm transition-colors font-bold"
                                    >
                                        <Search size={10} className="mr-1"/> 查牌費
                                    </button>
                                    
                                    <button type="button" onClick={() => setShowVrdOverlay(true)} className="text-[9px] bg-blue-600 text-white px-2 py-1 rounded-full hover:bg-blue-700 flex items-center shadow-sm transition-colors font-bold">
                                        <Link size={10} className="mr-1"/> 連結資料庫
                                    </button>
                                </div>
                            </div>

                            <div className="mb-4">
                                <label className="text-[9px] text-slate-500 font-bold uppercase tracking-wider mb-0.5 block ml-1">Registration Mark (車牌)</label>
                                <input 
                                    name="regMark" 
                                    defaultValue={v.regMark} 
                                    placeholder="未出牌" 
                                    className="w-full bg-[#FFD600] border-4 border-black py-2.5 text-2xl font-black font-mono text-center text-black focus:ring-4 focus:ring-yellow-200 rounded uppercase shadow-inner"
                                />
                            </div>
                            
                            <div className="grid grid-cols-2 gap-0 border-t border-l border-slate-300 bg-white">
                                <div className="border-r border-b border-slate-300 p-1.5 focus-within:bg-blue-50/50">
                                    <label className="text-[8px] text-slate-500 font-bold uppercase tracking-wider block mb-0.5">Make (廠名)</label>
                                    <TouchComboInput
                                        name="make"
                                        value={selectedMake}
                                        onChange={(val) => setSelectedMake(val)}
                                        options={settings.makes || []}
                                        title="選擇車輛廠牌 (Make)"
                                        placeholder="選擇廠牌..."
                                        className="w-full bg-transparent text-sm font-bold text-slate-800 outline-none uppercase h-8"
                                    />
                                </div>
                                <div className="border-b border-slate-300 p-1.5 focus-within:bg-blue-50/50">
                                    <label className="text-[8px] text-slate-500 font-bold uppercase tracking-wider block mb-0.5">Model (型號)</label>
                                    <TouchComboInput
                                        name="model"
                                        defaultValue={v.model || ''}
                                        options={settings.models?.[selectedMake] || []}
                                        title={`選擇 ${selectedMake || ''} 型號 (Model)`}
                                        placeholder="選擇型號..."
                                        className="w-full bg-transparent text-sm font-bold text-slate-800 outline-none uppercase h-8"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-0 border-l border-slate-300 bg-white">
                                <div className="border-r border-b border-slate-300 p-1.5 focus-within:bg-blue-50/50">
                                    <label className="text-[8px] text-slate-500 font-bold uppercase tracking-wider block mb-0.5">Year of Mfg (製造年份)</label>
                                    <input name="year" type="number" defaultValue={v.year} className="w-full bg-transparent text-sm font-mono font-bold outline-none text-slate-800"/>
                                </div>
                                <div className="border-b border-slate-300 p-1.5 focus-within:bg-blue-50/50">
                                    <label className="text-[8px] text-slate-500 font-bold uppercase tracking-wider block mb-0.5">Mileage (里數 km)</label>
                                    <input name="mileage" value={mileageStr} onChange={(e) => setMileageStr(formatNumberInput(e.target.value))} className="w-full bg-transparent text-sm font-mono font-bold outline-none text-right text-blue-700"/>
                                </div>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-0 border-l border-slate-300 bg-white">
                                <div className="border-r border-b border-slate-300 p-1.5 focus-within:bg-blue-50/50">
                                    <label className="text-[8px] text-slate-500 font-bold uppercase tracking-wider block mb-0.5">Reg. Date (登記日)</label>
                                    <input type="date" name="registeredOwnerDate" defaultValue={v.registeredOwnerDate} className="w-full bg-transparent text-xs font-mono font-bold outline-none text-slate-800 cursor-pointer"/>
                                </div>
                                <div className="border-b border-slate-300 p-1.5 bg-red-50/30 group">
                                    <div className="flex justify-between items-center mb-0.5">
                                        <label className="text-[8px] text-red-600 font-bold uppercase tracking-wider flex items-center">
                                            Lic. Expiry (牌費)
                                            <Bell size={8} className={`ml-1 ${v.licenseReminderEnabled !== false ? 'text-red-500 animate-pulse' : 'text-gray-300'}`} />
                                        </label>
                                        <label className="flex items-center cursor-pointer relative z-10">
                                            <input type="hidden" name="licenseReminderEnabled" value={v.licenseReminderEnabled !== false ? 'true' : 'false'} />
                                            <input type="checkbox" className="sr-only peer" defaultChecked={v.licenseReminderEnabled !== false} onChange={(e) => { const h = e.target.previousElementSibling as HTMLInputElement; if(h) h.value = e.target.checked?'true':'false'; const b = e.target.closest('.group')?.querySelector('.lucide-bell'); if(b) { if(e.target.checked){b.classList.add('text-red-500','animate-pulse');b.classList.remove('text-gray-300');} else {b.classList.remove('text-red-500','animate-pulse');b.classList.add('text-gray-300');} } }}/>
                                            <div className="w-4 h-2.5 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full after:absolute after:top-[1px] after:left-[1px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-2 after:w-2 after:transition-all peer-checked:bg-red-500"></div>
                                        </label>
                                    </div>
                                    <input type="date" name="licenseExpiry" defaultValue={v.licenseExpiry} className="w-full bg-transparent text-xs font-mono font-bold outline-none text-right text-red-700 cursor-pointer"/>
                                </div>
                            </div>
                            
                            <div className="grid grid-cols-1 gap-0 border-l border-r border-slate-300 bg-white">
                                <div className="border-b border-slate-300 p-1.5 focus-within:bg-blue-50/50">
                                    <label className="text-[8px] text-slate-500 font-bold uppercase tracking-wider block mb-0.5">Chassis No. (底盤號碼)</label>
                                    <input name="chassisNo" defaultValue={v.chassisNo} className="w-full bg-transparent text-sm font-mono font-bold tracking-widest outline-none uppercase text-slate-800"/>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 gap-0 border-l border-r border-slate-300 bg-white">
                                <div className="border-b border-slate-300 p-1.5 focus-within:bg-blue-50/50">
                                    <label className="text-[8px] text-slate-500 font-bold uppercase tracking-wider block mb-0.5">Engine No. (引擎號碼)</label>
                                    <input name="engineNo" defaultValue={v.engineNo} className="w-full bg-transparent text-sm font-mono font-bold tracking-widest outline-none uppercase text-slate-800"/>
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-0 border-l border-slate-300 bg-white">
                                <div className="border-r border-b border-slate-300 p-1.5 focus-within:bg-blue-50/50">
                                    <label className="text-[8px] text-slate-500 font-bold uppercase tracking-wider block mb-0.5">Prev. (首數)</label>
                                    <input 
                                        name="previousOwners" 
                                        type="number" 
                                        min="0"
                                        defaultValue={v.previousOwners !== undefined && v.previousOwners !== null && v.previousOwners !== '' ? v.previousOwners : '0'} 
                                        className="w-full bg-transparent text-xs font-bold outline-none text-center text-slate-800"
                                    />
                                </div>
                                <div className="border-r border-b border-slate-300 p-1.5 focus-within:bg-blue-50/50">
                                    <label className="text-[8px] text-slate-500 font-bold uppercase tracking-wider block mb-0.5">Color (車身)</label>
                                    <TouchComboInput
                                        name="colorExt"
                                        defaultValue={v.colorExt || ''}
                                        options={settings.colors || []}
                                        title="選擇車身顏色"
                                        placeholder="車身色..."
                                        className="w-full bg-transparent text-xs font-bold outline-none text-slate-800 h-7"
                                    />
                                </div>
                                <div className="border-b border-r border-slate-300 p-1.5 focus-within:bg-blue-50/50">
                                    <label className="text-[8px] text-slate-500 font-bold uppercase tracking-wider block mb-0.5">Int. (內籠)</label>
                                    <TouchComboInput
                                        name="colorInt"
                                        defaultValue={v.colorInt || ''}
                                        options={settings.interiorColors || settings.colors || []}
                                        title="選擇內籠顏色"
                                        placeholder="內籠色..."
                                        className="w-full bg-transparent text-xs font-bold outline-none text-slate-800 h-7"
                                    />
                                </div>
                            </div>
                            
                            <div className="grid grid-cols-4 gap-0 border-l border-slate-300 bg-white">
                                <div className="col-span-2 border-r border-b border-slate-300 p-1.5 focus-within:bg-blue-50/50">
                                    <label className="text-[8px] text-slate-500 font-bold uppercase tracking-wider block mb-0.5">{fuelType === 'Electric' ? 'Power(KW)' : 'Cyl. Cap.(cc)'}</label>
                                    <input name="engineSize" value={engineSizeStr} onChange={(e) => setEngineSizeStr(formatNumberInput(e.target.value))} className="w-full bg-transparent text-xs font-mono font-bold outline-none text-slate-800" />
                                </div>
                                <div className="border-r border-b border-slate-300 p-1.5 focus-within:bg-blue-50/50">
                                    <label className="text-[8px] text-slate-500 font-bold uppercase tracking-wider block mb-0.5">Seat</label>
                                    <input name="seating" type="number" defaultValue={v.seating || 5} className="w-full bg-transparent text-xs font-bold outline-none text-center text-slate-800"/>
                                </div>
                                <div className="border-r border-b border-slate-300 p-1.5 focus-within:bg-blue-50/50">
                                    <label className="text-[8px] text-slate-500 font-bold uppercase tracking-wider block mb-0.5">Trans.</label>
                                    <select name="transmission" value={transmission} onChange={(e) => setTransmission(e.target.value as any)} className="w-full bg-transparent text-[10px] font-bold outline-none cursor-pointer text-slate-800 appearance-none text-center">
                                        <option value="Automatic">Auto</option><option value="Manual">Man</option>
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-0 border-l border-r border-slate-300 bg-white rounded-b">
                                <div className="border-b border-slate-300 p-1.5 focus-within:bg-blue-50/50">
                                    <label className="text-[8px] text-slate-500 font-bold uppercase tracking-wider block mb-0.5">Propulsion (能源)</label>
                                    <select name="fuelType" value={fuelType} onChange={(e) => setFuelType(e.target.value as any)} className="w-full bg-transparent text-xs font-bold outline-none cursor-pointer text-slate-800">
                                        <option value="Petrol">Petrol (電油)</option><option value="Diesel">Diesel (柴油)</option><option value="Electric">Electric (電動)</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                    </div>

                     <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-3 mt-4">
                        <div className="flex justify-between items-center mb-2">
                            <h3 className="font-bold text-slate-700 text-sm flex items-center"><ImageIcon size={14} className="mr-1 text-blue-500"/> 車輛相片</h3>
                            <button type="button" onClick={handleGoToMediaLibrary} className="text-[9px] bg-blue-50 text-blue-600 px-2 py-1 rounded-lg border border-blue-200 hover:bg-blue-100 font-bold shadow-sm">整理圖庫 <ArrowRight size={10} className="inline"/></button>
                        </div>
                        <div className="grid grid-cols-2 gap-2 max-h-[160px] overflow-y-auto pr-1 scrollbar-thin">
                            {displayPhotos.map((item, idx) => {
                                const safeItem = item as any;
                                const isObj = typeof safeItem === 'object' && safeItem !== null;
                                const imgUrl = isObj ? safeItem.url : safeItem;
                                const isDocument = isObj && (safeItem.mediaType === 'document' || (safeItem.tags && safeItem.tags.includes('文件')));
                                const isFromDatabase = isObj && safeItem.source === 'database';
                                const docTitle = isFromDatabase && safeItem.tags ? safeItem.tags[1] : '文件';
                                
                                return (
                                <div 
                                    key={idx} 
                                    draggable={!isOneForOne && !isFromDatabase} 
                                    onDragStart={() => setDragPhotoIdx(idx)}
                                    onDragOver={(e) => e.preventDefault()}
                                    onDrop={(e) => {
                                        e.preventDefault();
                                        if (dragPhotoIdx === null || dragPhotoIdx === idx || isOneForOne || isFromDatabase) return;
                                        const newArr = [...carPhotos];
                                        const draggedItem = newArr.splice(dragPhotoIdx, 1)[0];
                                        newArr.splice(idx, 0, draggedItem);
                                        setCarPhotos(newArr);
                                        setDragPhotoIdx(null);
                                    }}
                                    className={`relative aspect-video rounded border overflow-hidden shadow-sm transition-transform ${(!isOneForOne && !isFromDatabase) ? 'cursor-move hover:scale-[1.02]' : ''} ${dragPhotoIdx === idx ? 'opacity-50 ring-2 ring-blue-500' : ''}`}
                                    onClick={() => setPreviewImage(imgUrl)}
                                >
                                    {isDocument && (
                                        <div className={`absolute top-1 left-1 ${isFromDatabase ? 'bg-indigo-600/95 border-indigo-400' : 'bg-blue-600/90 border-blue-400'} text-white text-[9px] px-1.5 py-0.5 rounded shadow flex items-center z-10 font-bold border`}>
                                            {isFromDatabase ? <Database size={10} className="mr-0.5" /> : <FileText size={10} className="mr-0.5" />}
                                            {isFromDatabase ? `庫: ${docTitle}` : '文件'}
                                        </div>
                                    )}
                                    <img src={imgUrl} className="w-full h-full object-cover pointer-events-none"/>
                                    {!isOneForOne && (<div className="absolute top-0.5 right-0.5 bg-black/50 text-white p-0.5 rounded backdrop-blur-sm z-10"><Eye size={10}/></div>)}
                                </div>
                                );
                            })}
                            {displayPhotos.length === 0 && (<div className="col-span-full py-4 text-center text-slate-400 text-[10px] border border-dashed rounded bg-slate-50">暫無照片</div>)}
                        </div>
                    </div>

                    <div className="bg-amber-50/50 rounded-xl shadow-sm border border-amber-200 p-4 mt-4 relative group hover:border-amber-300 transition-colors w-full">
                        <div className="flex flex-col md:flex-row md:justify-between md:items-center mb-3 gap-2 border-b border-amber-200/50 pb-2">
                            <h3 className="font-bold text-amber-800 text-[12px] flex items-center uppercase tracking-wider">
                                <Star size={14} className="mr-1 text-amber-500"/> 車輛專屬賣點與設備 (Selling Points)
                            </h3>
                            <span className="text-[10px] text-amber-600 bg-amber-100 px-2 py-0.5 rounded-full font-bold">點擊下方標籤快速輸入 👇</span>
                        </div>
                        
                        <div className="flex flex-wrap gap-1.5 mb-3">
                            {recommendedTags.smart.map((tag: string, idx: number) => (
                                <button key={`make_${idx}`} type="button" onClick={(e) => { e.preventDefault(); handleTagClick(tag); }} className="text-[10px] bg-white text-blue-700 border border-blue-200 px-2 py-1 rounded-md hover:bg-blue-50 hover:border-blue-300 shadow-sm transition-all active:scale-95 font-bold">
                                    + {tag}
                                </button>
                            ))}
                            {recommendedTags.general.map((tag: string, idx: number) => (
                                <button key={`gen_${idx}`} type="button" onClick={(e) => { e.preventDefault(); handleTagClick(tag); }} className="text-[10px] bg-white text-amber-700 border border-amber-200 px-2 py-1 rounded-md hover:bg-amber-50 hover:border-amber-300 shadow-sm transition-all active:scale-95 font-bold">
                                    + {tag}
                                </button>
                            ))}
                        </div>

                        <textarea 
                            name="salesRemarks"
                            defaultValue={v.salesRemarks}
                            placeholder="可點擊上方標籤快速組合，或在此手動輸入其他亮點 (例如：直版任驗、送一年牌費)..."
                            className="w-full min-h-[80px] p-3 bg-white border border-amber-200 rounded-lg text-sm text-slate-700 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100 resize-y shadow-inner font-medium transition-all leading-relaxed"
                        />
                    </div>
                 </div>
            </div>

            {/* ================= 右側欄 (Tabs System) ================= */}
            <div className={`w-full flex-1 flex-col h-full min-h-0 bg-[#F2F4F8] xl:bg-slate-50 overflow-hidden order-2 min-w-0 ${rightTab !== 'vrd' ? 'flex' : 'hidden md:flex'}`}> 
                <div className="flex flex-wrap items-center justify-between gap-4 p-4 md:px-6 md:pt-6 bg-white flex-none border-t md:border-t-0 border-slate-200 w-full">
                    <div className="flex flex-wrap bg-slate-100 rounded-lg p-1 border border-slate-200 shadow-inner w-full md:w-auto min-h-[44px]">
                        <input type="hidden" name="status" value={currentStatus} />
                        <input type="hidden" name="pendingDate" value={statusDates['Pending'] || ''} />
                        <input type="hidden" name="stockInDate" value={statusDates['In Stock'] || ''} />
                        <input type="hidden" name="reservedDate" value={statusDates['Reserved'] || ''} />
                        <input type="hidden" name="stockOutDate" value={statusDates['Sold'] || ''} />
                        <input type="hidden" name="withdrawnDate" value={statusDates['Withdrawn'] || ''} />
                        
                        {(['Pending', 'In Stock', 'Reserved', 'Sold', 'Withdrawn'] as const).map(status => (
                            <button 
                                key={status} 
                                type="button" 
                                onClick={() => {
                                    setCurrentStatus(status as any);
                                    if (!statusDates[status]) {
                                        let autoDate = new Date().toISOString().split('T')[0];
                                        if (status === 'Pending' && (v as any).pendingDate) autoDate = (v as any).pendingDate;
                                        else if (status === 'In Stock' && v.stockInDate) autoDate = v.stockInDate; 
                                        else if (status === 'Reserved' && v.payments && v.payments.length > 0) {
                                            const sorted = [...v.payments].sort((a,b) => new Date(a.date).getTime() - new Date(b.date).getTime());
                                            autoDate = sorted[0].date;
                                        } 
                                        else if (status === 'Sold' && v.payments && v.payments.length > 0) {
                                            const sorted = [...v.payments].sort((a,b) => new Date(a.date).getTime() - new Date(b.date).getTime());
                                            autoDate = sorted[sorted.length - 1].date;
                                        }
                                        setStatusDates(prev => ({...prev, [status]: autoDate}));
                                    }
                                }} 
                                className={`flex-1 md:flex-none px-2 md:px-2.5 py-1.5 rounded-md transition-all flex flex-col items-center justify-center gap-1 ${currentStatus === status ? 'bg-white text-blue-700 shadow border border-slate-200' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'}`}
                            >
                                <span className="font-bold text-[11px]">
                                    {status === 'Pending' ? '待收' : (status === 'In Stock' ? '在庫' : (status === 'Reserved' ? '已訂' : (status === 'Sold' ? '已售' : '撤回')))}
                                </span>
                                {currentStatus === status && (
                                    <input 
                                        type="date" value={statusDates[status] || ''} onChange={(e) => setStatusDates({...statusDates, [status]: e.target.value})} onClick={(e) => e.stopPropagation()} 
                                        className="text-[9px] bg-blue-50 text-blue-700 px-1 py-0.5 rounded outline-none font-mono font-bold cursor-pointer border border-blue-200 shadow-inner w-full text-center"
                                    />
                                )}
                            </button>
                        ))}
                    </div>
                    
                    <div className="grid grid-cols-2 md:flex items-center gap-2 md:gap-3 w-full md:w-auto">
                        <label className={`min-h-[42px] xl:min-h-0 flex items-center gap-2 cursor-pointer px-3 py-1.5 rounded-xl xl:rounded-lg border shadow-2xs transition-colors justify-center touch-manipulation ${isPublic ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'}`}>
                            <Globe size={15} className={isPublic ? 'text-emerald-500' : 'text-slate-400'} />
                            <span className="text-xs font-bold whitespace-nowrap">官網展示</span>
                            <input type="checkbox" checked={isPublic} onChange={e => setIsPublic(e.target.checked)} className="accent-emerald-600 w-4 h-4 cursor-pointer"/>
                        </label>

                        <div className="min-h-[42px] xl:min-h-0 bg-yellow-50 rounded-xl xl:rounded-lg py-1.5 px-2.5 border border-yellow-200 shadow-2xs flex items-center justify-between">
                            <span className="text-[11px] xl:text-[10px] text-yellow-800 font-bold mr-1.5 whitespace-nowrap"><UserIcon size={13} className="inline mr-0.5"/>負責人:</span>
                            <select
                                name="managedBy"
                                defaultValue={v.id ? (v.managedBy || staffId || '') : (staffId || '')}
                                className="text-xs font-bold text-slate-800 outline-none bg-transparent min-w-0 truncate"
                                disabled={!(staffId === 'BOSS' || (currentUser as any)?.modules?.includes('all'))}
                            >
                                <option value="">-- 未指派 --</option>
                                {Array.from(new Set(['BOSS', staffId, v.managedBy, ...(systemUsers || []).map((u: any) => u?.email)].filter(Boolean))).map((email: any) => (
                                    <option key={email} value={email}>{email}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>

                <div className="hidden md:flex border-b border-slate-200 px-6 gap-6 flex-none bg-slate-50 pt-2 overflow-x-auto scrollbar-hide w-full">
                    <button type="button" onClick={() => setRightTab('sales')} className={`pb-3 px-2 text-sm font-bold border-b-2 transition-colors whitespace-nowrap ${(rightTab === 'sales' || rightTab === 'vrd') ? 'border-green-600 text-green-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}><DollarSign size={16} className="inline mr-1 mb-0.5"/>銷售與收款</button>
                    <button type="button" onClick={() => setRightTab('cost')} className={`pb-3 px-2 text-sm font-bold border-b-2 transition-colors whitespace-nowrap ${rightTab === 'cost' ? 'border-red-600 text-red-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}><DownloadCloud size={16} className="inline mr-1 mb-0.5"/>進貨與成本</button>
                    <button type="button" onClick={() => setRightTab('service')} className={`pb-3 px-2 text-sm font-bold border-b-2 transition-colors whitespace-nowrap ${rightTab === 'service' ? 'border-orange-600 text-orange-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}><Wrench size={16} className="inline mr-1 mb-0.5"/>維修與保養</button>
                    <button type="button" onClick={() => setRightTab('cb')} className={`pb-3 px-2 text-sm font-bold border-b-2 transition-colors whitespace-nowrap ${rightTab === 'cb' ? 'border-purple-600 text-purple-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}><Globe size={16} className="inline mr-1 mb-0.5"/>中港車管家</button>
                    <button type="button" onClick={() => setRightTab('finance')} className={`pb-3 px-2 text-sm font-bold border-b-2 transition-colors whitespace-nowrap ${rightTab === 'finance' ? 'border-cyan-600 text-cyan-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}><Calculator size={16} className="inline mr-1 mb-0.5"/>💰上會計數</button>
                </div>

                {/* 分頁內容區 */}
                <div className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6 bg-white scrollbar-thin relative w-full overflow-x-hidden">
                    
                    {/* ===== Tab 1: 銷售與收款 (Sales) ===== */}
                    <div className={`${rightTab === 'sales' ? 'block' : 'hidden'} md:${rightTab === 'vrd' || rightTab === 'sales' ? 'block' : 'hidden'} animate-fade-in w-full pb-10`}>
                        
                        {/* 📌 極簡精緻化總結條 (吸頂) */}
                        <div className="sticky top-0 z-[40] bg-white border-b border-slate-200 py-2 px-4 shadow-sm flex flex-wrap justify-between items-center gap-x-4 gap-y-2 -mx-4 md:-mx-6 mb-5 mt-[-1rem] md:mt-[-1.5rem]">
                            <div className="flex flex-wrap items-center gap-2 text-xs md:text-sm font-medium text-slate-600 tracking-tight">
                                <span>車價 <span className="font-bold text-slate-800">{formatCurrency(currentRealTimePrice)}</span></span>
                                {vipDiscountAmt > 0 && (
                                    <>
                                        <span className="text-slate-300">-</span>
                                        <span>VIP折扣 <span className="font-bold text-amber-600">{formatCurrency(vipDiscountAmt)}</span></span>
                                    </>
                                )}
                                <span className="text-slate-300">+</span>
                                <span>附加費 <span className="font-bold text-indigo-600">{formatCurrency(salesAddonsTotal)}</span></span>
                                <span className="text-slate-300">=</span>
                                <span className="text-blue-700 font-black text-sm md:text-base ml-1">總應收: {formatCurrency(totalRevenue)}</span>
                            </div>
                            <div className="flex items-center gap-3 text-xs md:text-sm font-medium">
                                {hasFullAccess && (
                                    <span className={`font-bold ${netProfit > 0 ? 'text-emerald-600' : 'text-red-600'} flex items-center pr-3 border-r border-slate-200`}>
                                        利潤: {formatCurrency(netProfit)}
                                    </span>
                                )}
                                <span className="text-emerald-700 font-bold">已收: {formatCurrency(totalReceived)}</span>
                                <span className={`font-black ml-1 ${balance > 0 ? 'text-red-600' : 'text-slate-400'}`}>
                                    尾數: {formatCurrency(balance)}
                                </span>
                            </div>
                        </div>

                        {/* 📌 客戶資料 (Purchaser) - 現代內聯網格 */}
                        <div className={COMPACT_CARD}>
                            <div className={COMPACT_CARD_HEADER}>
                                <h3 className="font-bold text-slate-800 text-xs flex items-center"><UserCircle size={14} className="mr-1.5 text-blue-600"/> 客戶資料 (Purchaser)</h3>
                                <div className="flex gap-2 items-center">
                                    {vrdOwnerRaw && <span className="text-[9px] bg-yellow-100 text-yellow-700 px-1.5 py-0.5 rounded font-bold">VRD車主: {vrdOwnerRaw}</span>}
                                    <span className="text-[9px] text-blue-600 font-bold bg-blue-50 px-1.5 py-0.5 rounded flex items-center"><Search size={10} className="mr-0.5"/> 支援智能配對</span>
                                </div>
                            </div>
                           <div className="grid grid-cols-2 gap-x-px gap-y-px bg-slate-100 p-px">
                                {/* Name Input：手機跨兩欄、md 以上佔一欄 */}
                                <div className="col-span-2 md:col-span-1 bg-white flex items-center px-3 py-1.5 focus-within:bg-blue-50/20 relative group">
                                    <label className="text-[9px] text-slate-400 font-bold w-12 shrink-0">NAME</label>
                                    <input 
                                        name="customerName" value={clientInput} autoComplete="off"
                                        onChange={(e) => { setClientInput(e.target.value); setShowClientDropdown(true); }}
                                        onFocus={() => setShowClientDropdown(true)} onBlur={() => setTimeout(() => setShowClientDropdown(false), 200)}
                                        className="flex-1 bg-transparent text-sm font-bold text-slate-800 outline-none placeholder-slate-300 h-10 xl:h-7 min-w-0" placeholder="輸入姓名自動搜尋..."
                                    />
                                    {showClientDropdown && clientInput && (
                                        <div className="absolute top-full left-0 z-[60] w-full mt-1 bg-white border border-blue-200 rounded-lg shadow-xl max-h-48 overflow-y-auto">
                                            {clients.filter((c: any) => (c.name || '').toLowerCase().includes(clientInput.toLowerCase()) || (c.phone || '').includes(clientInput)).map((client: any) => (
                                                <div key={client.id} className="p-2.5 xl:p-2 hover:bg-blue-50 cursor-pointer border-b border-slate-100" onClick={() => { setClientInput(client.name || ''); setClientPhone(client.phone || ''); setClientID(client.idNumber || ''); setClientAddress(client.address || ''); setShowClientDropdown(false); }}>
                                                    <div className="font-bold text-sm text-slate-800">{client.name}</div>
                                                    <div className="text-[10px] text-slate-500 font-mono mt-0.5">{client.phone} | {client.idNumber}</div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                <div className="bg-white flex items-center px-3 py-1.5 focus-within:bg-blue-50/20">
                                    <label className="text-[9px] text-slate-400 font-bold w-11 shrink-0">PHONE</label>
                                    <input name="customerPhone" inputMode="tel" value={clientPhone} onChange={e => setClientPhone(e.target.value)} className="flex-1 bg-transparent text-sm font-mono font-bold text-slate-700 outline-none h-10 xl:h-7 min-w-0"/>
                                </div>
                                <div className="bg-white flex items-center px-3 py-1.5 focus-within:bg-blue-50/20">
                                    <label className="text-[9px] text-slate-400 font-bold w-11 shrink-0">ID/BR</label>
                                    <input name="customerID" value={clientID} onChange={e => setClientID(e.target.value)} className="flex-1 bg-transparent text-sm font-mono font-bold text-slate-700 outline-none h-10 xl:h-7 min-w-0"/>
                                </div>
                                <div className="col-span-2 md:col-span-1 bg-white flex items-center px-3 py-1.5 focus-within:bg-blue-50/20">
                                    <label className="text-[9px] text-slate-400 font-bold w-12 shrink-0">ADDR.</label>
                                    <input name="customerAddress" value={clientAddress} onChange={e => setClientAddress(e.target.value)} className="flex-1 bg-transparent text-sm font-medium text-slate-700 outline-none h-10 xl:h-7 min-w-0 truncate"/>
                                </div>
                            </div>
                        </div>

                        {/* 📌 售價與稅項 (Pricing) */}
                        <div className={COMPACT_CARD}>
                            <div className={COMPACT_CARD_HEADER}>
                                <h3 className="font-bold text-slate-800 text-xs flex items-center"><DollarSign size={14} className="mr-1.5 text-emerald-600"/> 售價與稅項 (Pricing)</h3>
                                <span className="text-[10px] font-bold text-slate-500 bg-white px-2 py-0.5 rounded shadow-sm border">牌簿登記價: {calcRegisteredPrice()}</span>
                            </div>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-slate-100 p-px">
                                <div className="bg-amber-50/50 p-2 group">
                                    <label className={COMPACT_LABEL}>目標售價 (Sell Price HKD)</label>
                                    <input name="price" value={priceStr} onChange={e => setPriceStr(formatNumberInput(e.target.value))} className="w-full h-10 px-3 bg-white border-2 border-amber-300 focus:border-amber-500 focus:ring-4 focus:ring-amber-100 rounded-lg text-lg font-black text-slate-900 outline-none font-mono transition-all" placeholder="$0"/>
                                </div>
                                {/* ★ 新增：VIP 折扣 (與目標售價並列，name="vipDiscount" 供 saveVehicle 抓取) */}
                                <div className="bg-orange-50/60 p-2 group">
                                    <label className={COMPACT_LABEL + " text-amber-700"}>VIP 折扣 (Discount)</label>
                                    <div className="relative flex items-center">
                                        <span className="absolute left-2.5 text-amber-600 font-mono font-black text-sm">-</span>
                                        <input
                                            name="vipDiscount"
                                            value={vipDiscountStr}
                                            onChange={e => setVipDiscountStr(formatNumberInput(e.target.value))}
                                            className="w-full h-10 pl-6 pr-3 bg-white border-2 border-amber-200 focus:border-amber-500 focus:ring-4 focus:ring-amber-100 rounded-lg text-lg font-black text-amber-700 outline-none font-mono transition-all text-right"
                                            placeholder="0"
                                        />
                                    </div>
                                </div>
                                <div className="bg-white p-2 flex flex-col justify-center">
                                    <label className={COMPACT_LABEL}>A1 Tax (首次登記稅值)</label>
                                    <input 
                                        name="priceA1" value={priceA1Str} 
                                        onChange={e => {
                                            const val = formatNumberInput(e.target.value);
                                            setPriceA1Str(val);
                                            const numVal = Number(val.replace(/,/g, '')) || 0;
                                            if (numVal > 0) setPriceTaxStr(formatNumberInput(String(calculateFRT(numVal))));
                                            else setPriceTaxStr('');
                                        }} 
                                        className={COMPACT_INPUT + " font-mono text-slate-600"}
                                    />
                                </div>
                                <div className="bg-white p-2 flex flex-col justify-center">
                                    <label className={COMPACT_LABEL}>Paid Tax (已繳稅款)</label>
                                    <input name="priceTax" value={priceTaxStr} onChange={e => setPriceTaxStr(formatNumberInput(e.target.value))} className={COMPACT_INPUT + " font-mono text-slate-600"}/>
                                </div>
                            </div>
                        </div>

                        {/* 📌 對客附加收費 (Sales Add-ons) */}
                        <div className="bg-white rounded-xl border border-indigo-200 shadow-sm overflow-hidden mb-5">
                            <div className="px-3.5 py-2 bg-indigo-50/80 border-b border-indigo-100 flex flex-wrap items-center justify-between gap-2">
                                <h3 className="font-bold text-indigo-800 text-xs flex items-center">對客附加收費 (Add-ons)</h3>
                                <span className="text-[10px] font-bold text-indigo-700 bg-white px-2 py-0.5 rounded shadow-sm border border-indigo-200">總計: {formatCurrency(salesAddonsTotal)}</span>
                            </div>
                            
                            {/* 已加入項目列表 */}
                            <div className="bg-slate-50">
                                {((v as any).salesAddons || []).map((addon: any) => (
                                    <div key={addon.id} className="flex flex-col md:flex-row md:items-center gap-2 p-2 border-b border-slate-100 bg-white hover:bg-slate-50 transition-colors group">
                                        <div className="flex-1 relative min-w-0">
                                            <input 
                                                type="text" value={addon.name} 
                                                  onChange={(e) => {
                                                    const newName = e.target.value;
                                                    const autoFee = resolveAutoLicenseAmount(newName);
                                                    if (autoFee > 0) {
                                                        // ★ 名稱改為含「牌費」時，同步更新名稱與對應 CC 年繳金額
                                                        const newAddons = ((v as any).salesAddons || []).map((a: any) =>
                                                            a.id === addon.id ? { ...a, name: newName, amount: autoFee } : a
                                                        );
                                                        if (v.id) updateSubItem(v.id, 'salesAddons', newAddons);
                                                        else setEditingVehicle((prev: any) => prev ? { ...prev, salesAddons: newAddons } : null);
                                                    } else {
                                                        handleUpdateAddon(addon.id, 'name', newName);
                                                    }
                                                }}
                                                className="w-full bg-transparent text-xs font-bold text-slate-700 outline-none border border-transparent hover:border-slate-200 focus:border-indigo-300 focus:bg-white rounded px-2 py-1 transition-colors"
                                            />
                                        </div>
                                        <div className="flex items-center gap-2 justify-end shrink-0">
                                            <label className="flex items-center gap-1 cursor-pointer mr-2">
                                                <input type="checkbox" checked={addon.isFree || false} onChange={(e) => handleUpdateAddon(addon.id, 'isFree', e.target.checked)} className="accent-indigo-600 w-3 h-3"/>
                                                <span className="text-[9px] font-bold text-slate-400 select-none">贈送</span>
                                            </label>
                                            <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 px-2 rounded-md h-7 focus-within:border-indigo-400">
                                                <span className="text-[10px] font-bold text-slate-400">$</span>
                                                <input 
                                                    disabled={addon.isFree} value={formatNumberInput(String(addon.amount))}
                                                    onChange={(e) => handleUpdateAddon(addon.id, 'amount', Number(e.target.value.replace(/,/g, '')) || 0)}
                                                    className={`w-20 md:w-24 text-right bg-transparent text-xs font-mono font-bold outline-none ${addon.isFree ? 'text-slate-400 line-through' : 'text-indigo-600'}`}
                                                />
                                            </div>
                                            <button type="button" onClick={() => handleDeleteAddonClick(addon.id)} className="text-slate-300 hover:text-red-500 hover:bg-red-50 p-1 rounded transition-colors"><Trash2 size={14}/></button>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* 新增操作列：手機與 Duo 單行並排，點選彈出 Bottom Sheet */}
                            <div className="p-2.5 xl:p-2 flex items-center gap-2 bg-white border-t border-slate-100">
                                <div className="flex-1 min-w-0">
                                    <TouchComboInput
                                        value={newAddon.name}
                                        onChange={(val) => {
                                            const autoFee = resolveAutoLicenseAmount(val);
                                            setNewAddon(prev => ({
                                                ...prev,
                                                name: val,
                                                amount: autoFee > 0
                                                    ? formatNumberInput(String(autoFee))
                                                    : (val === '過戶費' && !prev.amount ? '1,000' : prev.amount)
                                            }));
                                        }}
                                        options={Array.from(new Set(['牌費', '牌費+首次登記費', '文件費', '轉名費', '過戶費', '上會手續費', '驗車費', ...(settings.salesAddonItems || [])]))}
                                        title="選擇對客附加收費"
                                        placeholder="收費項目..."
                                        className={COMPACT_INPUT}
                                    />
                                </div>
                                <input
                                    value={newAddon.amount}
                                    onChange={e => setNewAddon({ ...newAddon, amount: formatNumberInput(e.target.value) })}
                                    inputMode="decimal"
                                    className={`${INPUT_BASE} w-28 sm:w-32 xl:w-24 text-right font-mono text-indigo-600 shrink-0`}
                                    placeholder="$ 金額"
                                />
                                <button type="button" onClick={handleAddAddonClick} className="h-11 xl:h-8 px-3.5 xl:px-4 bg-indigo-600 hover:bg-indigo-700 text-white text-xs xl:text-[10px] font-bold rounded-xl xl:rounded-lg shadow-xs whitespace-nowrap active:scale-95 transition-transform shrink-0 touch-manipulation">
                                    加入收費
                                </button>
                            </div>
                        </div>

                        {/* 📌 收款記錄 (Payments Received) */}
                        <div className="bg-white rounded-xl border border-green-200 shadow-sm overflow-hidden">
                            <div className="px-3.5 py-2 bg-green-50/80 border-b border-green-100 flex flex-wrap items-center justify-between gap-2">
                                <h3 className="font-bold text-green-800 text-xs flex items-center">收款記錄 (Payments)</h3>
                                <span className="text-[10px] font-bold text-green-700 bg-white px-2 py-0.5 rounded shadow-sm border border-green-200">總已收: {formatCurrency(totalReceived)}</span>
                            </div>

                            {/* 歷史收款列表 */}
                            <div className="bg-slate-50">
                                {(v.payments || []).map((p: any) => (
                                    <div key={p.id} className="flex flex-col md:flex-row md:items-center gap-2 p-2 border-b border-slate-100 bg-white hover:bg-slate-50 transition-colors">
                                        <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
                                            <input type="date" value={p.date} onChange={(e) => handleUpdatePayment(p.id, 'date', e.target.value)} className="flex-1 md:w-28 bg-slate-100 hover:bg-white border border-transparent focus:border-slate-300 rounded px-2 py-1 text-[10px] font-mono font-bold text-slate-600 outline-none cursor-pointer transition-colors" />
                                            <select value={p.type} onChange={(e) => handleUpdatePayment(p.id, 'type', e.target.value)} className="flex-1 md:w-24 bg-slate-100 hover:bg-white border border-transparent focus:border-slate-300 rounded px-2 py-1 text-[10px] font-bold text-slate-800 outline-none cursor-pointer truncate transition-colors">
                                                {(settings.paymentTypes || ['Deposit', 'Balance']).map((pt: string) => <option key={pt} value={pt}>{pt}</option>)}
                                            </select>
                                            <select value={p.method || 'Cash'} onChange={(e) => {
                                                const method = e.target.value;
                                                if (v.id) updateSubItem(v.id, 'payments', (v.payments || []).map((ex: any) => ex.id === p.id ? {...ex, method, note: method === 'Trade-in' ? '' : ex.note, tradeInVehicleId: method === 'Trade-in' ? ex.tradeInVehicleId : ''} : ex));
                                                else setEditingVehicle((prev: any) => prev ? ({...prev, payments: (prev.payments || []).map((ex: any) => ex.id === p.id ? {...ex, method, note: method === 'Trade-in' ? '' : ex.note, tradeInVehicleId: method === 'Trade-in' ? ex.tradeInVehicleId : ''} : ex)}) : null);
                                            }} className={`flex-1 md:w-24 border px-2 py-1 rounded text-[10px] font-bold outline-none cursor-pointer transition-colors ${p.method === 'Trade-in' ? 'bg-orange-50 text-orange-700 border-orange-200 focus:border-orange-400' : 'bg-blue-50 text-blue-700 border-blue-200 focus:border-blue-400'}`}>
                                                <option value="Cash">現金</option><option value="Cheque">支票</option><option value="Transfer">轉帳</option><option value="USDT">USDT</option><option value="Trade-in">對數(Trade-in)</option><option value="Third-Party">直付</option>
                                            </select>
                                        </div>
                                        
                                        <div className="flex-1 w-full md:w-auto min-w-0">
                                            {p.method === 'Trade-in' ? (
                                                <input
                                                    list={`trade_in_history_${p.id}`} value={(p.note || '').replace(/^Trade-in:\s*/, '')} placeholder="搜尋舊車..."
                                                    onChange={(e) => {
                                                        const searchStr = e.target.value;
                                                        const tradeInCar = inventory?.find((car: any) => `${car.regMark || '未出牌'} - ${car.make || ''} ${car.model || ''}` === searchStr);
                                                        const newArr = (v.payments || []).map((ex: any) =>
                                                            ex.id === p.id ? { 
                                                                ...ex, tradeInVehicleId: tradeInCar ? tradeInCar.id : '', amount: tradeInCar ? (tradeInCar.costPrice || 0) : ex.amount, note: tradeInCar ? `Trade-in: ${searchStr}` : searchStr 
                                                            } : ex
                                                        );
                                                        if (v.id) updateSubItem(v.id, 'payments', newArr); else setEditingVehicle((prev: any) => prev ? { ...prev, payments: newArr } : null);
                                                    }}
                                                    className="w-full bg-orange-50/50 hover:bg-white border border-orange-200 rounded px-2 py-1 text-[10px] font-bold text-orange-700 outline-none focus:border-orange-400 transition-colors"
                                                />
                                            ) : (
                                                <input type="text" value={p.note || ''} onChange={(e) => handleUpdatePayment(p.id, 'note', e.target.value)} placeholder="備註..." className="w-full bg-transparent border border-transparent hover:border-slate-200 focus:border-slate-400 focus:bg-white rounded px-2 py-1 text-xs outline-none transition-colors" />
                                            )}
                                        </div>

                                        <div className="flex items-center gap-2 w-full md:w-auto shrink-0 justify-end md:ml-auto">
                                            <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 px-2 rounded-md h-7 focus-within:border-blue-400">
                                                <span className="text-[10px] font-bold text-slate-400">$</span>
                                                <input 
                                                    value={formatNumberInput(String(p.amount))}
                                                    onChange={(e) => handleUpdatePayment(p.id, 'amount', Number(e.target.value.replace(/,/g, '')) || 0)}
                                                    className="w-20 md:w-24 text-right bg-transparent text-xs font-mono font-black text-blue-700 outline-none"
                                                />
                                            </div>
                                            {!p.relatedTaskId && <button type="button" onClick={() => handleDeletePaymentClick(p.id)} className="text-slate-300 hover:text-red-500 hover:bg-red-50 p-1 rounded transition-colors"><Trash2 size={14}/></button>}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* 新增收款操作列 */}
                            {/* 新增收款操作列 */}
                            <div className="p-2.5 xl:p-2 flex flex-col md:flex-row gap-2 items-center bg-white border-t border-slate-100">
                                <div className="grid grid-cols-3 md:flex w-full md:w-auto gap-2">
                                    <input type="date" value={newPayment.date} onChange={e => setNewPayment({...newPayment, date: e.target.value})} className={`${INPUT_BASE} w-full md:w-28 font-mono shrink-0`}/>
                                    <select value={newPayment.type} onChange={e => setNewPayment({...newPayment, type: e.target.value as any})} className={`${INPUT_BASE} w-full md:w-24 cursor-pointer shrink-0`}>{(settings.paymentTypes || ['Deposit']).map((pt: string) => <option key={pt} value={pt}>{pt}</option>)}</select>
                                    <select value={newPayment.method} onChange={e => setNewPayment({...newPayment, method: e.target.value, note: '', tradeInVehicleId: '', amount: ''})} className={`${INPUT_BASE} w-full md:w-24 cursor-pointer shrink-0 ${newPayment.method === 'Trade-in' ? 'text-orange-700 focus:border-orange-400 focus:ring-orange-100' : ''}`}>
                                        <option value="Cash">現金</option><option value="Cheque">支票</option><option value="Transfer">轉帳</option><option value="USDT">USDT</option><option value="Trade-in">對數(Trade-in)</option><option value="Third-Party">直付</option>
                                    </select>
                                </div>
                                
                                <div className="flex-1 w-full min-w-0 relative">
                                    {newPayment.method === 'Trade-in' ? (
                                        <>
                                            <input list="trade_in_list_new" placeholder="搜尋舊車..." value={newPayment.note.replace(/^Trade-in:\s*/, '')}
                                                onChange={e => {
                                                    const searchStr = e.target.value;
                                                    const tradeInCar = inventory?.find((car: any) => `${car.regMark || '未出牌'} - ${car.make || ''} ${car.model || ''}` === searchStr);
                                                    if (tradeInCar) setNewPayment({...newPayment, tradeInVehicleId: tradeInCar.id, amount: formatNumberInput(String(tradeInCar.costPrice || 0)), note: `Trade-in: ${searchStr}`});
                                                    else setNewPayment({...newPayment, tradeInVehicleId: '', amount: '', note: searchStr});
                                                }}
                                                className={`${COMPACT_INPUT} bg-orange-50 focus:bg-white text-orange-700 border-orange-200 focus:border-orange-400 focus:ring-orange-100`}
                                            />
                                            <datalist id="trade_in_list_new">
                                                {inventory?.filter((car: any) => car.id !== v.id).map((car: any) => (
                                                    <option key={car.id} value={`${car.regMark || '未出牌'} - ${car.make || ''} ${car.model || ''}`}>收車本金: {formatCurrency(car.costPrice || 0)}</option>
                                                ))}
                                            </datalist>
                                        </>
                                    ) : (
                                        <input type="text" placeholder="備註..." value={newPayment.note} onChange={e => setNewPayment({...newPayment, note: e.target.value})} className={COMPACT_INPUT}/>
                                    )}
                                </div>

                                <div className="flex items-center gap-2 w-full md:w-auto shrink-0 justify-end">
                                    <span className="text-[10px] font-bold text-slate-400 hidden md:inline">$</span>
                                    <input value={newPayment.amount} inputMode="decimal" onChange={e => setNewPayment({...newPayment, amount: formatNumberInput(e.target.value)})} className={`${INPUT_BASE} flex-1 md:w-28 text-right font-mono font-black text-blue-700`} placeholder="$ 金額"/>
                                    <button type="button" onClick={handleAddPaymentClick} className="h-11 xl:h-8 px-5 xl:px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs xl:text-[10px] font-bold rounded-xl xl:rounded-lg shadow-xs whitespace-nowrap active:scale-95 transition-transform touch-manipulation">收款</button>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ===== Tab 2: 進貨與成本 (Acquisition & Costs) ===== */}
                    <div className={`${rightTab === 'cost' ? 'block' : 'hidden'} animate-fade-in w-full pb-10`}>

                        {/* 📌 極簡精緻化總結條 (吸頂) */}
                        <div className="sticky top-0 z-[40] bg-white border-b border-slate-200 py-2 px-4 shadow-sm flex flex-wrap justify-between items-center gap-x-4 gap-y-2 -mx-4 md:-mx-6 mb-5 mt-[-1rem] md:mt-[-1.5rem]">
                            <div className="flex flex-wrap items-center gap-2 text-xs md:text-sm font-medium text-slate-600 tracking-tight">
                               <span>買車本金 <span className="font-bold text-red-600">{formatCurrency(baseCost)}</span></span>
                               <span className="text-slate-300">+</span>
                               <span>維修雜費 <span className="font-bold text-red-500">{formatCurrency(totalExpenses)}</span></span>
                               {totalFinancingInterest > 0 && (
                                   <>
                                       <span className="text-slate-300">+</span>
                                       <span>墊資利息 <span className="font-bold text-purple-600">{formatCurrency(totalFinancingInterest)}</span></span>
                                   </>
                               )}
                               <span className="text-slate-300">=</span>
                               <span className="text-red-800 font-black text-sm md:text-base ml-1">總成本: {formatCurrency(totalCostAll)}</span>
                           </div>
                            <div className="flex items-center gap-3 text-xs md:text-sm font-medium">
                                {hasFullAccess && (
                                    <span className={`font-bold ${netProfit > 0 ? 'text-emerald-600' : 'text-red-600'} flex items-center pr-3 border-r border-slate-200`}>
                                        利潤: {formatCurrency(netProfit)}
                                    </span>
                                )}
                                <span className="text-emerald-700 font-bold">總已付: {formatCurrency(totalPaidAll)}</span>
                                {totalExpensesTransferred > 0 && (
                                    <span className="text-indigo-600 font-bold">已轉總帳: {formatCurrency(totalExpensesTransferred)}</span>
                                )}
                                <span className={`font-black ml-1 ${acqBalance > 0 ? 'text-red-600' : 'text-slate-400'}`}>
                                    總欠款: {formatCurrency(acqBalance)}
                                </span>
                            </div>
                        </div>

                        {/* 📌 進貨與收車設定（手機/Duo 雙欄緊湊化 + 觸控選單 + 桌面 xl 維持原貌） */}
                        <div className={COMPACT_CARD}>
                            <div className={COMPACT_CARD_HEADER}>
                                <h3 className="font-bold text-red-800 text-xs flex items-center">
                                    <DownloadCloud size={14} className="mr-1.5 text-red-600"/> 進貨與收車設定
                                </h3>
                                <div className="flex flex-wrap items-center gap-1.5 xl:gap-2">
                                    <select name="sourceType" value={sourceType} onChange={e => setSourceType(e.target.value as any)} className="h-8 xl:h-auto bg-white border border-red-200 text-xs xl:text-[10px] font-bold outline-none cursor-pointer text-indigo-700 px-2 py-1 rounded-lg xl:rounded shadow-2xs">
                                        <option value="own">🟢 自家盤</option><option value="consignment">🔵 寄賣</option><option value="partner">🟠 行家盤</option>
                                    </select>
                                    <select name="purchaseType" defaultValue={v.purchaseType || 'Used'} className="h-8 xl:h-auto bg-white border border-red-200 text-xs xl:text-[10px] font-bold outline-none cursor-pointer text-red-700 px-2 py-1 rounded-lg xl:rounded shadow-2xs">
                                        <option value="Used">二手車</option><option value="New">新車</option><option value="Consignment">寄賣車</option>
                                    </select>
                                    <select name="acq_type" value={acqType} onChange={e => setAcqType(e.target.value as any)} className="h-8 xl:h-auto bg-red-50 border border-red-200 text-xs xl:text-[10px] font-bold outline-none cursor-pointer text-red-800 px-2 py-1 rounded-lg xl:rounded shadow-2xs">
                                        <option value="Local">本地收車</option><option value="Import">國外訂車</option>
                                    </select>
                                </div>
                            </div>

                            <div className="bg-slate-100 p-px grid grid-cols-2 md:grid-cols-4 gap-px">
                                {acqType === 'Import' ? (
                                    <>
                                        <div className="bg-white p-2 focus-within:bg-red-50/20 col-span-2">
                                            <label className={COMPACT_LABEL}>Supplier / Vendor (國外供應商)</label>
                                            <TouchComboInput
                                                name="acq_vendor"
                                                value={acqVendor}
                                                onChange={(val: string) => setAcqVendor(val)}
                                                options={sourceType === 'partner' ? (settings?.partners || []) : (settings?.expenseCompanies || [])}
                                                title={sourceType === 'partner' ? '選擇合作行家' : '選擇國外供應商'}
                                                placeholder="點擊選擇或輸入供應商..."
                                                className={COMPACT_INPUT}
                                            />
                                        </div>
                                        <div className="bg-white p-2 focus-within:bg-red-50/20 col-span-1">
                                            <label className={COMPACT_LABEL}>ETA (預計到港)</label>
                                            <input type="date" name="acq_eta" defaultValue={(v as any).acquisition?.eta} className={COMPACT_INPUT + " font-mono"}/>
                                        </div>
                                        <div className="bg-white p-2 focus-within:bg-red-50/20 col-span-1">
                                            <label className={COMPACT_LABEL}>Payment Status</label>
                                            <select name="acq_paymentStatus" defaultValue={(v as any).acquisition?.paymentStatus || 'Unpaid'} className={COMPACT_INPUT}>
                                                <option value="Unpaid">未付 (Unpaid)</option><option value="Partial">部分付款</option><option value="Paid">已結清</option>
                                            </select>
                                        </div>

                                        <div className="bg-slate-50 p-2 border-t border-slate-200 col-span-2 md:col-span-4 grid grid-cols-2 md:grid-cols-4 gap-2">
                                            <div><label className={COMPACT_LABEL}>Currency</label><select name="acq_currency" defaultValue={(v as any).acquisition?.currency || 'JPY'} className={COMPACT_INPUT}><option value="JPY">JPY</option><option value="GBP">GBP</option><option value="EUR">EUR</option><option value="RMB">RMB</option><option value="USD">USD</option></select></div>
                                            <div><label className={COMPACT_LABEL}>外幣車價</label><input name="acq_foreignPrice" inputMode="decimal" value={acqForeignPrice} onChange={e=>setAcqForeignPrice(formatNumberInput(e.target.value))} className={COMPACT_INPUT + " font-mono text-right"} placeholder="0"/></div>
                                            <div><label className={COMPACT_LABEL}>當地費用</label><input name="acq_localChargesForeign" inputMode="decimal" value={acqLocalChargesForeign} onChange={e=>setAcqLocalChargesForeign(formatNumberInput(e.target.value))} className={COMPACT_INPUT + " font-mono text-right"} placeholder="0"/></div>
                                            <div><label className={COMPACT_LABEL}>當時匯率</label><input name="acq_exchangeRate" inputMode="decimal" value={acqExchangeRate} onChange={e=>setAcqExchangeRate(e.target.value)} className={COMPACT_INPUT + " font-mono text-right"} placeholder="0.051"/></div>
                                        </div>

                                        <div className="bg-red-50/30 p-2 border-t border-slate-200 col-span-2 md:col-span-4 grid grid-cols-2 md:grid-cols-4 gap-2 items-end">
                                            <div><label className={COMPACT_LABEL}>到港雜費 HKD</label><input name="acq_portFee" inputMode="decimal" value={acqPortFee} onChange={e=>setAcqPortFee(formatNumberInput(e.target.value))} className={COMPACT_INPUT + " font-mono text-right font-bold"}/></div>
                                            <div><label className={COMPACT_LABEL}>未含稅成本</label><div className="h-11 xl:h-8 px-2.5 bg-slate-200/50 border border-slate-300 rounded-xl xl:rounded-lg text-sm xl:text-xs font-mono font-bold text-slate-600 flex items-center justify-end">${acqCostExclTax}</div></div>
                                            <div><label className={COMPACT_LABEL + " text-red-600"}>海關 A1 HKD</label><input name="acq_a1Price" inputMode="decimal" value={acqA1Price} onChange={e=>setAcqA1Price(formatNumberInput(e.target.value))} className={COMPACT_INPUT + " font-mono text-right font-black text-red-700"}/></div>
                                            <div><label className={COMPACT_LABEL + " text-red-600"}>入口稅 FRT HKD</label><input name="acq_frtTax" value={acqFrtTax} readOnly className="w-full h-11 xl:h-8 bg-transparent text-sm xl:text-xs font-mono text-right font-black text-red-800 outline-none border-b border-red-300"/></div>
                                        </div>
                                    </>
                                ) : (
                                    <>
                                        <div className="bg-white p-2 focus-within:bg-red-50/20 col-span-2">
                                            <label className={COMPACT_LABEL}>Vendor / Prev. Owner (前車主/行家)</label>
                                            <TouchComboInput
                                                name="acq_vendor"
                                                value={acqVendor}
                                                onChange={(val: string) => setAcqVendor(val)}
                                                options={sourceType === 'partner' ? (settings?.partners || []) : (settings?.expenseCompanies || [])}
                                                title={sourceType === 'partner' ? '選擇合作行家' : '選擇前車主 / 收車對象'}
                                                placeholder="點擊選擇或輸入名稱..."
                                                className={COMPACT_INPUT}
                                            />
                                        </div>
                                        <div className="bg-white p-2 focus-within:bg-red-50/20 col-span-1">
                                            <label className={COMPACT_LABEL}>Vendor ID (身份證/BR)</label>
                                            <input name="acq_vendorID" defaultValue={(v as any).acquisition?.vendorID || ''} className={COMPACT_INPUT + " font-mono"} placeholder="證件號碼"/>
                                        </div>
                                        <div className="bg-white p-2 focus-within:bg-red-50/20 col-span-1">
                                            <label className={COMPACT_LABEL}>Phone (聯絡電話)</label>
                                            <input name="acq_vendorPhone" inputMode="tel" defaultValue={(v as any).acquisition?.vendorPhone || ''} className={COMPACT_INPUT + " font-mono"} placeholder="電話號碼"/>
                                        </div>

                                        <div className="bg-white p-2 col-span-1 md:col-span-2">
                                            <label className={COMPACT_LABEL}>Payment Status (付款狀態)</label>
                                            <select name="acq_paymentStatus" defaultValue={(v as any).acquisition?.paymentStatus || 'Unpaid'} className={COMPACT_INPUT}>
                                                <option value="Unpaid">未付 (Unpaid)</option><option value="Offset">對數抵銷 (Offset)</option><option value="Paid">已結清 (Paid)</option>
                                            </select>
                                        </div>
                                        <div className="bg-red-50 p-2 col-span-1 md:col-span-2 border-l border-red-100">
                                            <label className={COMPACT_LABEL + " text-red-700"}>收車本金 HKD</label>
                                            <div className="relative">
                                                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-red-600 font-bold text-xs">$</span>
                                                <input value={costStr} inputMode="decimal" onChange={e => setCostStr(formatNumberInput(e.target.value))} className="w-full h-11 xl:h-8 pl-6 pr-2.5 bg-white border border-red-200 focus:border-red-500 rounded-xl xl:rounded-lg text-base xl:text-sm font-mono font-black text-red-800 outline-none text-right" placeholder="0"/>
                                                {/* ★ 財務精度保護：roundMoney 消除浮點誤差 */}
                                                <input type="hidden" name="costPrice" value={roundMoney(Number(costStr.replace(/,/g, '')) || 0)} />
                                            </div>
                                        </div>

                                        {/* 連動對數與代支：手機/桌面皆左右並排 */}
                                        <div className="bg-white p-2 col-span-1 md:col-span-2 border-t border-slate-200">
                                            <div className="flex justify-between items-center mb-1 xl:mb-0.5 gap-1">
                                                <label className={COMPACT_LABEL + " !mb-0"}>Offset (對數)</label>
                                                <select value={acqOffsetDocId} onChange={(e) => {
                                                    const docId = e.target.value; setAcqOffsetDocId(docId);
                                                    if (docId) setAcqOffsetStr(formatNumberInput(String(roundMoney(Number(costStr.replace(/,/g, '')) || 0))));
                                                    else setAcqOffsetStr('');
                                                }} className="text-[10px] xl:text-[9px] bg-red-50 text-red-700 border border-red-200 rounded px-1 py-0.5 outline-none max-w-[100px] xl:max-w-[120px] truncate">
                                                    <option value="">🔗 關聯單...</option>{allSalesDocs?.map((d:any) => <option key={d.id} value={d.id}>{d.summary || d.id}</option>)}
                                                </select>
                                            </div>
                                            <input type="hidden" name="acq_offsetDocId" value={acqOffsetDocId} />
                                            <input name="acq_offsetAmount" inputMode="decimal" value={acqOffsetStr} onChange={e => setAcqOffsetStr(formatNumberInput(e.target.value))} className={COMPACT_INPUT + " font-mono text-right text-blue-700"} placeholder="$0"/>
                                        </div>
                                        <div className="bg-white p-2 col-span-1 md:col-span-2 border-t border-slate-200">
                                            <div className="flex justify-between items-center mb-1 xl:mb-0.5 gap-1">
                                                <label className={COMPACT_LABEL + " !mb-0"}>Advance (代支)</label>
                                                <select value={acqAdvanceDocId} onChange={(e) => {
                                                    const docId = e.target.value; setAcqAdvanceDocId(docId);
                                                    if (docId) {
                                                        const foundDoc = allSalesDocs?.find((d:any) => d.id === docId);
                                                        if (foundDoc) {
                                                            const advTotal = roundMoney(
                                                                (Number(foundDoc.formData?.price) || 0) +
                                                                (foundDoc.docItems || [])
                                                                    .filter((i:any) => i.isSelected && !i.isFree)
                                                                    .reduce((s:number, i:any) => s + (Number(i.amount) || 0), 0)
                                                            );
                                                            setAcqAdvanceStr(formatNumberInput(String(advTotal)));
                                                        }
                                                    } else setAcqAdvanceStr('');
                                                }} className="text-[10px] xl:text-[9px] bg-red-50 text-red-700 border border-red-200 rounded px-1 py-0.5 outline-none max-w-[100px] xl:max-w-[120px] truncate">
                                                    <option value="">🔗 關聯單...</option>{allSalesDocs?.map((d:any) => <option key={d.id} value={d.id}>{d.summary || d.id}</option>)}
                                                </select>
                                            </div>
                                            <input type="hidden" name="acq_advanceDocId" value={acqAdvanceDocId} />
                                            <input name="acq_advanceFee" inputMode="decimal" value={acqAdvanceStr} onChange={e => setAcqAdvanceStr(formatNumberInput(e.target.value))} className={COMPACT_INPUT + " font-mono text-right"} placeholder="$0"/>
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>

                        {/* 📌 進貨付款紀錄 (Acquisition Payments) */}
                        <div className={COMPACT_CARD}>
                            <div className={COMPACT_CARD_HEADER}>
                                <h3 className="font-bold text-red-800 text-xs flex items-center">進貨付款紀錄 (Payments)</h3>
                                <div className="flex gap-2 items-center">
                                    <span className="text-[10px] font-bold text-red-700 bg-white px-2 py-0.5 rounded shadow-sm border border-red-200">總已付: {formatCurrency(totalAcqPaid)}</span>
                                    <button type="button" onClick={handleOpenReconModal} className="bg-white text-red-600 hover:bg-red-600 hover:text-white border border-red-200 px-2 py-0.5 rounded text-[10px] font-bold shadow-sm transition-colors flex items-center gap-1"><Printer size={12}/> 對數單</button>
                                </div>
                            </div>
                            <div className="bg-slate-50">
                                {acqPayments.map((p: any) => (
                                    <div key={p.id} className="flex flex-col md:flex-row md:items-center gap-2 p-2 border-b border-slate-100 bg-white hover:bg-slate-50 transition-colors">
                                        <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
                                            <input type="date" value={p.date} onChange={(e) => handleUpdateAcqPayment(p.id, 'date', e.target.value)} className="flex-1 md:w-28 bg-slate-100 hover:bg-white border border-transparent focus:border-red-300 rounded px-2 py-1 text-[10px] font-mono font-bold text-slate-600 outline-none cursor-pointer transition-colors" />
                                            <select value={p.method || 'Cash'} onChange={(e) => handleUpdateAcqPayment(p.id, 'method', e.target.value)} className="flex-1 md:w-24 bg-slate-100 hover:bg-white border border-transparent focus:border-red-300 rounded px-2 py-1 text-[10px] font-bold text-slate-800 outline-none cursor-pointer truncate transition-colors">
                                                <option value="Cash">現金</option><option value="Cheque">支票</option><option value="Transfer">轉帳</option><option value="USDT">USDT</option><option value="Third-Party">直付</option>
                                            </select>
                                        </div>
                                        <div className="flex-1 w-full md:w-auto min-w-0">
                                            <input type="text" value={p.note || ''} onChange={(e) => handleUpdateAcqPayment(p.id, 'note', e.target.value)} placeholder="備註 (如：受款人)..." className="w-full bg-transparent border border-transparent hover:border-slate-200 focus:border-red-400 focus:bg-white rounded px-2 py-1 text-xs outline-none transition-colors" />
                                        </div>
                                        <div className="flex items-center gap-2 w-full md:w-auto shrink-0 justify-end md:ml-auto">
                                            <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 px-1.5 rounded-md h-7 focus-within:border-red-400">
                                                <span className="text-[10px] font-bold text-red-400">$</span>
                                                <input value={formatNumberInput(String(p.amount))} onChange={(e) => handleUpdateAcqPayment(p.id, 'amount', Number(e.target.value.replace(/,/g, '')) || 0)} className="w-20 md:w-24 text-right bg-transparent text-xs font-mono font-black text-red-600 outline-none" />
                                            </div>
                                            <button type="button" onClick={() => handleDeleteAcqPayment(p.id)} className="text-slate-300 hover:text-red-500 hover:bg-red-50 p-1 rounded transition-colors"><Trash2 size={14}/></button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="p-2.5 xl:p-2 grid grid-cols-2 xl:flex gap-2 items-center bg-white border-t border-slate-100">
                                <input type="date" value={newAcqPayment.date} onChange={e => setNewAcqPayment({...newAcqPayment, date: e.target.value})} className={`${COMPACT_INPUT} xl:w-28 font-mono shrink-0`}/>
                                <select value={newAcqPayment.method} onChange={e => setNewAcqPayment({...newAcqPayment, method: e.target.value})} className={`${COMPACT_INPUT} xl:w-24 cursor-pointer shrink-0 text-red-700`}>
                                    <option value="Cash">現金</option><option value="Cheque">支票</option><option value="Transfer">轉帳</option><option value="USDT">USDT</option><option value="Third-Party">直付</option>
                                </select>
                                <div className="col-span-2 xl:flex-1 min-w-0">
                                    <TouchComboInput
                                        value={newAcqPayment.note}
                                        onChange={(val: string) => setNewAcqPayment({...newAcqPayment, note: val})}
                                        options={settings.expenseCompanies || []}
                                        title="選擇收款人 / 行家"
                                        placeholder="收款人 / 付款備註..."
                                        className={COMPACT_INPUT}
                                    />
                                </div>
                                <div className="col-span-2 xl:w-auto flex items-center gap-2 justify-end shrink-0">
                                    <span className="text-[10px] font-bold text-slate-400 hidden xl:inline">$</span>
                                    <input value={newAcqPayment.amount} inputMode="decimal" onChange={e => setNewAcqPayment({...newAcqPayment, amount: formatNumberInput(e.target.value)})} className={`${INPUT_BASE} flex-1 xl:w-24 text-right font-mono font-black text-red-600`} placeholder="$ 金額"/>
                                    <button type="button" onClick={handleAddAcqPayment} className="h-11 xl:h-8 px-4 bg-red-700 hover:bg-red-800 text-white text-xs xl:text-[10px] font-bold rounded-xl xl:rounded-lg shadow-xs whitespace-nowrap active:scale-95 transition-transform shrink-0 touch-manipulation">付款</button>
                                </div>
                            </div>
                        </div>

                        {/* 📌 車輛墊資與利息結算 (Floor Plan Financing - 帶合約) */}
                        <div className={COMPACT_CARD}>
                            <div className={COMPACT_CARD_HEADER}>
                                <h3 className="font-bold text-purple-800 text-xs flex items-center">
                                    <DollarSign size={14} className="mr-1 text-purple-600"/> 車輛墊資 / 貸款利息 (Floor Plan)
                                </h3>
                            </div>
                            
                            {/* 歷史紀錄列表 */}
                            <div className="bg-slate-50">
                                {(v.financingRecords || []).map((f: any) => {
                                    // ★ 即時計算已借貸天數與當前利息 (對齊結算邏輯：3個月一期，超期30天內按天)
                                    let currentDays = 0;
                                    let currentInterest = 0;
                                    let currentBillingDesc = "";
                                    
                                    if (f.status === 'Active') {
                                        const start = new Date(f.startDate);
                                        const today = new Date();
                                        const diffDays = Math.ceil((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
                                        currentDays = diffDays > 0 ? diffDays : 1;

                                        const threeMonthsInDays = 90;
                                        if (currentDays <= threeMonthsInDays) {
                                            currentInterest = Math.round(f.principal * (f.annualRate / 100) * (3 / 12));
                                            currentBillingDesc = "3個月";
                                        } else {
                                            const remainingDays = currentDays - threeMonthsInDays;
                                            if (remainingDays <= 30) {
                                                const baseInterest = f.principal * (f.annualRate / 100) * (3 / 12);
                                                const dailyInterest = (f.principal * (f.annualRate / 100)) / 365 * remainingDays;
                                                currentInterest = Math.round(baseInterest + dailyInterest);
                                                currentBillingDesc = `3個月+${remainingDays}天`;
                                            } else {
                                                currentInterest = Math.round(f.principal * (f.annualRate / 100) * (6 / 12));
                                                currentBillingDesc = "6個月";
                                            }
                                        }
                                    }

                                    return (
                                        <div key={f.id} className="flex flex-col md:flex-row md:items-center gap-2 p-2 border-b border-slate-100 bg-white hover:bg-slate-50 transition-colors">
                                            <div className="flex flex-col md:flex-row md:items-center gap-2 flex-1 min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold shrink-0 ${f.status === 'Active' ? 'bg-green-100 text-green-700 animate-pulse' : 'bg-slate-200 text-slate-600'}`}>
                                                        {f.status === 'Active' ? '計息中' : '已結算'}
                                                    </span>
                                                    <input 
                                                        type="text" value={f.lenderName} 
                                                        onChange={(e) => handleUpdateFinancingField(f.id, 'lenderName', e.target.value)}
                                                        className="font-bold text-slate-800 text-xs bg-transparent border-b border-transparent hover:border-slate-300 focus:border-purple-500 outline-none w-24 md:w-32 transition-colors"
                                                        title="點擊修改借貸方名稱"
                                                    />
                                                </div>
                                                <div className="text-[10px] text-slate-500 font-mono flex-1 truncate">
                                                    起息: {f.startDate} 
                                                    {f.status === 'Settled' 
                                                       ? ` | 結算: ${f.endDate} (${f.actualDays}天 / ${typeof f.billedMonths === 'number' ? `收 ${f.billedMonths}個月` : (f.billedMonths || '3個月')})`
                                                        : ` | 至今: ${currentDays} 天 (產生利息: ${formatCurrency(currentInterest)})`
                                                    }
                                                </div>
                                            </div>
                                            
                                            <div className="flex items-center gap-3 shrink-0 justify-end mt-1 md:mt-0 md:ml-auto">
                                                <div className="text-right">
                                                    <span className="text-[9px] text-purple-400 font-bold block leading-none mb-0.5">本金 / 年息</span>
                                                    <span className="font-mono font-bold text-slate-700 text-xs">{formatCurrency(f.principal)} ({f.annualRate}%)</span>
                                                </div>
                                                {f.status === 'Settled' && (
                                                    <div className="text-right border-l pl-3 border-slate-200">
                                                        <span className="text-[9px] text-red-400 font-bold block leading-none mb-0.5">產生利息</span>
                                                        <span className="font-mono font-black text-red-600 text-xs">{formatCurrency(f.actualInterest)}</span>
                                                    </div>
                                                )}
                                                <div className="flex items-center gap-1.5 border-l pl-3 border-slate-200 ml-1">
                                                    {/* 列印墊資合約按鈕 */}
                                                    <button type="button" onClick={(e) => executeLoanAgreementPrint(e, f)} className="text-purple-600 hover:text-purple-800 bg-purple-50 hover:bg-purple-100 p-1.5 rounded shadow-sm transition-colors" title="列印墊資借貸協議">
                                                        <FileText size={14}/>
                                                    </button>
                                                    {f.status === 'Active' && (
                                                        <button type="button" onClick={(e) => { e.preventDefault(); handleSettleFinancing(f); }} className="bg-purple-600 text-white text-[9px] px-2 py-1 h-7 rounded shadow-sm hover:bg-purple-700 font-bold transition-transform active:scale-95">結算</button>
                                                    )}
                                                    <button type="button" onClick={(e) => { e.preventDefault(); handleDeleteFinancing(f.id); }} className="text-slate-300 hover:text-red-500 p-1"><Trash2 size={14}/></button>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                                {(v.financingRecords || []).length === 0 && <div className="text-center text-[10px] text-slate-400 py-4">無墊資紀錄</div>}
                            </div>

                            {/* 新增操作列 */}
                            <div className="p-2.5 xl:p-2 grid grid-cols-2 xl:flex gap-2 items-center bg-white border-t border-slate-100">
                                <input type="date" value={newFinancing.startDate} onChange={e => setNewFinancing({...newFinancing, startDate: e.target.value})} className={`${COMPACT_INPUT} xl:w-28 font-mono shrink-0`}/>
                                <div className="min-w-0 xl:flex-1">
                                    <TouchComboInput
                                        value={newFinancing.lenderName}
                                        onChange={(val: string) => setNewFinancing({...newFinancing, lenderName: val})}
                                        options={settings.lenders || []}
                                        title="選擇墊資金主 / 銀行"
                                        placeholder="金主 / 貸款方..."
                                        className={COMPACT_INPUT}
                                    />
                                </div>
                                <div className="col-span-2 xl:w-auto flex items-center gap-2">
                                    <div className="relative w-24 xl:w-20 shrink-0">
                                        <input type="number" step="0.1" inputMode="decimal" placeholder="年息" value={newFinancing.annualRate} onChange={e => setNewFinancing({...newFinancing, annualRate: e.target.value})} className={`${INPUT_BASE} w-full font-mono text-center pr-5`}/>
                                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] xl:text-[10px] text-slate-400 font-bold pointer-events-none">%</span>
                                    </div>
                                    <span className="text-[10px] font-bold text-slate-400 hidden xl:inline">$</span>
                                    <input type="text" inputMode="decimal" placeholder="$ 融資本金" value={newFinancing.principal} onChange={e => setNewFinancing({...newFinancing, principal: formatNumberInput(e.target.value)})} className={`${INPUT_BASE} flex-1 xl:w-28 text-right font-mono font-black text-purple-700 bg-purple-50/40`}/>
                                    <button type="button" onClick={handleAddFinancing} className="h-11 xl:h-8 px-4 bg-purple-700 hover:bg-purple-800 text-white text-xs xl:text-[10px] font-bold rounded-xl xl:rounded-lg shadow-xs whitespace-nowrap active:scale-95 transition-transform shrink-0 touch-manipulation">借入</button>
                                </div>
                            </div>
                        </div>

                     
                        {/* 📌 車輛維修與其他費用 (Expenses) */}
                        <div className={COMPACT_CARD}>
                            <div className="px-3.5 py-2 bg-slate-100/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                                <h3 className="font-bold text-slate-800 text-xs flex items-center">車輛維修與其他費用 (Expenses)</h3>
                                <span className="text-[10px] font-bold text-slate-700 bg-white px-2 py-0.5 rounded shadow-sm border border-slate-300">總支出: {formatCurrency(totalExpenses)}</span>
                            </div>
                            <div className="bg-slate-50">
                                {(v.expenses || []).map((exp: any) => (
                                    <div key={exp.id} className={`flex flex-col md:flex-row md:items-center gap-2 p-2 border-b border-slate-100 bg-white hover:bg-slate-50 transition-colors ${exp.status === 'Transferred' ? 'bg-indigo-50/30' : ''}`}>
                                        <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
                                            <span className="text-gray-400 font-mono text-[10px] font-bold w-16 truncate">{exp.date}</span>
                                            <span className="font-black text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded text-[10px] truncate max-w-[90px]" title={exp.type}>{exp.type}</span>
                                            {exp.status === 'Paid' && (
                                                <select 
                                                    value={exp.paymentMethod || 'Cash'}
                                                    onChange={(e) => {
                                                        if (v.id) updateSubItem(v.id, 'expenses', (v.expenses || []).map((ex: any) => ex.id === exp.id ? {...ex, paymentMethod: e.target.value} : ex));
                                                        else setEditingVehicle((prev: any) => prev ? ({...prev, expenses: (prev.expenses || []).map((ex: any) => ex.id === exp.id ? {...ex, paymentMethod: e.target.value} : ex)}) : null);
                                                    }}
                                                    className="bg-white border border-slate-200 px-1.5 py-0.5 rounded text-[9px] font-bold text-slate-600 outline-none cursor-pointer ml-1"
                                                >
                                                    <option value="Included">併入車價</option><option value="Staff_Advance">代墊</option><option value="Cash">現金</option><option value="Transfer">轉帳</option><option value="Cheque">支票</option><option value="USDT">USDT</option>
                                                </select>
                                            )}
                                        </div>
                                        <div className="flex-1 w-full md:w-auto min-w-0 flex items-center">
                                            <span className="text-gray-600 text-xs font-medium truncate flex-1">{exp.company}</span>
                                        </div>
                                        <div className="flex items-center gap-2 w-full md:w-auto shrink-0 justify-end md:ml-auto">
                                            <span className="font-mono font-black text-xs text-slate-700 w-20 md:w-24 text-right mr-2">{formatCurrency(exp.amount)}</span>
                                            <button type="button" onClick={() => handleToggleExpenseStatus(exp)} className={`px-2 py-0.5 rounded text-[9px] font-black border shadow-sm ${exp.status === 'Paid' ? 'bg-green-100 text-green-800 border-green-300' : (exp.status === 'Transferred' ? 'bg-indigo-100 text-indigo-700 border-indigo-300' : 'bg-red-50 text-red-600 border-red-200 hover:bg-red-100')}`}>
                                                {exp.status === 'Paid' ? '已付' : (exp.status === 'Transferred' ? '已轉總帳' : '未付')}
                                            </button>
                                            {exp.status !== 'Transferred' && <button type="button" onClick={() => handleDeleteExpenseClick(exp.id)} className="text-slate-300 hover:text-red-500 p-1"><X size={14}/></button>}
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="p-2.5 xl:p-2 grid grid-cols-2 xl:flex gap-2 items-center bg-white border-t border-slate-100">
                                <input type="date" value={newExpense.date} onChange={e => setNewExpense({...newExpense, date: e.target.value})} className={`${COMPACT_INPUT} xl:w-28 font-mono shrink-0`}/>
                                <div className="min-w-0 xl:w-28 shrink-0">
                                    <TouchComboInput
                                        value={newExpense.type}
                                        onChange={(val: string) => handleExpenseTypeChange(val)}
                                        options={(settings.expenseTypes || []).map((t: any) => typeof t === 'string' ? t : t.name)}
                                        title="選擇費用項目"
                                        placeholder="選項目..."
                                        className={COMPACT_INPUT}
                                    />
                                </div>
                                <div className="col-span-2 xl:flex-1 flex items-center gap-2 min-w-0">
                                    <div className="flex-1 min-w-0">
                                        <TouchComboInput
                                            value={newExpense.company}
                                            onChange={(val: string) => setNewExpense({...newExpense, company: val})}
                                            options={settings.expenseCompanies || []}
                                            title="選擇車房 / 收款公司"
                                            placeholder="選公司 / 車房..."
                                            className={COMPACT_INPUT}
                                        />
                                    </div>
                                    <select value={newExpense.paymentMethod || 'Unpaid'} onChange={e => setNewExpense({...newExpense, paymentMethod: e.target.value})} className={`${INPUT_BASE} w-28 xl:w-24 shrink-0`}>
                                        <option value="Unpaid">未付 (Unpaid)</option><option value="Staff_Advance">代墊</option><option value="Included">併入車價</option><option value="Cash">現金</option><option value="Cheque">支票</option><option value="Transfer">轉帳</option>
                                    </select>
                                </div>
                                <div className="col-span-2 xl:w-auto flex items-center gap-2 justify-end shrink-0">
                                    <span className="text-[10px] font-bold text-slate-400 hidden xl:inline">$</span>
                                    <input value={newExpense.amount} inputMode="decimal" onChange={e => setNewExpense({...newExpense, amount: formatNumberInput(e.target.value)})} className={`${INPUT_BASE} flex-1 xl:w-24 text-right font-mono font-black text-red-600`} placeholder="$ 金額"/>
                                    <button type="button" onClick={handleAddExpenseClick} className="h-11 xl:h-8 px-4 bg-slate-800 hover:bg-slate-900 text-white text-xs xl:text-[10px] font-bold rounded-xl xl:rounded-lg shadow-xs whitespace-nowrap active:scale-95 transition-transform shrink-0 touch-manipulation">記一筆</button>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* ===== Tab 4: 維修與保養 (Service & Maintenance) ===== */}
                    <div className={`${rightTab === 'service' ? 'block' : 'hidden'} animate-fade-in w-full pb-10`}>
                        
                        {/* 📌 保固與保險 */}
                        <div className={COMPACT_CARD}>
                            <div className={COMPACT_CARD_HEADER}>
                                <h3 className="font-bold text-orange-800 text-xs flex items-center"><ShieldCheck size={14} className="mr-1.5 text-orange-600"/> 保固與車輛保險 (Warranty)</h3>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-slate-100 p-px">
                                <div className="bg-white p-2">
                                    <label className={COMPACT_LABEL}>保養條款 (Warranty Terms)</label>
                                    <input name="warrantyType" list="warranty_list" defaultValue={v.warrantyType} placeholder="例如: 5年/10萬公里 (原廠)" className={COMPACT_INPUT}/>
                                    <datalist id="warranty_list">
                                        {((settings.warrantyTypes && settings.warrantyTypes.length > 0) ? settings.warrantyTypes : [
                                            '5年/10萬公里 (原廠全車)', '8年/16萬公里 (原廠 EV)', '2年不限里程 (原廠)'
                                        ]).map((w: string) => <option key={w} value={w}>{w}</option>)}
                                    </datalist>
                                </div>
                                <div className="bg-white p-2 group">
                                    <div className="flex justify-between items-center mb-0.5">
                                        <label className={COMPACT_LABEL + " flex items-center !mb-0"}>
                                            車輛保險到期日 
                                            <Bell size={10} className={`ml-1 ${v.insuranceReminderEnabled !== false ? 'text-orange-500 animate-pulse' : 'text-gray-300'}`} />
                                        </label>
                                        <label className="flex items-center cursor-pointer relative z-10" title={v.insuranceReminderEnabled !== false ? "提醒已開啟" : "不作提醒"}>
                                            <input type="hidden" name="insuranceReminderEnabled" value={v.insuranceReminderEnabled !== false ? 'true' : 'false'} />
                                            <input type="checkbox" className="sr-only peer" defaultChecked={v.insuranceReminderEnabled !== false} onChange={(e) => { const h = e.target.previousElementSibling as HTMLInputElement; if(h) h.value = e.target.checked?'true':'false'; }}/>
                                            <div className="w-5 h-3 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:bg-orange-500 shadow-inner peer-checked:after:translate-x-full after:absolute after:top-[1px] after:left-[1px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-2.5 after:w-2.5 after:transition-all"></div>
                                        </label>
                                    </div>
                                    <input type="date" name="insuranceExpiry" defaultValue={v.insuranceExpiry} className={COMPACT_INPUT + " font-mono"}/>
                                </div>
                            </div>
                        </div>

                        {/* 📌 維修與服務紀錄 (雙軌收支) */}
                        <div className={COMPACT_CARD}>
                            <div className={COMPACT_CARD_HEADER}>
                                <h3 className="font-bold text-slate-800 text-xs flex items-center"><Wrench size={14} className="mr-1.5 text-slate-600"/> 維修與服務紀錄 (Service Records)</h3>
                                {(() => {
                                    const chargeableItems = (v.maintenanceRecords || []).filter((m:any) => m.chargeStatus !== 'Paid' && Number(m.charge) > 0);
                                    if (chargeableItems.length > 0) {
                                        return (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.preventDefault();
                                                    if (!onJumpToDoc) return alert("開單系統連動未就緒");
                                                    const docItems = chargeableItems.map((m: any) => ({
                                                        id: m.id, desc: `[維修保養] ${m.item} ${m.vendor ? `(${m.vendor})` : ''}`, amount: Number(m.charge) || 0, isSelected: true
                                                    }));
                                                    onJumpToDoc({
                                                        id: null, type: 'invoice', vehicleId: v.id,
                                                        formData: {
                                                            companyNameEn: COMPANY_INFO?.name_en || '', companyNameCh: COMPANY_INFO?.name_ch || '',
                                                            customerName: v.customerName || '', customerPhone: v.customerPhone || '',
                                                            regMark: v.regMark || '', make: v.make || '', model: v.model || '', chassisNo: v.chassisNo || '',
                                                            price: '0', docDate: new Date().toISOString().split('T')[0], deliveryDate: new Date().toISOString().split('T')[0]
                                                        },
                                                        docItems: docItems, depositItems: [{ id: 'dep_1', label: 'Deposit (訂金)', amount: 0 }], showTerms: false
                                                    });
                                                }}
                                                className="text-[10px] bg-indigo-600 text-white px-2 py-1 rounded shadow-sm font-bold active:scale-95 transition-transform"
                                            >🧾 合併發票</button>
                                        );
                                    }
                                    return null;
                                })()}
                            </div>
                            
                            {/* 列表區塊 */}
                            <div className="bg-slate-50">
                                {(() => {
                                    const allMaint = v.maintenanceRecords || [];
                                    const isSettled = (m: any) => (!m.cost || Number(m.cost) === 0 || m.costStatus === 'Paid') && (!m.charge || Number(m.charge) === 0 || m.chargeStatus === 'Paid');
                                    const pendingMaint = allMaint.filter((m: any) => !isSettled(m));
                                    const historyMaint = allMaint.filter((m: any) => isSettled(m));

                                    const renderMaintCard = (m: any, isHistory: boolean) => {
                                        const isExpanded = expandedMaintId === m.id;
                                        return (
                                            <div key={m.id} className="border-b border-slate-200 bg-white last:border-0">
                                                <div className="flex flex-col md:flex-row justify-between md:items-center p-2 cursor-pointer hover:bg-slate-50 gap-2" onClick={() => setExpandedMaintId(isExpanded ? null : m.id)}>
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-mono text-[10px] font-bold text-slate-500 w-16">{m.date}</span>
                                                        <span className="font-bold text-slate-800 text-xs truncate max-w-[120px]">{m.item}</span>
                                                        <span className="text-[9px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded border truncate max-w-[80px]">{m.vendor || '未指定車房'}</span>
                                                    </div>
                                                    <div className="flex items-center gap-3 justify-end">
                                                        <div className="text-right flex items-center gap-1.5">
                                                            <div className="flex flex-col items-end"><span className="text-[8px] text-slate-400 font-bold uppercase">成本(OUT)</span><span className="font-bold text-red-600 text-xs">{formatCurrency(m.cost || 0)}</span></div>
                                                            <span className={`text-[9px] px-1 py-0.5 rounded font-bold ${m.costStatus === 'Paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>{m.costStatus === 'Paid' ? '已付' : '未付'}</span>
                                                        </div>
                                                        <div className="text-right flex items-center gap-1.5 border-l pl-3">
                                                            <div className="flex flex-col items-end"><span className="text-[8px] text-slate-400 font-bold uppercase">收費(IN)</span><span className="font-bold text-blue-600 text-xs">{formatCurrency(m.charge || 0)}</span></div>
                                                            <span className={`text-[9px] px-1 py-0.5 rounded font-bold ${m.chargeStatus === 'Paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>{m.chargeStatus === 'Paid' ? '已收' : '未收'}</span>
                                                        </div>
                                                        {!isHistory && <button type="button" onClick={(e) => { e.stopPropagation(); handleDeleteMaintenance(m.id); }} className="text-slate-300 hover:text-red-500 p-1 ml-1"><Trash2 size={14}/></button>}
                                                        <ChevronDown size={14} className={`text-slate-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                                                    </div>
                                                </div>

                                                {isExpanded && (
                                                    <div className="p-3 bg-slate-50 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-3">
                                                        {/* 成本編輯 */}
                                                        <div className="bg-white p-2 rounded border border-red-100 shadow-sm">
                                                            <div className="flex justify-between items-center border-b border-red-100 pb-1 mb-2">
                                                                <h4 className="text-[10px] font-bold text-red-600 uppercase">車房成本付款</h4>
                                                                <button type="button" onClick={(e) => { e.preventDefault(); toggleMaintenanceStatus(m, 'costStatus'); }} className={`px-2 py-0.5 rounded text-[9px] font-bold border transition-colors ${m.costStatus === 'Paid' ? 'bg-red-50 text-red-600 border-red-200' : 'bg-green-100 text-green-700 border-green-300'}`}>切換為 {m.costStatus === 'Paid' ? '未付' : '已付'}</button>
                                                            </div>
                                                            {m.costStatus === 'Paid' ? (
                                                                <div className="space-y-2">
                                                                    <div className="flex gap-2">
                                                                        <select value={m.costMethod || 'Transfer'} onChange={(e) => updateMaintDetail(m.id, 'costMethod', e.target.value)} className={COMPACT_INPUT + " flex-1"}>
                                                                            <option value="Transfer">轉帳</option><option value="Staff_Advance">代墊</option><option value="Cash">現金</option><option value="Cheque">支票</option><option value="Offset">對數</option>
                                                                        </select>
                                                                        <input type="date" value={m.costDate || m.date} onChange={(e) => updateMaintDetail(m.id, 'costDate', e.target.value)} className={COMPACT_INPUT + " flex-1 font-mono"}/>
                                                                    </div>
                                                                    <input type="text" placeholder="備註..." value={m.costRemark || ''} onChange={(e) => updateMaintDetail(m.id, 'costRemark', e.target.value)} className={COMPACT_INPUT}/>
                                                                </div>
                                                            ) : (<div className="text-center text-[10px] text-red-400 py-2">尚未付款</div>)}
                                                        </div>

                                                        {/* 收費編輯 */}
                                                        <div className="bg-white p-2 rounded border border-blue-100 shadow-sm">
                                                            <div className="flex justify-between items-center border-b border-blue-100 pb-1 mb-2">
                                                                <h4 className="text-[10px] font-bold text-blue-600 uppercase">客戶收款</h4>
                                                                <button type="button" onClick={(e) => { e.preventDefault(); toggleMaintenanceStatus(m, 'chargeStatus'); }} className={`px-2 py-0.5 rounded text-[9px] font-bold border transition-colors ${m.chargeStatus === 'Paid' ? 'bg-red-50 text-red-600 border-red-200' : 'bg-green-100 text-green-700 border-green-300'}`}>切換為 {m.chargeStatus === 'Paid' ? '未收' : '已收'}</button>
                                                            </div>
                                                            {m.chargeStatus === 'Paid' ? (
                                                                <div className="space-y-2">
                                                                    <div className="flex gap-2">
                                                                        <select value={m.chargeMethod || 'Transfer'} onChange={(e) => updateMaintDetail(m.id, 'chargeMethod', e.target.value)} className={COMPACT_INPUT + " flex-1"}>
                                                                            <option value="Transfer">轉帳</option><option value="Cash">現金</option><option value="Cheque">支票</option><option value="Offset">車價扣除</option>
                                                                        </select>
                                                                        <input type="date" value={m.chargeDate || m.date} onChange={(e) => updateMaintDetail(m.id, 'chargeDate', e.target.value)} className={COMPACT_INPUT + " flex-1 font-mono"}/>
                                                                    </div>
                                                                    <input type="text" placeholder="備註..." value={m.chargeRemark || ''} onChange={(e) => updateMaintDetail(m.id, 'chargeRemark', e.target.value)} className={COMPACT_INPUT}/>
                                                                </div>
                                                            ) : (<div className="text-center text-[10px] text-blue-400 py-2">尚未收款</div>)}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    };

                                    return (
                                        <>
                                            <div>{pendingMaint.length > 0 ? pendingMaint.map((m: any) => renderMaintCard(m, false)) : <div className="text-center text-[10px] text-slate-400 py-4">無待處理項目</div>}</div>
                                            {historyMaint.length > 0 && (
                                                <details className="group border-t border-slate-200">
                                                    <summary className="p-2 text-[10px] font-bold text-slate-500 cursor-pointer hover:bg-slate-100 list-none flex items-center justify-between outline-none">
                                                        <span className="flex items-center"><History size={12} className="mr-1"/> 歷史歸檔 ({historyMaint.length})</span>
                                                        <ChevronDown size={14} className="transition-transform group-open:rotate-180"/>
                                                    </summary>
                                                    <div className="border-t border-slate-200">{historyMaint.map((m: any) => renderMaintCard(m, true))}</div>
                                                </details>
                                            )}
                                        </>
                                    );
                                })()}
                            </div>

                            {/* 📌 新增維修紀錄 (New Service) */}
                            <div className="p-2.5 xl:p-2 grid grid-cols-2 xl:flex gap-2 items-center bg-white border-t border-slate-200">
                                <input type="date" value={newMaintenance.date} onChange={e => setNewMaintenance({...newMaintenance, date: e.target.value})} className={`${COMPACT_INPUT} col-span-2 sm:col-span-1 xl:w-28 font-mono shrink-0`}/>
                                <div className="min-w-0 xl:flex-1">
                                    <TouchComboInput
                                        value={newMaintenance.item}
                                        onChange={(val: string) => setNewMaintenance({...newMaintenance, item: val})}
                                        options={(settings.expenseTypes || []).map((t: any) => typeof t === 'string' ? t : t.name)}
                                        title="選擇維修保養項目"
                                        placeholder="項目..."
                                        className={COMPACT_INPUT}
                                    />
                                </div>
                                <div className="min-w-0 xl:flex-1">
                                    <TouchComboInput
                                        value={newMaintenance.vendor}
                                        onChange={(val: string) => setNewMaintenance({...newMaintenance, vendor: val})}
                                        options={settings.expenseCompanies || []}
                                        title="選擇維修車房"
                                        placeholder="車房..."
                                        className={COMPACT_INPUT}
                                    />
                                </div>
                                <div className="col-span-2 xl:w-auto flex gap-2 shrink-0 items-center pt-1 xl:pt-0">
                                    <div className="relative flex-1 xl:w-24">
                                        <span className="absolute -top-2 left-2 bg-white px-1 text-[8px] text-red-500 font-bold uppercase z-10">成本(OUT)</span>
                                        <input type="text" inputMode="decimal" placeholder="$0" value={newMaintenance.cost} onChange={e => setNewMaintenance({...newMaintenance, cost: formatNumberInput(e.target.value)})} className={`${INPUT_BASE} w-full text-right font-mono font-bold text-red-600 bg-red-50/30`}/>
                                    </div>
                                    <div className="relative flex-1 xl:w-24">
                                        <span className="absolute -top-2 left-2 bg-white px-1 text-[8px] text-blue-500 font-bold uppercase z-10">收費(IN)</span>
                                        <input type="text" inputMode="decimal" placeholder="$0" value={newMaintenance.charge} onChange={e => setNewMaintenance({...newMaintenance, charge: formatNumberInput(e.target.value)})} className={`${INPUT_BASE} w-full text-right font-mono font-bold text-blue-700 bg-blue-50/30`}/>
                                    </div>
                                    <button type="button" onClick={handleAddMaintenance} className="h-11 xl:h-8 px-4 bg-slate-800 text-white text-xs xl:text-[10px] rounded-xl xl:rounded-lg hover:bg-slate-900 font-bold active:scale-95 transition-transform shadow-xs whitespace-nowrap shrink-0 touch-manipulation">新增</button>
                                </div>
                            </div>
                        </div>
                    </div>
                    
                    {/* ===== Tab 3: 中港車管家 (Cross-Border) ===== */}
                    <div className={`${rightTab === 'cb' ? 'block' : 'hidden'} animate-fade-in pb-10 w-full`}>
                        <div className="bg-white rounded-xl border border-blue-200 shadow-sm overflow-hidden mb-5">
                            <div className="px-4 py-3 bg-blue-50/80 border-b border-blue-100 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
                                <div className="flex items-center gap-2">
                                    <Globe size={18} className="text-blue-600"/>
                                    <span className="font-bold text-sm text-blue-900">中港車管家 (Cross-Border)</span>
                                    {cbEnabled && (
                                        <button type="button" onClick={() => setShowTransferModal(true)} className="ml-2 text-[10px] bg-white text-purple-700 border border-purple-200 px-2 py-0.5 rounded shadow-sm hover:bg-purple-50 flex items-center font-bold transition-colors">
                                            <ArrowRightLeft size={10} className="mr-1"/> 轉移指標
                                        </button>
                                    )}
                                </div>
                                <label className="flex items-center justify-center text-[11px] font-bold text-blue-700 cursor-pointer bg-white px-3 py-1.5 rounded-lg border border-blue-200 shadow-sm hover:bg-blue-50 active:scale-95 transition-transform w-full sm:w-auto">
                                    <input type="checkbox" name="cb_isEnabled" checked={cbEnabled} onChange={e => setCbEnabled(e.target.checked)} className="mr-1.5 accent-blue-600 w-3.5 h-3.5"/> 
                                    啟用中港模組
                                </label>
                            </div>
                            
                            {cbEnabled ? (
                                <div className="animate-fade-in">
                                    {/* 📌 核心基本資料：手機與 Duo 直接 2x4 雙欄並排 */}
                                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-px gap-y-px bg-slate-100 p-px">
                                        <div className="bg-white p-2 focus-within:bg-blue-50/20">
                                            <label className={COMPACT_LABEL}>Mainland Plate</label>
                                            <input name="cb_mainlandPlate" defaultValue={v.crossBorder?.mainlandPlate} className={COMPACT_INPUT + " font-mono"} placeholder="粵Z..."/>
                                        </div>
                                        <div className="bg-white p-2 focus-within:bg-blue-50/20">
                                            <label className={COMPACT_LABEL}>Quota No. (指標號)</label>
                                            <input name="cb_quotaNumber" defaultValue={v.crossBorder?.quotaNumber} className={COMPACT_INPUT + " font-mono"}/>
                                        </div>
                                        <div className="bg-white p-2 focus-within:bg-blue-50/20">
                                            <label className={COMPACT_LABEL}>HK Company</label>
                                            <input name="cb_hkCompany" defaultValue={v.crossBorder?.hkCompany} className={COMPACT_INPUT}/>
                                        </div>
                                        <div className="bg-white p-2 focus-within:bg-blue-50/20">
                                            <label className={COMPACT_LABEL}>Mainland Company</label>
                                            <input name="cb_mainlandCompany" defaultValue={v.crossBorder?.mainlandCompany} className={COMPACT_INPUT}/>
                                        </div>
                                        
                                        <div className="bg-indigo-50/30 p-2 focus-within:bg-indigo-50">
                                            <label className={COMPACT_LABEL + " text-indigo-400"}>Driver 1 (主司機)</label>
                                            <input name="cb_driver1" defaultValue={v.crossBorder?.driver1} className={COMPACT_INPUT}/>
                                        </div>
                                        <div className="bg-indigo-50/30 p-2 focus-within:bg-indigo-50">
                                            <label className={COMPACT_LABEL + " text-indigo-400"}>Driver 2</label>
                                            <input name="cb_driver2" defaultValue={v.crossBorder?.driver2} className={COMPACT_INPUT}/>
                                        </div>
                                        <div className="bg-indigo-50/30 p-2 focus-within:bg-indigo-50">
                                            <label className={COMPACT_LABEL + " text-indigo-400"}>Driver 3</label>
                                            <input name="cb_driver3" defaultValue={v.crossBorder?.driver3} className={COMPACT_INPUT}/>
                                        </div>
                                        <div className="bg-emerald-50/30 p-2 focus-within:bg-emerald-50">
                                            <label className={COMPACT_LABEL + " text-emerald-500"}>Insurance Agent</label>
                                            <input name="cb_insuranceAgent" defaultValue={v.crossBorder?.insuranceAgent} className={COMPACT_INPUT}/>
                                        </div>
                                    </div>
                                    
                                    {/* 📌 通行口岸 (Ports) */}
                                    <div className="p-3.5 xl:p-4 border-t border-slate-200">
                                        <label className="text-[10px] text-blue-800 font-bold mb-2 flex items-center"><MapPin size={12} className="mr-1"/> 通行口岸 (Ports)</label>
                                        <div className="flex flex-wrap gap-2">
                                            {[...HK_PORTS, ...MO_PORTS].map(port => (
                                                <label key={port} className="min-h-[36px] xl:min-h-0 flex items-center text-xs xl:text-[10px] font-bold text-slate-700 cursor-pointer hover:bg-slate-100 bg-slate-50 px-3 xl:px-2 py-1.5 xl:py-1 rounded-xl xl:rounded border border-slate-200 shadow-2xs transition-colors select-none touch-manipulation">
                                                    <input type="checkbox" name={`cb_port_${port}`} defaultChecked={v.crossBorder?.ports?.includes(port)} className="mr-1.5 w-4 h-4 xl:w-3 xl:h-3 accent-blue-600"/> 
                                                    {port}
                                                </label>
                                            ))}
                                        </div>
                                    </div>

                                    {/* 📌 證件到期日追蹤 (Expiry Dates) */}
                                    <div className="p-3.5 xl:p-4 border-t border-slate-200 bg-slate-50/50">
                                        <label className="text-[10px] text-red-600 font-bold mb-3 flex items-center"><CalendarDays size={12} className="mr-1"/> 證件到期日追蹤 (Expiry Dates)</label>
                                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 xl:gap-3">
                                            {Object.entries(cbDateMap).map(([key, label]) => {
                                                const reminderKey = `cb_remind_${key}`;
                                                const isRemind = (v.crossBorder as any)?.[reminderKey] !== false;

                                                return (
                                                    <div key={key} className="bg-white p-2.5 xl:p-2 rounded-xl xl:rounded-lg border border-slate-200 hover:border-red-200 transition-colors focus-within:ring-1 ring-red-100 shadow-2xs group">
                                                        <div className="flex justify-between items-center mb-1.5">
                                                            <label className="flex items-center text-[10px] xl:text-[9px] text-slate-600 font-bold truncate">
                                                                {label}
                                                                <Bell size={10} className={`ml-1 flex-shrink-0 ${isRemind ? 'text-red-500 animate-pulse' : 'text-gray-300'}`} />
                                                            </label>
                                                            
                                                            <label className="flex items-center cursor-pointer relative z-10 p-0.5 touch-manipulation" title={isRemind ? "提醒已開啟" : "不作提醒"}>
                                                                <div className="relative">
                                                                    <input type="hidden" name={reminderKey} value={isRemind ? 'true' : 'false'} />
                                                                    <input 
                                                                        type="checkbox" className="sr-only peer" defaultChecked={isRemind} 
                                                                        onChange={(e) => {
                                                                            const hiddenInput = e.target.previousElementSibling as HTMLInputElement;
                                                                            if (hiddenInput) hiddenInput.value = e.target.checked ? 'true' : 'false';
                                                                            const bellIcon = e.target.closest('.group')?.querySelector('.lucide-bell');
                                                                            if (bellIcon) {
                                                                                if (e.target.checked) {
                                                                                    bellIcon.classList.add('text-red-500', 'animate-pulse');
                                                                                    bellIcon.classList.remove('text-gray-300');
                                                                                } else {
                                                                                    bellIcon.classList.remove('text-red-500', 'animate-pulse');
                                                                                    bellIcon.classList.add('text-gray-300');
                                                                                }
                                                                            }
                                                                        }}
                                                                    />
                                                                    <div className="w-6 h-3.5 xl:w-5 xl:h-3 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[1px] after:left-[1px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 xl:after:h-2.5 xl:after:w-2.5 after:transition-all peer-checked:bg-red-500 shadow-inner"></div>
                                                                </div>
                                                            </label>
                                                        </div>
                                                        <input
                                                            type="date"
                                                            name={`cb_date${key}`}
                                                            defaultValue={(v.crossBorder as any)?.[`date${key}`]}
                                                            className="w-full h-9 xl:h-auto px-2 xl:px-0 bg-slate-50 xl:bg-transparent border border-slate-200 xl:border-0 rounded-lg text-xs xl:text-[10px] font-mono outline-none font-bold text-slate-700"
                                                        />
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="p-8 text-center text-blue-400/60 bg-slate-50 flex flex-col items-center">
                                    <Globe size={48} className="mb-3 opacity-50"/>
                                    <p className="text-sm font-black text-blue-900/50 mb-1">中港車管家目前處於停用狀態</p>
                                    <p className="text-[10px] text-blue-800/40">如需管理兩地牌、司機及通關口岸，請勾選上方的「啟用」按鈕</p>
                                </div>
                            )}
                        </div>

                        {/* 📌 中港業務收費 (Cross-Border Fees) */}
                        {cbEnabled && (
                            <div className="bg-white rounded-xl border border-blue-200 shadow-sm overflow-hidden mb-5">
                                <div className="px-3.5 py-2 bg-blue-50/50 border-b border-blue-100 flex flex-wrap items-center justify-between gap-2">
                                    <h3 className="font-bold text-blue-800 text-xs flex items-center"><DollarSign size={14} className="mr-1"/> 中港業務收費 (Fees)</h3>
                                    {pendingCbTasks.length > 0 && (
                                        <div className="flex items-center gap-2">
                                            <span className="text-[9px] text-blue-700 font-bold hidden sm:inline">合併未繳費至：</span>
                                            <select
                                                onChange={(e) => {
                                                    e.preventDefault();
                                                    if (!e.target.value) return;
                                                    if (!onJumpToDoc) return alert("開單系統連動未就緒");
                                                    
                                                    const targetDocType = e.target.value;
                                                    const docItems = pendingCbTasks.map((t: any) => ({
                                                        id: t.id, desc: `[中港代辦] ${t.item} ${(t.remark || t.note) ? `(${t.remark || t.note})` : ''}`.trim(), amount: Number(t.fee) || 0, isSelected: true
                                                    }));
                                                    
                                                    const includeCarPrice = targetDocType === 'sales_contract' || targetDocType === 'invoice';

                                                    onJumpToDoc({
                                                        id: null, type: targetDocType, vehicleId: v.id,
                                                        formData: {
                                                            companyNameEn: COMPANY_INFO?.name_en || '', companyNameCh: COMPANY_INFO?.name_ch || '',
                                                            companyAddress: COMPANY_INFO?.address_ch || '', companyPhone: COMPANY_INFO?.phone || '', companyEmail: COMPANY_INFO?.email || '',
                                                            customerName: v.crossBorder?.hkCompany || v.customerName || '', customerPhone: v.customerPhone || '',
                                                            regMark: v.regMark || '', make: v.make || '', model: v.model || '', chassisNo: v.chassisNo || '',
                                                            price: includeCarPrice ? (v.price?.toString() || '0') : '0', 
                                                            docDate: new Date().toISOString().split('T')[0], deliveryDate: new Date().toISOString().split('T')[0]
                                                        },
                                                        docItems: docItems, depositItems: [], showTerms: targetDocType === 'sales_contract' 
                                                    });
                                                    e.target.value = ''; 
                                                }}
                                                className="text-[10px] bg-white border border-blue-200 text-blue-700 px-2 py-1 rounded shadow-sm font-bold hover:bg-blue-50 outline-none cursor-pointer transition-colors"
                                            >
                                                <option value="">選擇同步單據...</option>
                                                <option value="sales_contract">買賣合約 (帶車價)</option>
                                                <option value="invoice">銷售發票 (帶車價)</option>
                                                <option value="service_invoice">服務發票 (僅服務)</option>
                                                <option value="receipt">正式收據</option>
                                            </select>
                                        </div>
                                    )}
                                </div>
                                
                                {(() => {
                                    const cbTasks = v.crossBorder?.tasks || [];
                                    const pendingTasks = cbTasks.filter((t: any) => !(v.payments || []).some((p: any) => p.relatedTaskId === t.id));
                                    const historyTasks = cbTasks.filter((t: any) => (v.payments || []).some((p: any) => p.relatedTaskId === t.id));

                                    const duplicateTasks = (tasksToCopy: any[]) => {
                                        if (!confirm(`確定要複製這 ${tasksToCopy.length} 個項目為「全新未繳費」的待辦事項嗎？`)) return;
                                        const newItems = tasksToCopy.map((t, i) => ({ ...t, id: Date.now().toString() + '_' + i, date: new Date().toISOString().split('T')[0] }));
                                        updateSubItem(v.id!, 'crossBorder', [...cbTasks, ...newItems]);
                                    };

                                    return (
                                        <div className="bg-slate-50">
                                            {/* 未繳費列表 */}
                                            {pendingTasks.map((t: any) => (
                                                <div key={t.id} className="flex flex-col md:flex-row md:items-center gap-2 p-2 border-b border-slate-100 bg-white hover:bg-slate-50 transition-colors group">
                                                    <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
                                                        <span className="text-[10px] font-mono text-slate-400 w-16">{t.date}</span>
                                                        <span className="font-bold text-slate-800 text-xs truncate max-w-[120px]">{t.item}</span>
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <span className="text-[9px] text-slate-500 truncate block w-full">{t.remark || t.note}</span>
                                                    </div>
                                                    <div className="flex items-center gap-2 shrink-0 justify-end md:ml-auto">
                                                        <span className="font-mono font-black text-blue-700 text-xs w-20 text-right mr-2">{formatCurrency(t.fee)}</span>
                                                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold border shadow-sm bg-red-50 text-red-600 border-red-200 animate-pulse">未繳費</span>
                                                        <button type="button" onClick={() => duplicateTasks([t])} className="text-slate-300 hover:text-blue-500 p-1"><Share2 size={14}/></button>
                                                    </div>
                                                </div>
                                            ))}
                                            {pendingTasks.length === 0 && <div className="text-center text-[10px] text-slate-400 py-4">無待繳費項目</div>}
                                            
                                            {/* 歷史歸檔 (摺疊) */}
                                            {historyTasks.length > 0 && (
                                                <details className="group border-t border-slate-200">
                                                    <summary className="p-2 text-[10px] font-bold text-slate-500 cursor-pointer hover:bg-slate-100 list-none flex items-center justify-between outline-none">
                                                        <span className="flex items-center"><History size={12} className="mr-1"/> 查看歷史歸檔 ({historyTasks.length})</span>
                                                        <ChevronDown size={14} className="transition-transform group-open:rotate-180"/>
                                                    </summary>
                                                    <div className="p-2 bg-slate-100 space-y-1">
                                                        {historyTasks.map((t: any) => (
                                                            <div key={t.id} className="flex justify-between items-center bg-white p-1.5 rounded border border-slate-200">
                                                                <div className="flex items-center gap-2 overflow-hidden">
                                                                    <span className="font-bold text-slate-700 text-[10px] truncate">{t.item}</span>
                                                                    <span className="text-[9px] text-slate-400 truncate hidden sm:block">({t.remark || t.note})</span>
                                                                </div>
                                                                <div className="flex items-center gap-2 shrink-0">
                                                                    <span className="font-mono font-bold text-slate-500 text-[10px]">{formatCurrency(t.fee)}</span>
                                                                    <button type="button" onClick={() => duplicateTasks([t])} className="text-slate-300 hover:text-blue-500" title="複製此單"><Share2 size={12}/></button>
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </details>
                                            )}
                                        </div>
                                    );
                                })()}
                            </div>
                        )}

                        {/* 📌 中港業務支出 (Cross-Border Payables) */}
                        {cbEnabled && (
                            <div className="bg-white rounded-xl border border-red-200 shadow-sm overflow-hidden mb-5">
                                <div className="px-3.5 py-2 bg-red-50/50 border-b border-red-100 flex flex-wrap items-center justify-between gap-2">
                                    <h3 className="font-bold text-red-800 text-xs flex items-center"><DollarSign size={14} className="mr-1"/> 中港業務支出 (Payables)</h3>
                                    {(() => {
                                        const cbExpTotal = (v.expenses || []).filter((e:any) => e.isCrossBorder).reduce((s:number, e:any) => s + (e.amount || 0), 0);
                                        return <span className="text-[10px] font-bold text-red-700 bg-white border border-red-200 px-2 py-0.5 rounded shadow-sm">總成本: {formatCurrency(cbExpTotal)}</span>
                                    })()}
                                </div>

                                {/* 歷史支出列表 */}
                                <div className="bg-slate-50">
                                    {(v.expenses || []).filter((e:any) => e.isCrossBorder).map((exp: any) => (
                                        <div key={exp.id} className={`flex flex-col md:flex-row md:items-center gap-2 p-2 border-b border-slate-100 bg-white hover:bg-slate-50 transition-colors ${exp.status === 'Transferred' ? 'bg-indigo-50/20' : ''}`}>
                                            <div className="flex items-center gap-2 w-full md:w-auto shrink-0">
                                                <span className="text-gray-400 font-mono text-[10px] font-bold w-16">{exp.date}</span>
                                                <span className="font-black text-red-800 bg-red-100 px-1.5 py-0.5 rounded text-[10px] truncate max-w-[80px]">{exp.type}</span>
                                                {exp.status === 'Paid' && (
                                                    <select 
                                                        value={exp.paymentMethod || 'Transfer'}
                                                        onChange={(e) => { if (v.id) updateSubItem(v.id, 'expenses', (v.expenses || []).map((ex: any) => ex.id === exp.id ? {...ex, paymentMethod: e.target.value} : ex)); }}
                                                        className="bg-white border border-slate-200 px-1.5 py-0.5 rounded text-[9px] font-bold text-slate-600 outline-none cursor-pointer ml-1"
                                                    >
                                                        <option value="Staff_Advance">代墊</option><option value="Transfer">轉帳</option><option value="Cash">現金</option><option value="Cheque">支票</option>
                                                    </select>
                                                )}
                                            </div>
                                            
                                            <div className="flex-1 w-full md:w-auto min-w-0 flex items-center">
                                                <span className="text-gray-600 text-xs font-medium truncate flex-1">{exp.company || '未指定對象'}</span>
                                            </div>

                                            <div className="flex items-center gap-2 w-full md:w-auto shrink-0 justify-end md:ml-auto">
                                                <span className="font-mono font-black text-xs text-red-600 w-20 md:w-24 text-right mr-2">{formatCurrency(exp.amount)}</span>
                                                <button type="button" onClick={() => handleToggleExpenseStatus(exp)} className={`px-2 py-0.5 rounded text-[9px] font-black border shadow-sm ${exp.status === 'Paid' ? 'bg-green-100 text-green-800 border-green-300' : (exp.status === 'Transferred' ? 'bg-indigo-100 text-indigo-700 border-indigo-300' : 'bg-red-50 text-red-600 border-red-200 hover:bg-red-100')}`}>
                                                    {exp.status === 'Paid' ? '已付' : (exp.status === 'Transferred' ? '已轉總帳' : '未付')}
                                                </button>
                                                {exp.status !== 'Transferred' && <button type="button" onClick={() => handleDeleteExpenseClick(exp.id)} className="text-slate-300 hover:text-red-500 p-1"><X size={14}/></button>}
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* 新增支出操作列 */}
                                <div className="p-2.5 xl:p-2 grid grid-cols-2 xl:flex gap-2 items-center bg-white border-t border-slate-100 relative">
                                    <input type="date" value={newCbExpense.date} onChange={e => setNewCbExpense({...newCbExpense, date: e.target.value})} className={`${COMPACT_INPUT} xl:w-28 font-mono shrink-0`}/>
                                    <div className="min-w-0 xl:w-28 shrink-0">
                                        <TouchComboInput
                                            value={newCbExpense.type}
                                            onChange={(val: string) => setNewCbExpense({...newCbExpense, type: val})}
                                            options={['指標租金', '內地保險費', '代辦手續費', '內地驗車費', '禁區紙代辦', '其他雜費']}
                                            title="選擇中港支出項目"
                                            placeholder="選擇支出項目..."
                                            className={COMPACT_INPUT}
                                        />
                                    </div>
                                    
                                    <div className="col-span-2 xl:flex-1 min-w-0 flex items-center gap-2 relative">
                                        <div className="flex-1 min-w-0">
                                            <TouchComboInput
                                                value={newCbExpense.company}
                                                onChange={(val: string) => setNewCbExpense({...newCbExpense, company: val})}
                                                options={[...(settings.cbInstitutions || []), ...(settings.expenseCompanies || [])]}
                                                title="選擇對象 (行家 / 代辦 / 指標主)"
                                                placeholder="對象 (行家/代辦/指標主)..."
                                                className={COMPACT_INPUT}
                                            />
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleSearchRelatedCbPartners}
                                            className="w-11 h-11 xl:w-8 xl:h-8 flex items-center justify-center rounded-xl xl:rounded-lg bg-red-50 border border-red-200 text-red-500 hover:bg-red-100 shrink-0 touch-manipulation"
                                            title="搜尋本車關聯行家"
                                        >
                                            <Search size={15} />
                                        </button>
                                        <select value={newCbExpense.paymentMethod || 'Unpaid'} onChange={e => setNewCbExpense({...newCbExpense, paymentMethod: e.target.value})} className={`${INPUT_BASE} w-28 xl:w-24 shrink-0`}>
                                            <option value="Unpaid">未付 (Unpaid)</option><option value="Staff_Advance">代墊</option><option value="Cash">現金</option><option value="Transfer">轉帳</option><option value="Cheque">支票</option>
                                        </select>
                                    </div>

                                    {/* 相關行家選擇彈窗 */}
                                    {showCbPartnerSearch && (
                                        <div className="fixed md:absolute inset-x-6 md:inset-x-auto top-1/2 md:left-1/2 transform md:-translate-x-1/2 -translate-y-1/2 md:w-72 bg-white border border-red-200 rounded-2xl xl:rounded-lg shadow-2xl z-[80] overflow-hidden">
                                            <div className="p-3 xl:p-2 bg-red-50 text-xs font-bold text-red-800 flex justify-between items-center border-b border-red-100">
                                                <span>關聯行家快速選擇</span>
                                                <button type="button" onClick={() => setShowCbPartnerSearch(false)} className="p-1 touch-manipulation"><X size={16}/></button>
                                            </div>
                                            <div className="max-h-52 overflow-y-auto divide-y divide-slate-100">
                                                {cbPartnerSearchResults.map((p, idx) => (
                                                    <button
                                                        type="button"
                                                        key={idx}
                                                        className="w-full text-left p-3 xl:p-2 text-xs xl:text-[10px] hover:bg-red-50 active:bg-red-100 font-bold text-slate-800 touch-manipulation"
                                                        onClick={() => { setNewCbExpense({...newCbExpense, company: p}); setShowCbPartnerSearch(false); }}
                                                    >
                                                        {p}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    <div className="col-span-2 xl:w-auto flex items-center gap-2 shrink-0 justify-end">
                                        <span className="text-[10px] font-bold text-slate-400 hidden xl:inline">$</span>
                                        <input value={newCbExpense.amount} inputMode="decimal" onChange={e => setNewCbExpense({...newCbExpense, amount: formatNumberInput(e.target.value)})} className={`${INPUT_BASE} flex-1 xl:w-24 text-right font-mono font-black text-red-600`} placeholder="$ 金額"/>
                                        <button type="button" onClick={handleAddCbExpenseClick} className="h-11 xl:h-8 px-4 bg-red-700 hover:bg-red-800 text-white text-xs xl:text-[10px] font-bold rounded-xl xl:rounded-lg shadow-xs whitespace-nowrap active:scale-95 transition-transform shrink-0 touch-manipulation">記一筆支出</button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                

                {/* ===== Tab 5: 上會計數機 (Finance & Insurance) ===== */}
                    <div className={`${rightTab === 'finance' ? 'block' : 'hidden'} animate-fade-in pb-28 w-full`}>
                        <div className="bg-white p-4 md:p-5 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden">
                            <h3 className="font-bold text-sm mb-4 flex items-center border-b border-slate-100 pb-2 text-slate-800">
                                <Calculator className="mr-2 text-blue-600" size={18}/> 汽車貸款智能試算
                            </h3>

                            {(() => {
                                const currentPrice = roundMoney((Number(priceStr.replace(/,/g, '')) || 0) - vipDiscountAmt);
                                const currentPaid = (v.payments || []).reduce((acc:any, p:any) => acc + (p.amount || 0), 0);
                                
                                const displayFinPrice = financePriceInput !== '' ? Number(financePriceInput.replace(/,/g, '')) : currentPrice;
                                const displayFinDep = financeDepositInput !== '' ? Number(financeDepositInput.replace(/,/g, '')) : currentPaid;

                                const isUsedCar = v.purchaseType === 'Used' || v.purchaseType === 'Consignment';
                                const calcResult = calculateAutoLoan(
                                    displayFinPrice,
                                    displayFinDep,
                                    financeMonths,
                                    financeRate,
                                    false,
                                    isUsedCar,
                                    financeType,
                                    settings.commissionTables,
                                    financeType === 'Lease' ? financeAdvanceMonths : undefined,
                                    {
                                        isThirdParty: financeIsThirdParty,
                                        hasGuarantor: financeHasGuarantor,
                                        isRefinance: financeIsRefinance
                                    }
                                );
                                const settleResult = calcResult.error ? null : calculateRuleOf78Settlement(calcResult.totalInterest || 0, calcResult.monthlyInstallment || 0, financeMonths, settleMonthsPaid);
                                
                                return (
                                    <div className="space-y-4 relative z-10">
                                        
                                        {/* ★ 銀行方案條件列（全保/三保、加擔保人、翻按） */}
                                        <div className="flex flex-wrap items-center gap-2 bg-slate-50 p-2 rounded-xl border border-slate-200 text-xs">
                                            <div className="flex bg-white rounded-lg border border-slate-200 p-0.5">
                                                <button
                                                    type="button"
                                                    onClick={() => setFinanceIsThirdParty(false)}
                                                    className={`px-2.5 py-1 rounded-md font-bold transition-colors ${!financeIsThirdParty ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-100'}`}
                                                >全保</button>
                                                <button
                                                    type="button"
                                                    disabled={financeIsRefinance}
                                                    onClick={() => setFinanceIsThirdParty(true)}
                                                    className={`px-2.5 py-1 rounded-md font-bold transition-colors disabled:opacity-40 ${financeIsThirdParty ? 'bg-amber-500 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-100'}`}
                                                >三保 ($80k-$150k)</button>
                                            </div>

                                            <label className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 cursor-pointer font-bold text-slate-700 hover:bg-slate-100">
                                                <input
                                                    type="checkbox"
                                                    checked={financeHasGuarantor}
                                                    onChange={e => setFinanceHasGuarantor(e.target.checked)}
                                                    className="accent-blue-600"
                                                />
                                                加擔保人 (Guarantor)
                                            </label>

                                            <label className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 cursor-pointer font-bold text-slate-700 hover:bg-slate-100">
                                                <input
                                                    type="checkbox"
                                                    checked={financeIsRefinance}
                                                    onChange={e => {
                                                        const checked = e.target.checked;
                                                        setFinanceIsRefinance(checked);
                                                        if (checked) {
                                                            setFinanceType('HP');
                                                            setFinanceIsThirdParty(false);
                                                        }
                                                    }}
                                                    className="accent-purple-600"
                                                />
                                                翻按 (Refinance)
                                            </label>
                                        </div>

                                        {/* 📌 緊湊的輸入網格：手機與 Duo 上排 2 格（車價｜首期）、下排 3 格（模式｜期數｜平息%）；桌面 xl 維持 4 欄 */}
                                        <div className="grid grid-cols-6 xl:grid-cols-4 gap-x-px gap-y-px bg-slate-100 p-px rounded-xl overflow-hidden border border-slate-200">
                                            <div className="bg-white p-2.5 focus-within:bg-blue-50/20 col-span-3 xl:col-span-2">
                                                <label className={COMPACT_LABEL}>車價總額 (Price)</label>
                                                <div className="flex items-center gap-1 border-b border-transparent focus-within:border-blue-300 transition-colors px-1">
                                                    <span className="text-slate-400 font-bold">$</span>
                                                    <input
                                                        type="text"
                                                        inputMode="decimal"
                                                        value={financePriceInput !== '' ? financePriceInput : formatNumberInput(String(currentPrice))}
                                                        onChange={e => setFinancePriceInput(formatNumberInput(e.target.value))}
                                                        className="w-full bg-transparent font-mono font-black text-base sm:text-lg text-slate-800 outline-none"
                                                    />
                                                </div>
                                            </div>
                                            <div className="bg-emerald-50/30 p-2.5 focus-within:bg-emerald-50/50 col-span-3 xl:col-span-2">
                                                <div className="flex justify-between items-center mb-0.5 gap-1">
                                                    <label className={COMPACT_LABEL + " !mb-0 text-emerald-600"}>{financeType === 'Lease' ? '首期預繳' : '已付首期/訂金'}</label>
                                                    {financeType === 'Lease' && <span className="text-[8px] text-emerald-600 font-bold whitespace-nowrap">(預繳{financeAdvanceMonths}期)</span>}
                                                </div>
                                                <div className="flex items-center gap-1 border-b border-transparent focus-within:border-emerald-400 transition-colors px-1">
                                                    <span className="text-emerald-400 font-bold">$</span>
                                                    <input
                                                        type="text"
                                                        inputMode="decimal"
                                                        value={financeType === 'Lease' ? formatNumberInput(String(calcResult.requiredAdvancePayment || 0)) : (financeDepositInput !== '' ? financeDepositInput : formatNumberInput(String(roundMoney(currentPaid))))}
                                                        onChange={e => setFinanceDepositInput(formatNumberInput(e.target.value))}
                                                        disabled={financeType === 'Lease'}
                                                        className="w-full bg-transparent font-mono font-black text-base sm:text-lg text-emerald-700 outline-none disabled:opacity-70"
                                                    />
                                                </div>
                                            </div>
                                            
                                            <div className="bg-white p-2 col-span-2 xl:col-span-1 flex flex-col xl:flex-row xl:items-center gap-1 xl:gap-2">
                                                <label className={COMPACT_LABEL + " !mb-0 xl:w-10 shrink-0"}>模式</label>
                                                <select value={financeType} disabled={financeIsRefinance} onChange={e => setFinanceType(e.target.value as any)} className={COMPACT_INPUT + " disabled:opacity-50 !px-2"}>
                                                    <option value="HP">HP (租購)</option>
                                                    <option value="Lease">Lease (租賃)</option>
                                                </select>
                                            </div>

                                            <div className="bg-white p-2 col-span-2 xl:col-span-2 flex flex-col xl:flex-row xl:items-center gap-1 xl:gap-2">
                                                <label className={COMPACT_LABEL + " !mb-0 xl:w-10 shrink-0"}>期數</label>
                                                <select value={financeMonths} onChange={e => setFinanceMonths(Number(e.target.value))} className={COMPACT_INPUT + " font-mono !px-2"}>
                                                    {allowedFinanceMonths.map(m => (
                                                        <option key={m} value={m}>
                                                            {m}月{financeType === 'Lease' ? ` (預${getLeaseAdvanceMonths(m)}期)` : ''}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div className="bg-white p-2 col-span-2 xl:col-span-1 flex flex-col xl:flex-row xl:items-center gap-1 xl:gap-2">
                                                <label className={COMPACT_LABEL + " !mb-0 xl:w-12 shrink-0"}>平息%</label>
                                                <select value={financeRate.toFixed(2)} onChange={e => setFinanceRate(Number(e.target.value))} className={COMPACT_INPUT + " font-mono text-center text-blue-700 !px-1.5"}>
                                                    {availableFinanceRates.map(r => (
                                                        <option key={r} value={r.toFixed(2)}>{r.toFixed(2)}%</option>
                                                    ))}
                                                </select>
                                            </div>
                                        </div>

                                        {calcResult.error ? (
                                            <div className="bg-red-50 border border-red-200 p-3 rounded-lg text-red-600 text-[11px] text-center font-bold flex items-center justify-center"><AlertTriangle size={14} className="mr-1.5"/> {calcResult.error}</div>
                                        ) : (
                                            <>
                                                {/* 📌 結果展示區 (緊湊化) */}
                                                <div className="bg-blue-50/50 rounded-xl p-4 border border-blue-100 shadow-sm flex flex-col md:flex-row justify-between md:items-center gap-4">
                                                    <div className="flex-1">
                                                        <span className="font-black text-blue-900 text-sm">每月輕鬆供款</span>
                                                        <span className="text-2xl md:text-3xl font-black text-red-600 font-mono tracking-tighter block mt-1">${calcResult.monthlyInstallment?.toLocaleString()}</span>
                                                        {financeType === 'Lease' && <div className="text-[9px] text-slate-500 font-bold mt-1">扣除預繳，剩餘需供期數: <span className="text-red-500 font-black">{financeMonths - financeAdvanceMonths}</span> 期</div>}
                                                    </div>
                                                    <div className="flex md:flex-col gap-2 shrink-0 w-full md:w-auto">
                                                        <span className="bg-white px-3 py-1.5 rounded text-xs font-mono font-bold text-slate-600 border shadow-sm flex-1 md:flex-none text-center">放款額: ${calcResult.loanAmount?.toLocaleString()}</span>
                                                        <span className="bg-white px-3 py-1.5 rounded text-xs font-mono font-bold text-slate-600 border shadow-sm flex-1 md:flex-none text-center">總利息: ${calcResult.totalInterest?.toLocaleString()}</span>
                                                    </div>
                                                </div>

                                                {/* 📌 上會執行與入帳 (高度縮減) */}
                                                <div className="flex flex-wrap items-center gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200 shadow-sm mt-4">
                                                    <span className="text-[10px] font-bold text-slate-500 flex items-center shrink-0 w-full md:w-auto mb-1 md:mb-0"><CheckCircle size={14} className="mr-1"/> 狀態:</span>
                                                    <select value={financeStatus} onChange={e => setFinanceStatus(e.target.value as any)} className={COMPACT_INPUT + ` md:w-32 ${financeStatus === 'Confirmed' ? 'bg-green-50 text-green-700 border-green-300' : ''}`}>
                                                        <option value="Pending">📝 試算中</option><option value="Confirmed">✅ 已確定上會</option>
                                                    </select>
                                                    {financeStatus === 'Confirmed' && (
                                                        <>
                                                            <input type="date" value={financeStartDate} onChange={e => setFinanceStartDate(e.target.value)} className={COMPACT_INPUT + " md:w-32 font-mono shrink-0"} title="起供日/放款日" />
                                                            <button 
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.preventDefault();
                                                                    const isAlreadyAdded = (v.payments || []).some((p:any) => p.note === '銀行貸款放款');
                                                                    if (isAlreadyAdded) return alert('⚠️ 此車輛已存在「銀行貸款放款」紀錄。');
                                                                    const obj = { id: `loan_${Date.now()}`, date: financeStartDate, type: 'Bank Loan (銀行放款)', method: 'Transfer', amount: calcResult.loanAmount || 0, note: `銀行貸款放款` };
                                                                    if (v.id) addPayment(v.id, obj as any); else setEditingVehicle((prev: any) => ({ ...prev, payments: [...(prev.payments || []), obj] }));
                                                                    alert(`✅ 銀行放款金額 ($${(calcResult.loanAmount || 0).toLocaleString()}) 已轉入「銷售與收款」分頁中！`);
                                                                }}
                                                                className="h-8 px-3 bg-slate-800 text-white rounded-lg text-[10px] font-bold hover:bg-slate-700 shadow-sm active:scale-95 flex items-center flex-1 md:flex-none justify-center whitespace-nowrap"
                                                            ><DollarSign size={12} className="mr-0.5"/> 轉入收款抵尾數</button>
                                                        </>
                                                    )}
                                                </div>

                                                {/* 📌 七十八法則 (緊湊版) */}
                                                <div className="bg-orange-50/50 p-3 rounded-xl border border-orange-200 shadow-sm flex flex-col md:flex-row items-center gap-3 mt-4">
                                                    <div className="w-full md:w-1/3 flex flex-col justify-center">
                                                        <div className="flex justify-between items-center mb-1">
                                                            <span className="text-[9px] text-orange-600 font-bold flex items-center"><History size={10} className="mr-1"/> 已供期數</span>
                                                            <span className="font-mono font-black text-orange-700 text-xs">{settleMonthsPaid} 個月</span>
                                                        </div>
                                                        <input type="range" min="1" max={financeMonths - 1} value={settleMonthsPaid} onChange={e => setSettledMonthsPaid(Number(e.target.value))} className="w-full h-1.5 bg-orange-200 rounded-lg appearance-none cursor-pointer accent-orange-600"/>
                                                    </div>
                                                    <div className="flex flex-1 gap-2 w-full">
                                                        <div className="bg-white p-2 rounded border border-orange-200 text-center flex-1">
                                                            <div className="text-[9px] text-slate-500 font-bold">未到期利息回贈</div>
                                                            <div className="text-sm font-mono font-bold text-green-600">-${(settleResult?.interestRebate || 0).toLocaleString()}</div>
                                                        </div>
                                                        <div className="bg-orange-600 p-2 rounded shadow-sm text-center text-white flex-1">
                                                            <div className="text-[9px] font-bold opacity-90">預估結清(未計手續)</div>
                                                            <div className="text-sm font-mono font-black">${(settleResult?.settlementAmount || 0).toLocaleString()}</div>
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* 📌 內部佣金區塊 (緊湊化) */}
                                                {(staffId === 'BOSS' || currentUser?.modules?.includes('all') || currentUser?.dataAccess === 'all') && (
                                                    <div className="bg-slate-800 p-3 rounded-xl mt-4 shadow-sm flex justify-between items-center relative overflow-hidden">
                                                        <Building2 size={60} className="absolute right-0 opacity-[0.03] translate-x-2 -translate-y-2"/>
                                                        <div className="relative z-10 flex flex-col">
                                                            <span className="text-[10px] font-black text-yellow-500 uppercase flex items-center"><Building2 size={12} className="mr-1"/> 內部佣金預估</span>
                                                            <span className="text-[9px] text-slate-400 font-mono mt-0.5">
                                                                {financeIsRefinance ? '翻按表' : (financeIsThirdParty ? '三保表' : (isUsedCar ? '二手表' : '新車表'))}
                                                                {financeHasGuarantor ? ' (加擔保人)' : ''} · {financeType} | 回佣: {calcResult.commissionRate}%
                                                            </span>
                                                        </div>
                                                        <div className="text-xl font-black text-green-400 font-mono relative z-10">${calcResult.dealerCommission?.toLocaleString()}</div>
                                                    </div>
                                                )}
                                            </>
                                        )}
                                    </div>
                                );
                            })()}
                        </div>
                    </div>
                </div> {/* ⬅️ ✅ 核心修復：精確關閉「分頁內容滾動區」，釋放底部空間！ */}

                {/* ★ 底部儲存列：手機與 iPhone Duo 緊貼物理螢幕底端盡頭，桌面 xl 維持原高 */}
                <div className="px-3.5 pt-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] xl:p-4 border-t border-slate-200/90 bg-white/98 backdrop-blur-xl shadow-[0_-6px_20px_rgba(15,23,42,0.06)] flex flex-col md:flex-row justify-between gap-2.5 xl:gap-4 items-stretch md:items-center flex-none w-full z-[60] relative overflow-x-hidden">
                    <div className="flex items-center gap-2 w-full md:flex-1 max-w-2xl min-w-0">
                        <input
                            name="remarks"
                            defaultValue={v.remarks}
                            placeholder="內部營運備註 (Internal Remarks)..."
                            className="flex-1 h-10 xl:h-auto text-xs xl:p-2.5 px-3 border border-slate-200 rounded-xl outline-none focus:border-blue-400 bg-slate-50 font-mono font-bold text-slate-700 min-w-0"
                        />
                        {v.id && (() => {
                            const relatedDocs = allSalesDocs?.filter((d: any) => d.formData?.regMark === v.regMark) || [];
                            if (relatedDocs.length === 0) return null;
                            const typeMap: Record<string, string> = { sales_contract: '合約', purchase_contract: '收車', consignment_contract: '寄賣', invoice: '發票', receipt: '收據', service_invoice: '服務發票' };
                            return (
                                <div className="flex overflow-x-auto gap-1.5 scrollbar-hide max-w-[45%] md:max-w-[300px] shrink-0">
                                    {relatedDocs.map((docItem: any) => {
                                        const typeLabel = typeMap[docItem.type] || '單據';
                                        const dateStr = docItem.formData?.docDate
                                            ? docItem.formData.docDate.replace(/-/g, '/')
                                            : (docItem.updatedAt?.seconds ? new Date(docItem.updatedAt.seconds * 1000).toLocaleDateString('zh-HK') : '');
                                        return (
                                            <button
                                                key={docItem.id}
                                                type="button"
                                                onClick={() => onJumpToDoc(docItem)}
                                                className="h-10 xl:h-auto px-2.5 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-xl xl:rounded-lg text-[10px] font-bold hover:bg-blue-100 flex items-center shrink-0 whitespace-nowrap shadow-2xs active:scale-95 touch-manipulation"
                                                title={docItem.summary}
                                            >
                                                <FileText size={12} className="mr-1 shrink-0 pointer-events-none"/>
                                                <span className="pointer-events-none">{typeLabel}{dateStr ? ` (${dateStr})` : ''}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            );
                        })()}
                    </div>

                    <div className="grid grid-cols-2 md:flex items-center gap-2.5 xl:gap-3 w-full md:w-auto justify-end flex-none">
                        <button 
                            type="button" 
                            onClick={handleClose} 
                            className="h-11 xl:h-auto px-5 xl:px-6 xl:py-2.5 text-sm font-bold text-slate-600 bg-slate-100 border border-slate-200 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer select-none touch-manipulation"
                        >
                            取消
                        </button>
                        <button 
                            type="submit" 
                            className="h-11 xl:h-auto px-6 xl:px-8 xl:py-2.5 bg-gradient-to-r from-blue-600 to-blue-800 text-white font-black text-sm xl:text-base rounded-xl shadow-md hover:shadow-blue-500/30 transition-all active:scale-95 flex items-center justify-center whitespace-nowrap cursor-pointer select-none touch-manipulation"
                        >
                            <Save size={18} className="mr-1.5 pointer-events-none flex-shrink-0" />
                            <span className="pointer-events-none">儲存變更</span>
                        </button>
                    </div>
                </div>
            </div> {/* ⬅️ ✅ 精確關閉「右側欄 (Tabs System)」的父容器 */}

            {/* ★ 編輯與匯出對數單 Modal (Reconciliation) */}
            {showReconModal && (
                <div className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl flex flex-col max-h-[90vh] overflow-hidden">
                        <div className="p-4 border-b flex justify-between items-center bg-slate-900 text-white">
                            <h3 className="font-bold flex items-center"><FileText size={18} className="mr-2"/> 編輯進貨對數單 (Reconciliation)</h3>
                            <button type="button" onClick={() => setShowReconModal(false)} className="p-1 hover:bg-white/20 rounded-full cursor-pointer select-none"><X size={20}/></button>
                        </div>
                        
                        <div className="flex-1 overflow-y-auto p-5 space-y-5 bg-slate-50">
                            <div>
                                <label className="block text-xs font-bold text-slate-500 mb-1">代訂方 / 行家名稱</label>
                                <input type="text" value={reconVendor} onChange={e => setReconVendor(e.target.value)} className="w-full p-2 border border-slate-300 rounded outline-none font-bold text-slate-800 focus:border-blue-500 shadow-sm" />
                            </div>

                            <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden">
                                <div className="flex justify-between items-center p-3 border-b bg-slate-100">
                                    <span className="font-bold text-sm text-slate-700">對數項目明細 <span className="text-xs font-normal text-slate-500 ml-2">(可自由修改金額與描述)</span></span>
                                    <button type="button" onClick={() => setReconItems([...reconItems, { id: Date.now().toString(), desc: '', amount: 0, type: 'payable' }])} className="text-xs bg-blue-600 text-white px-3 py-1.5 rounded hover:bg-blue-700 font-bold shadow-sm transition-colors cursor-pointer select-none">
                                        + 新增自訂項目
                                    </button>
                                </div>
                                <div className="p-2 space-y-2">
                                    {reconItems.map((item, idx) => (
                                        <div key={item.id} className="flex items-center gap-2 bg-slate-50 p-2 rounded border border-slate-200 focus-within:border-blue-400 transition-colors">
                                            <select 
                                                value={item.type} 
                                                onChange={e => {
                                                    const newItems = [...reconItems];
                                                    newItems[idx].type = e.target.value;
                                                    setReconItems(newItems);
                                                }}
                                                className={`p-1.5 text-xs font-bold rounded border outline-none cursor-pointer shadow-sm ${item.type === 'payable' ? 'bg-red-50 text-red-700 border-red-200' : 'bg-blue-50 text-blue-700 border-blue-200'}`}
                                            >
                                                <option value="payable">應付 (+)</option>
                                                <option value="paid">已付/抵銷 (-)</option>
                                            </select>
                                            <input 
                                                type="text" 
                                                value={item.desc} 
                                                onChange={e => {
                                                    const newItems = [...reconItems];
                                                    newItems[idx].desc = e.target.value;
                                                    setReconItems(newItems);
                                                }}
                                                className="flex-1 p-1.5 text-sm outline-none bg-white font-medium border border-slate-200 rounded focus:border-blue-400 shadow-sm"
                                                placeholder="項目描述..."
                                            />
                                            <div className="flex items-center gap-1 bg-white border border-slate-200 rounded px-2 shadow-sm focus-within:border-blue-400">
                                                <span className="text-slate-400 font-bold">$</span>
                                                <input 
                                                    type="text" 
                                                    value={formatNumberInput(String(item.amount))}
                                                    onChange={e => {
                                                        const newItems = [...reconItems];
                                                        newItems[idx].amount = Number(e.target.value.replace(/,/g, '')) || 0;
                                                        setReconItems(newItems);
                                                    }}
                                                    className="w-24 p-1.5 text-right font-mono font-black outline-none text-slate-800"
                                                    placeholder="0"
                                                />
                                            </div>
                                            <button type="button" onClick={() => setReconItems(reconItems.filter(i => i.id !== item.id))} className="text-slate-400 hover:text-red-500 p-1.5 cursor-pointer select-none"><Trash2 size={16}/></button>
                                        </div>
                                    ))}
                                    {reconItems.length === 0 && <div className="text-center py-6 text-slate-400 text-xs">無對數項目</div>}
                                </div>
                            </div>

                            {/* 即時試算結果 */}
                            <div className="bg-slate-800 text-white p-5 rounded-xl shadow-inner flex flex-col sm:flex-row justify-between items-center gap-4">
                                <div className="flex gap-6 text-xs font-mono font-bold text-slate-300">
                                    <div>應付總額: <span className="text-red-400 text-sm ml-1">${formatCurrency(Math.round(reconItems.filter(i => i.type === 'payable').reduce((sum, i) => sum + i.amount, 0) * 100) / 100)}</span></div>
                                    <div>已付/抵銷: <span className="text-blue-400 text-sm ml-1">${formatCurrency(Math.round(reconItems.filter(i => i.type === 'paid').reduce((sum, i) => sum + i.amount, 0) * 100) / 100)}</span></div>
                                </div>
                                <div className="text-right">
                                    <span className="text-[10px] text-slate-400 uppercase tracking-widest block mb-1">
                                        {(() => {
                                            const bal = reconItems.filter(i => i.type === 'payable').reduce((sum, i) => sum + i.amount, 0) - reconItems.filter(i => i.type === 'paid').reduce((sum, i) => sum + i.amount, 0);
                                            if (bal > 0) return '最終應付尾數 (Net Payable)';
                                            if (bal < 0) return '最終應收帳款 (Net Receivable)';
                                            return '已結清 (Settled)';
                                        })()}
                                    </span>
                                    <span className={`text-2xl font-black font-mono tracking-tighter ${(() => {
                                        const bal = reconItems.filter(i => i.type === 'payable').reduce((sum, i) => sum + i.amount, 0) - reconItems.filter(i => i.type === 'paid').reduce((sum, i) => sum + i.amount, 0);
                                        if (bal > 0) return 'text-red-500 drop-shadow-md';
                                        if (bal < 0) return 'text-green-400 drop-shadow-md';
                                        return 'text-slate-300';
                                    })()}`}>
                                        ${formatCurrency(Math.abs(Math.round((reconItems.filter(i => i.type === 'payable').reduce((sum, i) => sum + i.amount, 0) - reconItems.filter(i => i.type === 'paid').reduce((sum, i) => sum + i.amount, 0)) * 100) / 100))}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="p-4 border-t border-slate-200 bg-white flex justify-end gap-3 flex-none">
                            <button type="button" onClick={() => setShowReconModal(false)} className="px-6 py-2.5 rounded-lg text-sm font-bold text-slate-600 border hover:bg-slate-50 transition-colors cursor-pointer select-none">取消</button>
                            <button type="button" onClick={executeReconPrint} className="px-8 py-2.5 rounded-lg text-sm font-black text-white bg-blue-600 hover:bg-blue-700 shadow-md transition-all active:scale-95 flex items-center cursor-pointer select-none">
                                <Printer size={16} className="mr-2 pointer-events-none"/> <span className="pointer-events-none">確認無誤並匯出 PDF</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
            
            {/* ★ 中港指標轉移彈出視窗 */}
            {showTransferModal && (
                <div className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg flex flex-col max-h-[80vh] overflow-hidden">
                        <div className="p-4 border-b flex justify-between items-center bg-purple-50">
                            <h3 className="font-bold text-purple-800 flex items-center"><ArrowRightLeft size={18} className="mr-2"/> 轉移中港指標至新車</h3>
                            <button type="button" onClick={() => setShowTransferModal(false)} className="p-1 hover:bg-purple-100 rounded-full text-purple-600"><X size={20}/></button>
                        </div>
                        
                        <div className="p-4 border-b bg-white">
                            <p className="text-xs text-slate-500 mb-3 font-bold">請搜尋並選擇要繼承此指標的【新車】：</p>
                            <div className="flex gap-2">
                                <input 
                                    type="text" 
                                    value={transferSearch}
                                    onChange={e => setTransferSearch(e.target.value)}
                                    placeholder="搜尋新車的車牌或底盤號..."
                                    className="flex-1 p-2 border rounded-lg text-sm bg-slate-50 outline-none focus:ring-2 focus:ring-purple-400 font-bold"
                                    onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), handleSearchTransfer())}
                                />
                                <button type="button" onClick={handleSearchTransfer} disabled={searchingTransfer} className="bg-purple-600 text-white px-4 rounded-lg font-bold hover:bg-purple-700 text-sm shadow-sm flex items-center">
                                    {searchingTransfer ? <Loader2 size={16} className="animate-spin"/> : '搜尋'}
                                </button>
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto p-2 bg-slate-50">
                            {transferResults.map(res => (
                                <div key={res.id} className="bg-white p-3 rounded-lg border border-slate-200 mb-2 hover:border-purple-400 hover:shadow-md transition-all">
                                    <div className="flex justify-between items-center">
                                        <div>
                                            <div className="font-black text-slate-800 text-lg mb-0.5">{res.regMark || '未出牌'}</div>
                                            <div className="text-xs text-slate-500 font-bold">{res.year} {res.make} {res.model}</div>
                                            <div className="text-[10px] text-slate-400 font-mono mt-1">底盤: {res.chassisNo || '-'}</div>
                                        </div>
                                        <button type="button" onClick={() => executeTransfer(res)} className="bg-purple-100 text-purple-700 border border-purple-200 px-3 py-2 rounded-lg font-black text-xs hover:bg-purple-600 hover:text-white transition-colors shadow-sm">
                                            套入此車
                                        </button>
                                    </div>
                                </div>
                            ))}
                            {transferResults.length === 0 && !searchingTransfer && (
                                <div className="text-center text-slate-400 py-8 text-xs font-bold">請輸入關鍵字搜尋庫存中 (在庫/已訂) 的車輛</div>
                            )}
                        </div>
                    </div>
                </div>
            )}
           
</form>
        </div>

        {/* ★ 圖片放大預覽 Modal (畫廊模式：上大圖，下縮圖，完美適配 iPhone 與防穿透) */}
        {previewImage && (
            <div 
                // ★ 1. 提升 z-index 到極限 999999，並使用純黑 bg-black 徹底遮蔽底層小鈴鐺
                className="fixed inset-0 z-[999999] bg-black flex flex-col items-center p-0 md:p-6 animate-in fade-in" 
                onClick={() => setPreviewImage(null)}
            >
                {/* ★ 2. 頂部按鈕區：加入 env(safe-area-inset-top) 自動避開 iPhone 動態島 */}
                <div className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 md:right-6 flex items-center gap-3 z-[1000000]">
                    <button 
                        type="button" 
                        onClick={(e) => {
                            e.stopPropagation();
                            fetch(previewImage)
                                .then(res => res.blob())
                                .then(blob => {
                                    const url = window.URL.createObjectURL(blob);
                                    const a = document.createElement('a');
                                    a.href = url;
                                    a.download = `Vehicle_Photo_${Date.now()}.jpg`;
                                    document.body.appendChild(a);
                                    a.click();
                                    document.body.removeChild(a);
                                    window.URL.revokeObjectURL(url);
                                })
                                .catch(() => window.open(previewImage, '_blank'));
                        }} 
                        className="text-white p-2.5 md:p-3 bg-white/20 hover:bg-blue-600 rounded-full transition-colors flex items-center justify-center backdrop-blur-md shadow-lg"
                        title="下載圖片"
                    >
                        <DownloadCloud size={20} className="md:w-6 md:h-6"/>
                    </button>
                    
                    <button 
                        type="button" 
                        onClick={() => setPreviewImage(null)} 
                        className="text-white p-2.5 md:p-3 bg-white/20 hover:bg-red-600 rounded-full transition-colors flex items-center justify-center backdrop-blur-md shadow-lg"
                        title="關閉預覽"
                    >
                        <X size={20} className="md:w-6 md:h-6"/>
                    </button>
                </div>

                {/* ★ 3. 上半部大圖：加入 mt 自動下推，防止在手機上被頂部按鈕遮擋 */}
                <div 
                    className="flex-1 w-full min-h-0 flex items-center justify-center mt-[max(4.5rem,calc(env(safe-area-inset-top)+3.5rem))] md:mt-0 mb-4 md:mb-6 px-2 md:px-0" 
                    onClick={(e) => e.stopPropagation()}
                >
                    <img 
                        src={previewImage} 
                        className="max-w-full max-h-full object-contain drop-shadow-2xl transition-all duration-300" 
                        alt="預覽大圖"
                    />
                </div>

               {/* ★ 4. 下半部縮圖：相容字串與圖庫物件 { url, mediaType }，並避開 iPhone 底部安全區 */}
                <div 
                    className="w-full max-w-5xl h-28 md:h-32 shrink-0 bg-white/10 backdrop-blur-xl rounded-t-2xl md:rounded-xl p-3 overflow-x-auto flex gap-3 items-center scrollbar-thin scrollbar-thumb-white/20 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-3"
                    onClick={(e) => e.stopPropagation()}
                >
                    {displayPhotos.map((item: any, idx: number) => {
                        const thumbSrc = typeof item === 'object' && item !== null ? item.url : item;
                        if (!thumbSrc) return null;
                        return (
                            <button
                                key={idx}
                                type="button"
                                onClick={() => setPreviewImage(thumbSrc)}
                                className={`relative h-full aspect-[4/3] shrink-0 rounded-lg overflow-hidden transition-all duration-200 border-2 touch-manipulation ${
                                    previewImage === thumbSrc 
                                        ? 'border-yellow-400 scale-100 shadow-[0_0_15px_rgba(250,204,21,0.6)] opacity-100' 
                                        : 'border-transparent opacity-50 hover:opacity-100 hover:scale-95'
                                }`}
                            >
                                <img src={thumbSrc} className="w-full h-full object-cover" alt={`thumbnail ${idx}`} loading="lazy" />
                            </button>
                        );
                    })}
                </div>
            </div>
        )}

      </div>
    );
};

export default VehicleFormModal;
