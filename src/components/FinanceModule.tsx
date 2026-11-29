// src/components/FinanceModule.tsx
'use client';

import React, { useState, useEffect } from 'react';
import { 
    LayoutDashboard, FileBarChart, Users, Receipt, BarChart3, 
    CalendarDays, DollarSign, Search, CheckSquare, Briefcase, 
    DownloadCloud, Trash2, X, Check, Printer, Lock, RefreshCw, Edit,
    CreditCard, User, Building2, Car, Save, Loader2 
} from 'lucide-react';
import { collection, query, orderBy, onSnapshot, addDoc, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';

// --- 輔助工具函數 ---
// ★ 財務精度保護：消除 JavaScript IEEE-754 浮點數加減誤差
const roundMoney = (val: number) => Math.round(((val || 0) + Number.EPSILON) * 100) / 100;

const formatCurrency = (amount: number) => new Intl.NumberFormat('zh-HK', { style: 'currency', currency: 'HKD', maximumFractionDigits: 0 }).format(roundMoney(amount || 0));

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

// ★ 核心修復：移至全域範圍，保證所有內部邏輯呼叫時都已初始化完成
const getCleanShareholderName = (title: string) => {
    if (!title) return '未命名股東';
    return title.split(/[-()]/)[0].trim();
};

export default function FinanceModule({ inventory, settings, setEditingVehicle, setActiveTab, db, staffId, appId, currentUser }: any) {
    
    const isFullAccess = staffId === 'BOSS' || currentUser?.modules?.includes('all') || currentUser?.dataAccess === 'all';
    
    const [financeTab, setFinanceTab] = useState<'dashboard' | 'reports' | 'partner' | 'lender' | 'accounting' | 'capital' | 'staff' | 'shareholder'>(() => {
        if (typeof window !== 'undefined') {
            const saved = sessionStorage.getItem('gla_fin_tab') as any;
            if (saved && (isFullAccess || saved === 'staff')) return saved;
        }
        return isFullAccess ? 'dashboard' : 'staff';
    });
    
    const [selectedLender, setSelectedLender] = useState<string>(''); 
    
    useEffect(() => {
        if (!isFullAccess && financeTab !== 'staff') {
            setFinanceTab('staff');
        }
    }, [financeTab, isFullAccess]);

    const [capPrincipal, setCapPrincipal] = useState<string>('10000000');
    const [capInterest, setCapInterest] = useState<number>(8);
    const [capFee, setCapFee] = useState<number>(6);
    const [capYears, setCapYears] = useState<number>(5);
    const [allocUsedCar, setAllocUsedCar] = useState<number>(60);
    const [allocLimited, setAllocLimited] = useState<number>(20);
    const [allocRental, setAllocRental] = useState<number>(20);
    const [yieldUsedCar, setYieldUsedCar] = useState<number>(15);
    const [yieldLimited, setYieldLimited] = useState<number>(25);
    const [yieldRental, setYieldRental] = useState<number>(10);

    const [reportType, setReportType] = useState<'receivable' | 'payable' | 'paid_expenses' | 'sales'>(() => (typeof window !== 'undefined' ? sessionStorage.getItem('gla_rep_type') as any : null) || 'receivable');
    const [reportCategory, setReportCategory] = useState<'All' | 'Vehicle' | 'Service'>(() => (typeof window !== 'undefined' ? sessionStorage.getItem('gla_rep_cat') as any : null) || 'All');
    const [reportSearchTerm, setReportSearchTerm] = useState(() => typeof window !== 'undefined' ? sessionStorage.getItem('gla_rep_search') || '' : '');
    const [reportCompany, setReportCompany] = useState(() => typeof window !== 'undefined' ? sessionStorage.getItem('gla_rep_comp') || '' : '');
    const [isDateFilterEnabled, setIsDateFilterEnabled] = useState(() => typeof window !== 'undefined' ? sessionStorage.getItem('gla_rep_date_en') !== 'false' : true);
    const [reportStartDate, setReportStartDate] = useState(() => { 
        const saved = typeof window !== 'undefined' ? sessionStorage.getItem('gla_rep_start') : null; 
        if (saved) return saved; 
        const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().split('T')[0]; 
    });
    const [reportEndDate, setReportEndDate] = useState(() => { 
        const saved = typeof window !== 'undefined' ? sessionStorage.getItem('gla_rep_end') : null; 
        if (saved) return saved; 
        const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().split('T')[0]; 
    });

    const [accSearchTerm, setAccSearchTerm] = useState(() => typeof window !== 'undefined' ? sessionStorage.getItem('gla_acc_search') || '' : '');
    const [accFilterType, setAccFilterType] = useState<'All' | 'IN' | 'OUT'>(() => (typeof window !== 'undefined' ? sessionStorage.getItem('gla_acc_filter') as any : null) || 'All');

    const [ledgers, setLedgers] = useState<any[]>([]);
    const [selectedPartner, setSelectedPartner] = useState<string>('');
    const [partnerSearch, setPartnerSearch] = useState('');
    const [newLedger, setNewLedger] = useState({ date: new Date().toISOString().split('T')[0], type: 'receivable', amount: '', note: '', method: 'Transfer', refNo: '' });
    const [isPartnerDateFilter, setIsPartnerDateFilter] = useState(() => typeof window !== 'undefined' ? sessionStorage.getItem('gla_ptn_date_en') === 'true' : false);
    const [partnerStart, setPartnerStart] = useState(() => {
        const saved = typeof window !== 'undefined' ? sessionStorage.getItem('gla_ptn_start') : null;
        if (saved) return saved;
        const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().split('T')[0];
    });
    const [partnerEnd, setPartnerEnd] = useState(() => {
        const saved = typeof window !== 'undefined' ? sessionStorage.getItem('gla_ptn_end') : null;
        if (saved) return saved;
        const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().split('T')[0];
    });
    const [recentPartners, setRecentPartners] = useState<string[]>(() => {
        if (typeof window !== 'undefined') { try { return JSON.parse(sessionStorage.getItem('gla_recent_partners') || '[]'); } catch { return []; } }
        return [];
    });

    const [staffLedgers, setStaffLedgers] = useState<any[]>([]);
    const [companyExpenses, setCompanyExpenses] = useState<any[]>([]);
    const [selectedStaff, setSelectedStaff] = useState<string>(staffId); 
    
    // ★ 股東帳目 State (現在純粹用來搜尋與選擇)
    const [selectedShareholder, setSelectedShareholder] = useState<string>('');
    const [shareholderSearch, setShareholderSearch] = useState('');

    const [staffExpForm, setStaffExpForm] = useState({
        date: new Date().toISOString().split('T')[0],
        fundSource: 'personal', 
        paymentMethod: 'Transfer', 
        targetType: 'company_general', 
        amount: '',
        description: '',
        targetVehicleId: '',
        targetPartnerId: '',
        generalCategory: '其他雜支'
    });
    const [isSubmittingStaffExp, setIsSubmittingStaffExp] = useState(false);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            sessionStorage.setItem('gla_fin_tab', financeTab);
            sessionStorage.setItem('gla_rep_type', reportType);
            sessionStorage.setItem('gla_rep_cat', reportCategory);
            sessionStorage.setItem('gla_rep_search', reportSearchTerm);
            sessionStorage.setItem('gla_rep_comp', reportCompany);
            sessionStorage.setItem('gla_rep_date_en', isDateFilterEnabled.toString());
            sessionStorage.setItem('gla_rep_start', reportStartDate);
            sessionStorage.setItem('gla_rep_end', reportEndDate);
            sessionStorage.setItem('gla_acc_search', accSearchTerm);
            sessionStorage.setItem('gla_acc_filter', accFilterType);
            sessionStorage.setItem('gla_ptn_date_en', isPartnerDateFilter.toString());
            sessionStorage.setItem('gla_ptn_start', partnerStart);
            sessionStorage.setItem('gla_ptn_end', partnerEnd);
            sessionStorage.setItem('gla_recent_partners', JSON.stringify(recentPartners));
        }
    }, [financeTab, reportType, reportCategory, reportSearchTerm, reportCompany, isDateFilterEnabled, reportStartDate, reportEndDate, accSearchTerm, accFilterType, isPartnerDateFilter, partnerStart, partnerEnd, recentPartners]);

    // ★ 同時載入 3 個關聯數據庫 (已移除 shareholder_ledgers 的獨立載入)
    useEffect(() => {
        if (!db || !appId) return;
        const qPartner = query(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'partner_ledgers'), orderBy('createdAt', 'desc'));
        const unsubP = onSnapshot(qPartner, (snap: any) => { setLedgers(snap.docs.map((d:any) => ({ id: d.id, ...d.data() }))); });

        const qStaff = query(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'staff_ledgers'), orderBy('createdAt', 'desc'));
        const unsubS = onSnapshot(qStaff, (snap: any) => { setStaffLedgers(snap.docs.map((d:any) => ({ id: d.id, ...d.data() }))); });

        const qCompExp = query(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'company_expenses'), orderBy('createdAt', 'desc'));
        const unsubC = onSnapshot(qCompExp, (snap: any) => { setCompanyExpenses(snap.docs.map((d:any) => ({ id: d.id, ...d.data() }))); });

        return () => { unsubP(); unsubS(); unsubC(); };
    }, [db, appId]);

    const handleReportItemClick = (vehicleId: string) => {
        const vehicle = inventory.find((v: any) => v.id === vehicleId);
        if (vehicle && setEditingVehicle) setEditingVehicle(vehicle);
    };

    const setThisMonth = () => {
        const date = new Date();
        setReportStartDate(new Date(date.getFullYear(), date.getMonth(), 1).toISOString().split('T')[0]);
        setReportEndDate(new Date(date.getFullYear(), date.getMonth() + 1, 0).toISOString().split('T')[0]);
        setIsDateFilterEnabled(true); 
    };

    const handlePrint = () => { window.print(); };

    // ============================================================================
    // ★ 統計報表生成 (Report Data)
    // ============================================================================
    const generateReportData = () => {
        let data: any[] = [];
        if (reportType === 'receivable') {
            const targetInventory = inventory.filter((v:any) => v.status === 'Sold' || v.status === 'Reserved');
            targetInventory.forEach((v:any) => {
                const salesAddonsTotal = roundMoney(((v as any).salesAddons || []).reduce((sum: number, a: any) => sum + (a.isFree ? 0 : (Number(a.amount) || 0)), 0));
                const totalCarReceivable = roundMoney((Number(v.price) || 0) + salesAddonsTotal);
                const generalPayments = roundMoney((v.payments || []).filter((p:any) => !p.relatedTaskId).reduce((s:number, p:any) => s + (Number(p.amount) || 0), 0));
                const carBalance = roundMoney(totalCarReceivable - generalPayments);
                if (totalCarReceivable > 0 && carBalance > 0) {
                    const date = v.stockOutDate || (v as any).reservedDate || v.stockInDate || new Date().toISOString().split('T')[0];
                    data.push({ vehicleId: v.id, date: date, title: `${v.year} ${v.make} ${v.model}`, regMark: v.regMark, amount: carBalance, type: 'Vehicle', status: v.status, rawTitle: `${v.year} ${v.make} ${v.model} ${v.regMark} 車價` });
                }
                
                (v.maintenanceRecords || []).forEach((m: any) => {
                    if (m.charge > 0 && m.chargeStatus !== 'Paid') data.push({ vehicleId: v.id, date: m.date, title: `[售後收費] ${m.item}`, regMark: v.regMark, amount: roundMoney(Number(m.charge)), type: 'Service', status: 'Pending', rawTitle: `${v.year} ${v.make} ${v.model} ${v.regMark} ${m.item}` });
                });

                (v.crossBorder?.tasks || []).forEach((task:any) => {
                    const fee = roundMoney(Number(task.fee) || 0); if (fee <= 0) return;
                    const taskPaid = roundMoney((v.payments || []).filter((p:any) => p.relatedTaskId === task.id).reduce((s:number, p:any) => s + (Number(p.amount) || 0), 0));
                    const taskBalance = roundMoney(fee - taskPaid);
                    if (taskBalance > 0) {
                        let safeDate = task.date || v.stockOutDate || (v as any).reservedDate || v.stockInDate || new Date().toISOString().split('T')[0];
                        data.push({ vehicleId: v.id, date: safeDate, title: `[中港] ${task.item}`, regMark: v.regMark, amount: taskBalance, type: 'Service', status: 'Pending', rawTitle: `${v.year} ${v.make} ${v.model} ${v.regMark} ${task.item}` });
                    }
                });
            });
        } else if (reportType === 'payable' || reportType === 'paid_expenses') {
            const isTargetPaid = reportType === 'paid_expenses';
            const targetStatus = isTargetPaid ? 'Paid' : 'Unpaid';
            inventory.forEach((v:any) => {
                if (v.status === 'Withdrawn' && !isTargetPaid) return;

                (v.expenses || []).forEach((exp:any) => {
                    const isTransferred = !isTargetPaid && (exp.status === 'Transferred' || exp.status === 'Transferred_To_Ledger');
                    if (exp.status === targetStatus || isTransferred) {
                        const titlePrefix = isTransferred ? '[已轉總帳]' : '[維修/雜費]';
                        data.push({ vehicleId: v.id, id: exp.id, date: exp.date, title: `${titlePrefix} ${exp.type}`, company: exp.company, invoiceNo: exp.invoiceNo, amount: roundMoney(Number(exp.amount)), status: isTransferred ? '已轉總帳' : targetStatus, regMark: v.regMark, rawTitle: `${v.regMark} ${exp.type} ${exp.company} ${exp.invoiceNo}` });
                    }
                });
                (v.maintenanceRecords || []).forEach((m: any) => {
                    const isTransferredMaint = !isTargetPaid && (m.costStatus === 'Transferred' || m.costStatus === 'Transferred_To_Ledger');
                    if (m.cost > 0 && (m.costStatus === targetStatus || isTransferredMaint)) {
                        const titlePrefix = isTransferredMaint ? '[已轉總帳]' : '[售後成本]';
                        data.push({ vehicleId: v.id, id: m.id, date: m.date, title: `${titlePrefix} ${m.item}`, company: m.vendor || '未指定車房', invoiceNo: '-', amount: roundMoney(Number(m.cost)), status: isTransferredMaint ? '已轉總帳' : targetStatus, regMark: v.regMark, rawTitle: `${v.regMark} ${m.item} ${m.vendor}` });
                    }
                });
                if (isTargetPaid) {
                    (v.acquisition?.payments || []).forEach((p: any) => {
                        const vendorName = v.acquisition?.vendor || '未填寫供應商';
                        data.push({ vehicleId: v.id, id: p.id, date: p.date, title: `[進貨付款] ${v.make} ${v.model}`, company: vendorName, invoiceNo: p.method, amount: roundMoney(Number(p.amount)), status: 'Paid', regMark: v.regMark, rawTitle: `${v.regMark} 進貨付款 ${vendorName} ${p.method}` });
                    });
                } else {
                    const acqPaid = roundMoney((v.acquisition?.payments || []).reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0));
                    const acqOffset = roundMoney(Number(v.acquisition?.offsetAmount || 0));
                    const acqBalance = roundMoney((Number(v.costPrice) || 0) - acqPaid - acqOffset);
                    if (acqBalance > 0) {
                        const vendorName = v.acquisition?.vendor || '未填寫供應商';
                        const acqTypeLabel = v.acquisition?.type === 'Import' ? '國外訂車' : '本地收車';
                        data.push({ vehicleId: v.id, id: `acq-${v.id}`, date: v.stockInDate || new Date().toISOString().split('T')[0], title: `[車輛進貨] ${v.make} ${v.model}`, company: vendorName, invoiceNo: acqTypeLabel, amount: acqBalance, status: 'Unpaid', regMark: v.regMark, rawTitle: `${v.regMark} 進貨尾數 ${vendorName} ${acqTypeLabel}` });
                    }
                }
            });
        } else if (reportType === 'sales') {
            data = inventory.filter((v:any) => v.status === 'Sold').map((v:any) => {
                const baseExpenses = roundMoney((v.expenses || []).reduce((sum:number, e:any) => sum + (Number(e.amount) || 0), 0));
                const interestExpenses = roundMoney((v.financingRecords || []).reduce((sum:number, f:any) => sum + (f.status === 'Settled' ? (Number(f.actualInterest) || 0) : 0), 0));
                const totalCost = roundMoney((Number(v.costPrice) || 0) + baseExpenses + interestExpenses); 
                const cbFees = roundMoney((v.crossBorder?.tasks || []).reduce((sum:number, t:any) => sum + (Number(t.fee) || 0), 0));
                const totalRevenue = roundMoney((Number(v.price) || 0) + cbFees);
                let safeSaleDate = v.stockOutDate || (v.updatedAt?.seconds ? new Date(v.updatedAt.seconds * 1000).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]);
                return { vehicleId: v.id, date: safeSaleDate, title: `${v.year} ${v.make} ${v.model}`, regMark: v.regMark, amount: totalRevenue, cost: totalCost, profit: roundMoney(totalRevenue - totalCost), rawTitle: `${v.year} ${v.make} ${v.model} ${v.regMark}` };
            });
        }

        if (isDateFilterEnabled) {
            if (reportStartDate) data = data.filter(d => d.date >= reportStartDate);
            if (reportEndDate) data = data.filter(d => d.date <= reportEndDate);
        }
        
        if (reportSearchTerm) data = data.filter(d => (d.rawTitle || '').toLowerCase().includes(reportSearchTerm.toLowerCase()));
        if (reportType === 'receivable' && reportCategory !== 'All') data = data.filter(d => d.type === reportCategory);
        if ((reportType === 'payable' || reportType === 'paid_expenses') && reportCompany) data = data.filter(d => d.company === reportCompany);

        return data.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    };

    const reportData = generateReportData();
    const totalReportAmount = roundMoney(reportData.reduce((sum, item) => sum + (item.amount || 0), 0));
    const totalReportProfit = reportType === 'sales' ? roundMoney(reportData.reduce((sum, item) => sum + (item.profit || 0), 0)) : 0;
  

    // ============================================================================
    // ★ 會計流水帳生成 (Unified Cash Ledger)
    // ============================================================================
    const generateLedger = () => {
        const ledger: any[] = [];
        
        inventory.forEach((v: any) => {
            (v.payments || []).forEach((p: any) => ledger.push({ id: `pay_${p.id}`, date: p.date, type: 'IN', amount: roundMoney(Number(p.amount)), category: '營業收入 (Sales)', desc: `[收款] ${p.type}`, ref: v.regMark || '未出牌', method: p.method || '', remark: p.note || '', rawDate: new Date(p.date).getTime() }));
            (v.acquisition?.payments || []).forEach((p: any) => ledger.push({ id: `acq_${p.id}`, date: p.date, type: 'OUT', amount: roundMoney(Number(p.amount)), category: '進貨成本 (COGS)', desc: `[進貨付款]`, ref: v.regMark || '未出牌', method: p.method || '', remark: p.note || '', rawDate: new Date(p.date).getTime() }));
            
            // ★ 升級排除：員工代墊 (Staff_Advance) 不消耗公司現金，因此不計入 OUT
            (v.expenses || []).filter((e:any) => e.status === 'Paid' && e.paymentMethod !== 'Staff_Advance').forEach((e: any) => ledger.push({ id: `exp_${e.id}`, date: e.date, type: 'OUT', amount: roundMoney(Number(e.amount)), category: '營運開支 (Expenses)', desc: `[雜費支出] ${e.type} - ${e.company}`, ref: v.regMark || '未出牌', method: e.paymentMethod || '', remark: e.invoiceNo || '', rawDate: new Date(e.date).getTime() }));
            (v.maintenanceRecords || []).filter((m:any) => m.chargeStatus === 'Paid' && m.charge > 0).forEach((m: any) => ledger.push({ id: `maint_in_${m.id}`, date: m.chargeDate || m.date, type: 'IN', amount: roundMoney(Number(m.charge)), category: '售後服務 (Service)', desc: `[維修收費] ${m.item}`, ref: v.regMark || '未出牌', method: m.chargeMethod || '', remark: m.chargeRemark || '', rawDate: new Date(m.chargeDate || m.date).getTime() }));
            (v.maintenanceRecords || []).filter((m:any) => m.costStatus === 'Paid' && m.cost > 0 && m.costMethod !== 'Staff_Advance').forEach((m: any) => ledger.push({ id: `maint_out_${m.id}`, date: m.costDate || m.date, type: 'OUT', amount: roundMoney(Number(m.cost)), category: '營運開支 (Expenses)', desc: `[維修成本] ${m.item} - ${m.vendor}`, ref: v.regMark || '未出牌', method: m.costMethod || '', remark: m.costRemark || '', rawDate: new Date(m.costDate || m.date).getTime() }));
        });

        // 公司雜費 (排除員工代墊，且排除由車輛系統自動同步的紀錄，避免與上方 inventory 重複計算)
        companyExpenses.forEach((c: any) => {
            if (c.paymentMethod === 'Staff_Advance' || c.refVehicleId || c.sourceModule) return;
            const safeDate = c.dueDate || c.date || c.paymentDate || new Date().toISOString().split('T')[0];
            const rawTimestamp = new Date(c.dueDate || c.date || c.paymentDate || c.createdAt?.seconds * 1000 || Date.now()).getTime();
            const flowType = c.flow || c.type || 'OUT';
            
            ledger.push({ 
                id: `comp_${c.id}`, date: safeDate, 
                type: flowType, amount: roundMoney(Math.abs(Number(c.amount) || 0)), 
                category: c.category?.includes('股東') ? '資本帳戶' : '營運開支', 
                desc: `[公司雜費] ${c.category} - ${c.title || c.desc || ''}`, 
                ref: c.category?.includes('股東') ? getCleanShareholderName(c.title) : '內部', 
                method: c.paymentMethod || c.method || '', 
                remark: c.remark || '', rawDate: rawTimestamp 
            });
        });

        // 行家往來帳 (排除車輛轉入的應付計提，僅計算實際現金收付與結清)
        ledgers.forEach((l: any) => {
            if (l.sourceModule === 'vehicle_finance' || l.sourceModule === 'vehicle_expense' || l.sourceModule === 'vehicle_maintenance') {
                return;
            }
            const isCashIn = l.type === 'receivable'
                ? (l.note.includes('收') || l.note.includes('還')) && !l.note.includes('結清')
                : (l.note.includes('借入') || l.note.includes('收'));
            ledger.push({ 
                id: `ptn_${l.id}`, date: l.date, 
                type: isCashIn ? 'IN' : 'OUT', 
                amount: roundMoney(Math.abs(Number(l.amount) || 0)), 
                category: '往來帳', 
                desc: `[行家] ${l.note}`, 
                ref: l.partner, method: l.method || '', remark: l.refNo || '', 
                rawDate: new Date(l.date).getTime() 
            });
        });
        // 員工代墊還款
        staffLedgers.forEach((l: any) => {
            if (l.type === 'receivable') { 
                ledger.push({ 
                    id: `staff_${l.id}`, date: l.date, type: 'OUT', amount: roundMoney(Number(l.amount)), 
                    category: '營運開支 (Reimbursement)', desc: `[員工報銷] 還款給 ${l.staffId} - ${l.note}`, 
                    ref: l.staffId, method: l.method || 'Transfer', remark: '', rawDate: new Date(l.date).getTime() 
                });
            }
        });

        return ledger.sort((a, b) => b.rawDate - a.rawDate);
    };

    const rawLedger = generateLedger();

    // ============================================================================
    // ★ 財務 Dashboard 數據計算
    // ============================================================================
    const calculateDashboardStats = () => {
        const now = new Date();
        const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
        
        const thisMonthLedger = rawLedger.filter(l => l.date.startsWith(currentMonthPrefix));
        const monthIn = roundMoney(thisMonthLedger.filter(l => l.type === 'IN').reduce((sum, l) => sum + l.amount, 0));
        const monthOut = roundMoney(thisMonthLedger.filter(l => l.type === 'OUT').reduce((sum, l) => sum + l.amount, 0));
        const monthNet = roundMoney(monthIn - monthOut);

        let totalAR = 0;
        let totalAP = 0;
        
        inventory.forEach((v: any) => {
            if (v.status === 'Sold' || v.status === 'Reserved') {
                const received = roundMoney((v.payments || []).reduce((acc:number, p:any) => acc + (Number(p.amount) || 0), 0));
                const cbFees = roundMoney((v.crossBorder?.tasks || []).reduce((sum:number, t:any) => sum + (Number(t.fee) || 0), 0));
                const salesAddonsTotal = roundMoney(((v as any).salesAddons || []).reduce((sum: number, addon: any) => sum + (Number(addon.amount) || 0), 0));
                const balance = roundMoney(((Number(v.price) || 0) + cbFees + salesAddonsTotal) - received);
                if (balance > 0) totalAR = roundMoney(totalAR + balance);
            }
            
            if (v.status !== 'Withdrawn') {
                (v.expenses || []).forEach((e:any) => { if (e.status === 'Unpaid') totalAP = roundMoney(totalAP + Number(e.amount)); });
                (v.maintenanceRecords || []).forEach((m:any) => { if (m.costStatus === 'Unpaid' && m.cost > 0) totalAP = roundMoney(totalAP + Number(m.cost)); });
                
                const acqPaid = roundMoney((v.acquisition?.payments || []).reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0));
                const acqOffset = roundMoney(Number(v.acquisition?.offsetAmount || 0));
                const acqBalance = roundMoney((Number(v.costPrice) || 0) - acqPaid - acqOffset);
                if (acqBalance > 0) totalAP = roundMoney(totalAP + acqBalance);
            }
        });

        // 加上行家戶口結餘
        const partnerBalances: Record<string, number> = {};
        ledgers.forEach(l => {
            if (!partnerBalances[l.partner]) partnerBalances[l.partner] = 0;
            partnerBalances[l.partner] = roundMoney(partnerBalances[l.partner] + (l.type === 'receivable' ? Number(l.amount) : -Number(l.amount)));
        });
        Object.values(partnerBalances).forEach(bal => {
            if (bal > 0) totalAR = roundMoney(totalAR + bal);
            else if (bal < 0) totalAP = roundMoney(totalAP + Math.abs(bal));
        });

        // 加上員工代墊結餘
        let staffPayable = 0;
        staffLedgers.forEach(l => {
            staffPayable = roundMoney(staffPayable + (l.type === 'payable' ? Number(l.amount) : -Number(l.amount)));
        });
        if (staffPayable > 0) totalAP = roundMoney(totalAP + staffPayable);

        const stockValue = roundMoney(inventory.filter((v: any) => v.status === 'In Stock').reduce((sum: number, v: any) => sum + (Number(v.price) || 0), 0));

        return { monthIn, monthOut, monthNet, totalAR, totalAP, stockValue };
    };

    const dashStats = calculateDashboardStats();

    // ============================================================================
    // ★ 股東往來 邏輯 (Shareholder Ledger - 純讀取)
    // ============================================================================
    const shareholderRecords = (companyExpenses || []).filter(c => c.category?.includes('股東'));
    const allShareholders = Array.from(new Set(shareholderRecords.map(c => getCleanShareholderName(c.title)))).filter(Boolean).sort();
    const filteredShareholders = allShareholders.filter(s => typeof s === 'string' && s.toLowerCase().includes(shareholderSearch.toLowerCase()));

    const currentShareholderHistory = shareholderRecords
        .filter(c => getCleanShareholderName(c.title) === selectedShareholder)
        .sort((a,b) => new Date(b.dueDate || b.date || b.paymentDate || 0).getTime() - new Date(a.dueDate || a.date || a.paymentDate || 0).getTime());
        
    const currentShareholderBalance = roundMoney(currentShareholderHistory.reduce((sum, c) => {
        const isDeposit = c.flow === 'IN' || c.category?.includes('入數');
        return sum + (isDeposit ? Number(c.amount) : -Number(c.amount));
    }, 0));


    // ============================================================================
    // ★ 行家來往 邏輯 (淨化版：切斷與 settings.expenseCompanies 的關聯)
    // ============================================================================
    const allPartners = Array.from(new Set(ledgers.map(l => l.partner))).filter(Boolean).sort();
    
    let filteredPartners = allPartners.filter(p => p.toLowerCase().includes(partnerSearch.toLowerCase()));
    filteredPartners.sort((a, b) => {
        const indexA = recentPartners.indexOf(a);
        const indexB = recentPartners.indexOf(b);
        if (indexA !== -1 && indexB !== -1) return indexA - indexB;
        if (indexA !== -1) return -1;
        if (indexB !== -1) return 1;
        return a.localeCompare(b);
    });

    const handleSelectPartner = (p: string) => {
        setSelectedPartner(p);
        setRecentPartners(prev => [p, ...prev.filter(x => x !== p)]);
    };

    const partnerHistory = ledgers.filter(l => l.partner === selectedPartner).sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    const partnerBalance = roundMoney(partnerHistory.reduce((sum, l) => sum + (l.type === 'receivable' ? Number(l.amount) : -Number(l.amount)), 0));

    let displayPartnerHistory = partnerHistory;
    if (isPartnerDateFilter) {
        displayPartnerHistory = partnerHistory.filter(l => l.date >= partnerStart && l.date <= partnerEnd);
    }
    const periodIn = roundMoney(displayPartnerHistory.filter(l => l.type === 'receivable').reduce((sum, l) => sum + Number(l.amount), 0));
    const periodOut = roundMoney(displayPartnerHistory.filter(l => l.type === 'payable').reduce((sum, l) => sum + Number(l.amount), 0));

    const promptRenamePartner = async (oldName: string) => {
        const newName = window.prompt(`請輸入「${oldName}」的正確名稱：\n\n💡 提示：若輸入另一個已存在的行家名稱（例如把「交Benny」改為「Benny」），系統將會自動合併兩者的帳目！`, oldName);
        if (!newName || newName.trim() === '' || newName === oldName) return;
        
        const cleanNewName = newName.trim();
        if (!confirm(`⚠️ 警告：確定要將全系統中「${oldName}」的所有歷史紀錄全面改為「${cleanNewName}」嗎？\n\n(系統將同步修改：財務總帳、所有車輛成本明細、維修紀錄及收車前手名稱。此操作無法復原！)`)) return;

        try {
            const { collection, query, where, getDocs, writeBatch } = await import('firebase/firestore');
            const batch = writeBatch(db);

            const ledgerQ = query(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'partner_ledgers'), where('partner', '==', oldName));
            const ledgerSnap = await getDocs(ledgerQ);
            ledgerSnap.forEach(d => { batch.update(d.ref, { partner: cleanNewName }); });

            const invSnap = await getDocs(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'inventory'));
            invSnap.forEach(d => {
                const v = d.data();
                let needsUpdate = false;
                let updateData: any = {};

                if (v.expenses && Array.isArray(v.expenses)) {
                    let eChanged = false;
                    const newExp = v.expenses.map((e: any) => {
                        if (e.company === oldName) { eChanged = true; return { ...e, company: cleanNewName }; }
                        return e;
                    });
                    if (eChanged) { needsUpdate = true; updateData.expenses = newExp; }
                }

                if (v.maintenanceRecords && Array.isArray(v.maintenanceRecords)) {
                    let mChanged = false;
                    const newMaint = v.maintenanceRecords.map((m: any) => {
                        if (m.vendor === oldName) { mChanged = true; return { ...m, vendor: cleanNewName }; }
                        return m;
                    });
                    if (mChanged) { needsUpdate = true; updateData.maintenanceRecords = newMaint; }
                }

                if (v.acquisition?.vendor === oldName) {
                    needsUpdate = true;
                    updateData['acquisition.vendor'] = cleanNewName;
                }

                if (needsUpdate) batch.update(d.ref, updateData);
            });

            await batch.commit(); 
            
            if (selectedPartner === oldName) setSelectedPartner(cleanNewName);
            setRecentPartners(prev => prev.map(p => p === oldName ? cleanNewName : p));
            alert(`✅ 數據清洗與全局替換成功！\n\n已將全系統的「${oldName}」完美更新為「${cleanNewName}」。`);
        } catch (err) {
            console.error(err);
            alert('更新失敗，請檢查權限或網路狀態。');
        }
    };

    const handleAddLedgerRecord = async (e: React.FormEvent) => {
        e.preventDefault();
        const amt = roundMoney(Number(newLedger.amount.replace(/,/g, '')));
        if (!amt || !selectedPartner || !db) return;
        try {
            await addDoc(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'partner_ledgers'), { 
                partner: selectedPartner, 
                date: newLedger.date, 
                type: newLedger.type, 
                amount: amt, 
                note: newLedger.note || (newLedger.type === 'receivable' ? '借出/應收' : '找數/墊支'), 
                method: newLedger.method || 'Transfer', 
                refNo: newLedger.refNo || '', 
                createdAt: serverTimestamp(), 
                createdBy: staffId 
            });
            setNewLedger({ ...newLedger, amount: '', note: '', refNo: '' }); 
            alert('✅ 紀錄已成功入帳！');
        } catch (err) { alert('❌ 加入失敗'); }
    };

    const handleDeleteLedgerRecord = async (id: string) => {
        if (!db || !confirm("確定刪除此筆對帳紀錄？")) return;
        await deleteDoc(doc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'partner_ledgers', id));
    };

    const handleSettleBalance = () => {
        if (partnerBalance === 0) return;
        setNewLedger({ 
            ...newLedger, 
            date: new Date().toISOString().split('T')[0], 
            type: partnerBalance > 0 ? 'payable' : 'receivable', 
            amount: formatNumberInput(Math.abs(partnerBalance).toString()), 
            note: '結清帳目 (Settlement)' 
        });
    };

    const handleSyncFromVehicles = async () => {
        if (!selectedPartner || !db || !appId) return;

        let itemsToSync: any[] = [];
        inventory.forEach((v: any) => {
            if (v.status === 'Withdrawn') return;

            (v.expenses || []).forEach((exp: any) => {
                if (exp.company === selectedPartner && exp.status === 'Unpaid') {
                    itemsToSync.push({ vehicleId: v.id, type: 'expense', item: exp, v });
                }
            });
            (v.maintenanceRecords || []).forEach((m: any) => {
                if (m.vendor === selectedPartner && m.costStatus === 'Unpaid') {
                    itemsToSync.push({ vehicleId: v.id, type: 'maintenance', item: m, v });
                }
            });
        });

        if (itemsToSync.length === 0) {
            alert(`✅ 在車輛資料庫中，沒有找到屬於「${selectedPartner}」的未付項目。`);
            return;
        }

        if (!confirm(`系統掃描到 ${itemsToSync.length} 筆屬於「${selectedPartner}」的車輛未結帳款（如佣金或維修費）。\n是否一鍵將它們匯入行家總帳，並在車輛面板鎖定為「已轉總帳」？`)) return;

        try {
            const { writeBatch, doc: firestoreDoc, collection: firestoreCol } = await import('firebase/firestore');
            const batch = writeBatch(db);

            itemsToSync.forEach(({ vehicleId, type, item, v }) => {
                const ledgerRef = firestoreDoc(firestoreCol(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'partner_ledgers'));
                let amount = type === 'expense' ? item.amount : item.cost;
                let note = type === 'expense' ? `[車輛費用] ${v.regMark || '未出牌'} - ${item.type}` : `[車輛維修] ${v.regMark || '未出牌'} - ${item.item}`;
                
                batch.set(ledgerRef, {
                    partner: selectedPartner,
                    date: item.date || new Date().toISOString().split('T')[0],
                    type: 'payable',
                    amount: roundMoney(Number(amount)),
                    note: note,
                    method: 'Transfer',
                    refNo: '',
                    sourceModule: type === 'expense' ? 'vehicle_expense' : 'vehicle_maintenance',
                    vehicleId: vehicleId,
                    createdAt: serverTimestamp(),
                    createdBy: staffId
                });
            });

            const vehicleUpdates: Record<string, any> = {};
            itemsToSync.forEach(({ vehicleId, type, item, v }) => {
                if (!vehicleUpdates[vehicleId]) {
                    vehicleUpdates[vehicleId] = { expenses: v.expenses || [], maintenanceRecords: v.maintenanceRecords || [] };
                }
                if (type === 'expense') {
                    vehicleUpdates[vehicleId].expenses = vehicleUpdates[vehicleId].expenses.map((e: any) => e.id === item.id ? { ...e, status: 'Transferred' } : e);
                } else {
                    vehicleUpdates[vehicleId].maintenanceRecords = vehicleUpdates[vehicleId].maintenanceRecords.map((m: any) => m.id === item.id ? { ...m, costStatus: 'Transferred' } : m);
                }
            });

            Object.keys(vehicleUpdates).forEach(vId => {
                const vRef = firestoreDoc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'inventory', vId);
                batch.update(vRef, vehicleUpdates[vId]);
            });

            await batch.commit();
            alert(`✅ 成功！已將 ${itemsToSync.length} 筆項目批次轉入「${selectedPartner}」的總帳中，並成功保留了它們原有的歷史日期。`);
        } catch (error) {
            console.error(error);
            alert('同步失敗: ' + error);
        }
    };

    const executePartnerPrint = (e: React.MouseEvent) => {
        e.preventDefault();
        const reportTitle = `Statement_${selectedPartner}_${new Date().toISOString().split('T')[0]}`;
        const htmlContent = `
            <div style="padding: 40px; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #1e293b;">
                <div style="text-align: center; margin-bottom: 30px; border-bottom: 2px solid #1e293b; padding-bottom: 20px;">
                    <h1 style="margin: 0 0 5px 0; font-size: 26px; font-weight: 900; letter-spacing: 2px;">GOLD LAND AUTO</h1>
                    <h2 style="margin: 0 0 10px 0; font-size: 16px; color: #475569; letter-spacing: 5px;">金田汽車</h2>
                    <p style="margin: 0; font-size: 16px; font-weight: bold; background: #f1f5f9; display: inline-block; padding: 4px 12px; border-radius: 4px; border: 1px solid #cbd5e1;">行家來往對帳單 (STATEMENT OF ACCOUNT)</p>
                </div>
                <div style="display: flex; justify-content: space-between; margin-bottom: 30px; font-size: 14px;">
                    <table style="width: 48%; border-collapse: collapse;">
                        <tr><td style="font-weight: bold; color: #64748b; padding-bottom: 5px; width: 100px;">致 (To):</td><td style="font-weight: bold; font-size: 18px; border-bottom: 1px solid #e2e8f0; padding-bottom: 5px;">${selectedPartner}</td></tr>
                        <tr><td style="font-weight: bold; color: #64748b; padding-top: 5px;">列印日期:</td><td style="padding-top: 5px; font-family: monospace;">${new Date().toLocaleDateString('zh-HK')}</td></tr>
                    </table>
                    <table style="width: 48%; border-collapse: collapse;">
                        <tr><td style="font-weight: bold; color: #64748b; padding-bottom: 5px; width: 100px;">帳單區間:</td><td style="font-weight: bold; border-bottom: 1px solid #e2e8f0; padding-bottom: 5px;">${isPartnerDateFilter ? `${partnerStart} 至 ${partnerEnd}` : '全部歷史紀錄'}</td></tr>
                        <tr><td style="font-weight: bold; color: #64748b; padding-top: 5px;">歷史總結餘:</td><td style="padding-top: 5px; font-family: monospace; font-weight: bold; font-size: 16px; color: ${partnerBalance > 0 ? '#16a34a' : '#dc2626'};">${partnerBalance > 0 ? '應收 (Receivable) ' : '應付 (Payable) '} ${formatCurrency(Math.abs(partnerBalance))}</td></tr>
                    </table>
                </div>
                <table style="width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 30px;">
                    <tr style="background-color: #f8fafc; text-align: left;">
                        <th style="padding: 10px; border: 1px solid #cbd5e1;">日期</th>
                        <th style="padding: 10px; border: 1px solid #cbd5e1;">項目與備註</th>
                        <th style="padding: 10px; border: 1px solid #cbd5e1;">方式</th>
                        <th style="padding: 10px; border: 1px solid #cbd5e1; text-align: right;">應收/借出 (+)</th>
                        <th style="padding: 10px; border: 1px solid #cbd5e1; text-align: right;">應付/借入 (-)</th>
                    </tr>
                    ${displayPartnerHistory.map(l => `
                    <tr>
                        <td style="padding: 10px; border: 1px solid #e2e8f0; font-family: monospace;">${l.date}</td>
                        <td style="padding: 10px; border: 1px solid #e2e8f0;">${l.note || '-'}${l.sourceModule ? ' (系統連動)' : ''}</td>
                        <td style="padding: 10px; border: 1px solid #e2e8f0;">${l.method === 'Transfer' ? '轉帳' : l.method === 'Cheque' ? '支票' : l.method === 'Cash' ? '現金' : l.method === 'Offset' ? '對數抵銷' : '-'}${l.refNo ? ` #${l.refNo}` : ''}</td>
                        <td style="padding: 10px; border: 1px solid #e2e8f0; text-align: right; font-family: monospace; color: #16a34a;">${l.type === 'receivable' ? formatCurrency(l.amount) : ''}</td>
                        <td style="padding: 10px; border: 1px solid #e2e8f0; text-align: right; font-family: monospace; color: #dc2626;">${l.type === 'payable' ? formatCurrency(l.amount) : ''}</td>
                    </tr>
                    `).join('')}
                    ${displayPartnerHistory.length === 0 ? `<tr><td colspan="5" style="padding: 15px; border: 1px solid #e2e8f0; text-align: center; color: #94a3b8;">此區間尚無紀錄</td></tr>` : ''}
                    <tr style="background-color: #f1f5f9; font-weight: bold;">
                        <td colspan="3" style="padding: 10px; border: 1px solid #cbd5e1; text-align: right;">${isPartnerDateFilter ? '區間收付總計 (Period Total):' : '歷史收付總計 (Total):'}</td>
                        <td style="padding: 10px; border: 1px solid #cbd5e1; text-align: right; font-family: monospace; color: #16a34a;">${formatCurrency(periodIn)}</td>
                        <td style="padding: 10px; border: 1px solid #cbd5e1; text-align: right; font-family: monospace; color: #dc2626;">${formatCurrency(periodOut)}</td>
                    </tr>
                </table>
                <div style="margin-top: 60px; display: flex; justify-content: space-between;">
                    <div style="width: 40%; border-top: 1px solid #94a3b8; text-align: center; padding-top: 10px; font-size: 12px; color: #475569;">
                        Prepared By (經手人)<br/><b>${staffId}</b>
                    </div>
                    <div style="width: 40%; border-top: 1px solid #94a3b8; text-align: center; padding-top: 10px; font-size: 12px; color: #475569;">
                        Confirmed By (簽署確認)
                    </div>
                </div>
            </div>
        `;
        const printWin = window.open('', '_blank');
        if (printWin) {
            printWin.document.write(`<html><head><title>${reportTitle}</title><style>@page { size: A4; margin: 10mm; } body { margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }</style></head><body>${htmlContent}</body></html>`);
            printWin.document.close();
            printWin.focus();
            printWin.onafterprint = () => printWin.close();
            setTimeout(() => { printWin.print(); printWin.close(); }, 250);
        }
    };

    // ============================================================================
    // ★ 員工記帳與報銷 (Staff Ledger)
    // ============================================================================
    const handleStaffExpenseSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const amt = roundMoney(Number(staffExpForm.amount.replace(/,/g, '')));
        if (amt <= 0 || !db || !appId || !staffId) return alert('請輸入有效金額');

        setIsSubmittingStaffExp(true);
        try {
            const { writeBatch, doc: firestoreDoc, collection: firestoreCol } = await import('firebase/firestore');
            const batch = writeBatch(db);
            const entryId = `entry_${Date.now()}`;
            
            if (staffExpForm.fundSource === 'personal') {
                const staffLedgerRef = firestoreDoc(firestoreCol(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'staff_ledgers'));
                batch.set(staffLedgerRef, {
                    staffId: staffId,
                    date: staffExpForm.date,
                    type: 'payable', 
                    amount: amt,
                    note: `[代墊] ${staffExpForm.description}`,
                    relatedEntryId: entryId,
                    createdAt: serverTimestamp()
                });
            }

            if (staffExpForm.targetType === 'company_general') {
                const expRef = firestoreDoc(firestoreCol(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'company_expenses'));
                batch.set(expRef, {
                    category: staffExpForm.generalCategory,
                    title: staffExpForm.description,
                    amount: amt,
                    flow: 'OUT',
                    status: 'Paid', 
                    paymentDate: staffExpForm.date,
                    paymentMethod: staffExpForm.fundSource === 'personal' ? 'Staff_Advance' : staffExpForm.paymentMethod,
                    createdAt: serverTimestamp(),
                    updatedBy: staffId
                });

            } else if (staffExpForm.targetType === 'vehicle_cost' && staffExpForm.targetVehicleId) {
                const vRef = firestoreDoc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'inventory', staffExpForm.targetVehicleId);
                const vehicle = inventory.find((v:any) => v.id === staffExpForm.targetVehicleId);
                const currentExpenses = vehicle?.expenses || [];
                const newExpense = {
                    id: Date.now().toString(),
                    date: staffExpForm.date,
                    type: '員工代支成本', 
                    company: staffExpForm.description,
                    amount: amt,
                    status: 'Paid', 
                    paymentMethod: staffExpForm.fundSource === 'personal' ? 'Staff_Advance' : staffExpForm.paymentMethod
                };
                batch.update(vRef, { expenses: [...currentExpenses, newExpense] });

            } else if (staffExpForm.targetType === 'partner_payment' && staffExpForm.targetPartnerId) {
                const partnerLedgerRef = firestoreDoc(firestoreCol(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'partner_ledgers'));
                batch.set(partnerLedgerRef, {
                    partner: staffExpForm.targetPartnerId,
                    date: staffExpForm.date,
                    type: 'payable',
                    amount: -Math.abs(amt), 
                    note: `[付款/代付] ${staffExpForm.description}`,
                    method: staffExpForm.fundSource === 'personal' ? 'Staff_Advance' : staffExpForm.paymentMethod,
                    sourceModule: 'daily_entry',
                    createdAt: serverTimestamp(),
                    createdBy: staffId
                });
            }

            await batch.commit();
            alert('✅ 記帳成功！數據已自動分派。');
            setStaffExpForm(prev => ({ ...prev, amount: '', description: '' }));
        } catch (error) {
            console.error(error);
            alert('寫入失敗，請重試。');
        } finally {
            setIsSubmittingStaffExp(false);
        }
    };

    const myLedgers = staffLedgers.filter(l => l.staffId === (isFullAccess ? selectedStaff : staffId));
    const myBalance = roundMoney(myLedgers.reduce((sum, l) => sum + (l.type === 'receivable' ? -Number(l.amount) : Number(l.amount)), 0));

    const handleSettleStaffBalance = async () => {
        if (myBalance === 0 || !db) return;
        const confirmSettle = confirm(`確定要結清並還款給 ${selectedStaff} 共 $${formatCurrency(myBalance)} 嗎？\n(此筆還款將計入公司會計流水帳的現金流出)`);
        if (!confirmSettle) return;

        try {
            await addDoc(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'staff_ledgers'), {
                staffId: selectedStaff,
                date: new Date().toISOString().split('T')[0],
                type: 'receivable', 
                amount: myBalance,
                note: `結清代墊款 (Reimbursement)`,
                method: 'Transfer',
                createdAt: serverTimestamp(),
                createdBy: staffId
            });
            alert('✅ 結清成功！公司已還款。');
        } catch (err) {
            console.error(err);
            alert('結清失敗');
        }
    };

    const promptEditStaffLedgerRecord = async (l: any) => {
        const newAmountStr = window.prompt(`請修改金額 (原本: ${l.amount}):`, String(l.amount));
        if (newAmountStr === null) return;
        const newAmount = roundMoney(Number(newAmountStr.replace(/,/g, '')));
        if (isNaN(newAmount) || newAmount <= 0) return alert('無效金額');

        const newNote = window.prompt(`請修改備註 (原本: ${l.note}):`, l.note);
        if (newNote === null) return;

        try {
            await updateDoc(doc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'staff_ledgers', l.id), {
                amount: newAmount,
                note: newNote
            });
        } catch (e) { console.error(e); alert('修改失敗'); }
    };

    const handleDeleteStaffLedgerRecord = async (id: string) => {
        if (!db || !confirm("確定刪除此筆員工帳目紀錄？\n\n⚠️ 注意：若此筆為「車輛代墊/中港費用」連動產生，此操作僅刪除員工報銷帳單，車輛面板中的該筆費用需另行手動退回未付狀態。")) return;
        try {
            await deleteDoc(doc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'staff_ledgers', id));
        } catch (e) { console.error(e); alert('刪除失敗'); }
    };

    // ============================================================================
    // ★ 輔助函數：會計流水帳
    // ============================================================================
    const filteredAccLedger = rawLedger.filter(l => {
        if (isDateFilterEnabled) {
            if (reportStartDate && l.date < reportStartDate) return false;
            if (reportEndDate && l.date > reportEndDate) return false;
        }
        if (accFilterType !== 'All' && l.type !== accFilterType) return false;
        if (accSearchTerm) {
            const lower = accSearchTerm.toLowerCase();
            return l.desc.toLowerCase().includes(lower) || l.ref.toLowerCase().includes(lower) || l.category.toLowerCase().includes(lower);
        }
        return true;
    });

    const filteredTotalIn = roundMoney(filteredAccLedger.filter(l => l.type === 'IN').reduce((sum, l) => sum + l.amount, 0));
    const filteredTotalOut = roundMoney(filteredAccLedger.filter(l => l.type === 'OUT').reduce((sum, l) => sum + l.amount, 0));

    const exportAccountingCSV = () => {
        if (filteredAccLedger.length === 0) { alert('沒有資料可以匯出'); return; }
        const bom = "\uFEFF";
        const headers = "日期 (Date),類別 (Category),對象/車牌 (Reference),摘要 (Description),支付方式 (Method),備註 (Remark),收入 (Cash In),支出 (Cash Out)\n";
        const rows = filteredAccLedger.map(l => `${l.date},${l.category},${l.ref},"${l.desc.replace(/"/g, '""')}","${l.method || ''}","${(l.remark || '').replace(/"/g, '""')}",${l.type === 'IN' ? l.amount : ''},${l.type === 'OUT' ? l.amount : ''}`).join("\n");
        const blob = new Blob([bom + headers + rows], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = `GL_Accounting_${new Date().toISOString().split('T')[0]}.csv`;
        link.click();
    };

    // 👇 全域流水帳編輯與刪除功能 (支援總帳、股東、行家、員工報銷)
    const handleGlobalDelete = async (item: any) => {
        if (!db) return;
        if (item.id.startsWith('pay_') || item.id.startsWith('acq_') || item.id.startsWith('exp_') || item.id.startsWith('maint_')) {
            alert("⚠️ 系統保護：此紀錄為「車輛專屬明細」(如車款、維修、進貨)。\n請至對應的【車輛詳情面板】進行刪除，以維持數據一致性。");
            return;
        }
        if (!confirm(`確定要永久刪除這筆紀錄嗎？\n\n摘要: ${item.desc}\n金額: $${formatCurrency(item.amount)}`)) return;
        
        try {
            const { doc, deleteDoc } = await import('firebase/firestore');
            if (item.id.startsWith('comp_')) await deleteDoc(doc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'company_expenses', item.id.replace('comp_', '')));
            else if (item.id.startsWith('ptn_')) await deleteDoc(doc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'partner_ledgers', item.id.replace('ptn_', '')));
            else if (item.id.startsWith('staff_')) await deleteDoc(doc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'staff_ledgers', item.id.replace('staff_', '')));
        } catch (e) { alert('刪除失敗，請檢查權限'); }
    };

    const handleGlobalEdit = async (item: any) => {
        if (!db) return;
        if (item.id.startsWith('pay_') || item.id.startsWith('acq_') || item.id.startsWith('exp_') || item.id.startsWith('maint_')) {
            alert("⚠️ 此為車輛專屬明細，請至【車輛詳情面板】修改。");
            return;
        }
        const newAmountStr = window.prompt(`修改金額 (目前: ${item.amount}):`, String(item.amount));
        if (newAmountStr === null) return;
        const newAmount = roundMoney(Number(newAmountStr.replace(/,/g, '')));
        if (isNaN(newAmount) || newAmount <= 0) return alert('無效金額');

        let newNote = '';
        if (item.id.startsWith('ptn_') || item.id.startsWith('staff_')) {
             const rawDesc = item.desc.split('] ')[1] || item.desc;
             const inputNote = window.prompt(`修改備註/摘要 (目前: ${rawDesc}):`, rawDesc);
             if (inputNote === null) return; newNote = inputNote;
        } else if (item.id.startsWith('comp_')) {
             const rawDesc = item.desc.split('] ')[1]?.split(' - ')[1] || item.desc;
             const inputNote = window.prompt(`修改項目名稱 (目前: ${rawDesc}):`, rawDesc);
             if (inputNote === null) return; newNote = inputNote;
        }

        try {
            const { doc, updateDoc } = await import('firebase/firestore');
            if (item.id.startsWith('comp_')) await updateDoc(doc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'company_expenses', item.id.replace('comp_', '')), { amount: newAmount, title: newNote || undefined });
            else if (item.id.startsWith('ptn_')) await updateDoc(doc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'partner_ledgers', item.id.replace('ptn_', '')), { amount: newAmount, note: newNote || undefined });
            else if (item.id.startsWith('staff_')) await updateDoc(doc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'staff_ledgers', item.id.replace('staff_', '')), { amount: newAmount, note: newNote || undefined });
        } catch (e) { alert('修改失敗'); }
    };

    return (
        <div className="p-2 md:p-4 [.is-iphone-duo_&]:p-2 bg-slate-100/50 rounded-lg shadow-sm h-full min-h-0 overflow-hidden flex flex-col">
            
            {/* ★ 頂部 Header & 導航 (僅 iPhone Duo 壓縮高度釋放空間) ★ */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-4 gap-4 [.is-iphone-duo_&]:mb-2 [.is-iphone-duo_&]:gap-2 flex-none print:hidden">
                <div className="[.is-iphone-duo_&]:shrink-0">
                    <h2 className="text-xl md:text-2xl [.is-iphone-duo_&]:text-base font-black flex items-center text-slate-800 tracking-tight whitespace-nowrap">
                        <Briefcase className="mr-2 [.is-iphone-duo_&]:mr-1.5 text-blue-600" size={24}/> 財務總覽 <span className="[.is-iphone-duo_&]:hidden ml-1">(Financial Hub)</span>
                    </h2>
                </div>

                <div className="flex bg-white p-1 rounded-xl shadow-sm border border-slate-200 w-full md:w-auto overflow-x-auto scrollbar-hide">
                    {isFullAccess && (
                        <>
                            <button onClick={() => setFinanceTab('dashboard')} className={`flex-1 md:flex-none px-4 py-2 text-sm [.is-iphone-duo_&]:px-2.5 [.is-iphone-duo_&]:py-1.5 [.is-iphone-duo_&]:text-xs font-bold rounded-lg transition-all flex items-center justify-center whitespace-nowrap ${financeTab === 'dashboard' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}><LayoutDashboard size={16} className="mr-1.5"/> 財務數據</button>
                            <button onClick={() => setFinanceTab('reports')} className={`flex-1 md:flex-none px-4 py-2 text-sm [.is-iphone-duo_&]:px-2.5 [.is-iphone-duo_&]:py-1.5 [.is-iphone-duo_&]:text-xs font-bold rounded-lg transition-all flex items-center justify-center whitespace-nowrap ${financeTab === 'reports' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}><FileBarChart size={16} className="mr-1.5"/> 統計報表</button>
                            <button onClick={() => setFinanceTab('shareholder')} className={`flex-1 md:flex-none px-4 py-2 text-sm [.is-iphone-duo_&]:px-2.5 [.is-iphone-duo_&]:py-1.5 [.is-iphone-duo_&]:text-xs font-bold rounded-lg transition-all flex items-center justify-center whitespace-nowrap ${financeTab === 'shareholder' ? 'bg-teal-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}><Building2 size={16} className="mr-1.5"/> 股東往來</button>
                            <button onClick={() => setFinanceTab('partner')} className={`flex-1 md:flex-none px-4 py-2 text-sm [.is-iphone-duo_&]:px-2.5 [.is-iphone-duo_&]:py-1.5 [.is-iphone-duo_&]:text-xs font-bold rounded-lg transition-all flex items-center justify-center whitespace-nowrap ${financeTab === 'partner' ? 'bg-amber-500 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}><Users size={16} className="mr-1.5"/> 行家來往</button>
                            <button onClick={() => setFinanceTab('lender')} className={`flex-1 md:flex-none px-4 py-2 text-sm [.is-iphone-duo_&]:px-2.5 [.is-iphone-duo_&]:py-1.5 [.is-iphone-duo_&]:text-xs font-bold rounded-lg transition-all flex items-center justify-center whitespace-nowrap ${financeTab === 'lender' ? 'bg-pink-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}><DollarSign size={16} className="mr-1.5"/> 資金池結算</button>
                            <button onClick={() => setFinanceTab('accounting')} className={`flex-1 md:flex-none px-4 py-2 text-sm [.is-iphone-duo_&]:px-2.5 [.is-iphone-duo_&]:py-1.5 [.is-iphone-duo_&]:text-xs font-bold rounded-lg transition-all flex items-center justify-center whitespace-nowrap ${financeTab === 'accounting' ? 'bg-emerald-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}><Receipt size={16} className="mr-1.5"/> 會計帳目</button>
                            <button onClick={() => setFinanceTab('capital')} className={`flex-1 md:flex-none px-4 py-2 text-sm [.is-iphone-duo_&]:px-2.5 [.is-iphone-duo_&]:py-1.5 [.is-iphone-duo_&]:text-xs font-bold rounded-lg transition-all flex items-center justify-center whitespace-nowrap ${financeTab === 'capital' ? 'bg-purple-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}><BarChart3 size={16} className="mr-1.5"/> 資金預算沙盤</button>
                        </>
                    )}
                    <button onClick={() => setFinanceTab('staff')} className={`flex-1 md:flex-none px-4 py-2 text-sm [.is-iphone-duo_&]:px-2.5 [.is-iphone-duo_&]:py-1.5 [.is-iphone-duo_&]:text-xs font-bold rounded-lg transition-all flex items-center justify-center whitespace-nowrap ${financeTab === 'staff' ? 'bg-slate-800 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}><CreditCard size={16} className="mr-1.5"/> 員工報銷</button>
                </div>
            </div>

            {/* ========================================== */}
            {/* Tab 1: 財務數據 (Dashboard) */}
            {/* ========================================== */}
            {financeTab === 'dashboard' && isFullAccess && (
                <div className="flex-1 overflow-y-auto animate-fade-in pb-10 [.is-iphone-duo_&]:pb-20">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 [.is-iphone-duo_&]:gap-3 mb-6">
                        <div className="md:col-span-3 grid grid-cols-1 md:grid-cols-3 gap-6 [.is-iphone-duo_&]:gap-3 bg-white p-6 [.is-iphone-duo_&]:p-4 rounded-2xl shadow-sm border border-slate-200">
                            <div className="col-span-full mb-2 border-b border-slate-100 pb-2">
                                <h3 className="font-bold text-slate-700 text-lg [.is-iphone-duo_&]:text-base flex items-center"><CalendarDays size={20} className="mr-2 text-blue-500"/> 本月現金流狀況 (Cash Flow - {new Date().toLocaleString('zh-HK', {month: 'long'})})</h3>
                            </div>
                            
                            <div className="bg-emerald-50/50 p-5 [.is-iphone-duo_&]:p-3.5 rounded-xl border border-emerald-100 relative overflow-hidden group">
                                <div className="absolute -right-4 -bottom-4 opacity-10 group-hover:scale-110 transition-transform"><DollarSign size={80}/></div>
                                <p className="text-sm font-bold text-emerald-700 mb-1">本月總流入 (Cash In)</p>
                                <p className="text-3xl [.is-iphone-duo_&]:text-2xl font-black font-mono text-emerald-600">{formatCurrency(dashStats.monthIn)}</p>
                            </div>
                            
                            <div className="bg-red-50/50 p-5 [.is-iphone-duo_&]:p-3.5 rounded-xl border border-red-100 relative overflow-hidden group">
                                <div className="absolute -right-4 -bottom-4 opacity-10 group-hover:scale-110 transition-transform"><DollarSign size={80}/></div>
                                <p className="text-sm font-bold text-red-700 mb-1">本月總流出 (Cash Out)</p>
                                <p className="text-3xl [.is-iphone-duo_&]:text-2xl font-black font-mono text-red-600">{formatCurrency(dashStats.monthOut)}</p>
                            </div>
                            
                            <div className={`p-5 [.is-iphone-duo_&]:p-3.5 rounded-xl border relative overflow-hidden group ${dashStats.monthNet >= 0 ? 'bg-blue-50/50 border-blue-200' : 'bg-orange-50/50 border-orange-200'}`}>
                                <div className="absolute -right-4 -bottom-4 opacity-10 group-hover:scale-110 transition-transform"><BarChart3 size={80}/></div>
                                <p className={`text-sm font-bold mb-1 ${dashStats.monthNet >= 0 ? 'text-blue-800' : 'text-orange-800'}`}>本月淨現金流 (Net Cash Flow)</p>
                                <p className={`text-3xl [.is-iphone-duo_&]:text-2xl font-black font-mono ${dashStats.monthNet >= 0 ? 'text-blue-700' : 'text-orange-700'}`}>{dashStats.monthNet >= 0 ? '+' : ''}{formatCurrency(dashStats.monthNet)}</p>
                            </div>
                        </div>

                        <div className="bg-gradient-to-br from-slate-800 to-slate-900 p-6 [.is-iphone-duo_&]:p-4 rounded-2xl shadow-lg text-white relative overflow-hidden">
                            <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full blur-2xl"></div>
                            <h3 className="font-bold text-slate-300 text-sm mb-4 [.is-iphone-duo_&]:mb-2 uppercase tracking-widest">總應收帳款 (Total A/R)</h3>
                            <p className="text-4xl [.is-iphone-duo_&]:text-2xl font-black font-mono text-green-400 mb-2">{formatCurrency(dashStats.totalAR)}</p>
                            <p className="text-xs text-slate-400">包含賣車尾款、代辦費、行家借出款項</p>
                        </div>

                        <div className="bg-gradient-to-br from-slate-100 to-white p-6 [.is-iphone-duo_&]:p-4 rounded-2xl shadow-sm border border-slate-200 relative overflow-hidden">
                            <h3 className="font-bold text-slate-500 text-sm mb-4 [.is-iphone-duo_&]:mb-2 uppercase tracking-widest">總應付帳款 (Total A/P)</h3>
                            <p className="text-4xl [.is-iphone-duo_&]:text-2xl font-black font-mono text-red-500 mb-2">{formatCurrency(dashStats.totalAP)}</p>
                            <p className="text-xs text-slate-400">包含未找車房數、墊支款項、行家欠款</p>
                        </div>

                        <div className="bg-gradient-to-br from-slate-100 to-white p-6 [.is-iphone-duo_&]:p-4 rounded-2xl shadow-sm border border-slate-200 relative overflow-hidden">
                            <h3 className="font-bold text-slate-500 text-sm mb-4 [.is-iphone-duo_&]:mb-2 uppercase tracking-widest">庫存總值 (Stock Value)</h3>
                            <p className="text-4xl [.is-iphone-duo_&]:text-2xl font-black font-mono text-slate-700 mb-2">{formatCurrency(dashStats.stockValue)}</p>
                            <p className="text-xs text-slate-400">按目前在場車輛之定價計算</p>
                        </div>
                    </div>
                </div>
            )}

            {/* ========================================== */}
            {/* Tab 2: 統計報表 (iPhone Duo 允許整區滾動 + 表格保底高度) */}
            {/* ========================================== */}
            {financeTab === 'reports' && isFullAccess && (
                <div className="flex-1 flex flex-col animate-fade-in min-h-0 bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden [.is-iphone-duo_&]:overflow-y-auto [.is-iphone-duo_&]:pb-16">
                    <div className="flex justify-between items-center p-4 [.is-iphone-duo_&]:p-2.5 border-b border-slate-100 flex-none print:hidden">
                        <h3 className="font-bold text-slate-700 flex items-center"><FileBarChart size={18} className="mr-2 text-indigo-500"/> 車輛微觀統計</h3>
                        <button onClick={handlePrint} className="bg-slate-900 text-white px-4 py-2 [.is-iphone-duo_&]:px-3 [.is-iphone-duo_&]:py-1.5 rounded-lg text-sm [.is-iphone-duo_&]:text-xs font-bold hover:bg-slate-800 transition-colors shadow-sm flex items-center"><Printer size={16} className="mr-2"/> 輸出報表</button>
                    </div>

                    <div className="bg-slate-50 p-4 [.is-iphone-duo_&]:p-2.5 border-b border-slate-200 flex-none print:hidden">
                        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 [.is-iphone-duo_&]:gap-2">
                            <div className="col-span-2 md:col-span-1">
                                <label className="block text-[10px] font-bold text-gray-500 mb-1">報表類型</label>
                                <select value={reportType} onChange={e => setReportType(e.target.value as any)} className="w-full border border-slate-200 p-2 rounded-lg text-xs font-bold text-slate-700 bg-white outline-none focus:ring-2 ring-indigo-200 cursor-pointer">
                                    <option value="receivable">應收未收 (Receivables)</option>
                                    <option value="payable">應付未付 (Payable - Unpaid)</option>
                                    <option value="paid_expenses">應付已付 (Paid Expenses)</option>
                                    <option value="sales">銷售統計 (Sales Profit)</option>
                                </select>
                            </div>

                            {reportType === 'receivable' && (
                                <div className="col-span-2 md:col-span-1">
                                    <label className="block text-[10px] font-bold text-gray-500 mb-1">業務類別</label>
                                    <select value={reportCategory} onChange={e => setReportCategory(e.target.value as any)} className="w-full border border-slate-200 p-2 rounded-lg text-xs font-bold text-slate-700 bg-white outline-none">
                                        <option value="All">全部 (All)</option>
                                        <option value="Vehicle">車輛銷售 (Sales)</option>
                                        <option value="Service">中港/代辦服務 (Services)</option>
                                    </select>
                                </div>
                            )}

                            <div className="col-span-2 md:col-span-1 relative">
                                <label className="block text-[10px] font-bold text-gray-500 mb-1">關鍵字搜尋</label>
                                <Search size={14} className="absolute left-3 top-8 text-gray-400"/>
                                <input type="text" value={reportSearchTerm} onChange={e => setReportSearchTerm(e.target.value)} placeholder="車牌/對象..." className="w-full border border-slate-200 p-2 pl-8 rounded-lg text-xs focus:ring-2 ring-indigo-200 outline-none bg-white"/>
                            </div>

                            <div className="col-span-2 md:col-span-2 bg-white border border-slate-200 p-2 rounded-lg flex flex-col justify-center shadow-sm">
                                <div className="flex justify-between items-center mb-1">
                                    <label className="flex items-center text-[10px] font-bold text-gray-700 cursor-pointer">
                                        <input type="checkbox" checked={isDateFilterEnabled} onChange={(e) => setIsDateFilterEnabled(e.target.checked)} className="mr-1.5 accent-indigo-600"/>
                                        啟用日期區間鎖定
                                    </label>
                                    <button onClick={setThisMonth} className="text-[10px] bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded hover:bg-indigo-100 font-bold active:scale-95 transition-transform">抓取本月</button>
                                </div>
                                <div className={`flex items-center gap-1 transition-opacity ${!isDateFilterEnabled ? 'opacity-40 pointer-events-none' : 'opacity-100'}`}>
                                    <input type="date" value={reportStartDate} onChange={e => { setReportStartDate(e.target.value); setIsDateFilterEnabled(true); }} className="w-full border-b border-gray-200 p-1 text-xs outline-none focus:border-indigo-500 bg-transparent cursor-pointer" />
                                    <span className="text-gray-400 text-xs px-1">至</span>
                                    <input type="date" value={reportEndDate} onChange={e => { setReportEndDate(e.target.value); setIsDateFilterEnabled(true); }} className="w-full border-b border-gray-200 p-1 text-xs outline-none focus:border-indigo-500 bg-transparent cursor-pointer" />
                                </div>
                            </div>
                            
                            {(reportType === 'payable' || reportType === 'paid_expenses') && (
                                <div className="col-span-2 md:col-span-1 mt-1">
                                    <label className="block text-[10px] font-bold text-gray-500 mb-1">負責公司/供應商</label>
                                    <select value={reportCompany} onChange={e => setReportCompany(e.target.value)} className="w-full border border-slate-200 p-2 rounded-lg text-xs bg-white outline-none"><option value="">全部</option>{settings.expenseCompanies?.map((c:string) => <option key={c} value={c}>{c}</option>)}</select>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="flex-1 [.is-iphone-duo_&]:min-h-[300px] overflow-hidden relative bg-white">
                        <div className="absolute inset-0 overflow-auto scrollbar-thin">
                            <table className="w-full border-collapse text-xs whitespace-nowrap">
                                <thead className="sticky top-0 bg-slate-100 z-10 text-slate-600 shadow-sm print:bg-transparent print:shadow-none">
                                    <tr className="border-b-2 border-slate-200 text-left">
                                        <th className="p-3 w-24">日期</th><th className="p-3">項目</th><th className="p-3 w-28">車牌</th>
                                        {reportType === 'receivable' && <th className="p-3 w-20">類別</th>}
                                        {(reportType === 'payable' || reportType === 'paid_expenses') && <th className="p-3">供應商/車房</th>}
                                        {(reportType === 'payable' || reportType === 'paid_expenses') && <th className="p-3">類型/方式</th>}
                                        {reportType === 'sales' && <th className="p-3 text-right">總成本</th>}
                                        <th className="p-3 text-right w-28">金額</th>
                                        {reportType === 'sales' && <th className="p-3 text-right w-24">利潤</th>}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {reportData.map((item, idx) => (
                                        <tr key={idx} className="hover:bg-indigo-50/50 cursor-pointer transition-colors" onClick={() => handleReportItemClick(item.vehicleId)}>
                                            <td className="p-3 font-mono text-slate-500">{item.date}</td>
                                            <td className="p-3 font-bold truncate max-w-[200px]"><span className={item.type === 'Service' ? 'text-indigo-700' : (item.title.includes('[進貨') ? 'text-red-700' : (item.status === '已轉總帳' ? 'text-indigo-600' : 'text-slate-800'))}>{item.title}</span></td>
                                            <td className="p-3 font-mono"><span className="bg-slate-100 border border-slate-200 px-2 py-1 rounded text-slate-800 font-bold">{item.regMark || '未出牌'}</span></td>
                                            {reportType === 'receivable' && <td className="p-3 text-xs"><span className={`px-2 py-1 rounded border ${item.type==='Vehicle'?'bg-blue-50 text-blue-700 border-blue-100':'bg-indigo-50 text-indigo-700 border-indigo-100'}`}>{item.type === 'Vehicle' ? '車價' : '代辦'}</span></td>}
                                            {(reportType === 'payable' || reportType === 'paid_expenses') && <td className="p-3 font-bold text-slate-700">{item.company}</td>}
                                            {(reportType === 'payable' || reportType === 'paid_expenses') && <td className="p-3"><span className={`px-2 py-1 rounded border ${item.status === '已轉總帳' ? 'bg-indigo-50 text-indigo-600 border-indigo-200' : (item.invoiceNo === '本地收車' || item.invoiceNo === '國外訂車' || item.title.includes('[進貨付款]') ? 'bg-red-50 text-red-600 border-red-200' : 'bg-gray-100 text-gray-600 border-gray-200')}`}>{item.status === '已轉總帳' ? '已轉總帳' : (item.invoiceNo || '-')}</span></td>}
                                            {reportType === 'sales' && <td className="p-3 text-right font-mono">{formatCurrency(item.cost)}</td>}
                                            <td className="p-3 text-right font-mono font-black text-slate-800 text-sm">{formatCurrency(item.amount)}</td>
                                            {reportType === 'sales' && <td className={`p-3 text-right font-mono font-black text-sm ${item.profit > 0 ? 'text-emerald-600' : 'text-red-600'}`}>{formatCurrency(item.profit)}</td>}
                                        </tr>
                                    ))}
                                    {reportData.length === 0 && <tr><td colSpan={10} className="p-12 text-center text-gray-400">目前區間無符合條件的數據</td></tr>}
                                </tbody>
                                <tfoot className="sticky bottom-0 bg-white font-bold border-t-2 border-slate-300 shadow-[0_-5px_15px_rgba(0,0,0,0.05)] print:shadow-none">
                                    <tr>
                                        <td colSpan={reportType === 'payable' || reportType === 'paid_expenses' ? 5 : (reportType === 'receivable' ? 4 : 3)} className="p-4 text-right text-slate-500 uppercase tracking-widest">總計 (Total):</td>
                                        {reportType === 'sales' && <td className="p-4"></td>}
                                        <td className={`p-4 text-right text-base font-black font-mono ${reportType === 'payable' ? 'text-red-600' : (reportType === 'paid_expenses' ? 'text-emerald-600' : 'text-indigo-700')}`}>{formatCurrency(totalReportAmount)}</td>
                                        {reportType === 'sales' && <td className="p-4 text-right text-emerald-700 text-base font-black font-mono">{formatCurrency(totalReportProfit)}</td>}
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* ========================================== */}
            {/* Tab 3: 股東往來 (Shareholder Ledger - 唯讀視圖) */}
            {/* ========================================== */}
            {financeTab === 'shareholder' && isFullAccess && (
                <div className="flex-1 flex flex-col md:flex-row overflow-hidden bg-white rounded-2xl shadow-sm border border-slate-200 animate-fade-in">
                    <div className="w-full md:w-80 [.is-iphone-duo_&]:w-56 bg-slate-50 border-b md:border-b-0 md:border-r border-slate-200 flex flex-col flex-none">
                        <div className="p-3 md:p-4 [.is-iphone-duo_&]:p-2.5 border-b border-slate-200 bg-white">
                            <h3 className="font-bold text-slate-700 flex items-center mb-3 [.is-iphone-duo_&]:mb-2 [.is-iphone-duo_&]:text-sm"><Building2 size={18} className="mr-2 text-teal-600"/> 股東資本統計</h3>
                            <div className="flex gap-2">
                                <div className="relative flex-1">
                                    <Search size={14} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"/>
                                    <input value={shareholderSearch} onChange={e => setShareholderSearch(e.target.value)} placeholder="搜尋股東..." className="w-full pl-8 pr-3 py-2 [.is-iphone-duo_&]:py-1.5 border border-slate-200 rounded-lg text-xs outline-none focus:ring-2 ring-teal-200"/>
                                </div>
                            </div>
                        </div>
                        <div className="flex overflow-x-auto md:flex-col md:overflow-y-auto p-2 gap-2 md:gap-0 md:space-y-1 scrollbar-hide flex-none md:flex-1 [.is-iphone-duo_&]:pb-16">
                            {filteredShareholders.map((sh, idx) => {
                                const shRecords = shareholderRecords.filter(c => getCleanShareholderName(c.title) === sh);
                                const shBal = roundMoney(shRecords.reduce((sum, c) => sum + (c.flow === 'IN' || c.category?.includes('入數') ? Number(c.amount) : -Number(c.amount)), 0));
                                return (
                                    <div key={idx} onClick={() => setSelectedShareholder(sh)} className={`p-2 md:p-3 [.is-iphone-duo_&]:p-2 rounded-xl cursor-pointer transition-all flex flex-col gap-1 flex-shrink-0 min-w-[160px] md:min-w-0 ${selectedShareholder === sh ? 'bg-teal-100 border border-teal-300 shadow-sm' : 'bg-white md:bg-transparent hover:bg-white border border-slate-200 md:border-transparent hover:border-slate-200'}`}>
                                        <div className="flex justify-between items-center w-full">
                                            <span className={`font-bold text-sm truncate ${selectedShareholder === sh ? 'text-teal-900' : 'text-slate-700'}`}>{sh}</span>
                                        </div>
                                        <span className={`text-[10px] w-fit font-mono font-bold px-1.5 py-0.5 rounded ${shBal > 0 ? 'bg-teal-600 text-white' : (shBal < 0 ? 'bg-red-100 text-red-700' : 'bg-slate-200 text-slate-600')}`}>
                                            {shBal > 0 ? '資本 ' : (shBal < 0 ? '透支 ' : '結餘 ')}${Math.abs(shBal).toLocaleString()}
                                        </span>
                                    </div>
                                );
                            })}
                            {filteredShareholders.length === 0 && <div className="text-center p-4 text-xs text-slate-400">目前總帳中無股東紀錄</div>}
                        </div>
                        <div className="p-4 border-t border-slate-200 bg-slate-100/50 flex-none hidden md:block [.is-iphone-duo_&]:hidden">
                            <p className="text-[10px] text-slate-500 font-bold leading-relaxed">
                                💡 提示：此頁面數據自動由「公司營運總帳」同步。如需新增或修改股東出入數，請至 <span className="text-teal-700">公司營運總帳 ➔ 日常帳目登錄</span> 處理，並將分類設為「股東入數」等相關項目。
                            </p>
                        </div>
                    </div>

                    <div className="flex-1 flex flex-col relative bg-white overflow-hidden [.is-iphone-duo_&]:overflow-y-auto">
                        {!selectedShareholder ? (
                            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-10 hidden md:flex">
                                <Building2 size={48} className="mb-4 opacity-30 text-teal-500"/>
                                <h3 className="text-lg font-bold text-slate-600 mb-1">請選擇左/上方股東</h3>
                                <p className="text-xs">系統將自動匯總該股東於總帳中的所有紀錄</p>
                            </div>
                        ) : (
                            <>
                                <div className="p-4 md:p-6 [.is-iphone-duo_&]:p-3 bg-slate-900 text-white flex justify-between items-center flex-none shadow-md z-10">
                                    <div>
                                        <h3 className="text-xl md:text-2xl [.is-iphone-duo_&]:text-lg font-black tracking-wide mb-1 flex items-center">{selectedShareholder}</h3>
                                        <p className="text-xs text-slate-400">股東往來帳戶明細 (唯讀)</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">當前資本結餘 (Equity)</p>
                                        <span className={`text-2xl md:text-3xl [.is-iphone-duo_&]:text-xl font-black font-mono ${currentShareholderBalance > 0 ? 'text-teal-400' : (currentShareholderBalance < 0 ? 'text-red-400' : 'text-slate-300')}`}>
                                            {currentShareholderBalance === 0 ? '$0' : `${currentShareholderBalance > 0 ? '+' : '-'}$${Math.abs(currentShareholderBalance).toLocaleString()}`}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex-1 [.is-iphone-duo_&]:min-h-[260px] overflow-y-auto p-3 md:p-6 [.is-iphone-duo_&]:p-3 [.is-iphone-duo_&]:pb-20 bg-slate-50">
                                    <div className="space-y-3">
                                        {currentShareholderHistory.map(c => {
                                            const isDeposit = c.flow === 'IN' || c.category?.includes('入數');
                                            return (
                                                <div key={c.id} className="flex justify-between items-center p-4 [.is-iphone-duo_&]:p-3 bg-white rounded-xl border border-slate-200 shadow-sm transition-colors hover:border-teal-300">
                                                    <div className="flex items-center gap-4">
                                                        <div className={`w-10 h-10 rounded-full flex items-center justify-center font-black flex-shrink-0 ${isDeposit ? 'bg-teal-100 text-teal-700' : 'bg-orange-100 text-orange-700'}`}>
                                                            {isDeposit ? '注' : '抽'}
                                                        </div>
                                                        <div>
                                                            <div className="font-bold text-slate-800 flex items-center gap-2">
                                                                {c.title || c.category}
                                                                <span className="text-[9px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded border border-slate-200 whitespace-nowrap">來自總帳</span>
                                                            </div>
                                                            <div className="text-xs text-slate-400 mt-1 font-mono">
                                                                {c.dueDate || c.date || c.paymentDate} • {c.paymentMethod || 'Transfer'} 
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="text-right">
                                                        <span className={`text-lg font-black font-mono ${isDeposit ? 'text-teal-600' : 'text-orange-600'}`}>
                                                            {isDeposit ? '+' : '-'}${Number(c.amount).toLocaleString()}
                                                        </span>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                        {currentShareholderHistory.length === 0 && (
                                            <div className="text-center p-10 text-slate-400 font-bold border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50">目前無往來紀錄</div>
                                        )}
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* ========================================== */}
            {/* Tab 4: 行家來往 (Partner Ledger) — iPhone Duo 專屬防壓扁適配 */}
            {/* ========================================== */}
            {financeTab === 'partner' && isFullAccess && (() => {
                const allPartners = Array.from(new Set(ledgers.map(l => l.partner))).filter(Boolean).sort();
                
                let filteredPartners = allPartners.filter(p => p.toLowerCase().includes(partnerSearch.toLowerCase()));
                filteredPartners.sort((a, b) => {
                    const indexA = recentPartners.indexOf(a);
                    const indexB = recentPartners.indexOf(b);
                    if (indexA !== -1 && indexB !== -1) return indexA - indexB;
                    if (indexA !== -1) return -1;
                    if (indexB !== -1) return 1;
                    return a.localeCompare(b);
                });

                const handleSelectPartner = (p: string) => {
                    setSelectedPartner(p);
                    setRecentPartners(prev => [p, ...prev.filter(x => x !== p)]);
                };

                const partnerHistory = ledgers.filter(l => l.partner === selectedPartner).sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime());
                const partnerBalance = roundMoney(partnerHistory.reduce((sum, l) => sum + (l.type === 'receivable' ? Number(l.amount) : -Number(l.amount)), 0));

                let displayPartnerHistory = partnerHistory;
                if (isPartnerDateFilter) {
                    displayPartnerHistory = partnerHistory.filter(l => l.date >= partnerStart && l.date <= partnerEnd);
                }
                const periodIn = roundMoney(displayPartnerHistory.filter(l => l.type === 'receivable').reduce((sum, l) => sum + Number(l.amount), 0));
                const periodOut = roundMoney(displayPartnerHistory.filter(l => l.type === 'payable').reduce((sum, l) => sum + Number(l.amount), 0));

                return (
                <div className="flex-1 flex flex-col md:flex-row overflow-hidden bg-white rounded-2xl shadow-sm border border-slate-200 animate-fade-in">
                    <div className="w-full md:w-80 [.is-iphone-duo_&]:w-56 bg-slate-50 border-b md:border-b-0 md:border-r border-slate-200 flex flex-col flex-none">
                        <div className="p-3 md:p-4 [.is-iphone-duo_&]:p-2.5 border-b border-slate-200 bg-white">
                            <h3 className="font-bold text-slate-700 flex items-center mb-3 [.is-iphone-duo_&]:mb-2 [.is-iphone-duo_&]:text-sm"><Users size={18} className="mr-2 text-amber-500"/> 行家/夥伴名單</h3>
                            <div className="flex gap-2">
                                <div className="relative flex-1">
                                    <Search size={14} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"/>
                                    <input value={partnerSearch} onChange={e => setPartnerSearch(e.target.value)} placeholder="搜尋名稱..." className="w-full pl-8 pr-3 py-2 [.is-iphone-duo_&]:py-1.5 border border-slate-200 rounded-lg text-xs outline-none focus:ring-2 ring-amber-200"/>
                                </div>
                                <button onClick={() => {
                                    const name = prompt('請輸入新行家名稱：');
                                    if (name && name.trim()) setSelectedPartner(name.trim());
                                }} className="bg-amber-500 text-white px-3 py-2 [.is-iphone-duo_&]:px-2.5 [.is-iphone-duo_&]:py-1.5 rounded-lg text-xs font-bold hover:bg-amber-600 whitespace-nowrap">
                                    + 新增
                                </button>
                            </div>
                        </div>
                        <div className="flex overflow-x-auto md:flex-col md:overflow-y-auto p-2 gap-2 md:gap-0 md:space-y-1 scrollbar-hide flex-none md:flex-1 [.is-iphone-duo_&]:pb-16">
                            {/* 顯示剛新增但還沒有紀錄的行家 */}
                            {selectedPartner && !filteredPartners.includes(selectedPartner) && (
                                <div onClick={() => handleSelectPartner(selectedPartner)} className="p-2 md:p-3 [.is-iphone-duo_&]:p-2 rounded-xl cursor-pointer transition-all flex flex-col gap-1 bg-amber-100 border border-amber-300 shadow-sm">
                                    <span className="font-bold text-sm text-amber-900 truncate">{selectedPartner}</span>
                                    <span className="text-[10px] w-fit font-mono font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">結餘 $0</span>
                                </div>
                            )}

                            {filteredPartners.map((partner, idx) => {
                                const pLedgers = ledgers.filter(l => l.partner === partner);
                                const pBalance = roundMoney(pLedgers.reduce((sum, l) => sum + (l.type === 'receivable' ? Number(l.amount) : -Number(l.amount)), 0));
                                return (
                                    <div key={idx} onClick={() => handleSelectPartner(partner)} className={`p-2 md:p-3 [.is-iphone-duo_&]:p-2 rounded-xl cursor-pointer transition-all flex flex-col gap-1 flex-shrink-0 min-w-[160px] md:min-w-0 ${selectedPartner === partner ? 'bg-amber-100 border border-amber-300 shadow-sm' : 'bg-white md:bg-transparent hover:bg-white border border-slate-200 md:border-transparent hover:border-slate-200'}`}>
                                        <div className="flex justify-between items-center w-full">
                                            <span className={`font-bold text-sm truncate ${selectedPartner === partner ? 'text-amber-900' : 'text-slate-700'}`}>{partner}</span>
                                            {selectedPartner === partner && isFullAccess && (
                                                <button onClick={(e) => { e.stopPropagation(); promptRenamePartner(partner); }} className="text-amber-600 hover:text-amber-800 bg-amber-50 hover:bg-amber-200 p-1.5 rounded transition-colors" title="重新命名或合併">
                                                    <Edit size={14} />
                                                </button>
                                            )}
                                        </div>
                                        {pBalance !== 0 && <span className={`text-[10px] w-fit font-mono font-bold px-1.5 py-0.5 rounded ${pBalance > 0 ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{pBalance > 0 ? '欠我們 ' : '我們欠 '}${Math.abs(pBalance).toLocaleString()}</span>}
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    {/* ★ iPhone Duo 專屬：右側改為整欄可滾動，避免明細區被上下夾死 */}
                    <div className="flex-1 flex flex-col relative bg-white overflow-hidden [.is-iphone-duo_&]:overflow-y-auto">
                        {!selectedPartner ? (
                            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-10 hidden md:flex">
                                <Briefcase size={48} className="mb-4 opacity-30 text-amber-500"/>
                                <h3 className="text-lg font-bold text-slate-600 mb-1">請選擇左/上方行家</h3>
                            </div>
                        ) : (
                            <>
                                <div className="p-4 md:p-6 [.is-iphone-duo_&]:p-3 bg-slate-900 text-white flex flex-col lg:flex-row justify-between items-start lg:items-center flex-none shadow-md z-10 gap-4 [.is-iphone-duo_&]:gap-2">
                                    <div>
                                        <h3 className="text-2xl [.is-iphone-duo_&]:text-lg font-black tracking-wide mb-1">{selectedPartner}</h3>
                                        <p className="text-xs text-slate-400">行家往來對帳單</p>
                                    </div>
                                    
                                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 [.is-iphone-duo_&]:gap-2 w-full lg:w-auto">
                                        <div className="flex items-center gap-2 bg-slate-800/50 border border-slate-700 p-1.5 [.is-iphone-duo_&]:p-1 rounded-lg w-full sm:w-auto">
                                            <label className="flex items-center text-[10px] font-bold text-slate-300 cursor-pointer ml-1 whitespace-nowrap">
                                                <input type="checkbox" checked={isPartnerDateFilter} onChange={(e) => setIsPartnerDateFilter(e.target.checked)} className="mr-1.5 accent-blue-500"/>區間
                                            </label>
                                            <div className={`flex items-center gap-1 transition-opacity ${!isPartnerDateFilter ? 'opacity-30 pointer-events-none' : 'opacity-100'}`}>
                                                <input type="date" value={partnerStart} onChange={e => { setPartnerStart(e.target.value); setIsPartnerDateFilter(true); }} className="w-full border-b border-slate-600 p-1 text-xs outline-none bg-transparent cursor-pointer text-white" />
                                                <span className="text-slate-500 text-xs px-1">至</span>
                                                <input type="date" value={partnerEnd} onChange={e => { setPartnerEnd(e.target.value); setIsPartnerDateFilter(true); }} className="w-full border-b border-slate-600 p-1 text-xs outline-none bg-transparent cursor-pointer text-white" />
                                            </div>
                                        </div>
                                        
                                        <button onClick={executePartnerPrint} className="w-full sm:w-auto justify-center bg-slate-700 hover:bg-slate-600 px-3 py-1.5 rounded text-[10px] font-bold transition-colors flex items-center border border-slate-500 whitespace-nowrap">
                                            <Printer size={12} className="mr-1.5"/> 輸出對數單
                                        </button>
                                    </div>

                                    <div className="text-right flex flex-col md:items-end w-full lg:w-auto border-t lg:border-t-0 border-slate-700 pt-3 lg:pt-0 [.is-iphone-duo_&]:pt-2">
                                        <div className="flex justify-between lg:justify-end items-center w-full gap-4">
                                            <div className="text-left lg:text-right">
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">目前總結餘 (Balance)</p>
                                                <span className={`text-2xl lg:text-3xl [.is-iphone-duo_&]:text-xl font-black font-mono ${partnerBalance > 0 ? 'text-green-400' : (partnerBalance < 0 ? 'text-red-400' : 'text-slate-300')}`}>{partnerBalance === 0 ? '$0' : `${partnerBalance > 0 ? '+' : '-'}$${Math.abs(partnerBalance).toLocaleString()}`}</span>
                                            </div>
                                            <div className="flex flex-col gap-2 [.is-iphone-duo_&]:gap-1.5">
                                                <button onClick={handleSyncFromVehicles} className="bg-indigo-500/20 text-indigo-100 hover:bg-indigo-500/40 px-3 py-1.5 rounded text-[10px] font-bold transition-colors border border-indigo-400/30 flex items-center justify-center whitespace-nowrap">
                                                    <RefreshCw size={12} className="mr-1"/> 掃描車輛未付
                                                </button>
                                                {partnerBalance !== 0 && <button onClick={handleSettleBalance} className="bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded text-[10px] font-bold transition-colors whitespace-nowrap">一鍵結清</button>}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex-1 [.is-iphone-duo_&]:min-h-[260px] overflow-y-auto p-3 md:p-6 [.is-iphone-duo_&]:p-3 bg-slate-50">
                                    <div className="space-y-3 [.is-iphone-duo_&]:space-y-2">
                                        {displayPartnerHistory.map(l => {
                                            const isSystemAuto = !!l.sourceModule;
                                            return (
                                                <div key={l.id} className={`flex flex-col md:flex-row justify-between items-start md:items-center p-4 [.is-iphone-duo_&]:p-3 bg-white rounded-xl border shadow-sm transition-colors group ${isSystemAuto ? 'border-blue-200 hover:border-blue-400 bg-blue-50/10' : 'border-slate-200 hover:border-amber-300'}`}>
                                                    <div className="flex items-center gap-4">
                                                        <div className={`w-10 h-10 rounded-full flex items-center justify-center font-black flex-shrink-0 ${l.type === 'receivable' ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>{l.type === 'receivable' ? '入' : '出'}</div>
                                                        <div>
                                                            <div className="font-bold text-slate-800 flex items-center flex-wrap gap-2">
                                                                {l.note || '-'}
                                                                {isSystemAuto && <span className="text-[9px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded border border-blue-200 whitespace-nowrap" title="此紀錄由車輛系統自動連動產生">🤖 系統連動</span>}
                                                            </div>
                                                            <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                                                                <span className="font-mono">{l.date}</span>
                                                                <span className="hidden sm:inline">• {l.createdBy} 記錄</span>
                                                                {l.method && (
                                                                    <span className="pl-2 border-l border-slate-300 flex items-center gap-1">
                                                                        方式: <span className="font-bold text-slate-600">{l.method === 'Transfer' ? '轉帳' : l.method === 'Cheque' ? '支票' : l.method === 'Cash' ? '現金' : l.method === 'Offset' ? '對數抵銷' : '-'}</span>
                                                                        {l.refNo && <span className="text-[10px] bg-slate-100 px-1.5 py-0.5 rounded font-mono border border-slate-200 max-w-[100px] truncate">#{l.refNo}</span>}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="text-right flex items-center justify-between md:justify-end gap-4 w-full md:w-auto mt-3 md:mt-0 pt-3 md:pt-0 border-t md:border-0 border-slate-100">
                                                        <span className={`text-lg font-black font-mono ${l.type === 'receivable' ? 'text-green-600' : 'text-red-600'}`}>{l.type === 'receivable' ? '+' : '-'}${Number(l.amount).toLocaleString()}</span>
                                                        <button 
                                                            onClick={() => handleDeleteLedgerRecord(l.id)} 
                                                            className={`opacity-100 md:opacity-0 group-hover:opacity-100 p-2 rounded-lg transition-all ${isSystemAuto ? 'text-red-300 hover:text-red-600 hover:bg-red-50 bg-slate-50 md:bg-transparent' : 'text-slate-400 hover:text-red-500 hover:bg-red-50 bg-slate-50 md:bg-transparent'}`} 
                                                            title={isSystemAuto ? "強制刪除系統連動紀錄" : "刪除此紀錄"}
                                                        >
                                                            <Trash2 size={16}/>
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                        {displayPartnerHistory.length === 0 && (
                                            <div className="text-center p-10 text-slate-400 font-bold border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50">此區間尚無紀錄</div>
                                        )}
                                    </div>
                                </div>
                                
                                <form onSubmit={handleAddLedgerRecord} className="p-4 [.is-iphone-duo_&]:p-2.5 [.is-iphone-duo_&]:pb-20 bg-white border-t border-slate-200 flex-none shadow-[0_-5px_15px_rgba(0,0,0,0.03)] z-10">
                                    <div className="flex flex-col gap-3 [.is-iphone-duo_&]:gap-2">
                                        <div className="flex flex-col sm:flex-row gap-3 [.is-iphone-duo_&]:gap-2 items-center">
                                            <input type="date" value={newLedger.date} onChange={e => setNewLedger({...newLedger, date: e.target.value})} className="w-full sm:w-36 p-2.5 [.is-iphone-duo_&]:p-1.5 [.is-iphone-duo_&]:text-xs border rounded-lg text-sm font-bold text-slate-700 outline-none" required />
                                            <select value={newLedger.type} onChange={e => setNewLedger({...newLedger, type: e.target.value})} className="w-full sm:w-48 p-2.5 [.is-iphone-duo_&]:p-1.5 [.is-iphone-duo_&]:text-xs border rounded-lg text-sm font-bold outline-none bg-slate-50 cursor-pointer">
                                                <option value="receivable" className="text-green-700">🟢 我方應收 (借出/收佣)</option>
                                                <option value="payable" className="text-red-700">🔴 我方應付 (找數/墊支)</option>
                                            </select>
                                            <div className="flex items-center bg-white border rounded-lg overflow-hidden w-full focus-within:ring-2 ring-amber-200">
                                                <span className="pl-3 text-slate-400 font-bold">$</span>
                                                <input type="text" placeholder="金額" value={newLedger.amount} onChange={e => setNewLedger({...newLedger, amount: formatNumberInput(e.target.value)})} className="w-full p-2.5 [.is-iphone-duo_&]:p-1.5 [.is-iphone-duo_&]:text-xs outline-none text-right font-mono font-black text-slate-800" required />
                                            </div>
                                        </div>
                                        <div className="flex flex-col sm:flex-row gap-3 [.is-iphone-duo_&]:gap-2 items-center">
                                            <select value={newLedger.method} onChange={e => setNewLedger({...newLedger, method: e.target.value})} className="w-full sm:w-36 p-2.5 [.is-iphone-duo_&]:p-1.5 [.is-iphone-duo_&]:text-xs border rounded-lg text-sm font-bold outline-none bg-slate-50 cursor-pointer">
                                                <option value="Transfer">🏦 銀行轉帳</option>
                                                <option value="Cheque">🧾 支票</option>
                                                <option value="Cash">💵 現金</option>
                                                <option value="Offset">🔄 對數抵銷</option>
                                            </select>
                                            {newLedger.method === 'Cheque' && (
                                                <input type="text" placeholder="支票號碼..." value={newLedger.refNo} onChange={e => setNewLedger({...newLedger, refNo: e.target.value})} className="w-full sm:w-32 p-2.5 [.is-iphone-duo_&]:p-1.5 [.is-iphone-duo_&]:text-xs border border-purple-200 rounded-lg text-sm font-mono outline-none focus:ring-2 ring-purple-200 bg-purple-50" />
                                            )}
                                            <input type="text" placeholder="說明備註 (例如：結清某某車款)..." value={newLedger.note} onChange={e => setNewLedger({...newLedger, note: e.target.value})} className="flex-1 w-full p-2.5 [.is-iphone-duo_&]:p-1.5 [.is-iphone-duo_&]:text-xs border rounded-lg text-sm outline-none focus:ring-2 ring-amber-200" required />
                                            <button type="submit" className="w-full sm:w-32 bg-amber-500 text-white font-bold px-6 py-2.5 [.is-iphone-duo_&]:px-3 [.is-iphone-duo_&]:py-1.5 [.is-iphone-duo_&]:text-xs rounded-lg shadow-md hover:bg-amber-600 active:scale-95 transition-all">記帳入庫</button>
                                        </div>
                                    </div>
                                </form>
                            </>
                        )}
                    </div>
                </div>
            );
            })()}

            {/* ========================================== */}
            {/* Tab 5: 資金池/墊資結算 (Lender Statements) */}
            {/* ========================================== */}
            {financeTab === 'lender' && isFullAccess && (() => {
                const lendersSet = new Set<string>();
                inventory.forEach((v: any) => {
                    if (v.financingRecords && Array.isArray(v.financingRecords)) {
                        v.financingRecords.forEach((f: any) => {
                            const name = f.lenderName?.trim();
                            if (name) lendersSet.add(name);
                        });
                    }
                });
                const lendersList = Array.from(lendersSet).sort();
                
                let activePrincipalTotal = 0;
                let currentMonthInterest = 0;
                let lenderHistory: any[] = [];
                const currentMonthPrefix = new Date().toISOString().split('T')[0].substring(0, 7); 

                if (selectedLender) {
                    inventory.forEach((v: any) => {
                        (v.financingRecords || []).forEach((f: any) => {
                            if (f.lenderName === selectedLender) {
                                if (f.status === 'Active') {
                                    activePrincipalTotal = roundMoney(activePrincipalTotal + Number(f.principal || 0));
                                }
                                if (f.status === 'Settled' && f.endDate?.startsWith(currentMonthPrefix)) {
                                    currentMonthInterest = roundMoney(currentMonthInterest + Number(f.actualInterest || 0));
                                }
                                lenderHistory.push({
                                    vehicleId: v.id,
                                    regMark: v.regMark || '未出牌',
                                    make: v.make,
                                    model: v.model,
                                    ...f
                                });
                            }
                        });
                    });
                    lenderHistory.sort((a, b) => {
                        if (a.status === 'Active' && b.status === 'Settled') return -1;
                        if (a.status === 'Settled' && b.status === 'Active') return 1;
                        const dateA = new Date(a.endDate || a.startDate).getTime();
                        const dateB = new Date(b.endDate || b.startDate).getTime();
                        return dateB - dateA;
                    });
                }

                return (
                    <div className="flex-1 flex flex-col md:flex-row overflow-hidden bg-white rounded-2xl shadow-sm border border-slate-200 animate-fade-in">
                        <div className="w-full md:w-80 [.is-iphone-duo_&]:w-56 bg-slate-50 border-b md:border-b-0 md:border-r border-slate-200 flex flex-col flex-none">
                            <div className="p-3 md:p-4 [.is-iphone-duo_&]:p-2.5 border-b border-slate-200 bg-white">
                                <h3 className="font-bold text-slate-700 flex items-center mb-3 [.is-iphone-duo_&]:mb-1 [.is-iphone-duo_&]:text-sm"><DollarSign size={18} className="mr-2 text-pink-600"/> 資金池 / 金主名單</h3>
                            </div>
                            <div className="flex overflow-x-auto md:flex-col md:overflow-y-auto p-2 gap-2 md:gap-0 md:space-y-1 scrollbar-hide flex-none md:flex-1 [.is-iphone-duo_&]:pb-16">
                                {lendersList.map((lender: string, idx: number) => (
                                    <div key={idx} onClick={() => setSelectedLender(lender)} className={`p-2 md:p-3 [.is-iphone-duo_&]:p-2 rounded-xl cursor-pointer transition-all font-bold text-sm flex-shrink-0 min-w-[140px] md:min-w-0 text-center md:text-left ${selectedLender === lender ? 'bg-pink-100 border border-pink-300 shadow-sm text-pink-900' : 'bg-white md:bg-transparent hover:bg-white border border-slate-200 md:border-transparent hover:border-slate-200 text-slate-700'}`}>
                                        {lender}
                                    </div>
                                ))}
                                {lendersList.length === 0 && <div className="text-xs text-slate-400 p-4 text-center">尚未在設定中新增墊資方</div>}
                            </div>
                        </div>

                        <div className="flex-1 flex flex-col relative bg-white overflow-hidden [.is-iphone-duo_&]:overflow-y-auto">
                            {!selectedLender ? (
                                <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-10 hidden md:flex">
                                    <DollarSign size={48} className="mb-4 opacity-30 text-pink-500"/>
                                    <h3 className="text-lg font-bold text-slate-600 mb-1">請選擇左/上方金主</h3>
                                    <p className="text-xs">系統將自動統整該金主名下的所有本金與利息</p>
                                </div>
                            ) : (
                                <>
                                    <div className="p-4 md:p-6 [.is-iphone-duo_&]:p-3 bg-slate-900 text-white flex flex-col md:flex-row justify-between items-start md:items-center flex-none shadow-md z-10 gap-4 [.is-iphone-duo_&]:gap-2">
                                        <div>
                                            <h3 className="text-2xl [.is-iphone-duo_&]:text-lg font-black tracking-wide mb-1">{selectedLender}</h3>
                                            <p className="text-xs text-slate-400">資金池佔用與利息月結單</p>
                                        </div>
                                        <div className="flex flex-row md:flex-col lg:flex-row gap-6 [.is-iphone-duo_&]:gap-3 text-left md:text-right w-full md:w-auto justify-between border-t md:border-t-0 border-slate-700 pt-3 md:pt-0">
                                            <div>
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">現時動用本金 (Active Principal)</p>
                                                <span className="text-2xl [.is-iphone-duo_&]:text-lg font-black font-mono text-blue-400">{formatCurrency(activePrincipalTotal)}</span>
                                            </div>
                                            <div>
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">本月結算利息 (This Month Interest)</p>
                                                <span className="text-2xl [.is-iphone-duo_&]:text-lg font-black font-mono text-pink-400">{formatCurrency(currentMonthInterest)}</span>
                                            </div>
                                        </div>
                                    </div>
                                    
                                    <div className="flex-1 [.is-iphone-duo_&]:min-h-[260px] overflow-y-auto p-3 md:p-6 [.is-iphone-duo_&]:p-3 [.is-iphone-duo_&]:pb-20 bg-slate-50">
                                        <div className="space-y-4 [.is-iphone-duo_&]:space-y-2.5">
                                            {lenderHistory.map((f, idx) => (
                                                <div key={idx} className={`flex flex-col md:flex-row justify-between p-4 [.is-iphone-duo_&]:p-3 bg-white rounded-xl border shadow-sm transition-colors ${f.status === 'Active' ? 'border-blue-200 hover:border-blue-300' : 'border-slate-200 hover:border-pink-300'}`}>
                                                    <div className="flex items-start gap-4">
                                                        <div className={`w-10 h-10 md:w-12 md:h-12 rounded-full flex items-center justify-center font-black flex-shrink-0 ${f.status === 'Active' ? 'bg-blue-100 text-blue-600' : 'bg-slate-100 text-slate-500'}`}>
                                                            {f.status === 'Active' ? '計息' : '結算'}
                                                        </div>
                                                        <div>
                                                            <div className="font-bold text-slate-800 text-sm md:text-base flex flex-wrap items-center gap-2">{f.make} {f.model} <span className="text-xs bg-slate-100 px-2 py-0.5 rounded border text-slate-600 font-mono">{f.regMark}</span></div>
                                                            <div className="text-xs text-slate-500 font-mono mt-1">
                                                                起息: {f.startDate} {f.status === 'Settled' && `| 結算: ${f.endDate} (${f.actualDays}天)`}
                                                            </div>
                                                            <div className="text-[11px] font-bold text-slate-400 mt-1 uppercase">年利率: {f.annualRate}%</div>
                                                        </div>
                                                    </div>
                                                    
                                                    <div className="text-left md:text-right mt-4 md:mt-0 flex flex-row md:flex-col justify-between md:justify-center border-t md:border-0 border-slate-100 pt-3 md:pt-0">
                                                        <div>
                                                            <div className="text-[10px] uppercase font-bold text-slate-400">融資本金</div>
                                                            <div className="text-lg font-black font-mono text-slate-700">{formatCurrency(f.principal)}</div>
                                                        </div>
                                                        {f.status === 'Settled' && (
                                                            <div className="mt-0 md:mt-2 text-right">
                                                                <div className="text-[10px] uppercase font-bold text-pink-500">已產生利息</div>
                                                                <div className="text-xl font-black font-mono text-pink-600">+{formatCurrency(f.actualInterest)}</div>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                            {lenderHistory.length === 0 && (
                                                <div className="text-center p-10 text-slate-400 font-bold border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50">該墊資方目前沒有任何融資紀錄。</div>
                                            )}
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                );
            })()}

            {/* ========================================== */}
            {/* Tab 6: 會計帳目 (Accounting) — iPhone Duo 允許整區滾動 + 表格保底高度 */}
            {/* ========================================== */}
            {financeTab === 'accounting' && isFullAccess && (
                <div className="flex-1 flex flex-col bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden [.is-iphone-duo_&]:overflow-y-auto [.is-iphone-duo_&]:pb-16 animate-fade-in">
                    
                    {/* 控制列 (Filters) */}
                    <div className="p-4 [.is-iphone-duo_&]:p-2.5 border-b border-slate-200 bg-slate-50 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 [.is-iphone-duo_&]:gap-2 flex-none">
                        <div>
                            <h3 className="font-bold text-slate-800 text-lg [.is-iphone-duo_&]:text-base flex items-center"><Receipt size={20} className="mr-2 text-emerald-600"/> 會計流水帳 (Cashbook)</h3>
                            <p className="text-xs text-slate-500 mt-1 [.is-iphone-duo_&]:hidden">系統自動聚合所有已收/已付的現金流，供對帳使用。</p>
                        </div>
                        
                        <div className="flex flex-wrap items-center gap-3 [.is-iphone-duo_&]:gap-2 w-full lg:w-auto">
                            <div className="flex items-center bg-white border border-slate-200 rounded-lg overflow-hidden w-full sm:w-auto">
                                <select value={accFilterType} onChange={e => setAccFilterType(e.target.value as any)} className="bg-transparent text-xs font-bold text-slate-700 py-2 px-3 [.is-iphone-duo_&]:py-1.5 outline-none cursor-pointer border-r border-slate-200">
                                    <option value="All">全部 (All)</option>
                                    <option value="IN">只看收入 (IN)</option>
                                    <option value="OUT">只看支出 (OUT)</option>
                                </select>
                                <div className="relative flex-1">
                                    <Search size={14} className="absolute left-2 top-1/2 transform -translate-y-1/2 text-slate-400"/>
                                    <input value={accSearchTerm} onChange={e => setAccSearchTerm(e.target.value)} placeholder="搜尋摘要/車牌..." className="bg-transparent text-xs py-2 [.is-iphone-duo_&]:py-1.5 pl-7 pr-3 outline-none w-full md:w-48"/>
                                </div>
                            </div>

                            <div className="flex items-center gap-2 bg-white border border-slate-200 p-1 rounded-lg w-full sm:w-auto">
                                <label className="flex items-center text-[10px] font-bold text-gray-700 cursor-pointer ml-2 whitespace-nowrap">
                                    <input type="checkbox" checked={isDateFilterEnabled} onChange={(e) => setIsDateFilterEnabled(e.target.checked)} className="mr-1.5 accent-emerald-600"/>鎖定區間
                                </label>
                                <div className={`flex items-center gap-1 transition-opacity ${!isDateFilterEnabled ? 'opacity-40 pointer-events-none' : 'opacity-100'} flex-1`}>
                                    <input type="date" value={reportStartDate} onChange={e => { setReportStartDate(e.target.value); setIsDateFilterEnabled(true); }} className="w-full border-b border-gray-200 p-1 text-xs outline-none bg-transparent cursor-pointer" />
                                    <span className="text-gray-400 text-xs px-1">至</span>
                                    <input type="date" value={reportEndDate} onChange={e => { setReportEndDate(e.target.value); setIsDateFilterEnabled(true); }} className="w-full border-b border-gray-200 p-1 text-xs outline-none bg-transparent cursor-pointer" />
                                </div>
                            </div>

                            <button onClick={exportAccountingCSV} className="w-full lg:w-auto justify-center bg-emerald-600 text-white px-4 py-2 [.is-iphone-duo_&]:py-1.5 rounded-lg font-bold text-xs shadow-md hover:bg-emerald-700 active:scale-95 transition-all flex items-center ml-auto lg:ml-0">
                                <DownloadCloud size={14} className="mr-1.5"/> 匯出 CSV
                            </button>
                        </div>
                    </div>

                    {/* 流水帳表格 (自適應寬度，免左右滾動) */}
                    <div className="flex-1 [.is-iphone-duo_&]:min-h-[300px] w-full overflow-y-auto overflow-x-hidden bg-white relative scrollbar-thin scrollbar-thumb-slate-300">
                        <table className="w-full table-fixed text-left text-xs border-collapse">
                            <thead className="bg-slate-100 text-slate-600 sticky top-0 z-10 shadow-sm">
                                <tr>
                                    <th className="py-2.5 pl-3 pr-1 w-8 text-center"><CheckSquare size={14} className="text-slate-400 inline"/></th>
                                    <th className="py-2.5 px-1.5 w-[82px]">日期</th>
                                    <th className="py-2.5 px-1.5 w-[84px]">類別</th>
                                    <th className="py-2.5 px-1.5 w-[86px]">對象/車牌</th>
                                    <th className="py-2.5 px-1.5">摘要</th>
                                    <th className="py-2.5 px-1.5 w-[110px]">方式 / 備註</th>
                                    <th className="py-2.5 px-1.5 w-[96px] text-right text-emerald-700">收入 (IN)</th>
                                    <th className="py-2.5 px-1.5 w-[96px] text-right text-red-700">支出 (OUT)</th>
                                    <th className="py-2.5 pl-1 pr-3 w-[54px] text-center">操作</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {filteredAccLedger.map((l: any, idx: number) => {
                                    // 精簡類別顯示名稱，避免撐寬表格
                                    const shortCat = (l.category || '').split(' (')[0];
                                    return (
                                        <tr key={idx} className="hover:bg-emerald-50/30 transition-colors group">
                                            <td className="py-2 pl-3 pr-1 text-center">
                                                <input type="checkbox" className="w-3.5 h-3.5 accent-emerald-500 cursor-pointer" onChange={(e) => {
                                                    const row = e.target.closest('tr');
                                                    if(e.target.checked) row?.classList.add('opacity-40', 'bg-slate-50');
                                                    else row?.classList.remove('opacity-40', 'bg-slate-50');
                                                }} title="對帳用"/>
                                            </td>
                                            <td className="py-2 px-1.5 font-mono text-slate-500 text-[11px] whitespace-nowrap">{l.date}</td>
                                            <td className="py-2 px-1.5">
                                                <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold border truncate max-w-full ${l.category.includes('營業收入') ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : l.category.includes('進貨成本') ? 'bg-red-50 text-red-700 border-red-200' : l.category.includes('營運開支') ? 'bg-orange-50 text-orange-700 border-orange-200' : 'bg-slate-100 text-slate-700 border-slate-200'}`} title={l.category}>
                                                    {shortCat}
                                                </span>
                                            </td>
                                            <td className="py-2 px-1.5 font-bold text-slate-700 truncate" title={l.ref}>{l.ref}</td>
                                            <td className="py-2 px-1.5 text-slate-600 truncate" title={l.desc}>{l.desc}</td>
                                            <td className="py-2 px-1.5">
                                                <div className="flex flex-col min-w-0">
                                                    {l.method ? <span className="bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded text-[10px] font-bold border border-slate-200 w-fit leading-tight">{l.method}</span> : null}
                                                    {l.remark && <span className="text-slate-400 text-[10px] truncate mt-0.5" title={l.remark}>{l.remark}</span>}
                                                </div>
                                            </td>
                                            <td className="py-2 px-1.5 text-right font-mono font-bold text-emerald-600 bg-emerald-50/10 whitespace-nowrap">
                                                {l.type === 'IN' ? formatCurrency(l.amount) : ''}
                                            </td>
                                            <td className="py-2 px-1.5 text-right font-mono font-bold text-red-600 bg-red-50/10 whitespace-nowrap">
                                                {l.type === 'OUT' ? formatCurrency(l.amount) : ''}
                                            </td>
                                            <td className="py-2 pl-1 pr-3 text-center">
                                                <div className="flex items-center justify-center gap-0.5 opacity-100 md:opacity-0 group-hover:opacity-100 transition-opacity">
                                                    <button onClick={() => handleGlobalEdit(l)} className="text-slate-400 hover:text-blue-500 hover:bg-blue-50 p-1 rounded transition-colors" title="編輯"><Edit size={13}/></button>
                                                    <button onClick={() => handleGlobalDelete(l)} className="text-slate-400 hover:text-red-500 hover:bg-red-50 p-1 rounded transition-colors" title="刪除"><Trash2 size={13}/></button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                                {filteredAccLedger.length === 0 && <tr><td colSpan={9} className="p-12 text-center text-slate-400">目前沒有符合條件的紀錄</td></tr>}
                            </tbody>
                            <tfoot className="sticky bottom-0 bg-slate-50 font-bold border-t-2 border-slate-300 shadow-[0_-5px_15px_rgba(0,0,0,0.05)]">
                                <tr>
                                    <td colSpan={6} className="py-2.5 px-3 text-right text-slate-600 text-xs">
                                        區間淨現金流: <span className={`font-mono font-black ml-1 mr-4 ${filteredTotalIn - filteredTotalOut >= 0 ? 'text-blue-700' : 'text-orange-600'}`}>{formatCurrency(roundMoney(filteredTotalIn - filteredTotalOut))}</span>
                                        <span className="text-slate-400 uppercase tracking-wider">總計:</span>
                                    </td>
                                    <td className="py-2.5 px-1.5 text-right text-xs font-black font-mono text-emerald-600 whitespace-nowrap">{formatCurrency(filteredTotalIn)}</td>
                                    <td className="py-2.5 px-1.5 text-right text-xs font-black font-mono text-red-600 whitespace-nowrap">{formatCurrency(filteredTotalOut)}</td>
                                    <td className="py-2.5 pr-3"></td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </div>
            )}

            {/* ========================================== */}
            {/* Tab 7: 資金預算沙盤 (Capital Sandbox) */}
            {/* ========================================== */}
            {financeTab === 'capital' && isFullAccess && (() => {
                const principal = roundMoney(Number(capPrincipal.replace(/,/g, '')) || 0);
                const upfrontFee = roundMoney(principal * (capFee / 100));
                const upfrontInterest = roundMoney(principal * (capInterest / 100));
                const usableCash = roundMoney(principal - upfrontFee - upfrontInterest);
                
                const totalInterest = roundMoney(principal * (capInterest / 100) * capYears);
                const totalCost = roundMoney(upfrontFee + totalInterest);
                
                const breakEvenYield = usableCash > 0 ? (totalCost / usableCash / capYears) * 100 : 0;

                const valUsedCar = roundMoney(usableCash * (allocUsedCar / 100));
                const valLimited = roundMoney(usableCash * (allocLimited / 100));
                const valRental = roundMoney(usableCash * (allocRental / 100));

                const retUsedCar = roundMoney(valUsedCar * (yieldUsedCar / 100));
                const retLimited = roundMoney(valLimited * (yieldLimited / 100));
                const retRental = roundMoney(valRental * (yieldRental / 100));
                
                const totalAnnualReturn = roundMoney(retUsedCar + retLimited + retRental);
                const blendedYield = usableCash > 0 ? (totalAnnualReturn / usableCash) * 100 : 0;
                const netAnnualProfit = roundMoney(totalAnnualReturn - (principal * (capInterest / 100)) - (upfrontFee / capYears));

                return (
                    <div className="flex-1 flex flex-col bg-slate-50 rounded-2xl shadow-sm border border-slate-200 overflow-y-auto animate-fade-in p-4 md:p-6 [.is-iphone-duo_&]:p-3 [.is-iphone-duo_&]:pb-20 space-y-6 [.is-iphone-duo_&]:space-y-4">
                        
                        <div className="bg-purple-900 text-white p-6 [.is-iphone-duo_&]:p-4 rounded-2xl shadow-lg relative overflow-hidden">
                            <div className="absolute -right-10 -top-10 w-48 h-48 bg-purple-600/30 rounded-full blur-3xl"></div>
                            <h3 className="text-xl [.is-iphone-duo_&]:text-base font-black mb-2 flex items-center"><DollarSign className="mr-2 text-yellow-400"/> 資金成本與槓桿模擬器 (Capital Sandbox)</h3>
                            <p className="text-sm [.is-iphone-duo_&]:text-xs text-purple-200 max-w-2xl">計算包含「先扣利息與手續費」的真實資金成本，並將可用現金流分配至三大業務板塊，模擬您的年度預期回報與風險。</p>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 [.is-iphone-duo_&]:gap-4">
                            <div className="bg-white p-5 [.is-iphone-duo_&]:p-4 rounded-2xl border border-slate-200 shadow-sm space-y-5">
                                <h4 className="font-bold text-slate-800 text-lg border-b pb-2">1. 外部資金結構 (Capital Structure)</h4>
                                
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 mb-1">申請總額 (Principal HKD)</label>
                                        <input type="text" value={formatNumberInput(capPrincipal)} onChange={e => setCapPrincipal(e.target.value.replace(/,/g, ''))} className="w-full text-2xl font-black font-mono text-slate-800 border-b-2 border-purple-300 outline-none focus:border-purple-600 p-1 bg-transparent"/>
                                    </div>
                                    <div className="grid grid-cols-3 gap-4">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-500 mb-1">年利率 (%)</label>
                                            <input type="number" value={capInterest} onChange={e => setCapInterest(Number(e.target.value))} className="w-full text-lg font-bold border rounded p-2 outline-none focus:ring-2 ring-purple-200"/>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-500 mb-1">一次性手續費 (%)</label>
                                            <input type="number" value={capFee} onChange={e => setCapFee(Number(e.target.value))} className="w-full text-lg font-bold border rounded p-2 outline-none focus:ring-2 ring-purple-200"/>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-500 mb-1">借款期 (年)</label>
                                            <input type="number" value={capYears} onChange={e => setCapYears(Number(e.target.value))} className="w-full text-lg font-bold border rounded p-2 outline-none focus:ring-2 ring-purple-200"/>
                                        </div>
                                    </div>
                                </div>

                                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                                    <div className="flex justify-between text-sm"><span className="text-slate-500">先扣手續費:</span><span className="font-mono text-red-500 font-bold">-{formatCurrency(upfrontFee)}</span></div>
                                    <div className="flex justify-between text-sm"><span className="text-slate-500">先扣首年利息:</span><span className="font-mono text-red-500 font-bold">-{formatCurrency(upfrontInterest)}</span></div>
                                    <div className="pt-2 border-t border-slate-200 flex justify-between items-center">
                                        <span className="font-bold text-slate-800">實際到手可用現金:</span>
                                        <span className="text-2xl font-black font-mono text-emerald-600">{formatCurrency(usableCash)}</span>
                                    </div>
                                </div>

                                <div className="bg-red-50 p-4 rounded-xl border border-red-200 flex justify-between items-center">
                                    <div>
                                        <div className="text-xs font-bold text-red-600 uppercase">損益兩平點 (Break-even Yield)</div>
                                        <div className="text-[10px] text-red-500/80 mt-0.5">這筆可用現金每年需賺取多少，才夠冚皮？</div>
                                    </div>
                                    <div className="text-2xl font-black text-red-700">{breakEvenYield.toFixed(2)}%</div>
                                </div>
                            </div>

                            <div className="bg-white p-5 [.is-iphone-duo_&]:p-4 rounded-2xl border border-slate-200 shadow-sm space-y-5">
                                <div className="flex justify-between items-center border-b pb-2">
                                    <h4 className="font-bold text-slate-800 text-lg">2. 資金池分配矩陣 (Allocation)</h4>
                                    <span className={`text-xs font-bold px-2 py-1 rounded ${allocUsedCar + allocLimited + allocRental === 100 ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700 animate-pulse'}`}>總分配: {allocUsedCar + allocLimited + allocRental}%</span>
                                </div>

                                <div className="p-3 bg-blue-50 border border-blue-100 rounded-xl">
                                    <div className="flex justify-between font-bold text-blue-800 text-sm mb-2"><span>A. 常規二手車及中港買賣 (高周轉)</span><span>{formatCurrency(valUsedCar)}</span></div>
                                    <div className="flex gap-4 items-center">
                                        <div className="flex-1"><label className="text-[10px] text-blue-600">分配比例 {allocUsedCar}%</label><input type="range" min="0" max="100" value={allocUsedCar} onChange={e=>setAllocUsedCar(Number(e.target.value))} className="w-full accent-blue-600"/></div>
                                        <div className="w-24"><label className="text-[10px] text-blue-600">預期年回報 %</label><input type="number" value={yieldUsedCar} onChange={e=>setYieldUsedCar(Number(e.target.value))} className="w-full p-1 text-sm border border-blue-300 rounded text-center font-bold"/></div>
                                    </div>
                                </div>

                                <div className="p-3 bg-amber-50 border border-amber-100 rounded-xl">
                                    <div className="flex justify-between font-bold text-amber-800 text-sm mb-2"><span>B. 限量版 Quota 買賣 (高利潤)</span><span>{formatCurrency(valLimited)}</span></div>
                                    <div className="flex gap-4 items-center">
                                        <div className="flex-1"><label className="text-[10px] text-amber-600">分配比例 {allocLimited}%</label><input type="range" min="0" max="100" value={allocLimited} onChange={e=>setAllocLimited(Number(e.target.value))} className="w-full accent-amber-500"/></div>
                                        <div className="w-24"><label className="text-[10px] text-amber-600">預期年回報 %</label><input type="number" value={yieldLimited} onChange={e=>setYieldLimited(Number(e.target.value))} className="w-full p-1 text-sm border border-amber-300 rounded text-center font-bold"/></div>
                                    </div>
                                </div>

                                <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-xl">
                                    <div className="flex justify-between font-bold text-emerald-800 text-sm mb-2"><span>C. 未來拓展：車輛出租 (穩定防守)</span><span>{formatCurrency(valRental)}</span></div>
                                    <div className="flex gap-4 items-center">
                                        <div className="flex-1"><label className="text-[10px] text-emerald-600">分配比例 {allocRental}%</label><input type="range" min="0" max="100" value={allocRental} onChange={e=>setAllocRental(Number(e.target.value))} className="w-full accent-emerald-500"/></div>
                                        <div className="w-24"><label className="text-[10px] text-emerald-600">預期年回報 %</label><input type="number" value={yieldRental} onChange={e=>setYieldRental(Number(e.target.value))} className="w-full p-1 text-sm border border-emerald-300 rounded text-center font-bold"/></div>
                                    </div>
                                </div>
                            </div>
                            
                            <div className="lg:col-span-2 bg-gradient-to-r from-slate-900 to-slate-800 p-6 [.is-iphone-duo_&]:p-4 rounded-2xl shadow-xl flex flex-col md:flex-row justify-between items-center text-white">
                                <div className="mb-4 md:mb-0 w-full md:w-auto">
                                    <div className="text-slate-400 font-bold text-sm uppercase tracking-widest mb-1">Portfolio Projection (投資組合預期)</div>
                                    <div className="text-3xl font-black text-white">{blendedYield.toFixed(2)}% <span className="text-sm text-slate-400 font-normal">混合年回報率</span></div>
                                </div>
                                <div className="flex gap-6 w-full md:w-auto justify-between md:justify-end border-t md:border-t-0 border-slate-700 pt-4 md:pt-0">
                                    <div className="text-right">
                                        <div className="text-slate-400 text-[10px] uppercase">預期每年總利潤</div>
                                        <div className="text-xl font-mono font-bold text-blue-400">{formatCurrency(totalAnnualReturn)}</div>
                                    </div>
                                    <div className="text-right">
                                        <div className="text-slate-400 text-[10px] uppercase">扣除資金成本後 <span className="text-emerald-400">真實純利</span></div>
                                        <div className={`text-2xl font-mono font-black ${netAnnualProfit > 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                                            {formatCurrency(netAnnualProfit)}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* ========================================== */}
            {/* Tab 8: 員工記帳與報銷中心 (Staff Ledger) */}
            {/* ========================================== */}
            {financeTab === 'staff' && (
                <div className="flex-1 flex flex-col md:flex-row overflow-hidden bg-white rounded-2xl shadow-sm border border-slate-200 animate-fade-in">
                    
                    {/* 左側：員工列表 */}
                    <div className="w-full md:w-80 [.is-iphone-duo_&]:w-56 bg-slate-50 border-b md:border-b-0 md:border-r border-slate-200 flex flex-col flex-none">
                        <div className="p-3 md:p-4 [.is-iphone-duo_&]:p-2.5 border-b border-slate-200 bg-white">
                            <h3 className="font-bold text-slate-700 flex items-center mb-1 [.is-iphone-duo_&]:text-sm"><User size={18} className="mr-2 text-blue-600"/> 員工報銷與記帳</h3>
                            <p className="text-xs text-slate-400 [.is-iphone-duo_&]:hidden">自動分發 (Fan-out) 至對應帳戶</p>
                        </div>
                        <div className="flex overflow-x-auto md:flex-col md:overflow-y-auto p-2 gap-2 md:gap-0 md:space-y-1 scrollbar-hide flex-none md:flex-1 [.is-iphone-duo_&]:pb-16">
                            {(() => {
                                const staffList = isFullAccess 
                                    ? Array.from(new Set([staffId, ...staffLedgers.map(l => l.staffId)])).filter(Boolean)
                                    : [staffId];
                                
                                return staffList.map((sId: any) => {
                                    const sLedgers = staffLedgers.filter(l => l.staffId === sId);
                                    const sBalance = roundMoney(sLedgers.reduce((sum, l) => sum + (l.type === 'payable' ? Number(l.amount) : -Number(l.amount)), 0));
                                    
                                    return (
                                        <div key={sId} onClick={() => setSelectedStaff(sId)} className={`p-2 md:p-3 [.is-iphone-duo_&]:p-2 rounded-xl cursor-pointer transition-all flex justify-between items-center flex-shrink-0 min-w-[160px] md:min-w-0 ${selectedStaff === sId ? 'bg-blue-100 border border-blue-300 shadow-sm' : 'bg-white md:bg-transparent hover:bg-white border border-slate-200 md:border-transparent hover:border-slate-200'}`}>
                                            <span className={`font-bold text-sm truncate ${selectedStaff === sId ? 'text-blue-900' : 'text-slate-700'}`}>{sId === staffId ? '我 (My Account)' : sId}</span>
                                            {sBalance !== 0 && <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${sBalance > 0 ? 'bg-green-100 text-green-700' : 'bg-slate-200 text-slate-600'}`}>{sBalance > 0 ? '公司欠 ' : ''}${Math.abs(sBalance).toLocaleString()}</span>}
                                        </div>
                                    );
                                });
                            })()}
                        </div>
                    </div>

                    {/* 右側：主工作區 */}
                    <div className="flex-1 flex flex-col relative bg-slate-50 overflow-y-auto p-4 md:p-6 [.is-iphone-duo_&]:p-3 [.is-iphone-duo_&]:pb-20 space-y-6 [.is-iphone-duo_&]:space-y-4">
                        
                        <div className="bg-white p-4 md:p-6 [.is-iphone-duo_&]:p-4 rounded-2xl shadow-sm border border-slate-200">
                            <h2 className="text-lg [.is-iphone-duo_&]:text-base font-black text-slate-800 mb-4 [.is-iphone-duo_&]:mb-3 flex items-center border-b pb-3 [.is-iphone-duo_&]:pb-2">
                                <CreditCard className="mr-2 text-indigo-600" /> 員工記帳與報銷中心 (Expense Entry)
                            </h2>

                            <form onSubmit={handleStaffExpenseSubmit} className="space-y-5 [.is-iphone-duo_&]:space-y-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 mb-2 uppercase tracking-wide">1. 錢是誰出的？ (資金來源)</label>
                                    <div className="flex flex-col sm:flex-row gap-2 bg-slate-100 p-1 rounded-lg">
                                        <button type="button" onClick={() => setStaffExpForm({...staffExpForm, fundSource: 'company'})} className={`flex-1 py-2 text-sm font-bold rounded-md flex items-center justify-center transition-all ${staffExpForm.fundSource === 'company' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-600 hover:bg-slate-200'}`}>
                                            <Building2 size={16} className="mr-2"/> 公司帳戶/支票
                                        </button>
                                        <button type="button" onClick={() => setStaffExpForm({...staffExpForm, fundSource: 'personal'})} className={`flex-1 py-2 text-sm font-bold rounded-md flex items-center justify-center transition-all ${staffExpForm.fundSource === 'personal' ? 'bg-amber-500 text-white shadow-md' : 'text-slate-600 hover:bg-slate-200'}`}>
                                            <User size={16} className="mr-2"/> 我自己先墊付 (代墊)
                                        </button>
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-500 mb-2 uppercase tracking-wide">2. 這筆錢付給誰/做什麼？ (費用歸屬)</label>
                                    <select 
                                        value={staffExpForm.targetType} 
                                        onChange={e => setStaffExpForm({...staffExpForm, targetType: e.target.value})}
                                        className="w-full p-3 [.is-iphone-duo_&]:p-2 border border-slate-300 rounded-lg outline-none focus:ring-2 ring-indigo-200 font-bold text-slate-700 bg-slate-50"
                                    >
                                        <option value="company_general">🏢 一般公司雜費 (如水電、交際、文具)</option>
                                        <option value="vehicle_cost">🚗 特定車輛成本 (維修/中港代辦費)</option>
                                        <option value="partner_payment">🤝 直接付給行家 / 指標主</option>
                                    </select>
                                </div>

                                <div className="bg-indigo-50/50 p-4 [.is-iphone-duo_&]:p-3 rounded-xl border border-indigo-100 space-y-4">
                                    {staffExpForm.targetType === 'company_general' && (
                                        <div>
                                            <label className="block text-xs font-bold text-indigo-700 mb-1">費用類別</label>
                                            <select value={staffExpForm.generalCategory} onChange={e => setStaffExpForm({...staffExpForm, generalCategory: e.target.value})} className="w-full p-2.5 border border-indigo-200 rounded-lg outline-none font-bold bg-white text-indigo-900">
                                                {settings?.ledgerCategories?.map((c:any) => <option key={c.name} value={c.name}>{c.name}</option>) || <option value="其他雜支">其他雜支</option>}
                                            </select>
                                        </div>
                                    )}

                                    {staffExpForm.targetType === 'vehicle_cost' && (
                                        <div>
                                            <label className="block text-xs font-bold text-indigo-700 mb-1 flex items-center"><Car size={14} className="mr-1"/> 選擇關聯車輛</label>
                                            <select value={staffExpForm.targetVehicleId} onChange={e => setStaffExpForm({...staffExpForm, targetVehicleId: e.target.value})} className="w-full p-2.5 border border-indigo-200 bg-white rounded-lg outline-none font-mono font-bold text-indigo-900" required>
                                                <option value="">請選擇車輛...</option>
                                                {inventory?.map((v:any) => <option key={v.id} value={v.id}>{v.regMark || '未出牌'} - {v.make} {v.model}</option>)}
                                            </select>
                                        </div>
                                    )}

                                    {staffExpForm.targetType === 'partner_payment' && (
                                        <div>
                                            <label className="block text-xs font-bold text-indigo-700 mb-1 flex items-center"><Users size={14} className="mr-1"/> 選擇行家 / 指標主</label>
                                            <input list="staff_partner_list" value={staffExpForm.targetPartnerId} onChange={e => setStaffExpForm({...staffExpForm, targetPartnerId: e.target.value})} placeholder="選擇或輸入名稱..." className="w-full p-2.5 border border-indigo-200 bg-white rounded-lg outline-none font-bold text-indigo-900" required />
                                            <datalist id="staff_partner_list">
                                                {allPartners?.map((p:string) => <option key={p} value={p}/>)}
                                            </datalist>
                                        </div>
                                    )}
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 [.is-iphone-duo_&]:gap-2.5">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 mb-1">日期</label>
                                        <input type="date" value={staffExpForm.date} onChange={e => setStaffExpForm({...staffExpForm, date: e.target.value})} className="w-full p-3 [.is-iphone-duo_&]:p-2 border rounded-lg outline-none font-bold font-mono bg-slate-50" required />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 mb-1">金額 (HKD)</label>
                                        <div className="flex items-center border rounded-lg bg-white focus-within:ring-2 ring-indigo-200">
                                            <span className="pl-3 text-slate-400 font-bold">$</span>
                                            <input type="text" value={staffExpForm.amount} onChange={e => setStaffExpForm({...staffExpForm, amount: formatNumberInput(e.target.value)})} placeholder="0.00" className="w-full p-3 [.is-iphone-duo_&]:p-2 outline-none font-mono font-black text-right text-lg text-indigo-600" required />
                                        </div>
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-500 mb-1">支出備註 / 說明</label>
                                    <input type="text" value={staffExpForm.description} onChange={e => setStaffExpForm({...staffExpForm, description: e.target.value})} placeholder="例如：幫忙付威仔的中檢費..." className="w-full p-3 [.is-iphone-duo_&]:p-2 border rounded-lg outline-none focus:ring-2 ring-indigo-200 bg-slate-50" required />
                                </div>

                                <div className="pt-2">
                                    <button type="submit" disabled={isSubmittingStaffExp} className="w-full bg-slate-900 text-white font-black py-4 [.is-iphone-duo_&]:py-2.5 rounded-xl hover:bg-slate-800 transition-all flex justify-center items-center shadow-lg active:scale-95 text-sm md:text-base">
                                        {isSubmittingStaffExp ? <Loader2 className="animate-spin mr-2" /> : <Save className="mr-2" />}
                                        {staffExpForm.fundSource === 'personal' ? '紀錄代墊款 並 拋轉至各帳戶' : '紀錄公司支出'}
                                    </button>
                                    {staffExpForm.fundSource === 'personal' && (
                                        <p className="text-center text-[10px] md:text-xs text-amber-600 mt-3 font-bold bg-amber-50 py-2 rounded-lg border border-amber-200">
                                            💡 提示：提交後，此筆款項將自動寫入下方的「員工往來帳」，您可以隨時查看公司欠您的總額。
                                        </p>
                                    )}
                                </div>
                            </form>
                        </div>

                        <div className="bg-white p-4 md:p-6 [.is-iphone-duo_&]:p-4 rounded-2xl shadow-sm border border-slate-200">
                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end mb-4 border-b pb-3 gap-2">
                                <div>
                                    <h3 className="text-lg font-black text-slate-800 tracking-wide">{selectedStaff} <span className="text-sm font-bold text-slate-400 ml-2">代墊款往來帳</span></h3>
                                </div>
                                <div className="text-left sm:text-right">
                                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">公司目前欠款 (Company Payable)</p>
                                    <div className="flex items-center sm:justify-end gap-3">
                                        <span className={`text-3xl [.is-iphone-duo_&]:text-2xl font-black font-mono ${myBalance > 0 ? 'text-green-500' : 'text-slate-300'}`}>
                                            ${formatCurrency(myBalance)}
                                        </span>
                                        {myBalance > 0 && isFullAccess && (
                                            <button type="button" onClick={handleSettleStaffBalance} className="bg-slate-800 hover:bg-slate-900 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shadow-sm">
                                                一鍵還款
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-3">
                                {myLedgers.map(l => (
                                    <div key={l.id} className="flex justify-between items-center p-3 md:p-4 [.is-iphone-duo_&]:p-3 bg-slate-50 rounded-xl border border-slate-200 group transition-colors hover:border-blue-300 shadow-sm">
                                        <div className="flex items-center gap-3 md:gap-4 flex-1 min-w-0">
                                            <div className={`w-8 h-8 md:w-10 md:h-10 rounded-full flex items-center justify-center font-black text-xs md:text-base flex-shrink-0 ${l.type === 'payable' ? 'bg-amber-100 text-amber-600' : 'bg-green-100 text-green-600'}`}>{l.type === 'payable' ? '墊' : '還'}</div>
                                            <div className="min-w-0">
                                                <div className="font-bold text-slate-800 text-sm md:text-base truncate" title={l.note}>{l.note || '-'}</div>
                                                <div className="text-[10px] md:text-xs text-slate-400 font-mono mt-0.5">{l.date}</div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-4 flex-shrink-0 border-l border-slate-200 pl-4 ml-2">
                                            <span className={`text-base md:text-lg font-black font-mono ${l.type === 'payable' ? 'text-amber-600' : 'text-green-600'}`}>
                                                {l.type === 'payable' ? '+' : '-'}${Number(l.amount).toLocaleString()}
                                            </span>
                                            <div className="opacity-100 md:opacity-0 group-hover:opacity-100 flex items-center gap-1.5 transition-opacity">
                                                <button type="button" onClick={() => promptEditStaffLedgerRecord(l)} className="p-1.5 md:p-2 text-slate-400 hover:text-blue-600 bg-white border border-slate-200 rounded-lg shadow-sm transition-colors" title="修改">
                                                    <Edit size={14}/>
                                                </button>
                                                <button type="button" onClick={() => handleDeleteStaffLedgerRecord(l.id)} className="p-1.5 md:p-2 text-slate-400 hover:text-red-600 bg-white border border-slate-200 rounded-lg shadow-sm transition-colors" title="刪除">
                                                    <Trash2 size={14}/>
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                {myLedgers.length === 0 && (
                                    <div className="text-center p-10 text-slate-400 font-bold border-2 border-dashed border-slate-200 rounded-xl bg-white">目前沒有代墊紀錄。</div>
                                )}
                            </div>
                        </div>

                    </div>
                </div>
            )}
        </div>
    );
}
