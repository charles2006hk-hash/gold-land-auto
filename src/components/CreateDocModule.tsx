// src/components/CreateDocModule.tsx
'use client';

import React, { useState, useEffect, useRef } from 'react';
import { FileText, Search, Plus, Trash2, Edit, Eye, Car, Printer, Save, Check, X, Globe, ChevronLeft, RefreshCw, Calculator, PenTool, Maximize2, Minimize2 } from 'lucide-react';
import { collection, query, onSnapshot, addDoc, updateDoc, deleteDoc, doc, serverTimestamp, orderBy, where, getDocs } from "firebase/firestore";
import { CompanyStamp, SignatureImg } from './DocumentTemplate';
import { calculateAutoLoan } from '@/utils/LoanCalculator'; 

// ★ 財務精度保護：消除 JavaScript 浮點數加減誤差
const roundMoney = (val: number) => Math.round(((val || 0) + Number.EPSILON) * 100) / 100;
const formatCurrency = (amount: number) => new Intl.NumberFormat('zh-HK', { style: 'currency', currency: 'HKD', maximumFractionDigits: 0 }).format(roundMoney(amount || 0));

// ★ 本地時區安全今日日期（避免香港時間凌晨 00:00~07:59 因 UTC 時差退回昨天）
const getLocalTodayStr = () => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().split('T')[0];
};

const SignatureModal = ({ onSave, onClose, customerName }: { onSave: (img: string) => void, onClose: () => void, customerName: string }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [isDrawing, setIsDrawing] = useState(false);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = canvas.offsetWidth * 2;
        canvas.height = canvas.offsetHeight * 2;
        const ctx = canvas.getContext('2d');
        if (ctx) {
            ctx.scale(2, 2);
            ctx.strokeStyle = '#0f172a'; 
            ctx.lineWidth = 4;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
        }
    }, []);

    const getCoordinates = (e: any) => {
        const canvas = canvasRef.current;
        if (!canvas) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();
        if (e.touches && e.touches.length > 0) {
            return { x: e.touches[0].clientX - rect.left, y: e.touches[0].clientY - rect.top };
        }
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const startDrawing = (e: any) => {
        e.preventDefault(); setIsDrawing(true);
        const { x, y } = getCoordinates(e);
        const ctx = canvasRef.current?.getContext('2d');
        if (ctx) { ctx.beginPath(); ctx.moveTo(x, y); }
    };

    const draw = (e: any) => {
        e.preventDefault(); if (!isDrawing) return;
        const { x, y } = getCoordinates(e);
        const ctx = canvasRef.current?.getContext('2d');
        if (ctx) { ctx.lineTo(x, y); ctx.stroke(); }
    };

    const stopDrawing = () => setIsDrawing(false);

    const handleClear = () => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (canvas && ctx) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.beginPath();
        }
    };

    const handleSave = () => {
        const canvas = canvasRef.current;
        if (canvas) {
            onSave(canvas.toDataURL('image/png'));
        }
    };

    return (
        <div className="fixed inset-0 z-[9999] bg-slate-900/95 backdrop-blur-sm flex flex-col items-center justify-center p-4 animate-in fade-in">
            <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col">
                <div className="p-4 bg-slate-100 flex justify-between items-center border-b border-slate-200">
                    <div>
                        <h3 className="font-black text-slate-800 text-lg flex items-center"><PenTool className="mr-2 text-blue-600"/> 客戶電子簽署</h3>
                        <p className="text-xs text-slate-500 mt-1 font-bold">請 {customerName || '客戶'} 在下方空白處簽名</p>
                    </div>
                    <button onClick={onClose} className="p-2 bg-slate-200 hover:bg-slate-300 rounded-full text-slate-600"><X size={20}/></button>
                </div>
                
                <div className="p-4 bg-slate-50 relative">
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-5">
                        <PenTool size={120} />
                    </div>
                    <canvas
                        ref={canvasRef}
                        onMouseDown={startDrawing} onMouseMove={draw} onMouseUp={stopDrawing} onMouseLeave={stopDrawing}
                        onTouchStart={startDrawing} onTouchMove={draw} onTouchEnd={stopDrawing}
                        className="w-full h-[60vh] md:h-[300px] bg-white rounded-xl shadow-inner border-2 border-dashed border-slate-300 touch-none cursor-crosshair relative z-10"
                    />
                    <div className="absolute bottom-6 right-6 text-slate-300 font-mono text-sm pointer-events-none z-0">Sign Here</div>
                </div>

                <div className="p-4 border-t border-slate-200 flex justify-between gap-3 bg-white">
                    <button onClick={handleClear} className="px-6 py-3 bg-slate-100 text-slate-600 font-bold rounded-xl hover:bg-slate-200 transition-colors">清除重簽</button>
                    <button onClick={handleSave} className="flex-1 bg-blue-600 text-white font-black text-lg rounded-xl hover:bg-blue-700 shadow-lg active:scale-95 transition-transform flex items-center justify-center">
                        <Check size={20} className="mr-2" /> 確認簽署
                    </button>
                </div>
            </div>
        </div>
    );
};

const overseasOptions = [
    {k:'chk_ov_price', l:'車價'}, {k:'chk_ov_local', l:'當地人費用'}, {k:'chk_ov_auction', l:'拍賣手續'}, {k:'chk_ov_shipping', l:'運輸'}, 
    {k:'chk_ov_ins', l:'保險'}, {k:'chk_ov_tax', l:'稅金'}, {k:'chk_ov_doc', l:'文件費'}, {k:'chk_ov_misc', l:'雜費'}
];

const localOptions = [
    {k:'chk_hk_tax', l:'政府稅金'}, {k:'chk_hk_emissions', l:'環保'}, {k:'chk_hk_insp', l:'驗車'}, 
    {k:'chk_hk_reg', l:'出牌文件'}, {k:'chk_hk_ins', l:'保險'}, {k:'chk_hk_misc', l:'雜費'}
];

export default function CreateDocModule({ inventory, openPrintPreview, db, staffId, appId, externalRequest, setExternalRequest, COMPANY_INFO, currentUser, allSalesDocs, settings }: any) {
    const [viewMode, setViewMode] = useState<'list' | 'edit'>('list');
    const [docHistory, setDocHistory] = useState<any[]>([]);
    const [mobileStep, setMobileStep] = useState<'list' | 'edit' | 'preview'>('list');
    const [docId, setDocId] = useState<string | null>(null);
    const [docVersion, setDocVersion] = useState<number>(1); // ★ 單據版本號 (v1, v2...)
    const [selectedDocType, setSelectedDocType] = useState('sales_contract');
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedCarId, setSelectedCarId] = useState<string | null>(null);
    const [carPhotos, setCarPhotos] = useState<string[]>([]);
    const [isFetchingPhotos, setIsFetchingPhotos] = useState(false);
    const [sortMode, setSortMode] = useState<'created' | 'updated'>('created');
    const [isVehicleLocked, setIsVehicleLocked] = useState(false);
    const [isPreviewExpanded, setIsPreviewExpanded] = useState(false); // ★ 實時預覽放大核對狀態

    const [toastMsg, setToastMsg] = useState<{text: string, type: 'success'|'error'} | null>(null);

    const showToast = (text: string, type: 'success' | 'error' = 'success') => {
        setToastMsg({text, type});
        setTimeout(() => setToastMsg(null), 3000); 
    };

    const isAdmin = staffId === 'BOSS' || currentUser?.dataAccess === 'all' || currentUser?.modules?.includes('all');

    // ★ 放大核對模式支援 ESC 鍵快速復原
    useEffect(() => {
        if (!isPreviewExpanded) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsPreviewExpanded(false);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isPreviewExpanded]);

    const [formData, setFormData] = useState({
        companyNameEn: COMPANY_INFO?.name_en || 'GOLD LAND AUTO', 
        companyNameCh: COMPANY_INFO?.name_ch || '金田汽車',
        companyAddress: COMPANY_INFO?.address_ch || '', 
        companyPhone: COMPANY_INFO?.phone || '', 
        companyEmail: COMPANY_INFO?.email || '', 
        customerName: '', customerId: '', customerAddress: '', customerPhone: '',
        regMark: '', make: '', model: '', chassisNo: '', engineNo: '', year: '', color: '', colorInterior: '', 
        transmission: 'Automatic', engineSize: '', mileage: '', seat: '', previousOwners: '',
        price: '', vipDiscount: '', deposit: '', balance: '', 
        consignmentMonths: '3',       // ★ 寄賣最短有效期（預設 3 個月）
        waiveConsignmentFees: true,   // ★ 是否豁免客戶保養維護、停泊及宣傳費用
        docDate: getLocalTodayStr(), 
        deliveryDate: getLocalTodayStr(), 
        handoverTime: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), 
        remarks: '', paymentMethod: 'Cheque',
        orderType: 'None', overseasCountry: 'Japan', etaFormat: 'date', etaDays: '', etaDate: '',
        overseasTotalFee: '', localTotalFee: '', chk_ov_price: true, chk_ov_local: true, chk_ov_auction: true, chk_ov_shipping: true, chk_ov_ins: true, chk_ov_tax: false, chk_ov_doc: true, chk_ov_misc: false,
        contractPhotos: [] as string[],
        isFinance: false, financeBank: 'OCBC', financeAmount: '', financeMonths: '48', financeRate: '3.5', financeMonthly: '', financeCommission: '', financeType: 'HP',
        enablePaymentAuth: false,
        authPayeeName: '',
        authPayeeId: '',
        customerSignature: ''
    });

    const [showSignaturePad, setShowSignaturePad] = useState(false);
    const [checklist, setChecklist] = useState({ vrd: false, keys: false, tools: false, manual: false, other: '' });
    const [savedDocs, setSavedDocs] = useState<any[]>([]);
    const [docItems, setDocItems] = useState<any[]>([]);
    const [newItemDesc, setNewItemDesc] = useState('');
    const [newItemAmount, setNewItemAmount] = useState('');
    const [depositItems, setDepositItems] = useState<any[]>([{ id: 'dep_1', label: 'Deposit (訂金)', amount: 0 }]);
    
    const [showTerms, setShowTerms] = useState(true);
    const [showPurchaseGuarantees, setShowPurchaseGuarantees] = useState(true); 
    const [showSalesGuarantees, setShowSalesGuarantees] = useState(true);       
    const [showConsignmentTerms, setShowConsignmentTerms] = useState(true); // ★ 寄賣保障條款開關
    
    const [showAttachments, setShowAttachments] = useState(true);
    const [showStampAndSig, setShowStampAndSig] = useState(true); 
    const [showPhotos, setShowPhotos] = useState(true); 
    const [newItemDate, setNewItemDate] = useState(''); 
    const [filterType, setFilterType] = useState<string>('All');
    const [docSearchTerm, setDocSearchTerm] = useState('');
    const [isDateFilterEnabled, setIsDateFilterEnabled] = useState(false);
    const [filterStartDate, setFilterStartDate] = useState(() => {
        const date = new Date();
        return new Date(date.getFullYear(), date.getMonth(), 1).toISOString().split('T')[0];
    });
    const [filterEndDate, setFilterEndDate] = useState(() => {
        const date = new Date();
        return new Date(date.getFullYear(), date.getMonth() + 1, 0).toISOString().split('T')[0];
    });

    const [selectedForMerge, setSelectedForMerge] = useState<string[]>([]);
    const [showMergeModal, setShowMergeModal] = useState(false);
    const [mergeCustomerOptions, setMergeCustomerOptions] = useState<string[]>([]);
    const [mergeCustomerName, setMergeCustomerName] = useState('');

    const fetchVehiclePhotos = async (carIdToFetch: string) => {
        if (!db || !appId || !carIdToFetch || carIdToFetch === 'BLANK') { setCarPhotos([]); return; }
        setIsFetchingPhotos(true);
        try {
            const q = query(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'media_library'), where('status', '==', 'linked'), where('relatedVehicleId', '==', carIdToFetch));
            const snapshot = await getDocs(q);
            const list: string[] = [];
            let cover = '';
            snapshot.forEach((doc: any) => {
                const data = doc.data();
                if (data.isPrimary) cover = data.url; else list.push(data.url);
            });
            if (cover) list.unshift(cover);
            
            const invCar = inventory.find((v: any) => v.id === carIdToFetch);
            const merged = Array.from(new Set([...list, ...(invCar?.photos || [])]));
            setCarPhotos(merged);

            setFormData((prev: any) => {
                if (!docId && prev.contractPhotos.length === 0) {
                    return { ...prev, contractPhotos: merged.slice(0, 5) };
                }
                return prev;
            });
        } catch (e) { console.error("相片拉取失敗", e); } 
        finally { setIsFetchingPhotos(false); }
    };

    useEffect(() => {
        if (selectedCarId && selectedCarId !== 'BLANK') fetchVehiclePhotos(selectedCarId);
    }, [selectedCarId]);

    const filteredDocHistory = savedDocs.filter((doc: any) => {
        if (filterType !== 'All' && doc.type !== filterType) return false;
        if (docSearchTerm) {
            const searchLower = docSearchTerm.toLowerCase();
            const searchStr = [doc.summary, doc.formData?.customerName, doc.formData?.customerPhone, doc.formData?.customerId, doc.formData?.regMark, doc.formData?.make, doc.formData?.model, doc.formData?.chassisNo, doc.formData?.engineNo, doc.formData?.docDate, doc.id].join(' ').toLowerCase();
            if (!searchStr.includes(searchLower)) return false;
        }
        if (isDateFilterEnabled) {
            const docDateStr = doc.formData?.docDate || (doc.updatedAt?.toDate ? doc.updatedAt.toDate().toISOString().split('T')[0] : '');
            if (!docDateStr || (filterStartDate && docDateStr < filterStartDate) || (filterEndDate && docDateStr > filterEndDate)) return false; 
        }
        return true;
    }).sort((a: any, b: any) => {
        if (sortMode === 'created') {
            const getTime = (doc: any) => {
                if (doc.formData?.docDate) return new Date(doc.formData.docDate).getTime();
                if (doc.createdAt?.seconds) return doc.createdAt.seconds * 1000;
                if (doc.updatedAt?.seconds) return doc.updatedAt.seconds * 1000;
                return 0;
            };
            const timeA = getTime(a);
            const timeB = getTime(b);
            
            if (timeB === timeA) {
                const secA = a.updatedAt?.seconds || 0;
                const secB = b.updatedAt?.seconds || 0;
                return secB - secA;
            }
            return timeB - timeA;
        } else {
            const timeA = a.updatedAt?.seconds || a.createdAt?.seconds || 0;
            const timeB = b.updatedAt?.seconds || b.createdAt?.seconds || 0;
            return timeB - timeA;
        }
    });

    const DEFAULT_REMARKS = "匯豐銀行香港賬戶：747-057347-838\n賬戶名稱：GOLD LAND POWER LIMITED T/A GOLD LAND AUTO\n「轉數快」識別碼 6134530";

    useEffect(() => {
        if (externalRequest) {
            setDocId(externalRequest.id);
            setDocVersion(Number(externalRequest.version) || 1);
            setSelectedDocType(externalRequest.type);
            const newFormData = { vipDiscount: '', consignmentMonths: '3', waiveConsignmentFees: true, ...externalRequest.formData };
            if (!newFormData.docDate) newFormData.docDate = getLocalTodayStr();
            if (!newFormData.contractPhotos) newFormData.contractPhotos = [];
            
            setFormData(newFormData);
            setChecklist(externalRequest.checklist || { vrd: false, keys: false, tools: false, manual: false, other: '' });
            setDocItems(externalRequest.docItems || []);
            setDepositItems(externalRequest.depositItems || [{ id: 'dep_1', label: 'Deposit (訂金)', amount: 0 }]);
            setShowTerms(externalRequest.showTerms !== false);
            setShowConsignmentTerms(externalRequest.showConsignmentTerms !== false);
            setViewMode('edit');
            if (externalRequest.vehicleId) setSelectedCarId(externalRequest.vehicleId);
            if (setExternalRequest) setExternalRequest(null);
        }
    }, [externalRequest]);

    useEffect(() => {
        if (!db || !appId) return;
        const q = query(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'sales_documents'));
        
        const unsubscribe = onSnapshot(q, (snapshot: any) => {
            const list = snapshot.docs.map((doc: any) => ({ id: doc.id, ...doc.data() }));   
            
            const secureDocs = list.filter((doc: any) => {
                if (isAdmin) return true; 
                if (doc.createdBy === staffId) return true;
                
                if (doc.formData?.linkedRegMarks && Array.isArray(doc.formData.linkedRegMarks)) {
                    const hasPermissionForAll = doc.formData.linkedRegMarks.every((reg: string) => {
                        const car = inventory.find((v: any) => v.regMark === reg);
                        return car && car.managedBy === staffId;
                    });
                    return hasPermissionForAll;
                }

                const relatedCar = inventory.find((v: any) => v.regMark && v.regMark === doc.formData?.regMark);
                if (relatedCar && relatedCar.managedBy === staffId) return true;
                return false;
            });

            secureDocs.sort((a: any, b: any) => {
                const timeA = a.updatedAt?.seconds || a.createdAt?.seconds || 0;
                const timeB = b.updatedAt?.seconds || b.createdAt?.seconds || 0;
                return timeB - timeA;
            });

            setSavedDocs(secureDocs);
            setDocHistory(secureDocs);  
        });
        return () => unsubscribe();
    }, [db, appId, inventory, staffId, currentUser, isAdmin]);

    useEffect(() => {
        if (selectedDocType === 'sales_contract' || selectedDocType === 'quotation') {
            setFormData((prev: any) => ({ ...prev, remarks: prev.remarks || DEFAULT_REMARKS }));
        }
        if (selectedDocType === 'receipt') {
            setFormData((prev: any) => {
                if (!prev.remarks || prev.remarks === DEFAULT_REMARKS) {
                    return { ...prev, remarks: `收訖 ${prev.year || ''} ${prev.make || ''} ${prev.model || ''}`.trim() };
                }
                return prev;
            });
        }
        
        if (docId) return;

        if (selectedCarId && selectedCarId !== 'BLANK') {
            const car = inventory.find((v: any) => v.id === selectedCarId);
            if (car) {
                const isAcq = selectedDocType === 'purchase_contract' || selectedDocType === 'consignment_contract';
                setFormData(prev => ({
                    ...prev,
                    customerName: isAcq ? (car.acquisition?.vendor || '') : (car.customerName || ''),
                    customerPhone: isAcq ? (car.acquisition?.vendorPhone || '') : (car.customerPhone || ''),
                    customerId: isAcq ? (car.acquisition?.vendorID || '') : (car.customerID || ''),
                    customerAddress: isAcq ? (car.acquisition?.vendorAddress || '') : (car.customerAddress || ''),
                    price: isAcq ? (car.costPrice ? car.costPrice.toString() : '0') : (car.price ? car.price.toString() : '0'),
                    vipDiscount: (!isAcq && car.vipDiscount) ? car.vipDiscount.toString() : ''
                }));
            }
        }
    }, [selectedDocType]);

    const startNewDoc = () => { setDocId(null); setDocVersion(1); handleSelectBlank(); setViewMode('edit'); };

    const editDoc = (doc: any) => {
        setDocId(doc.id);
        setDocVersion(Number(doc.version) || 1);
        setSelectedDocType(doc.type);
        const newFormData = { vipDiscount: '', consignmentMonths: '3', waiveConsignmentFees: true, ...doc.formData };
        if (!newFormData.docDate) newFormData.docDate = doc.updatedAt?.toDate ? doc.updatedAt.toDate().toISOString().split('T')[0] : getLocalTodayStr();
        if (!newFormData.contractPhotos) newFormData.contractPhotos = [];
        
        setFormData(newFormData);
        setChecklist(doc.checklist || { vrd: false, keys: false, tools: false, manual: false, other: '' });
        setDocItems(doc.docItems || []);
        setDepositItems(doc.depositItems || [{ id: 'dep_1', label: 'Deposit (訂金)', amount: 0 }]);
        setShowTerms(doc.showTerms !== false); 
        setShowConsignmentTerms(doc.showConsignmentTerms !== false);
        setShowAttachments(doc.showAttachments !== false); 
        
        if (doc.formData?.regMark) {
            const invCar = inventory.find((v: any) => v.regMark === doc.formData.regMark);
            if (invCar) setSelectedCarId(invCar.id);
        }
        setIsVehicleLocked(true); 
        setViewMode('edit');
    };

    const deleteDocRecord = async (id: string) => {
        if (!confirm("確定刪除此單據記錄？")) return;
        try { await deleteDoc(doc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'sales_documents', id)); } 
        catch (e) { console.error("刪除失敗", e); alert("刪除失敗"); }
    };

    const handleInitMerge = () => {
        const docsToMerge = savedDocs.filter(d => selectedForMerge.includes(d.id));
        if (docsToMerge.length < 2) return showToast("請至少勾選兩張單據進行合併", "error");

        const firstType = docsToMerge[0].type;
        if (!docsToMerge.every(d => d.type === firstType)) {
            return showToast("只能合併【相同單據類型】的記錄！", "error");
        }

        const customers = Array.from(new Set(docsToMerge.map(d => d.formData?.customerName).filter(Boolean))) as string[];
        setMergeCustomerOptions(customers);
        setMergeCustomerName(customers[0] || '');
        setShowMergeModal(true);
    };

    const executeMerge = () => {
        const docsToMerge = savedDocs.filter(d => selectedForMerge.includes(d.id));
        
        let combinedDocItems: any[] = [];
        let combinedDepositItems: any[] = [];
        let regMarks: string[] = [];
        let totalVipDiscount = 0;
        
        docsToMerge.forEach((doc, docIndex) => {
            const vMark = doc.formData?.regMark || `車輛${docIndex+1}`;
            regMarks.push(vMark);
            
           if (doc.formData?.price) {
                combinedDocItems.push({ id: `merge_p_${doc.id}`, desc: `[${vMark}] 車價`, amount: roundMoney(Number(String(doc.formData.price).replace(/,/g, '')) || 0), isSelected: true });
            }
            if (doc.formData?.vipDiscount) {
                totalVipDiscount = roundMoney(totalVipDiscount + (Number(String(doc.formData.vipDiscount).replace(/,/g, '')) || 0));
            }
            if (doc.docItems) {
                doc.docItems.forEach((i: any) => combinedDocItems.push({ ...i, id: `merge_i_${doc.id}_${i.id}`, desc: `[${vMark}] ${i.desc}`, amount: roundMoney(Number(i.amount) || 0) }));
            }
            if (doc.depositItems) {
                doc.depositItems.forEach((d: any) => combinedDepositItems.push({ ...d, id: `merge_d_${doc.id}_${d.id}`, label: `[${vMark}] ${d.label}`, amount: roundMoney(Number(d.amount) || 0) }));
            }
        });

        setDocId(null); 
        setDocVersion(1);
        setSelectedDocType(docsToMerge[0].type);
        setSelectedCarId('BLANK'); 
        setIsVehicleLocked(false);
        
        setFormData(prev => ({
            ...prev,
            customerName: mergeCustomerName,
            regMark: regMarks.join(', '), 
            linkedRegMarks: regMarks,     
            make: '合併單據 (Merged)',
            model: 'Multiple Vehicles',
            price: '0',
            vipDiscount: totalVipDiscount > 0 ? String(totalVipDiscount) : '',
            remarks: `合併單據包含以下記錄：\n${docsToMerge.map(d => d.id).join(', ')}\n`
        }));
        
        setDocItems(combinedDocItems);
        setDepositItems(combinedDepositItems);
        
        setShowMergeModal(false);
        setSelectedForMerge([]);
        setViewMode('edit');
        setMobileStep('edit');
        showToast("✨ 單據已成功合併！請在編輯區核對資料後儲存。");
    };

    const saveDocRecord = async () => {
        if (!db || !staffId) return null;

        if (!docId && allSalesDocs && allSalesDocs.length > 0) {
            const isDuplicate = allSalesDocs.some((doc: any) => 
                doc.formData?.regMark === formData.regMark &&       
                doc.type === selectedDocType &&                     
                doc.formData?.docDate === formData.docDate          
            );

            if (isDuplicate) {
                const proceed = window.confirm(
                    "⚠️ 系統警告：重複單據偵測\n\n" +
                    "系統發現今天已經為這台車（" + (formData.regMark || '無車牌') + "）開立過「相同類型」的單據了！\n" +
                    "您確定要繼續儲存，重複多開一份嗎？"
                );
                if (!proceed) {
                    return null; 
                }
            }
        }

        // ★ 新增單據為 v1，修改既有單據則版本號 +1
        const nextVersion = docId ? docVersion + 1 : 1;
        const summaryStr = `${formData.customerName || '無聯絡人'} - ${formData.regMark || '無車牌'} - ${formData.year || ''} ${formData.make} ${formData.model}`;
        const docData = { 
            type: selectedDocType, 
            version: nextVersion, // ★ 寫入版本號至 Firestore
            formData, checklist, docItems, depositItems, showTerms, showConsignmentTerms, showStampAndSig, showAttachments, 
            updatedAt: serverTimestamp(), summary: summaryStr, createdBy: staffId 
        };

        try {
            let currentId = docId;
            if (docId) { 
                await updateDoc(doc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'sales_documents', docId), docData); 
            } else { 
                const ref = await addDoc(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'sales_documents'), { ...docData, createdAt: serverTimestamp() }); 
                setDocId(ref.id); currentId = ref.id;
            }
            setDocVersion(nextVersion);
            
            if (formData.customerName && formData.customerName.trim() !== '') {
                const customerName = formData.customerName.trim();
                const customerPhone = (formData.customerPhone || '').trim();
                const customerId = (formData.customerId || '').trim();
                const dbRef = collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 'database');
                
                // ★ 智能比對：獲取所有資料進行無大小寫與多維度比對
                const snap = await getDocs(dbRef);
                
                let matchedDoc = null;
                let existingData: any = null;

                for (const d of snap.docs) {
                    const data = d.data();
                    const dbName = (data.name || '').trim().toLowerCase();
                    const dbPhone = (data.phone || '').trim();
                    const dbId = (data.idNumber || '').trim();

                    const nameMatch = dbName === customerName.toLowerCase();
                    const phoneMatch = customerPhone && dbPhone === customerPhone;
                    const idMatch = customerId && dbId === customerId;

                    if (nameMatch || phoneMatch || idMatch) {
                        matchedDoc = d;
                        existingData = data;
                        break;
                    }
                }

                if (matchedDoc && existingData) {
                    const updatedFields: any = { updatedAt: serverTimestamp() };
                    
                    if (!existingData.phone && customerPhone) updatedFields.phone = customerPhone;
                    if (!existingData.idNumber && customerId) updatedFields.idNumber = customerId;
                    if (!existingData.address && formData.customerAddress) updatedFields.address = formData.customerAddress;
                    
                    if (customerName.length > (existingData.name || '').length) {
                        updatedFields.name = customerName; 
                    } else if (customerName.length === (existingData.name || '').length && existingData.name !== customerName) {
                        updatedFields.name = customerName;
                    }

                    if (formData.regMark) {
                        const currentPlates = existingData.relatedPlateNo ? existingData.relatedPlateNo.split(',').map((p:string) => p.trim()) : [];
                        if (!currentPlates.includes(formData.regMark)) {
                            currentPlates.push(formData.regMark);
                            updatedFields.relatedPlateNo = currentPlates.join(', ');
                        }
                    }

                    const newRole = (selectedDocType === 'purchase_contract' || selectedDocType === 'consignment_contract') ? '行家 / 前車主' : '買家';
                    const currentRoles = existingData.roles || [];
                    if (!currentRoles.includes(newRole)) {
                        updatedFields.roles = [...currentRoles, newRole];
                    }

                    if (!existingData.category) updatedFields.category = 'Person';

                    if (Object.keys(updatedFields).length > 1) {
                        await updateDoc(doc(dbRef, matchedDoc.id), updatedFields);
                        console.log(`✅ 已智能合併更新現有客戶資料: ${existingData.name} -> ${updatedFields.name || existingData.name}`);
                    }
                } else {
                    const isCompany = (selectedDocType === 'purchase_contract' || selectedDocType === 'consignment_contract') && customerId.includes('BR');
                    await addDoc(dbRef, {
                        name: customerName,
                        category: isCompany ? 'Company' : 'Person',
                        roles: (selectedDocType === 'purchase_contract' || selectedDocType === 'consignment_contract') ? ['行家 / 前車主'] : ['買家'],
                        phone: customerPhone,
                        idNumber: customerId,
                        address: formData.customerAddress || '',
                        relatedPlateNo: formData.regMark || '',
                        createdAt: serverTimestamp(),
                        updatedAt: serverTimestamp(),
                        managedBy: staffId 
                    });
                    console.log(`✅ 已在資料庫中自動建立新客戶: ${customerName}`);
                }
            }
            
            alert("✅ 單據已成功儲存\n(客戶資料已同步更新至資料庫中心)");
            return { id: currentId, version: nextVersion };
        } catch (e) { console.error(e); alert("儲存失敗"); return null; }
    };

    const addItem = () => {
        if (!newItemDesc || !newItemAmount) return;
        const amt = roundMoney(Number(String(newItemAmount).replace(/,/g, '')) || 0);
        const finalDesc = newItemDate ? `${newItemDesc} (到期日: ${newItemDate})` : newItemDesc;
        setDocItems([...docItems, { id: Date.now().toString(), desc: finalDesc, amount: amt, isSelected: true }]);
        setNewItemDesc(''); setNewItemAmount(''); setNewItemDate(''); 
    };
    
    const toggleItem = (id: string) => setDocItems((prev: any[]) => prev.map((item: any) => item.id === id ? { ...item, isSelected: !item.isSelected } : item));
    const deleteItem = (id: string) => setDocItems((prev: any[]) => prev.filter((item: any) => item.id !== id));

    const filteredInventory = inventory.filter((v: any) => {
        if (!searchTerm) return true;
        const term = searchTerm.toUpperCase();
        return (
            (v.regMark || '').toUpperCase().includes(term) || 
            (v.make || '').toUpperCase().includes(term) || 
            (v.model || '').toUpperCase().includes(term) ||
            (v.year || '').toString().includes(term)
        );
    });

    const handleSelectCar = (car: any) => {
        if (docId && isVehicleLocked) {
            alert("🔒 安全鎖已啟動！\n為防止資料遺失，左側車輛已鎖定。\n如需為本單據更換車輛，請先點擊左側藍色卡片上的「🔓 解鎖更換」按鈕。");
            return;
        }
        if (docId && !isVehicleLocked) {
            if (!window.confirm("⚠️ 警告：確定要更換本單據綁定的車輛嗎？\n這將會用新車輛的資料覆蓋您目前的合約欄位！")) return;
        }
        setSelectedCarId(car.id);
        
        const isAcq = selectedDocType === 'purchase_contract' || selectedDocType === 'consignment_contract';
        
        setFormData({
            companyNameEn: COMPANY_INFO?.name_en || 'GOLD LAND AUTO', 
            companyNameCh: COMPANY_INFO?.name_ch || '金田汽車',
            companyAddress: COMPANY_INFO?.address_ch || '', 
            companyPhone: COMPANY_INFO?.phone || '', 
            companyEmail: COMPANY_INFO?.email || '', 
            regMark: car.regMark || '', 
            make: car.make || '', 
            model: car.model || '', 
            chassisNo: car.chassisNo || '', 
            engineNo: car.engineNo || '', 
            year: car.year || car.manufactureYear || '', 
            color: car.colorExt || car.colorOuter || car.color || '', 
            colorInterior: car.colorInt || car.colorInterior || car.innerColor || '',
            transmission: car.transmission || 'Automatic', 
            engineSize: car.engineSize ? car.engineSize.toString() : (car.engineCap ? car.engineCap.toString() : ''), 
            mileage: car.mileage ? car.mileage.toString() : '',
            seat: car.seating ? car.seating.toString() : '', 
            previousOwners: car.previousOwners !== undefined ? car.previousOwners.toString() : '',
            
            price: isAcq ? (car.costPrice ? car.costPrice.toString() : '0') : (car.price ? car.price.toString() : '0'),
            vipDiscount: (!isAcq && car.vipDiscount) ? car.vipDiscount.toString() : '',
            deposit: '', balance: '',
            consignmentMonths: '3',
            waiveConsignmentFees: true,
            
            customerName: isAcq ? (car.acquisition?.vendor || '') : (car.customerName || ''), 
            customerPhone: isAcq ? (car.acquisition?.vendorPhone || '') : (car.customerPhone || ''),
            customerId: isAcq ? (car.acquisition?.vendorID || '') : (car.customerID || ''), 
            customerAddress: isAcq ? (car.acquisition?.vendorAddress || '') : (car.customerAddress || ''),
            
            docDate: getLocalTodayStr(), deliveryDate: getLocalTodayStr(),
            handoverTime: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
            remarks: selectedDocType === 'sales_contract' || selectedDocType === 'quotation' ? DEFAULT_REMARKS : (selectedDocType === 'receipt' ? `收訖 ${car.year || ''} ${car.make || ''} ${car.model || ''}`.trim() : ''), 
            enablePaymentAuth: false,
            authPayeeName: '',
            authPayeeId: '',
            paymentMethod: 'Cheque',
            customerSignature: '',
            
            orderType: car.acquisition?.type === 'Import' ? 'Overseas' : 'None', 
            overseasCountry: 'Japan', etaFormat: 'date', etaDays: '', etaDate: car.eta || car.acquisition?.eta || '',
            overseasTotalFee: '', localTotalFee: '', 
            chk_ov_price: true, chk_ov_local: true, chk_ov_auction: true, chk_ov_shipping: true, chk_ov_ins: true, chk_ov_tax: false, chk_ov_doc: true, chk_ov_misc: false,
            
            contractPhotos: [],
            isFinance: false, financeBank: 'OCBC', financeAmount: '', financeMonths: '48', financeRate: '3.5', financeMonthly: '', financeCommission: '', financeType: 'HP',
        });

        const autoPayments: any[] = [];
        const paymentsToUse = isAcq ? (car.acquisition?.payments || []) : (car.payments || []);
        
        if (paymentsToUse.length > 0) {
            paymentsToUse.forEach((p: any) => { autoPayments.push({ id: p.id, label: `${p.type || 'Payment'} ${p.method ? `(${p.method})` : ''}`, amount: Number(p.amount) || 0, method: p.method || 'Cheque', remark: p.note || '' }); });
        } else { 
            autoPayments.push({ id: 'dep_1', label: isAcq ? 'Deposit Paid (已付訂金)' : 'Deposit (訂金)', amount: 0, method: 'Cheque', remark: '' }); 
        }
        
        setDepositItems(autoPayments); setShowTerms(true);
        const items: any[] = [];
        
        if (!isAcq) {
            if (selectedDocType === 'service_invoice') {
                if (car.crossBorder?.tasks) car.crossBorder.tasks.forEach((t: any, i: number) => { 
                    if (t.fee > 0) {
                        const remarkText = (t.remark || t.note) ? ` (${t.remark || t.note})` : '';
                        items.push({ id: `cb_${i}`, desc: `[中港] ${t.item}${remarkText}`.trim(), amount: t.fee, isSelected: true }); 
                    }
                });
            }
            if (car.salesAddons && car.salesAddons.length > 0) car.salesAddons.forEach((addon: any, i: number) => { if (addon.amount > 0) items.push({ id: `addon_${i}`, desc: addon.name, amount: addon.amount, isSelected: true, isFree: addon.isFree || false }); });
            if (car.maintenanceRecords && car.maintenanceRecords.length > 0) {
                const unpaidMaint = car.maintenanceRecords.filter((m:any) => m.charge > 0 && m.chargeStatus !== 'Paid');
                const groupedByDate: Record<string, { amount: number, items: string[] }> = {};
                unpaidMaint.forEach((m: any) => {
                    if (!groupedByDate[m.date]) groupedByDate[m.date] = { amount: 0, items: [] };
                    groupedByDate[m.date].amount += m.charge; groupedByDate[m.date].items.push(m.item);
                });
                Object.entries(groupedByDate).forEach(([date, data]) => {
                    const summary = data.items.length > 2 ? `${data.items.slice(0,2).join('、')} 等${data.items.length}項` : data.items.join('、');
                    items.push({ id: `maint_batch_${date}`, desc: `[${date} 維修保養] ${summary}`, amount: data.amount, isSelected: true });
                });
            }
        }
        setDocItems(items); 
        if (docId) setIsVehicleLocked(true); 
        setMobileStep('edit');
    };

    const handleSelectBlank = () => {
        setSelectedCarId('BLANK');
        setCarPhotos([]); 
        setShowTerms(true); setShowConsignmentTerms(true); setShowStampAndSig(true); setShowAttachments(true);
        
        setFormData({ 
            companyNameEn: COMPANY_INFO?.name_en || 'GOLD LAND AUTO', 
            companyNameCh: COMPANY_INFO?.name_ch || '金田汽車',
            companyAddress: COMPANY_INFO?.address_ch || '', 
            companyPhone: COMPANY_INFO?.phone || '', 
            companyEmail: COMPANY_INFO?.email || '', 
            regMark: '', make: '', model: '', chassisNo: '', engineNo: '', year: '', color: '', colorInterior: '', seat: '', price: '', vipDiscount: '', deposit: '', balance: '',
            consignmentMonths: '3',
            waiveConsignmentFees: true,
            customerName: '', customerId: '', customerAddress: '', customerPhone: '', 
            transmission: 'Automatic', engineSize: '', mileage: '', previousOwners: '', contractPhotos: [], docDate: getLocalTodayStr(), deliveryDate: getLocalTodayStr(),
            handoverTime: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), orderType: 'None', overseasCountry: 'Japan', overseasTotalFee: '', localTotalFee: '',
            paymentMethod: 'Cheque', 
            chk_ov_price: true, chk_ov_local: true, chk_ov_auction: true, chk_ov_shipping: true, chk_ov_ins: true, chk_ov_tax: false, chk_ov_doc: true, chk_ov_misc: false, etaFormat: 'date', etaDays: '', etaDate: '',
            isFinance: false, financeBank: 'OCBC', financeAmount: '', financeMonths: '48', financeRate: '3.5', financeMonthly: '', financeCommission: '', financeType: 'HP',
            remarks: selectedDocType === 'sales_contract' || selectedDocType === 'quotation' ? DEFAULT_REMARKS : '',
            enablePaymentAuth: false,
            authPayeeName: '',
            authPayeeId: '',
            customerSignature: ''
        });
        
        setChecklist({ vrd: false, keys: false, tools: false, manual: false, other: '' });
        setDocItems([]); setDepositItems([{ id: 'dep_1', label: 'Deposit (訂金)', amount: 0, method: 'Cheque', remark: '' }]);
        setIsVehicleLocked(false); 
        setMobileStep('edit');
    };

    const handleResetForm = () => {
        if (!window.confirm("⚠️ 確定要重置表單嗎？\n所有您手動修改且未儲存的內容將會被還原！")) return;
        
        if (docId) {
            const originalDoc = savedDocs.find((d: any) => d.id === docId);
            if (originalDoc) editDoc(originalDoc);
        } else if (selectedCarId && selectedCarId !== 'BLANK') {
            const originalCar = inventory.find((v: any) => v.id === selectedCarId);
            if (originalCar) {
                setIsVehicleLocked(false); 
                handleSelectCar(originalCar);
            }
        } else {
            handleSelectBlank();
        }
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value } = e.target; setFormData((prev: any) => ({ ...prev, [name]: value }));
    };

    const handlePrint = async () => {
        const saved = await saveDocRecord();
        const finalId = saved?.id || docId || 'DRAFT';
        const finalVersion = saved?.version || docVersion || 1;

        const typeMap: Record<string, string> = {
            'sales_contract': 'Sales_Contract', 
            'purchase_contract': 'Purchase_Contract', 
            'consignment_contract': 'Consignment', 
            'quotation': 'Quotation', 
            'invoice': 'Invoice', 
            'service_invoice': 'Service_Invoice', 
            'receipt': 'Receipt'
        };
        const prefix = typeMap[selectedDocType] || 'Document';
        const reg = formData.regMark && formData.regMark !== 'TBC' ? formData.regMark : '未出牌';
        
        // ★ 組合標準化檔名：單據類型_車牌_年份_廠牌_型號_v版本號 (過濾非法字元)
        const rawName = [prefix, reg, formData.year, formData.make, formData.model, `v${finalVersion}`]
            .filter(Boolean)
            .join('_');
        const fileName = rawName.replace(/[\\/:*?"<>|\s]+/g, '_');

        const dummyVehicle: any = {
            id: finalId,
            docVersion: finalVersion,     // ★ 傳遞版本號
            customFileName: fileName,     // ★ 傳遞完整輸出檔名給 page.tsx
            ...formData, 
            customerSignature: formData.customerSignature, 
            photos: showPhotos ? (formData.contractPhotos || []) : [], 
            price: roundMoney(Number(String(formData.price).replace(/,/g, '')) || 0),
            vipDiscount: roundMoney(Number(String(formData.vipDiscount || 0).replace(/,/g, '')) || 0),
            deposit: roundMoney(depositItems.reduce((sum: number, item: any) => sum + (Number(String(item.amount).replace(/,/g, '')) || 0), 0)),
            customerID: formData.customerId, 
            soldDate: formData.deliveryDate, 
            handoverTime: formData.handoverTime, 
            checklist: checklist, 
            selectedItems: docItems.filter((i: any) => i.isSelected),
            depositItems: depositItems, 
            showTerms: showTerms, 
            showPurchaseGuarantees: showPurchaseGuarantees, 
            showSalesGuarantees: showSalesGuarantees,
            showConsignmentTerms: showConsignmentTerms, // ★ 傳遞寄賣條款開關
            showAttachments: showAttachments, 
            showStampAndSig: showStampAndSig, 
            showPhotos: showPhotos, 
            companyNameEn: formData.companyNameEn,
            companyNameCh: formData.companyNameCh, 
            companyEmail: formData.companyEmail, 
            companyPhone: formData.companyPhone, 
            paymentMethod: Array.from(new Set(depositItems.map((i: any) => i.method).filter(Boolean))).join(' / ') || formData.paymentMethod || 'Cheque'
        };
        
        const originalTitle = document.title;
        document.title = fileName;

        openPrintPreview(selectedDocType, dummyVehicle);

        const restoreTitle = () => { 
            document.title = originalTitle; 
            window.removeEventListener('afterprint', restoreTitle); 
        };
        window.addEventListener('afterprint', restoreTitle);
        setTimeout(restoreTitle, 10000);
    };

    const handleCalculateLoan = () => {
        const price = roundMoney(Number(String(formData.price).replace(/,/g, '')) || 0);
        const vipDiscount = roundMoney(Number(String(formData.vipDiscount || 0).replace(/,/g, '')) || 0);
        const extrasTotal = roundMoney(docItems.filter((i: any) => i.isSelected && !i.isFree).reduce((sum: number, i: any) => sum + (Number(i.amount) || 0), 0));
        const dep = roundMoney(depositItems.reduce((sum, item) => sum + (Number(item.amount) || 0), 0));
        
        const netCarTotal = roundMoney(price + extrasTotal - vipDiscount);
        const loan = roundMoney(netCarTotal - dep);
        
        if (loan < 80000) { 
            alert("⚠️ 貸款額不可少於 HK$80,000"); 
            return; 
        }
        
        setFormData(prev => ({...prev, financeAmount: String(loan)}));
        
        const isUsedCar = Number(formData.previousOwners || 0) > 0;
        
        const calc = calculateAutoLoan(
            netCarTotal, 
            dep, 
            Number(formData.financeMonths), 
            Number(formData.financeRate),
            true, 
            isUsedCar, 
            formData.financeType as 'HP' | 'Lease',
            settings?.commissionTables
        );
        
        if(!calc.error) {
            setFormData(prev => ({
                ...prev, 
                financeMonthly: String(calc.monthlyInstallment), 
                financeCommission: String(calc.dealerCommission)
            }));
            showToast('✅ 上會計數完成！', 'success');
        } else {
            showToast(`❌ ${calc.error}`, 'error');
        }
    };

    const LivePreview = () => {
        const isSalesInvoice = selectedDocType === 'invoice';
        const isServiceInvoice = selectedDocType === 'service_invoice';
        const isReceipt = selectedDocType === 'receipt';
        const isBill = isSalesInvoice || isServiceInvoice || isReceipt;
        const isQuotation = selectedDocType === 'quotation';
        
        const price = roundMoney(Number(String(formData.price).replace(/,/g, '')) || 0);
        const vipDiscount = roundMoney(Number(String(formData.vipDiscount || 0).replace(/,/g, '')) || 0);
        const deposit = roundMoney(depositItems.reduce((sum: number, item: any) => sum + (Number(String(item.amount).replace(/,/g, '')) || 0), 0));
        const extrasTotal = roundMoney(docItems.filter((i: any) => i.isSelected && !i.isFree).reduce((sum: number, i: any) => sum + (Number(String(i.amount).replace(/,/g, '')) || 0), 0));
        
        const ovFee = roundMoney(Number(String(formData.overseasTotalFee).replace(/,/g, '')) || 0);
        const hkFee = roundMoney(Number(String(formData.localTotalFee).replace(/,/g, '')) || 0);
        const orderFeesTotal = (formData.orderType === 'Overseas') ? roundMoney(ovFee + hkFee) : 0;
        
        const basePrice = (formData.orderType === 'Overseas' && orderFeesTotal > 0) ? orderFeesTotal : price;
        const netTotalPrice = roundMoney(basePrice + extrasTotal - vipDiscount);
        const balance = roundMoney(netTotalPrice - deposit);

        const formatPaymentMeta = (item: any) => {
            const methodMap: Record<string, string> = {
                Cheque: '支票', Transfer: '過數', Cash: '現金', FPS: '轉數快', Card: '信用卡', 'Trade-in': '對數',
            };
            const methodText = item.method ? `[${methodMap[item.method] || item.method}]` : '';
            const remarkText = item.remark || item.note ? ` - ${item.remark || item.note}` : '';
            return `${methodText}${remarkText}`;
        };

        // ★ 自動從各筆收款明細彙整不重複的支付方式（相容單筆或多筆混合支付）
        const receiptPaymentMethods = Array.from(
            new Set(
                depositItems
                    .filter((item: any) => Number(item.amount) > 0 || depositItems.length === 1)
                    .map((item: any) => item.method)
                    .filter(Boolean)
            )
        );
        const displayPaymentMethod = receiptPaymentMethods.length > 0 
            ? receiptPaymentMethods.join(' / ') 
            : (formData.paymentMethod || 'Cheque');
        
        const numberToEnglishWords = (n: number) => {
            if (n === 0 || !n) return 'ZERO ONLY';
            const a = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'];
            const b = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];
            const formatChunk = (num: number) => {
                let str = '';
                if (num >= 100) { str += a[Math.floor(num / 100)] + ' HUNDRED '; num %= 100; }
                if (num > 0) {
                    if (str !== '') str += 'AND ';
                    if (num < 20) str += a[num] + ' ';
                    else { str += b[Math.floor(num / 10)] + ' '; if (num % 10 > 0) str += a[num % 10] + ' '; }
                }
                return str;
            };
            let word = ''; let val = Math.floor(n); const cents = Math.round((n - val) * 100);
            if (val >= 1000000) { word += formatChunk(Math.floor(val / 1000000)) + 'MILLION '; val %= 1000000; }
            if (val >= 1000) { word += formatChunk(Math.floor(val / 1000)) + 'THOUSAND '; val %= 1000; }
            if (val > 0) { word += formatChunk(val); }
            word = word.trim();
            
            if (cents > 0) {
                if (word !== '') word += ' AND ';
                word += `CENTS ${formatChunk(cents).trim()}`;
            }
            return word + ' ONLY';
        };

        const titleMap: any = {
            'sales_contract': { en: 'VEHICLE SALES AGREEMENT', ch: '汽車買賣合約' }, 
            'purchase_contract': { en: 'VEHICLE PURCHASE AGREEMENT', ch: '汽車收購合約' }, 
            'consignment_contract': { en: 'VEHICLE CONSIGNMENT AGREEMENT', ch: '汽車寄賣合約' }, 
            'quotation': { en: 'QUOTATION', ch: '報價單' }, 
            'invoice': { en: 'SALES INVOICE', ch: '車輛銷售發票' }, 
            'service_invoice': { en: 'SERVICE INVOICE', ch: '服務/維修發票' },
            'receipt': { en: 'OFFICIAL RECEIPT', ch: '正式收據' } 
        };
        const t = titleMap[selectedDocType] || titleMap['sales_contract'];
        const displayDate = formData.docDate ? new Date(formData.docDate).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB');
        const hasOrderDetails = (isQuotation || selectedDocType === 'sales_contract') && formData.orderType && formData.orderType !== 'None';
        const partPaymentLabel = hasOrderDetails ? 'Part D: Payment Details' : 'Part C: Payment Details';
        const etaDisplay = formData.etaFormat === 'days' ? `${formData.etaDays || '___'} Days (天)` : (formData.etaDate || 'TBC (待定)');

        const curCustomer = { 
            name: formData.customerName || '', 
            phone: formData.customerPhone || '', 
            hkid: formData.customerId || '', 
            address: formData.customerAddress || '' 
        };

        const [containerWidth, setContainerWidth] = useState(380);
        const containerRef = useRef<HTMLDivElement>(null);

        useEffect(() => {
            if (!containerRef.current) return;
            const resizeObserver = new ResizeObserver((entries) => {
                for (let entry of entries) {
                    const width = entry.contentRect.width - 32;
                    if (width > 10) setContainerWidth(width);
                }
            });
            resizeObserver.observe(containerRef.current);
            return () => resizeObserver.disconnect();
        }, []);

        // ★ 放大核對時允許最高放大至 1.15 倍，方便檢查小字與條款
        const dynamicScale = Math.min(containerWidth / 794, isPreviewExpanded ? 1.15 : 1);

        return (
            <div 
                ref={containerRef} 
                onClick={() => { if (isPreviewExpanded) setIsPreviewExpanded(false); }}
                className={`w-full h-full overflow-y-auto overflow-x-hidden pt-4 pb-12 custom-scrollbar flex justify-center items-start ${isPreviewExpanded ? 'bg-transparent' : 'bg-slate-200'}`}
            >
                <div 
                    onClick={(e) => {
                        e.stopPropagation();
                        if (!isPreviewExpanded) setIsPreviewExpanded(true);
                    }}
                    title={isPreviewExpanded ? '核對模式 (按 ESC 或右上角復原)' : '點擊放大核對單據內容'}
                    className={`relative flex-shrink-0 transition-all duration-200 ${!isPreviewExpanded ? 'cursor-zoom-in hover:ring-4 hover:ring-blue-400/50 rounded-sm' : ''}`}
                    style={{ width: `${794 * dynamicScale}px`, height: `${1123 * dynamicScale}px` }}
                >
                    <div className="bg-white shadow-2xl overflow-hidden box-border absolute top-0 left-0" style={{ width: '794px', height: '1123px', transform: `scale(${dynamicScale})`, transformOrigin: 'top left' }}>
                        <div className="p-6 font-sans text-slate-900 h-full pb-[25mm] relative box-border">
                            
                            <div className="flex justify-between items-start mb-2 border-b-2 border-slate-800 pb-1.5">
                                <div className="flex items-center gap-3 min-w-0">
                                    <img src={COMPANY_INFO?.logo_url || ''} alt="Logo" className="w-16 h-16 object-contain flex-shrink-0" onError={(e) => { e.currentTarget.style.display='none'; }} />
                                    <div className="min-w-0">
                                        <h1 className="text-lg font-black text-slate-900 tracking-wide uppercase truncate">{formData.companyNameEn}</h1>
                                        <h2 className="text-base font-bold text-slate-700 tracking-widest truncate">{formData.companyNameCh}</h2>
                                        <div className="text-[8px] text-slate-500 mt-0.5 leading-tight font-serif truncate"><p>{formData.companyAddress}</p><p>Tel: {formData.companyPhone} | Email: {formData.companyEmail}</p></div>
                                    </div>
                                </div>
                                <div className="text-right flex-shrink-0 pl-2">
                                    <div className="text-base font-black text-slate-800 uppercase tracking-widest border-b-2 border-slate-800 inline-block mb-1">{t.en}</div>
                                    <div className="text-[10px] font-bold text-slate-600 tracking-[0.3em] text-center">{t.ch}</div>
                                    <div className="mt-1 text-[9px] font-mono">NO: {docId ? `${selectedDocType === 'sales_contract' ? 'SAL' : isSalesInvoice ? 'INV' : isServiceInvoice ? 'SRV' : selectedDocType === 'quotation' ? 'QUO' : 'DOC'}-${displayDate.replace(/\//g, '')}-${docId.slice(0,6).toUpperCase()}` : 'PREVIEW-DRAFT'}</div>
                                    <div className="text-[9px] font-mono font-bold text-blue-800">DATE: {displayDate}</div>
                                </div>
                            </div>

                            {(!isBill) ? (
                                <>
                                    <div className="grid grid-cols-3 gap-2 mb-2">
                                        <div className="col-span-1">
                                            <div className="bg-slate-800 text-white text-[9px] font-bold px-2 py-0.5 uppercase mb-0.5">Part A: Customer</div>
                                            <div className="border border-slate-300 p-1 text-[9px] min-h-[56px] flex flex-col justify-center space-y-1">
                                                <p className="truncate"><span className="text-slate-500 font-bold">NAME:</span> {curCustomer.name || '(Client)'}</p>
                                                <p className="truncate"><span className="text-slate-500 font-bold">TEL:</span> {curCustomer.phone}</p>
                                                <p className="truncate"><span className="text-slate-500 font-bold">ID/BR:</span> {curCustomer.hkid}</p>
                                            </div>
                                        </div>
                                        <div className="col-span-2">
                                            <div className="bg-slate-800 text-white text-[9px] font-bold px-2 py-0.5 uppercase mb-0.5">Part B: Vehicle Details</div>
                                            <table className="w-full text-[9px] border-collapse border border-slate-300 min-h-[56px]">
                                                <tbody>
                                                    <tr><td className="border p-1 bg-slate-50 font-bold w-[16%]">Reg. No.</td><td className="border p-1 font-mono font-bold w-[34%] text-[10px]">{formData.regMark || 'TBC'}</td><td className="border p-1 bg-slate-50 font-bold w-[16%]">Make/Model</td><td className="border p-1 w-[34%] text-[10px] font-bold">{formData.make} {formData.model}</td></tr>
                                                    <tr><td className="border p-1 bg-slate-50 font-bold">Chassis No.</td><td className="border p-1 font-mono">{formData.chassisNo || 'TBC'}</td><td className="border p-1 bg-slate-50 font-bold">Engine No.</td><td className="border p-1 font-mono">{formData.engineNo || 'TBC'}</td></tr>
                                                    <tr><td className="border p-1 bg-slate-50 font-bold">Year</td><td className="border p-1">{formData.year}</td><td className="border p-1 bg-slate-50 font-bold">Color (Ext/Int)</td><td className="border p-1">{formData.color || '-'} / {formData.colorInterior || '-'}</td></tr>
                                                    <tr><td className="border p-1 bg-slate-50 font-bold">Mileage</td><td className="border p-1">{formData.mileage ? `${Number(formData.mileage).toLocaleString()} km` : '-'}</td><td className="border p-1 bg-slate-50 font-bold">Engine Cap.</td><td className="border p-1">{formData.engineSize ? `${formData.engineSize} cc` : '-'}</td></tr>
                                                    <tr><td className="border p-1 bg-slate-50 font-bold">Transmission</td><td className="border p-1">{formData.transmission === 'Manual' ? 'Manual (手波)' : (formData.transmission === 'Automatic' ? 'Auto (自動波)' : '-')}</td><td className="border p-1 bg-slate-50 font-bold">Seat / Prev.</td><td className="border p-1">{formData.seat || '-'} 座 / {formData.previousOwners || '0'} 手</td></tr>
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>

                                    {formData.contractPhotos.length > 0 && (
                                        <div className={`mb-2 relative ${!showPhotos ? 'print:hidden opacity-40 grayscale' : ''}`}>
                                            {!showPhotos && (
                                                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-red-100/90 text-red-700 text-[10px] font-black px-3 py-1 rounded shadow-lg z-10 border-2 border-red-400 rotate-[-5deg]">
                                                    🚫 列印時不顯示圖片
                                                </div>
                                            )}
                                            <div className="bg-slate-50 border border-slate-200 rounded p-1 flex gap-1 justify-center items-center">
                                                {formData.contractPhotos.map((url: string, idx: number) => (
                                                    <div key={idx} className="w-[34mm] h-[22mm] rounded overflow-hidden border border-slate-300 bg-white shadow-sm flex-shrink-0"><img src={url} className="w-full h-full object-cover" alt="car-thumb" /></div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {hasOrderDetails && (
                                        <div className="mb-2">
                                            <div className="bg-slate-800 text-white text-[9px] font-bold px-2 py-0.5 uppercase mb-0.5">Part C: Order & Shipping Details (訂購與運輸明細)</div>
                                            <table className="w-full text-[9px] border-collapse border border-slate-300">
                                                <tbody>
                                                    <tr><td className="border p-1 bg-slate-50 font-bold w-[20%]">Order Type (類別)</td><td className="border p-1 w-[30%]">{formData.orderType === 'Overseas' ? `Overseas 境外訂購 (${formData.overseasCountry})` : 'Local 本地訂購'}</td><td className="border p-1 bg-slate-50 font-bold w-[20%] text-blue-800">Est. Arrival (ETA)</td><td className="border p-1 font-bold text-blue-700">{etaDisplay}</td></tr>
                                                    {formData.orderType === 'Overseas' && (
                                                        <>
                                                            <tr><td colSpan={4} className="border p-1 bg-slate-100 font-bold text-center">Estimated Overseas Charges (預估當地費用)</td></tr>
                                                            <tr><td colSpan={3} className="border p-1 text-slate-600"><span className="font-bold text-slate-800">Included:</span> {overseasOptions.filter(opt => (formData as any)[opt.k]).map(opt => opt.l).join(', ') || 'N/A'}</td><td className="border p-1 font-mono text-right font-bold">{formatCurrency(ovFee)}</td></tr>
                                                            <tr><td colSpan={4} className="border p-1 bg-slate-100 font-bold text-center">Estimated Local Charges (預估到港本地費用)</td></tr>
                                                            <tr><td colSpan={3} className="border p-1 text-slate-600"><span className="font-bold text-slate-800">Included:</span> {localOptions.filter(opt => (formData as any)[opt.k]).map(opt => opt.l).join(', ') || 'N/A'}</td><td className="border p-1 font-mono text-right font-bold">{formatCurrency(hkFee)}</td></tr>
                                                        </>
                                                    )}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}

                                    <div className="mb-2">
                                        <div className="bg-slate-800 text-white text-[9px] font-bold px-2 py-0.5 uppercase mb-0.5">{partPaymentLabel}</div>
                                        <table className="w-full text-[9px] border-collapse border border-slate-300">
                                            <tbody>
                                                <tr><td className="border p-1 font-bold w-1/2">{(formData.orderType === 'Overseas' && orderFeesTotal > 0) ? 'Overseas & Local Charges (海外與本地總費用)' : 'Vehicle Price (車價)'}</td><td className="border p-1 text-right font-mono font-bold text-[10px]">{formatCurrency(basePrice)}</td></tr>
                                                {docItems.filter((i: any) => i.isSelected).map((item: any, i: number) => (
                                                    <tr key={i} className="border-b"><td className="border p-1 text-slate-600 pl-4">+ {item.desc} {item.isFree ? <span className="font-bold text-slate-400">(贈送 F.O.C.)</span> : ''}</td><td className="border p-1 text-right font-mono">{item.isFree ? <span className="line-through text-slate-400">{formatCurrency(item.amount)}</span> : formatCurrency(item.amount)}</td></tr>
                                                ))}
                                                {vipDiscount > 0 && (
                                                    <tr className="border-b text-amber-700 bg-amber-50/40">
                                                        <td className="border p-1 font-bold pl-4">Less: VIP Discount (VIP 專屬折扣)</td>
                                                        <td className="border p-1 text-right font-mono font-bold text-[10px]">- {formatCurrency(vipDiscount)}</td>
                                                    </tr>
                                                )}
                                                {depositItems.map((item: any, idx: number) => (
                                                    <tr key={`dep-${idx}`} className="border-b text-blue-700 bg-blue-50/30">
                                                        <td className="border p-1 font-bold pl-4">
                                                            Less: {item.label} <span className="text-[8px] font-normal ml-1 text-blue-500">{formatPaymentMeta(item)}</span>
                                                        </td>
                                                        <td className="border p-1 text-right font-mono font-bold text-[10px]">- {formatCurrency(item.amount)}</td>
                                                    </tr>
                                                ))}
                                                <tr className="bg-red-50/50 font-black"><td className="border p-1 uppercase text-[10px]">Balance Due (總結餘/尾數)</td><td className="border p-1 text-right font-mono text-[12px] text-red-600">{formatCurrency(balance)}</td></tr>
                                                {formData.isFinance && (
                                                    <tr className="bg-cyan-50/30 text-[9px]">
                                                        <td colSpan={2} className="border p-1 text-cyan-800"><span className="font-bold">Finance Details (上會安排):</span> Bank: {formData.financeBank} | Loan: {formatCurrency(Number(formData.financeAmount))} | {formData.financeMonths} Mths @ {formData.financeRate}% | <span className="font-bold text-red-600 ml-1">Monthly: {formatCurrency(Number(formData.financeMonthly))}</span></td>
                                                    </tr>
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </>
                            ) : (
                                <>
                                    {isReceipt ? (
                                        // ★★★ 收據 Receipt 排版 (包含明細與車輛資訊) ★★★
                                        <div className="border-[3px] border-double border-slate-800 p-6 mb-4 relative bg-white">
                                            <div className="absolute inset-0 flex items-center justify-center opacity-[0.03] pointer-events-none z-0">
                                                <img src={COMPANY_INFO?.logo_url || ''} className="w-64 h-64 object-contain grayscale" />
                                            </div>

                                            <div className="text-center mb-6 border-b-2 border-slate-800 pb-3 relative z-10">
                                                <h2 className="text-xl font-black tracking-widest text-slate-900 uppercase">OFFICIAL RECEIPT</h2>
                                                <h3 className="text-base font-bold tracking-[0.5em] text-slate-700 mt-1">正式收據</h3>
                                            </div>
                                            
                                            <div className="space-y-5 text-[12px] relative z-10">
                                                <div className="flex items-end">
                                                    <div className="w-36 font-bold text-slate-700 leading-tight">Received from<br/><span className="text-[10px] font-medium text-slate-500">茲收到</span></div>
                                                    <div className="flex-1 border-b border-slate-400 pb-1 font-bold text-[13px] text-slate-900 px-2 italic">{curCustomer.name || '_________________________________'}</div>
                                                </div>
                                                <div className="flex items-end">
                                                    <div className="w-36 font-bold text-slate-700 leading-tight">the sum of H.K. Dollars<br/><span className="text-[10px] font-medium text-slate-500">港幣</span></div>
                                                    <div className="flex-1 border-b border-slate-400 pb-1 font-bold text-[11px] text-slate-800 px-2 uppercase tracking-wide bg-slate-50">{numberToEnglishWords(deposit)}</div>
                                                </div>
                                                
                                                <div className="flex items-start mt-2">
                                                    <div className="w-36 font-bold text-slate-700 leading-tight pt-1">in payment of<br/><span className="text-[10px] font-medium text-slate-500">係付</span></div>
                                                    <div className="flex-1 border-b border-slate-400 pb-2">
                                                        <table className="w-full text-xs">
                                                            <tbody>
                                                                {depositItems.map((item: any, idx: number) => (
                                                                    <tr key={idx}>
                                                                        <td className="py-1 font-bold text-slate-800">
                                                                            • {item.label} <span className="text-[9px] text-slate-500 font-normal ml-1">{formatPaymentMeta(item)}</span>
                                                                        </td>
                                                                        <td className="py-1 text-right font-mono font-bold text-blue-700">{formatCurrency(item.amount)}</td>
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                </div>

                                                {(formData.regMark || formData.chassisNo) && (
                                                    <div className="flex items-start mt-2">
                                                        <div className="w-36 font-bold text-slate-700 leading-tight pt-1">Vehicle Ref.<br/><span className="text-[10px] font-medium text-slate-500">相關車輛</span></div>
                                                        <div className="flex-1 border-b border-slate-400 pb-2 text-[11px] text-slate-600 leading-relaxed font-mono">
                                                            {formData.year} {formData.make} {formData.model} <br/>
                                                            {formData.regMark && <span>Reg Mark: <span className="font-bold text-slate-800 mr-4">{formData.regMark}</span></span>}
                                                            {formData.chassisNo && <span>Chassis: <span className="font-bold text-slate-800">{formData.chassisNo}</span></span>}
                                                        </div>
                                                    </div>
                                                )}

                                                <div className="flex items-end justify-between mt-8 pt-3">
                                                    <div className="flex items-center">
                                                        <span className="text-xl font-black text-slate-800 mr-3 italic">HK$</span>
                                                        <div className="border-y-4 border-slate-800 py-1 px-6 bg-slate-50 font-mono font-black text-lg text-slate-900 tracking-wider shadow-sm flex items-center gap-2">
                                                            {new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(deposit)}
                                                            <div className="border border-red-500 text-red-600 text-[10px] font-black uppercase px-1 py-0.5 rounded-sm transform -rotate-6">PAID</div>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <div className="text-[10px] text-slate-500 font-bold text-right">Payment Method<br/>交來</div>
                                                        <div className="border-b border-slate-400 pb-1 px-4 font-mono font-bold text-slate-800 min-w-[100px] text-center">{displayPaymentMethod}</div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        <>
                                            {/* ★★★ 發票 Invoice 客戶渲染區塊 ★★★ */}
                                            <div className="flex justify-between items-start border-b-2 border-slate-800 pb-4 mb-4 mt-2">
                                                <div className="w-1/2 space-y-1.5">
                                                    <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Bill To / 致：</h4>
                                                    <div className="text-base font-black text-slate-900 uppercase">
                                                        {curCustomer.name || '________________________'}
                                                    </div>
                                                    
                                                    {curCustomer.address && (
                                                        <div className="text-[10px] text-slate-700">{curCustomer.address}</div>
                                                    )}
                                                    
                                                    <div className="flex flex-col gap-0.5 mt-1">
                                                        {curCustomer.phone && (
                                                            <div className="text-[10px] text-slate-700 font-mono">
                                                                <span className="text-[9px] text-slate-500 mr-1">TEL:</span>{curCustomer.phone}
                                                            </div>
                                                        )}
                                                        {curCustomer.hkid && (
                                                            <div className="text-[10px] text-slate-700 font-mono">
                                                                <span className="text-[9px] text-slate-500 mr-1">ID/BR:</span>{curCustomer.hkid}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="mb-2">
                                                <div className="bg-slate-800 text-white text-[9px] font-bold px-2 py-0.5 uppercase mb-0.5">Vehicle Reference (車輛資料)</div>
                                                <table className="w-full text-[9px] border-collapse border border-slate-300">
                                                    <tbody>
                                                        <tr><td className="border p-1 bg-slate-50 font-bold w-[20%]">Reg. No. (車牌)</td><td className="border p-1 font-mono font-bold w-[30%] text-[10px]">{formData.regMark || 'TBC'}</td><td className="border p-1 bg-slate-50 font-bold w-[20%]">Make/Model</td><td className="border p-1 w-[30%] text-[10px] font-bold">{formData.make} {formData.model}</td></tr>
                                                        <tr><td className="border p-1 bg-slate-50 font-bold">Year (年份)</td><td className="border p-1 font-bold">{formData.year || 'N/A'}</td><td className="border p-1 bg-slate-50 font-bold">Color (顏色)</td><td className="border p-1">{formData.color || 'N/A'} {formData.colorInterior ? `(Int: ${formData.colorInterior})` : ''}</td></tr>
                                                        <tr><td className="border p-1 bg-slate-50 font-bold">Chassis No. (車身)</td><td colSpan={3} className="border p-1 font-mono">{formData.chassisNo || 'N/A'}</td></tr>
                                                    </tbody>
                                                </table>
                                            </div>
                                            
                                            {formData.contractPhotos.length > 0 && (
                                                <div className={`mb-2 relative ${!showPhotos ? 'print:hidden opacity-40 grayscale' : ''}`}>
                                                    {!showPhotos && (
                                                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-red-100/90 text-red-700 text-[10px] font-black px-3 py-1 rounded shadow-lg z-10 border-2 border-red-400 rotate-[-5deg]">
                                                            🚫 列印時不顯示圖片
                                                        </div>
                                                    )}
                                                    <div className="bg-slate-50 border border-slate-200 rounded p-1 flex gap-1 justify-center items-center">
                                                        {formData.contractPhotos.map((url: string, idx: number) => (
                                                            <div key={idx} className="w-[34mm] h-[22mm] rounded overflow-hidden border border-slate-300 bg-white shadow-sm flex-shrink-0"><img src={url} className="w-full h-full object-cover" alt="car-thumb" /></div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}

                                            {isServiceInvoice ? (
                                                <table className="w-full text-[9px] border-collapse mb-4">
                                                    <thead><tr className="bg-slate-800 text-white"><th className="p-1 text-left">Service / Description (服務項目與描述)</th><th className="p-1 text-right">Amount (HKD)</th></tr></thead>
                                                    <tbody>
                                                        {docItems.filter((i: any) => i.isSelected).map((item: any, i: number) => (
                                                            <tr key={i} className="border-b"><td className="p-1 font-bold text-slate-700 pl-4">{item.desc} {item.isFree ? <span className="font-bold text-slate-400">(贈送)</span> : ''}</td><td className="p-1 text-right font-mono text-[11px]">{item.isFree ? <span className="line-through text-slate-400">{formatCurrency(item.amount)}</span> : formatCurrency(item.amount)}</td></tr>
                                                        ))}
                                                        {depositItems.length > 0 && depositItems[0].amount > 0 && depositItems.map((item: any, idx: number) => (
                                                            <tr key={`dep-${idx}`} className="border-b bg-blue-50/30">
                                                                <td className="p-1 font-bold text-blue-700 pl-4">
                                                                    Less: {item.label} (已扣除) <span className="text-[8px] font-normal ml-1 text-blue-500">{formatPaymentMeta(item)}</span>
                                                                </td>
                                                                <td className="p-1 text-right font-mono text-blue-600 text-[11px]">- {formatCurrency(item.amount)}</td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                    <tfoot><tr className="bg-slate-100 font-bold text-[10px] border-t-2 border-slate-800"><td className="p-1 text-right uppercase tracking-widest">Total Due (應付總額)</td><td className="p-1 text-right font-mono text-[12px] text-red-600">{formatCurrency(roundMoney(extrasTotal - deposit))}</td></tr></tfoot>
                                                </table>
                                            ) : (
                                                <table className="w-full text-[9px] border-collapse mb-4">
                                                    <thead><tr className="bg-slate-800 text-white"><th className="p-1 text-left">Description</th><th className="p-1 text-right">Amount</th></tr></thead>
                                                    <tbody>
                                                        <tr className="border-b"><td className="p-1 font-bold text-purple-800">{(formData.orderType === 'Overseas' && orderFeesTotal > 0) ? 'Overseas & Local Charges (海外與本地總費用)' : `Vehicle Price (${formData.make} ${formData.model})`}</td><td className="p-1 text-right font-mono font-bold text-[11px] text-purple-800">{formatCurrency(basePrice)}</td></tr>
                                                        {docItems.filter((i: any) => i.isSelected).map((item: any, i: number) => (
                                                            <tr key={i} className="border-b"><td className="p-1 font-medium text-slate-600 pl-4">+ {item.desc} {item.isFree ? <span className="font-bold text-slate-400">(贈送 F.O.C.)</span> : ''}</td><td className="p-1 text-right font-mono">{item.isFree ? <span className="line-through text-slate-400">{formatCurrency(item.amount)}</span> : formatCurrency(item.amount)}</td></tr>
                                                        ))}
                                                        {vipDiscount > 0 && (
                                                            <tr className="border-b text-amber-700 bg-amber-50/40">
                                                                <td className="p-1 font-bold pl-4">Less: VIP Discount (VIP 專屬折扣)</td>
                                                                <td className="p-1 text-right font-mono font-bold text-[11px]">- {formatCurrency(vipDiscount)}</td>
                                                            </tr>
                                                        )}
                                                        {depositItems.map((item: any, idx: number) => (
                                                            <tr key={`dep-${idx}`} className="border-b text-blue-700 bg-blue-50/30">
                                                                <td className="border p-1 font-bold pl-4">
                                                                    Less: {item.label} <span className="text-[8px] font-normal ml-1 text-blue-500">{formatPaymentMeta(item)}</span>
                                                                </td>
                                                                <td className="border p-1 text-right font-mono font-bold text-[11px]">- {formatCurrency(item.amount)}</td>
                                                            </tr>
                                                        ))}
                                                        {formData.isFinance && (
                                                            <tr className="bg-cyan-50/30 text-[9px]">
                                                                <td colSpan={2} className="p-1 text-cyan-800"><span className="font-bold">Finance Details (上會安排):</span> Bank: {formData.financeBank} | Loan: {formatCurrency(Number(formData.financeAmount))} | {formData.financeMonths} Mths @ {formData.financeRate}% | <span className="font-bold text-red-600 ml-1">Monthly: {formatCurrency(Number(formData.financeMonthly))}</span></td>
                                                            </tr>
                                                        )}
                                                    </tbody>
                                                    <tfoot><tr className="bg-red-50/50 font-bold text-[10px] border-t-2 border-slate-800"><td className="p-1 text-right uppercase tracking-widest">{balance < 0 ? 'Refund Due (應退款項)' : 'Balance Due (應付尾數)'}</td><td className="p-1 text-right font-mono text-[12px] text-red-600">{formatCurrency(Math.abs(balance))}</td></tr></tfoot>
                                                </table>
                                            )}
                                        </>
                                    )}
                                </>
                            )}

                            {showAttachments && !isReceipt && (
                                <div className="mb-2">
                                    <div className="font-bold text-[9px] mb-1 text-slate-800">ATTACHMENTS (隨車附件):</div>
                                    <div className="flex flex-wrap gap-4 text-[9px] font-bold text-slate-800">
                                        <div className="flex items-center gap-1"><div className="border border-slate-600 w-3 h-3 flex items-center justify-center text-[10px] leading-none pb-[1px]">{checklist.vrd ? '✓' : ''}</div> VRD (牌簿)</div>
                                        <div className="flex items-center gap-1"><div className="border border-slate-600 w-3 h-3 flex items-center justify-center text-[10px] leading-none pb-[1px]">{checklist.keys ? '✓' : ''}</div> Spare Key (後備匙)</div>
                                        <div className="flex items-center gap-1"><div className="border border-slate-600 w-3 h-3 flex items-center justify-center text-[10px] leading-none pb-[1px]">{checklist.tools ? '✓' : ''}</div> Tools (工具)</div>
                                        <div className="flex items-center gap-1"><div className="border border-slate-600 w-3 h-3 flex items-center justify-center text-[10px] leading-none pb-[1px]">{checklist.manual ? '✓' : ''}</div> Manual (說明書)</div>
                                        {checklist.other && <div className="ml-2 text-slate-600 font-medium">| 其他: {checklist.other}</div>}
                                    </div>
                                </div>
                            )}

                            {!isBill && showTerms && (
                                <div className="mb-2 p-1.5 border-2 border-slate-800 bg-gray-50 text-[8px] leading-normal text-justify font-serif">
                                    {isQuotation ? (
                                        <p>VALIDITY: This quotation is valid for 14 days. Prices and ETA are subject to change without prior notice. 本報價單有效期為發出日起計 14 天。預計費用及到港時間 (ETA) 或會作適度調整。</p>
                                    ) : (
                                        <>
                                            <p>I, <b>{formData.customerName || '___________'}</b>, agree to <b>{selectedDocType === 'purchase_contract' ? 'sell' : selectedDocType === 'consignment_contract' ? 'consign' : 'purchase'}</b> the vehicle {selectedDocType === 'purchase_contract' || selectedDocType === 'consignment_contract' ? 'to' : 'from'} <b>{formData.companyNameEn}</b> at HKD <b>{formatCurrency(netTotalPrice)}</b> (Total{vipDiscount > 0 ? `, after VIP Discount of ${formatCurrency(vipDiscount)}` : ''}) on <b>{formData.deliveryDate || '___________'}</b> at <b>{formData.handoverTime || '_______'}</b>. Responsibilities for traffic contraventions transfer at this time.<br/>
                                            本人 <b>{formData.customerName || '___________'}</b> 同意以總價金 <b>{formatCurrency(netTotalPrice)}</b>{vipDiscount > 0 ? `（已扣除 VIP 折扣 ${formatCurrency(vipDiscount)}）` : ''} {selectedDocType === 'purchase_contract' ? '將上述車輛售予' : selectedDocType === 'consignment_contract' ? '將上述車輛委託寄賣予' : '向'} <b>{formData.companyNameCh}</b> {selectedDocType === 'purchase_contract' || selectedDocType === 'consignment_contract' ? '' : '購買上述車輛'}，交車時間為 <b>{formData.deliveryDate || '___________'} {formData.handoverTime || '_______'}</b>。此時間點前後之交通違例及法律責任概由相應方負責。</p>
                                            
                                            {selectedDocType === 'purchase_contract' && showPurchaseGuarantees && (
                                                <div className="mt-1.5 pt-1.5 border-t border-slate-300">
                                                    <p className="font-bold mb-0.5 text-slate-800">Seller's Warranties and Guarantees 賣方保證條款：</p>
                                                    <ol className="list-decimal pl-4 space-y-0.5 text-[7.5px] leading-tight">
                                                        <li><b>Clear Title & No Encumbrances:</b> The Seller warrants that the Vehicle is free from any outstanding finance, loans, debts, or third-party encumbrances. <br/><span className="text-slate-700"><b>無債務及順利過戶：</b>賣方保證上述車輛並無任何未清繳之財務、貸款或第三方權利負擔，且可合法順利轉讓予買方。</span></li>
                                                        <li><b>Vehicle Condition:</b> The Seller guarantees that the Vehicle has never been involved in any major accidents resulting in structural damage, nor has it ever been damaged by flooding. <br/><span className="text-slate-700"><b>車輛狀況：</b>賣方保證上述車輛從未涉及任何導致結構受損之重大意外，亦從未受過水浸損壞。</span></li>
                                                        <li><b>Cross-Border Quota Clearance (If Applicable):</b> For vehicles with prior cross-border registration, the Seller warrants that all associated quotas have been completely detached. <br/><span className="text-slate-700"><b>中港指標退清 (如適用)：</b>若為跨境車輛，賣方保證已徹底註銷及退清該車輛與之前所有中港車牌指標之關聯。</span></li>
                                                    </ol>
                                                </div>
                                            )}

                                            {selectedDocType === 'sales_contract' && showSalesGuarantees && (
                                                <div className="mt-1.5 pt-1.5 border-t border-slate-300">
                                                    <p className="font-bold mb-0.5 text-slate-800">Purchaser's Acknowledgements and Terms 買方確認及合約條款：</p>
                                                    <ol className="list-decimal pl-4 space-y-0.5 text-[7px] leading-tight">
                                                        <li><b>"As-Is" Condition:</b> The Buyer acknowledges having inspected the Vehicle (or waived such right) and agrees to purchase it strictly "As-Is". <br/><span className="text-slate-700"><b>現狀買賣：</b>買方確認已檢驗上述車輛（或自願放棄驗車權利），並同意以「現狀」(As-Is) 購入。賣方對車輛之性能或質量不作任何保證。</span></li>
                                                        <li><b>Odometer Disclaimer:</b> As a pre-owned vehicle, the odometer reading is indicative only. The Seller cannot warrant the vehicle's history or dashboard alterations. <br/><span className="text-slate-700"><b>里數免責：</b>此為二手車輛，儀錶板里數僅供參考。賣方無法保證該儀錶板未曾被前任車主干擾或更換。</span></li>
                                                        <li><b>Post-Delivery Liability:</b> Upon vehicle handover, all risks, liabilities, and subsequent repair costs pass entirely to the Buyer. <br/><span className="text-slate-700"><b>交車後免責：</b>自交車之時起，所有風險、法律責任及日後維修費用均由買方承擔，賣方概不負責。</span></li>
                                                        <li><b>Non-Refundable Deposit & Forfeiture:</b> All deposits paid are strictly non-refundable. Should the Buyer fail to complete the purchase or take delivery within the agreed timeframe, the Seller reserves the absolute right to terminate this Agreement, forfeit the entire deposit as liquidated damages, and resell the vehicle. <br/><span className="text-slate-700 font-bold text-red-800"><b>訂金沒收 (殺訂) 條款：買方所付之訂金概不退還。若買方未能按時支付尾數或完成交易，賣方保留絕對權利單方面終止合約，並全數沒收訂金作為預定違約金，且有權將車輛自由轉售。</b></span></li>
                                                        {formData.orderType !== 'None' && (
                                                            <li><b>Vehicle Order & ETA:</b> For ordered vehicles, the Estimated Time of Arrival (ETA) is indicative. Delays caused by shipping, customs, or factors beyond the Seller's control shall not entitle the Buyer to cancel the order or demand a refund. <br/><span className="text-slate-700"><b>訂購車輛特別條款：</b>針對非現貨之訂購車輛，預計到港時間 (ETA) 僅供參考。因船期、海關或非賣方所能控制之因素導致的延誤，買方無權藉此要求取消訂單或退還訂金。</span></li>
                                                        )}
                                                    </ol>
                                                </div>
                                            )}

                                            {/* ★ 新增：寄賣合約專屬保障條款 (Consignment Terms) */}
                                            {selectedDocType === 'consignment_contract' && showConsignmentTerms && (
                                                <div className="mt-1.5 pt-1.5 border-t border-slate-300">
                                                    <p className="font-bold mb-0.5 text-slate-800">Consignment Terms & Conditions 委託寄賣條款：</p>
                                                    <ol className="list-decimal pl-4 space-y-0.5 text-[7px] leading-tight">
                                                        <li>
                                                            <b>Exclusive Consignment Period ({formData.consignmentMonths || '3'} Months Min.):</b> The Owner grants {formData.companyNameEn} the exclusive right to market and sell the Vehicle for a minimum period of <b>{formData.consignmentMonths || '3'} months</b> from the date hereof. Should the Owner withdraw the Vehicle early or sell it privately during this period, any fee waiver shall be revoked and the Owner shall reimburse all incurred storage, detailing, marketing, and administrative costs.<br/>
                                                            <span className="text-slate-700"><b>獨家寄賣期（最少 {formData.consignmentMonths || '3'} 個月）：</b>委託方授予本公司由本合約日期起計最少 <b>{formData.consignmentMonths || '3'} 個月</b>之獨家銷售代理權。若委託方於期內提前撤回車輛或私下交易，任何費用豁免將自動失效，委託方須全數補回已產生之停泊、美容、宣傳及行政費用。</span>
                                                        </li>
                                                        <li>
                                                            <b>Net Settlement & Pricing Authority:</b> The agreed price stated above represents the net amount payable to the Owner upon completion. The Company has full discretion on retail pricing; any excess achieved above the agreed net price shall belong solely to the Company as commission/profit without obligation to disclose the final sale price.<br/>
                                                            <span className="text-slate-700"><b>實收淨價及定價權：</b>上述車價為成交後委託方之實收淨價。本公司對外銷售擁有全權定價權，任何高於約定實收價之溢價全數歸本公司作佣金及利潤，無須向委託方披露最終成交價。</span>
                                                        </li>
                                                        <li>
                                                            {formData.waiveConsignmentFees !== false ? (
                                                                <>
                                                                    <b>Storage, Maintenance & Related Fees (Waived):</b> Subject to completion of the minimum consignment period, the Company agrees to <b>waive</b> standard showroom storage, basic detailing, routine maintenance check, and marketing fees. Major mechanical repairs or statutory renewals require prior approval and remain at the Owner's expense.<br/>
                                                                    <span className="text-slate-700"><b>保養維護及相關費用（已獲豁免）：</b>在完成最短寄賣期之前提下，本公司同意<b>豁免</b>寄賣期內之展廳停泊、基本美容、日常保養檢查及廣告宣傳費用；惟重大維修、牌費及驗車等法定開支仍須經委託方同意並由委託方承擔。</span>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <b>Storage, Maintenance & Related Fees:</b> All showroom storage, routine maintenance, repair, detailing, inspection, and licensing costs incurred during the consignment period shall be borne by the Owner and may be deducted from the final sale proceeds.<br/>
                                                                    <span className="text-slate-700"><b>保養維護及相關費用：</b>寄賣期內所產生之停泊、保養維護、維修、美容、驗車及牌費等相關費用概由委託方承擔，本公司有權於最終成交款項中直接扣除。</span>
                                                                </>
                                                            )}
                                                        </li>
                                                        <li>
                                                            <b>Title, Encumbrances & Condition Warranty:</b> The Owner warrants clear title, no major structural accident or flood damage, and valid licence/insurance throughout consignment. Where outstanding finance exists, the Owner authorizes the Company to settle the redemption balance directly from the sale proceeds.<br/>
                                                            <span className="text-slate-700"><b>產權及車況保證：</b>委託方保證擁有車輛合法業權、從未涉及結構大撞或水浸，並於寄賣期內維持有效牌費及保險。如車輛仍有未清還之財務按揭，委託方授權本公司從成交款項中直接代為贖會。</span>
                                                        </li>
                                                        <li>
                                                            <b>Marketing, Test Drive & Risk Disclaimer:</b> The Owner authorizes the Company to display, photograph, advertise, and conduct accompanied test drives/inspections. While exercising reasonable care, the Company shall not be liable for natural wear and tear, battery drain, mechanical failure, or force majeure.<br/>
                                                            <span className="text-slate-700"><b>展示試車授權及免責：</b>委託方授權本公司展示、拍攝宣傳及在職員陪同下進行試車或驗車。本公司將盡合理保管義務，惟對自然損耗、電池虧電、機件故障或不可抗力所致之損失概不負責。</span>
                                                        </li>
                                                        <li>
                                                            <b>Settlement Terms:</b> Net proceeds shall be settled to the Owner within 7 working days after the Company receives full cleared funds from the buyer and ownership transfer is completed.<br/>
                                                            <span className="text-slate-700"><b>結算條款：</b>本公司將於收妥買方全部兌現款項並完成過戶手續後 7 個工作天內，向委託方結算上述實收車款。</span>
                                                        </li>
                                                    </ol>
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>
                            )}

                            {isSalesInvoice && showTerms && (
                                <div className="mb-2 p-1.5 border-2 border-slate-800 bg-gray-50 text-[8px] leading-normal text-justify font-serif">
                                    <p className="font-bold mb-0.5 text-slate-800">Invoice Terms & Conditions 發票條款：</p>
                                    <ol className="list-decimal pl-4 space-y-0.5 text-[7.5px] leading-tight">
                                        <li><b>Title of Goods:</b> The title and ownership of the vehicle(s) and goods remain with the Seller until all payments are cleared in full. <br/><span className="text-slate-700"><b>貨物擁有權：</b>在所有款項全數結清之前，車輛及相關貨品之擁有權仍歸賣方所有。</span></li>
                                        <li><b>"As-Is" Condition:</b> The goods are sold strictly on an "As-Is" basis. <br/><span className="text-slate-700"><b>現狀買賣：</b>所有貨物及車輛均以「現狀」出售，賣方不作任何明示或暗示之保證。</span></li>
                                        <li><b>Payment:</b> Cheques should be crossed and made payable to "{formData.companyNameEn}". Official receipt will only be issued upon clearance of cheque.<br/><span className="text-slate-700"><b>付款方式：</b>支票請劃線並抬頭註明「{formData.companyNameEn}」。正式收據須待支票兌現後方為有效。</span></li>
                                    </ol>
                                </div>
                            )}

                            {formData.enablePaymentAuth && (
                                <div className="mb-1.5 p-1 border-2 border-slate-800 bg-slate-50 break-inside-avoid no-break">
                                    <h3 className="text-[8px] font-black text-slate-800 uppercase border-b border-slate-300 pb-0.5 mb-1">代收款委託授權書 / Third-Party Payment Auth.</h3>
                                    <div className="text-[7px] text-slate-700 leading-tight text-justify font-serif">
                                        <p><strong>1. 授權聲明：</strong> 賣方（授權人）現正式並不可撤銷地指示買方（{formData.companyNameCh}），將本合約項下之車款餘額支付予以下指定受款人。<br/><span className="italic text-slate-500 text-[6.5px]">The Vendor irrevocably authorizes the Purchaser ({formData.companyNameEn}) to pay the vehicle purchase balance to the designated Payee below.</span></p>
                                        <div className="flex gap-3 px-1 py-1 bg-white border border-slate-300 my-1 font-sans">
                                            <div className="flex items-end flex-[1.2] min-w-0">
                                                <span className="font-bold whitespace-nowrap shrink-0">受款方名稱 Payee Name:</span>
                                                <span className="font-bold border-b border-slate-400 flex-1 px-1 text-[8px] text-center truncate">{formData.authPayeeName || '\u00A0'}</span>
                                            </div>
                                            <div className="flex items-end flex-[0.8] min-w-0">
                                                <span className="font-bold whitespace-nowrap shrink-0">證件號碼 ID/BR No.:</span>
                                                <span className="font-bold border-b border-slate-400 flex-1 px-1 text-[8px] text-center truncate">{formData.authPayeeId || '\u00A0'}</span>
                                            </div>
                                        </div>
                                        <p><strong>2. 免責條款：</strong> 買方一經將款項支付予上述受款人，即視為已完全履行付款義務。賣方承擔因此引起之任何法律及財務責任，與買方無涉。<br/><span className="italic text-slate-500 text-[6.5px]">Payment made to the Payee shall be deemed as full discharge of Purchaser's payment obligations. The Vendor assumes all liabilities arising from this arrangement.</span></p>
                                    </div>
                                </div>
                            )}

                            {formData.remarks && (
                                <div className="mb-2 border border-dashed border-slate-300 p-1.5 text-[9px] font-mono leading-relaxed bg-slate-50">
                                    <span className="font-bold text-slate-500">Remarks:</span><p className="mt-0.5 whitespace-pre-wrap">{formData.remarks}</p>
                                </div>
                            )}
                        </div>

                        <div className="absolute bottom-4 left-6 right-6 bg-transparent pointer-events-none">
                            <div className="grid grid-cols-2 gap-12 w-full">
                                <div className="relative pt-1 border-t border-slate-800 text-center">
                                    {showStampAndSig && (
                                        <div className="absolute bottom-full left-1/2 -translate-x-[62%] translate-y-3 flex items-center justify-center">
                                            <div className="relative">
                                                <div className="opacity-90"><CompanyStamp nameEn={formData.companyNameEn} nameCh={formData.companyNameCh} /></div>
                                                <div className="absolute top-1/2 left-[65%] transform -translate-y-[60%] -rotate-[5deg] z-20 pointer-events-none">
                                                    <SignatureImg />
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                    <p className="font-bold text-[9px] uppercase mt-1 leading-none">For and on behalf of {formData.companyNameEn}</p>
                                </div>
                                <div className="relative pt-1 border-t border-slate-800 text-center">
                                    {formData.customerSignature && (
                                        <div className="absolute bottom-full left-1/2 -translate-x-1/2 flex items-center justify-center pointer-events-none">
                                            <img src={formData.customerSignature} className="h-[20mm] w-auto object-contain mix-blend-multiply" alt="Signature" />
                                        </div>
                                    )}
                                    <p className="font-bold text-[9px] uppercase mt-1 leading-none">{isQuotation ? "Customer Confirmation" : (isBill ? "Received By" : "Customer Signature")}</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    if (viewMode === 'list') {
        return (
            <div className="h-full flex flex-col bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-4 md:p-5 border-b flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-50">
                    <h2 className="text-lg md:text-xl font-bold text-slate-800 flex items-center"><FileText className="mr-2 text-blue-600"/> 單據紀錄 (Document History)</h2>
                    <button onClick={startNewDoc} className="w-full md:w-auto px-6 py-2.5 bg-blue-600 text-white rounded-xl font-bold text-sm hover:bg-blue-700 flex items-center justify-center shadow-md transition-transform active:scale-95"><Plus size={16} className="mr-1"/> 開新單據</button>
                </div>
                
                <div className="bg-white p-3 border-b border-slate-200 flex flex-wrap gap-4 items-center shadow-sm z-10">
                    <div className="flex items-center gap-2">
                        <label className="text-[10px] font-bold text-slate-500">類型:</label>
                        <select value={filterType} onChange={e => setFilterType(e.target.value)} className="border p-1.5 rounded text-xs font-bold text-slate-700 outline-none bg-slate-50 focus:ring-2 ring-blue-100 cursor-pointer">
                            <option value="All">全部單據</option>
                            <option value="sales_contract">買賣合約</option>
                            <option value="purchase_contract">收車合約</option>
                            <option value="consignment_contract">寄賣合約</option>
                            <option value="quotation">報價單</option> 
                            <option value="invoice">發票</option>
                            <option value="receipt">收據</option>
                        </select>
                    </div>
                    
                    <div className="flex items-center gap-2 relative">
                        <label className="text-[10px] font-bold text-slate-500">搜尋:</label>
                        <div className="relative">
                            <Search size={14} className="absolute left-2 top-1/2 transform -translate-y-1/2 text-gray-400"/>
                            <input value={docSearchTerm} onChange={e => setDocSearchTerm(e.target.value)} placeholder="全面搜尋..." className="pl-7 pr-2 py-1.5 border rounded text-xs outline-none focus:border-blue-500 w-48 bg-slate-50"/>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 p-1.5 rounded-lg ml-auto">
                        <label className="flex items-center text-[10px] font-bold text-gray-700 cursor-pointer mr-2">
                            <input type="checkbox" checked={isDateFilterEnabled} onChange={(e) => setIsDateFilterEnabled(e.target.checked)} className="mr-1.5 accent-blue-600"/>
                            鎖定區間
                        </label>
                        <div className={`flex items-center gap-1 transition-opacity ${!isDateFilterEnabled ? 'opacity-40 pointer-events-none' : 'opacity-100'}`}>
                            <input type="date" value={filterStartDate} onChange={e => { setFilterStartDate(e.target.value); setIsDateFilterEnabled(true); }} className="border-b border-gray-300 p-0.5 text-xs outline-none bg-transparent cursor-pointer" tabIndex={!isDateFilterEnabled ? -1 : 0}/>
                            <span className="text-gray-400 text-xs">至</span>
                            <input type="date" value={filterEndDate} onChange={e => { setFilterEndDate(e.target.value); setIsDateFilterEnabled(true); }} className="border-b border-gray-300 p-0.5 text-xs outline-none bg-transparent cursor-pointer" tabIndex={!isDateFilterEnabled ? -1 : 0}/>
                        </div>
                    </div>
                </div>

                {selectedForMerge.length > 0 && (
                    <div className="bg-indigo-50 border-b border-indigo-100 p-2.5 flex items-center justify-between z-10">
                        <span className="text-xs font-bold text-indigo-700">已選取 {selectedForMerge.length} 張單據</span>
                        <div className="flex gap-2">
                            <button onClick={() => setSelectedForMerge([])} className="text-xs text-slate-500 hover:bg-slate-200 px-3 py-1.5 rounded">取消選取</button>
                            <button onClick={handleInitMerge} className="text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-4 py-1.5 rounded shadow-sm">合併單據</button>
                        </div>
                    </div>
                )}

                <div className="flex-1 overflow-y-auto bg-slate-50/50 p-0 md:p-2">
                    {filteredDocHistory.length === 0 ? <div className="text-center text-slate-400 py-10">找不到符合過濾條件的紀錄</div> : (
                        <div className="w-full overflow-x-auto rounded-xl shadow-sm border border-slate-200 scrollbar-thin scrollbar-thumb-slate-300">
                            <table className="w-full min-w-[900px] text-sm text-left border-collapse bg-white">
                                <thead className="bg-slate-100 text-slate-600 border-b sticky top-0 shadow-sm z-10">
                                    <tr>
                                        <th className="p-3 w-10 text-center"><Check size={16} className="text-slate-400 mx-auto"/></th>
                                        <th 
                                            className="p-3 w-36 cursor-pointer hover:bg-slate-200 transition-colors select-none group"
                                            onClick={() => setSortMode(prev => prev === 'created' ? 'updated' : 'created')}
                                            title="點擊切換排序方式"
                                        >
                                            <div className="flex items-center gap-1">
                                                {sortMode === 'created' ? '建立日期 ▼' : '更新日期 ▼'}
                                                <span className="text-[9px] text-slate-400 bg-slate-200 px-1.5 py-0.5 rounded-full group-hover:bg-blue-100 group-hover:text-blue-600 transition-colors">
                                                    切換
                                                </span>
                                            </div>
                                        </th>
                                        <th className="p-3 w-32">單據類型</th>
                                        <th className="p-3">摘要內容</th>
                                        <th className="p-3 text-right w-32">總金額</th>
                                        <th className="p-3 text-right w-24">操作</th>
                                    </tr>
                                </thead>
                            <tbody className="divide-y divide-slate-100">
                                {filteredDocHistory.map((doc: any) => {
                                    const typeMap: Record<string, string> = {
                                        'sales_contract': '買賣合約', 'purchase_contract': '收車合約',
                                        'consignment_contract': '寄賣合約', 'quotation': '報價單', 'invoice': '賣車發票', 'service_invoice': '服務發票', 'receipt': '收據'
                                    };
                                    const typeName = typeMap[doc.type] || doc.type;
                                    const summaryText = doc.formData 
                                        ? `${doc.formData.customerName || '無聯絡人'} - ${doc.formData.regMark || '無車牌'} - ${doc.formData.year || ''} ${doc.formData.make || ''} ${doc.formData.model || ''}`
                                        : doc.summary;
                                    
                                    const docDateStr = doc.formData?.docDate || (doc.updatedAt?.toDate ? doc.updatedAt.toDate().toISOString().split('T')[0] : 'N/A');

                                    const price = roundMoney(Number(String(doc.formData?.price || '').replace(/,/g, '')) || 0);
                                    const vipDiscount = roundMoney(Number(String(doc.formData?.vipDiscount || '').replace(/,/g, '')) || 0);
                                    const ovFee = roundMoney(Number(String(doc.formData?.overseasTotalFee || '').replace(/,/g, '')) || 0);
                                    const hkFee = roundMoney(Number(String(doc.formData?.localTotalFee || '').replace(/,/g, '')) || 0);
                                    const orderFeesTotal = doc.formData?.orderType === 'Overseas' ? roundMoney(ovFee + hkFee) : 0;
                                    
                                    const basePrice = (doc.formData?.orderType === 'Overseas' && orderFeesTotal > 0) ? orderFeesTotal : price;
                                    const extrasTotal = roundMoney((doc.docItems || []).filter((i:any) => i.isSelected && !i.isFree).reduce((sum:number, i:any) => sum + (Number(String(i.amount).replace(/,/g, '')) || 0), 0));
                                    
                                    const totalAmt = roundMoney(basePrice + extrasTotal - vipDiscount);
                                    return (
                                        <tr key={doc.id} className={`hover:bg-blue-50/50 cursor-pointer text-xs transition-colors ${selectedForMerge.includes(doc.id) ? 'bg-indigo-50/30' : ''}`} onClick={() => editDoc(doc)}>
                                            <td className="p-3 text-center" onClick={(e) => e.stopPropagation()}>
                                                <input 
                                                    type="checkbox" 
                                                    className="w-4 h-4 accent-indigo-600 cursor-pointer" 
                                                    checked={selectedForMerge.includes(doc.id)} 
                                                    onChange={(e) => {
                                                        if (e.target.checked) setSelectedForMerge([...selectedForMerge, doc.id]);
                                                        else setSelectedForMerge(selectedForMerge.filter(id => id !== doc.id));
                                                    }} 
                                                />
                                            </td>
                                            <td className="p-3 font-mono text-slate-500">{docDateStr}</td>
                                            <td className="p-3 font-bold text-blue-600">{typeName}</td>
                                            <td className="p-3 text-slate-700">{summaryText}</td>
                                            <td className="p-3 text-right font-mono font-bold text-slate-800 text-sm">{formatCurrency(totalAmt)}</td>
                                            <td className="p-3 text-right">
                                                <button onClick={(e) => { e.stopPropagation(); if(confirm('刪除此單據?')) deleteDocRecord(doc.id); }} className="text-gray-400 hover:text-white hover:bg-red-500 p-1.5 rounded transition-colors"><Trash2 size={14}/></button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                      </div>
                    )}
                </div>
                {showMergeModal && (
                <div className="fixed inset-0 bg-black/60 z-[9999] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm overflow-hidden flex flex-col animate-fade-in">
                        <div className="p-4 border-b bg-indigo-50 flex justify-between items-center">
                            <h3 className="font-bold text-indigo-800">合併單據設定</h3>
                            <button onClick={() => setShowMergeModal(false)} className="text-slate-500 hover:text-slate-800"><X size={18}/></button>
                        </div>
                        <div className="p-5 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-500 mb-2">請選擇合併後單據的客戶抬頭 (Customer Name)</label>
                                <select 
                                    value={mergeCustomerName} 
                                    onChange={(e) => setMergeCustomerName(e.target.value)}
                                    className="w-full p-2 border border-slate-300 rounded text-sm outline-none focus:ring-2 ring-indigo-200 mb-2 bg-slate-50"
                                >
                                    {mergeCustomerOptions.map((opt, idx) => (
                                        <option key={idx} value={opt}>{opt}</option>
                                    ))}
                                </select>
                                <input 
                                    type="text" 
                                    value={mergeCustomerName} 
                                    onChange={(e) => setMergeCustomerName(e.target.value)}
                                    placeholder="或手動修改抬頭名稱..."
                                    className="w-full p-2 border border-slate-300 rounded text-sm outline-none focus:border-indigo-400"
                                />
                            </div>
                            <div className="text-[10px] text-slate-500 bg-slate-100 p-2 rounded leading-relaxed border border-slate-200">
                                ⚠️ 合併後，所有選擇的車價與明細將被轉換為新單據的「收費項目」。原單據不會被刪除，這將是一張全新的草稿單據。
                            </div>
                        </div>
                        <div className="p-4 border-t bg-slate-50 flex gap-2 justify-end">
                            <button onClick={() => setShowMergeModal(false)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-200 rounded">取消</button>
                            <button onClick={executeMerge} className="px-4 py-2 text-sm bg-indigo-600 text-white rounded hover:bg-indigo-700 font-bold shadow-sm">確認合併</button>
                        </div>
                    </div>
                </div>
            )}
            </div>
        );
    }

    return (
        <div className="flex flex-col h-full bg-slate-100 md:bg-transparent overflow-hidden relative">
            {toastMsg && (
                <div className={`fixed top-10 left-1/2 transform -translate-x-1/2 z-[99999] px-6 py-3 rounded-full shadow-2xl text-sm font-bold flex items-center transition-all animate-fade-in ${toastMsg.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'}`}>
                    {toastMsg.text}
                </div>
            )}
            {/* 手機與 iPhone Duo 直立 (<1024px) 顯示三步驟切換器；Duo 橫放與桌面 (>=1024px) 自動隱藏並顯示多欄工作台 */}
            <div className="lg:hidden bg-white p-1.5 border-b border-slate-200 flex gap-1.5 shrink-0">
                <button type="button" onClick={() => setMobileStep('list')} className={`flex-1 min-h-[40px] py-2 text-xs font-black rounded-xl flex items-center justify-center transition-colors touch-manipulation ${mobileStep==='list' ? 'bg-blue-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600'}`}><Car size={15} className="mr-1"/> 1. 選車</button>
                <button type="button" onClick={() => setMobileStep('edit')} className={`flex-1 min-h-[40px] py-2 text-xs font-black rounded-xl flex items-center justify-center transition-colors touch-manipulation ${mobileStep==='edit' ? 'bg-blue-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600'}`}><Edit size={15} className="mr-1"/> 2. 編輯</button>
                <button type="button" onClick={() => setMobileStep('preview')} className={`flex-1 min-h-[40px] py-2 text-xs font-black rounded-xl flex items-center justify-center transition-colors touch-manipulation ${mobileStep==='preview' ? 'bg-blue-600 text-white shadow-xs' : 'bg-slate-100 text-slate-600'}`}><Eye size={15} className="mr-1"/> 3. 預覽</button>
            </div>

            <div className="flex flex-1 lg:flex-row h-full gap-3 xl:gap-4 relative overflow-hidden lg:p-0 p-1.5 min-h-0">
                
                <div className={`w-full lg:w-1/4 bg-white rounded-2xl xl:rounded-xl shadow-xs border border-slate-200 flex-col overflow-hidden ${mobileStep === 'list' ? 'flex' : 'hidden lg:flex'}`}>   
                    <div className="p-3 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
                        <button onClick={() => setViewMode('list')} className="p-1.5 hover:bg-white rounded border bg-white shadow-sm transition-transform active:scale-95 text-slate-500"><ChevronLeft size={16}/></button>
                        <input value={searchTerm} onChange={e => setSearchTerm(e.target.value)} disabled={!!docId && isVehicleLocked} placeholder={docId && isVehicleLocked ? "🔒 列表保護中" : "搜尋車牌/型號..."} className="flex-1 px-2 py-1.5 text-xs bg-white border rounded outline-none focus:ring-2 ring-blue-100 font-bold disabled:opacity-50"/>
                    </div>
                    
                    {!docId && (
                        <div className="p-2 border-b bg-slate-50">
                            <button onClick={handleSelectBlank} className="w-full py-2 text-xs font-bold rounded border border-dashed border-slate-300 bg-white text-slate-600 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-300 shadow-sm transition-colors">
                                + 建立空白單據 (Blank)
                            </button>
                        </div>
                    )}

                    <div className="flex-1 overflow-y-auto p-2 bg-slate-50/50 space-y-3">
                        
                        {docId && (() => {
                            const currentCar = inventory.find((car: any) => car.id === selectedCarId);
                            if (!currentCar && selectedCarId === 'BLANK') {
                                return (
                                    <div className="bg-gradient-to-r from-amber-50 to-orange-50 p-3 rounded-xl border border-amber-300 shadow-sm">
                                        <div className="flex justify-between items-center mb-1">
                                            <span className="text-[11px] font-black text-amber-800">📝 手填空白單據</span>
                                        </div>
                                        <p className="text-[10px] text-amber-600 mb-2">此單據目前未與車庫連結。</p>
                                        <button type="button" onClick={() => setIsVehicleLocked(false)} className="w-full py-1 text-[10px] bg-white border border-amber-300 text-amber-700 rounded font-bold hover:bg-amber-100 shadow-sm">🔓 重新綁定車輛</button>
                                    </div>
                                );
                            }
                            if (currentCar) {
                                return (
                                    <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-3 rounded-xl border-2 border-blue-500 shadow-md relative overflow-hidden ring-4 ring-blue-50">
                                        <div className="absolute top-0 right-0 bg-blue-500 text-white px-2 py-0.5 text-[9px] font-black rounded-bl-lg">本單綁定</div>
                                        <div className="text-[10px] font-black text-blue-700 uppercase mb-1">📌 當前車輛：</div>
                                        <div className="flex justify-between items-center font-bold text-sm mb-1.5">
                                            <span className="bg-[#FFD600] text-black border border-black font-black font-mono text-xs px-1.5 py-0.5 rounded shadow-sm">{currentCar.regMark || '未出牌'}</span>
                                            <span className="text-[10px] bg-white px-2 py-0.5 rounded text-blue-700 border border-blue-200 font-bold">{currentCar.status}</span>
                                        </div>
                                        <div className="text-xs text-slate-800 font-black truncate mb-3">{currentCar.year} {currentCar.make} {currentCar.model}</div>
                                        
                                        {isVehicleLocked ? (
                                            <button type="button" onClick={() => setIsVehicleLocked(false)} className="w-full py-1.5 text-[10px] font-black bg-white border border-blue-300 text-blue-700 rounded-lg shadow-sm hover:bg-blue-100">🔓 解鎖更換車輛</button>
                                        ) : (
                                            <button type="button" onClick={() => setIsVehicleLocked(true)} className="w-full py-1.5 text-[10px] font-black bg-blue-600 text-white rounded-lg shadow-sm hover:bg-blue-700">🔒 放棄更換並鎖定</button>
                                        )}
                                    </div>
                                );
                            }
                            return null;
                        })()}

                        {docId && <div className="text-[9px] font-black text-slate-400 text-center border-b border-slate-200 pb-1">{isVehicleLocked ? '🔒 庫存列表已保護' : '🔓 請點擊下方更換'}</div>}

                        <div className={`space-y-2 transition-all duration-300 ${docId && isVehicleLocked ? 'opacity-30 pointer-events-none select-none blur-[0.5px]' : 'opacity-100'}`}>
                            {filteredInventory.map((car: any) => {
                                if (docId && car.id === selectedCarId) return null;
                                return (
                                    <div key={car.id} onClick={() => handleSelectCar(car)} className="p-3 rounded-lg border bg-white hover:border-blue-400 hover:shadow-md cursor-pointer transition-all">
                                        <div className="flex justify-between items-center font-bold text-sm mb-1.5">
                                            <span className="bg-slate-100 text-slate-800 px-1.5 py-0.5 rounded font-mono shadow-sm">{car.regMark || '未出牌'}</span>
                                            <span className="text-[10px] bg-slate-50 px-2 py-0.5 rounded text-slate-500 border border-slate-200 font-bold">{car.status}</span>
                                        </div>
                                        <div className="text-xs text-slate-600 font-bold truncate">{car.year} {car.make} {car.model}</div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>

                <div className={`w-full lg:w-[42%] xl:w-[40%] bg-white rounded-2xl xl:rounded-xl shadow-xs border border-slate-200 flex-col overflow-hidden ${mobileStep === 'edit' ? 'flex' : 'hidden lg:flex'}`}>
                    <div className="p-2.5 xl:p-3 border-b bg-slate-50 flex flex-wrap justify-between items-center gap-2 shadow-2xs z-10">
                        <div className="flex items-center shrink-0">
                            <span className="font-bold text-slate-700 text-sm">{docId ? '✏️ 編輯單據' : '📝 新增單據'}</span>
                            <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-mono font-bold bg-blue-100 text-blue-700 rounded">v{docVersion}</span>
                        </div>
                        <div className="flex items-center gap-1.5 ml-auto">
                            <button type="button" onClick={() => setShowSignaturePad(true)} className="min-h-[38px] xl:min-h-0 px-2.5 xl:px-3 py-1.5 bg-yellow-400 text-yellow-950 rounded-xl xl:rounded text-xs font-black flex items-center shadow-2xs active:scale-95 transition-transform hover:bg-yellow-300 whitespace-nowrap touch-manipulation">
                                <PenTool size={13} className="mr-1 shrink-0"/> 簽署
                            </button>

                            <button type="button" onClick={handleResetForm} className="min-h-[38px] xl:min-h-0 px-2.5 xl:px-3 py-1.5 bg-slate-200 text-slate-700 rounded-xl xl:rounded text-xs font-bold flex items-center shadow-2xs active:scale-95 transition-transform hover:bg-slate-300 whitespace-nowrap touch-manipulation" title="還原至最初載入的狀態">
                                <RefreshCw size={13} className="mr-1 shrink-0"/> 重置
                            </button>
                            <button type="button" onClick={saveDocRecord} className="min-h-[38px] xl:min-h-0 px-3 xl:px-4 py-1.5 bg-white border border-slate-300 text-slate-700 rounded-xl xl:rounded text-xs font-bold flex items-center shadow-2xs active:scale-95 transition-transform hover:bg-slate-50 whitespace-nowrap touch-manipulation"><Save size={13} className="mr-1 shrink-0"/> 儲存</button>
                            <button type="button" onClick={handlePrint} className="min-h-[38px] xl:min-h-0 px-3.5 xl:px-5 py-1.5 bg-slate-800 text-white rounded-xl xl:rounded text-xs font-bold flex items-center shadow-sm active:scale-95 transition-transform hover:bg-slate-700 whitespace-nowrap touch-manipulation"><Printer size={13} className="mr-1 shrink-0"/> 列印</button>
                        </div>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 space-y-4">
                        
                        <div className="grid grid-cols-3 md:grid-cols-7 gap-1 bg-slate-100 p-1 rounded-lg">
                            {[{id:'sales_contract',l:'賣車'}, {id:'purchase_contract',l:'收車'}, {id:'consignment_contract',l:'寄賣'}, {id:'quotation',l:'報價單'}, {id:'invoice',l:'賣車發票'}, {id:'service_invoice',l:'服務發票'}, {id:'receipt',l:'收據'}].map(t=>(
                                <button key={t.id} onClick={()=>setSelectedDocType(t.id as any)} className={`py-1.5 rounded text-[10px] font-bold transition-all ${selectedDocType===t.id?'bg-white shadow-sm text-blue-700':'text-slate-500 hover:bg-slate-200'}`}>{t.l}</button>
                            ))}
                        </div>

                        <div className="space-y-3">
                            <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-100">
                                <div className="text-[10px] font-bold text-blue-600 mb-2 uppercase tracking-wider">{selectedDocType === 'purchase_contract' ? '前手 / 收車對象 (Vendor)' : '客戶資料 (Client)'}</div>
                                <input name="customerName" value={formData.customerName} onChange={handleChange} placeholder="姓名 / 公司名稱" className="w-full text-sm border-b mb-2 bg-transparent font-bold outline-none focus:border-blue-400"/>
                                <div className="flex gap-3"><input name="customerPhone" value={formData.customerPhone} onChange={handleChange} placeholder="電話" className="flex-1 text-xs border-b bg-transparent outline-none focus:border-blue-400 font-mono"/><input name="customerId" value={formData.customerId} onChange={handleChange} placeholder="身份證/BR" className="flex-1 text-xs border-b bg-transparent outline-none focus:border-blue-400 font-mono"/></div>
                                <input name="customerAddress" value={formData.customerAddress} onChange={handleChange} placeholder="地址" className="w-full text-xs border-b mt-2 bg-transparent outline-none focus:border-blue-400"/>
                            </div>
                            
                            <div className="p-3 bg-indigo-50/50 rounded-xl border border-indigo-100">
                                <div className="text-[10px] font-bold text-indigo-600 mb-2 uppercase tracking-wider">單據與交易日期 (Dates)</div>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                    <div>
                                        <label className="block text-[9px] text-indigo-500 mb-1 font-bold">單據日期 (Doc Date)</label>
                                        <input type="date" name="docDate" value={formData.docDate} onChange={handleChange} className="w-full text-xs border rounded-md p-1.5 bg-white outline-none font-bold text-indigo-700 shadow-sm cursor-pointer"/>
                                    </div>
                                    <div>
                                        <label className="block text-[9px] text-indigo-500 mb-1 font-bold">交車日期 (Delivery)</label>
                                        <input type="date" name="deliveryDate" value={formData.deliveryDate} onChange={handleChange} className="w-full text-xs border rounded-md p-1.5 bg-white outline-none text-slate-700 shadow-sm cursor-pointer"/>
                                    </div>
                                    <div>
                                        <label className="block text-[9px] text-indigo-500 mb-1 font-bold">交車時間 (Time)</label>
                                        <input type="time" name="handoverTime" value={formData.handoverTime} onChange={handleChange} className="w-full text-xs border rounded-md p-1.5 bg-white outline-none text-slate-700 shadow-sm cursor-pointer"/>
                                    </div>
                                </div>
                            </div>

                            {(selectedDocType === 'quotation' || selectedDocType === 'sales_contract') && (
                                <div className="p-3 bg-purple-50/50 rounded-xl border border-purple-100 mb-3 animate-fade-in">
                                    <div className="text-[10px] font-bold text-purple-700 mb-2 uppercase tracking-wider">訂購車輛資訊 (Order Details)</div>
                                    <div className="flex gap-2 mb-2">
                                        <select name="orderType" value={formData.orderType || 'None'} onChange={handleChange} className="text-xs p-1.5 border rounded outline-none flex-1 font-bold text-purple-800 bg-white shadow-sm cursor-pointer">
                                            <option value="None">無 / 現貨 (In Stock)</option>
                                            <option value="Local">本地訂購 (Local Order)</option>
                                            <option value="Overseas">海外訂購 (Overseas Order)</option>
                                        </select>
                                        {formData.orderType === 'Overseas' && (
                                            <select name="overseasCountry" value={formData.overseasCountry || 'Japan'} onChange={handleChange} className="text-xs p-1.5 border rounded outline-none flex-1 font-bold text-purple-800 bg-white shadow-sm cursor-pointer">
                                                <option value="Japan">日本 (Japan)</option>
                                                <option value="UK">英國 (UK)</option>
                                                <option value="Other">其他 (Other)</option>
                                            </select>
                                        )}
                                    </div>
                                    
                                    {formData.orderType === 'Overseas' && (
                                        <div className="space-y-3 mt-3 pt-3 border-t border-purple-200">
                                            <div className="bg-white p-3 rounded-lg border border-purple-100 shadow-sm">
                                                <div className="flex justify-between items-center mb-2">
                                                    <span className="text-[10px] font-bold text-purple-700">{formData.overseasCountry === 'Japan' ? '日本' : '海外'}當地費用包含：</span>
                                                    <div className="flex items-center gap-1 bg-purple-50 px-2 py-1 rounded">
                                                        <span className="text-[10px] font-bold text-purple-500">總額 $</span>
                                                        <input name="overseasTotalFee" type="number" value={formData.overseasTotalFee} onChange={handleChange} placeholder="0" className="w-20 p-1 bg-transparent border-b border-purple-300 outline-none text-right font-mono font-bold text-purple-800 text-xs focus:ring-1 ring-purple-400"/>
                                                    </div>
                                                </div>
                                                <div className="flex flex-wrap gap-2">
                                                    {overseasOptions.map(opt => (
                                                        <label key={opt.k} className="flex items-center text-[10px] text-slate-600 cursor-pointer hover:bg-slate-50 px-1 rounded">
                                                            <input type="checkbox" checked={(formData as any)[opt.k]} onChange={e => setFormData((prev: any) => ({...prev, [opt.k]: e.target.checked}))} className="mr-1.5 accent-purple-600"/>{opt.l}
                                                        </label>
                                                    ))}
                                                </div>
                                            </div>

                                            <div className="bg-white p-3 rounded-lg border border-purple-100 shadow-sm">
                                                <div className="flex justify-between items-center mb-2">
                                                    <span className="text-[10px] font-bold text-purple-700">香港到港費用包含：</span>
                                                    <div className="flex items-center gap-1 bg-purple-50 px-2 py-1 rounded">
                                                        <span className="text-[10px] font-bold text-purple-500">總額 $</span>
                                                        <input name="localTotalFee" type="number" value={formData.localTotalFee} onChange={handleChange} placeholder="0" className="w-20 p-1 bg-transparent border-b border-purple-300 outline-none text-right font-mono font-bold text-purple-800 text-xs focus:ring-1 ring-purple-400"/>
                                                    </div>
                                                </div>
                                                <div className="flex flex-wrap gap-2">
                                                    {localOptions.map(opt => (
                                                        <label key={opt.k} className="flex items-center text-[10px] text-slate-600 cursor-pointer hover:bg-slate-50 px-1 rounded">
                                                            <input type="checkbox" checked={(formData as any)[opt.k]} onChange={e => setFormData((prev: any) => ({...prev, [opt.k]: e.target.checked}))} className="mr-1.5 accent-purple-600"/>{opt.l}
                                                        </label>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {(formData.orderType === 'Overseas' || formData.orderType === 'Local') && (
                                        <div className="mt-2 flex gap-2 items-end">
                                            <div className="flex-1">
                                                <label className="text-[9px] text-purple-600 block mb-0.5 font-bold">預計船運/交車時間 (ETA)</label>
                                                <div className="flex bg-white rounded border border-purple-200 overflow-hidden shadow-sm">
                                                    <select name="etaFormat" value={formData.etaFormat || 'date'} onChange={handleChange} className="text-xs p-1.5 border-r border-purple-200 outline-none font-bold text-purple-800 bg-slate-50 cursor-pointer">
                                                        <option value="date">日期 (Date)</option>
                                                        <option value="days">日數 (Days)</option>
                                                    </select>
                                                    {formData.etaFormat === 'days' ? (
                                                        <div className="flex flex-1 items-center px-2">
                                                            <input name="etaDays" type="number" value={formData.etaDays || ''} onChange={handleChange} className="w-full text-xs outline-none text-purple-800 font-bold bg-transparent" placeholder="例如: 30"/>
                                                            <span className="text-[10px] text-slate-500 whitespace-nowrap ml-1 font-bold">天 (Days)</span>
                                                        </div>
                                                    ) : (
                                                        <input name="etaDate" type="date" value={formData.etaDate || ''} onChange={handleChange} className="flex-1 w-full p-1.5 text-xs outline-none text-purple-800 font-bold bg-transparent cursor-pointer"/>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            <div className="p-3 bg-slate-50/80 rounded-xl border border-slate-200">
                                <div className="text-[10px] font-bold text-slate-500 mb-3 uppercase tracking-wider">車輛基本資料 (Vehicle Data)</div>
                                <div className="grid grid-cols-2 gap-3 mb-3">
                                    <div className="relative"><span className="absolute top-2 left-2 text-[8px] text-slate-400 font-bold uppercase">Reg Mark</span><input name="regMark" value={formData.regMark || ''} onChange={handleChange} className="w-full border rounded-lg pt-5 pb-1.5 px-2 bg-white text-sm font-bold font-mono outline-none focus:ring-1 ring-blue-300"/></div>
                                    <div className="relative"><span className="absolute top-2 left-2 text-[8px] text-slate-400 font-bold uppercase">Year</span><input name="year" value={formData.year || ''} onChange={handleChange} className="w-full border rounded-lg pt-5 pb-1.5 px-2 bg-white text-sm font-bold font-mono outline-none focus:ring-1 ring-blue-300"/></div>
                                </div>
                                <div className="relative mb-3"><span className="absolute top-2 left-2 text-[8px] text-slate-400 font-bold uppercase">Make (廠牌)</span><input name="make" value={formData.make || ''} onChange={handleChange} className="w-full border rounded-lg pt-5 pb-1.5 px-2 bg-white text-sm font-bold outline-none focus:ring-1 ring-blue-300"/></div>
                                <div className="relative mb-3"><span className="absolute top-2 left-2 text-[8px] text-slate-400 font-bold uppercase">Model (型號)</span><input name="model" value={formData.model || ''} onChange={handleChange} className="w-full border rounded-lg pt-5 pb-1.5 px-2 bg-white text-sm font-bold outline-none focus:ring-1 ring-blue-300"/></div>
                                <div className="grid grid-cols-2 gap-3 mb-3">
                                    <div className="relative"><span className="absolute top-2 left-2 text-[8px] text-slate-400 font-bold uppercase">Color Ext.</span><input name="color" value={formData.color || ''} onChange={handleChange} className="w-full border rounded-lg pt-5 pb-1.5 px-2 bg-white text-sm font-bold outline-none focus:ring-1 ring-blue-300"/></div>
                                    <div className="relative"><span className="absolute top-2 left-2 text-[8px] text-slate-400 font-bold uppercase">Color Int.</span><input name="colorInterior" value={formData.colorInterior || ''} onChange={handleChange} className="w-full border rounded-lg pt-5 pb-1.5 px-2 bg-white text-sm font-bold outline-none focus:ring-1 ring-blue-300"/></div>
                                </div>
                                
                                <div className="grid grid-cols-2 gap-3 mb-3">
                                    <div className="relative"><span className="absolute top-2 left-2 text-[8px] text-slate-400 font-bold uppercase">Engine Cap (容積)</span><input name="engineSize" value={formData.engineSize || ''} onChange={handleChange} placeholder="cc" className="w-full border rounded-lg pt-5 pb-1.5 px-2 bg-white text-[10px] font-mono font-bold outline-none focus:ring-1 ring-blue-300"/></div>
                                    <div className="relative"><span className="absolute top-2 left-2 text-[8px] text-slate-400 font-bold uppercase">Mileage (里數)</span><input name="mileage" value={formData.mileage || ''} onChange={handleChange} placeholder="km" className="w-full border rounded-lg pt-5 pb-1.5 px-2 bg-white text-[10px] font-mono font-bold outline-none focus:ring-1 ring-blue-300"/></div>
                                </div>
                                <div className="grid grid-cols-3 gap-3 mb-3">
                                    <div className="relative"><span className="absolute top-2 left-2 text-[8px] text-slate-400 font-bold uppercase">Transmission</span>
                                        <select name="transmission" value={formData.transmission || 'Automatic'} onChange={handleChange} className="w-full border rounded-lg pt-5 pb-1.5 px-2 bg-white text-[10px] font-bold outline-none focus:ring-1 ring-blue-300 cursor-pointer">
                                            <option value="Automatic">Auto</option><option value="Manual">Manual</option>
                                        </select>
                                    </div>
                                    <div className="relative"><span className="absolute top-2 left-2 text-[8px] text-slate-400 font-bold uppercase">Seating</span><input name="seat" value={formData.seat || ''} onChange={handleChange} className="w-full border rounded-lg pt-5 pb-1.5 px-2 bg-white text-[10px] font-bold outline-none focus:ring-1 ring-blue-300 text-center"/></div>
                                    <div className="relative"><span className="absolute top-2 left-2 text-[8px] text-slate-400 font-bold uppercase">Prev Owners</span><input name="previousOwners" value={formData.previousOwners || ''} onChange={handleChange} className="w-full border rounded-lg pt-5 pb-1.5 px-2 bg-white text-[10px] font-bold outline-none focus:ring-1 ring-blue-300 text-center"/></div>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="relative"><span className="absolute top-2 left-2 text-[8px] text-slate-400 font-bold uppercase">Chassis No.</span><input name="chassisNo" value={formData.chassisNo || ''} onChange={handleChange} className="w-full border rounded-lg pt-5 pb-1.5 px-2 bg-white text-[10px] font-mono font-bold outline-none focus:ring-1 ring-blue-300"/></div>
                                    <div className="relative"><span className="absolute top-2 left-2 text-[8px] text-slate-400 font-bold uppercase">Engine No.</span><input name="engineNo" value={formData.engineNo || ''} onChange={handleChange} className="w-full border rounded-lg pt-5 pb-1.5 px-2 bg-white text-[10px] font-mono font-bold outline-none focus:ring-1 ring-blue-300"/></div>
                                </div>
                            </div>

                            <div className="p-3 bg-white rounded-xl border border-slate-300 shadow-sm mt-3">
                                <div className="flex justify-between items-center mb-2">
                                    <div className="flex items-center gap-3">
                                        <div className="text-[10px] font-bold text-slate-600">單據相片 (點擊選取)</div>
                                        <label className="flex items-center text-[10px] cursor-pointer text-blue-600 font-bold hover:text-blue-800 bg-blue-50 px-2 py-1 rounded">
                                            <input type="checkbox" checked={showPhotos} onChange={e => setShowPhotos(e.target.checked)} className="mr-1.5 accent-blue-600"/> 列印顯示相片
                                        </label>
                                    </div>
                                    <button 
                                        type="button" 
                                        onClick={() => fetchVehiclePhotos(selectedCarId || '')} 
                                        disabled={!selectedCarId || isFetchingPhotos}
                                        className="text-[10px] bg-blue-50 text-blue-600 px-2 py-1 rounded hover:bg-blue-100 flex items-center font-bold transition-colors disabled:opacity-50"
                                    >
                                        <RefreshCw size={10} className={`mr-1 ${isFetchingPhotos ? 'animate-spin' : ''}`}/> 
                                        從圖庫同步
                                    </button>
                                </div>
                                <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-thin">
                                    {carPhotos.map((url: string, idx: number) => {
                                        const isSelected = formData.contractPhotos?.includes(url);
                                        return (
                                            <div 
                                                key={idx} 
                                                onClick={() => {
                                                    let newPhotos = [...(formData.contractPhotos || [])];
                                                    if (isSelected) newPhotos = newPhotos.filter((p: string) => p !== url);
                                                    else if (newPhotos.length < 5) newPhotos.push(url);
                                                    else alert("最多只能選擇 5 張相片");
                                                    setFormData((prev: any) => ({...prev, contractPhotos: newPhotos}));
                                                }} 
                                                className={`relative w-20 h-14 rounded-lg border-2 cursor-pointer flex-shrink-0 transition-all ${isSelected ? 'border-blue-500 shadow-md scale-100' : 'border-transparent opacity-50 hover:opacity-80 scale-95'}`}
                                            >
                                                <img src={url} className="w-full h-full object-cover rounded-md" />
                                                {isSelected && <div className="absolute top-0 right-0 bg-blue-500 text-white rounded-bl-lg p-0.5"><Check size={12}/></div>}
                                            </div>
                                        )
                                    })}
                                    {carPhotos.length === 0 && <div className="text-xs text-gray-400 py-4 w-full text-center bg-slate-50 rounded-lg border border-dashed">請先選擇上方關聯車輛，或點擊同步</div>}
                                </div>
                            </div>

                            <div className="p-3 bg-yellow-50/50 rounded-xl border border-yellow-200 mb-3">
                                <div className="flex justify-between items-center mb-3 flex-wrap gap-2">
                                    <div className="text-[10px] font-bold text-yellow-700 uppercase tracking-wider">
                                        {selectedDocType === 'receipt' ? '🧾 本次收款金額與說明 (Receipt Details)' : '交易金額與收款 (Payment)'}
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <label className="flex items-center text-[10px] cursor-pointer text-slate-500 font-bold hover:text-slate-700">
                                            <input type="checkbox" checked={showStampAndSig} onChange={e => setShowStampAndSig(e.target.checked)} className="mr-1.5 accent-yellow-600"/>印章與簽名
                                        </label>
                                        <label className="flex items-center text-[10px] cursor-pointer text-slate-500 font-bold hover:text-slate-700">
                                            <input type="checkbox" checked={showTerms} onChange={e => setShowTerms(e.target.checked)} className="mr-1.5 accent-yellow-600"/>法律條款
                                        </label>
                                        {selectedDocType === 'purchase_contract' && (
                                            <label className="flex items-center text-[10px] cursor-pointer text-blue-600 font-bold hover:text-blue-800 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 shadow-sm">
                                                <input type="checkbox" checked={showPurchaseGuarantees} onChange={e => setShowPurchaseGuarantees(e.target.checked)} className="mr-1.5 accent-blue-600"/>收車保障條款
                                            </label>
                                        )}
                                        {selectedDocType === 'sales_contract' && (
                                            <label className="flex items-center text-[10px] cursor-pointer text-blue-600 font-bold hover:text-blue-800 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 shadow-sm">
                                                <input type="checkbox" checked={showSalesGuarantees} onChange={e => setShowSalesGuarantees(e.target.checked)} className="mr-1.5 accent-blue-600"/>賣車/訂車條款
                                            </label>
                                        )}
                                        {selectedDocType === 'consignment_contract' && (
                                            <label className="flex items-center text-[10px] cursor-pointer text-purple-700 font-bold hover:text-purple-900 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200 shadow-sm">
                                                <input type="checkbox" checked={showConsignmentTerms} onChange={e => setShowConsignmentTerms(e.target.checked)} className="mr-1.5 accent-purple-600"/>寄賣保障條款
                                            </label>
                                        )}
                                    </div>
                                </div>

                                {selectedDocType === 'receipt' && (
                                    <div className="text-xs text-yellow-700 mb-3 bg-yellow-100/50 p-2 rounded-lg border border-yellow-200 font-bold flex items-center shadow-sm">
                                        💡 提示：開立收據時，請在下方列表填寫「本次收取的金額」與「原因」。
                                    </div>
                                )}
                                
                                {selectedDocType !== 'service_invoice' && selectedDocType !== 'receipt' && (
                                    <>
                                        <div className="bg-white p-2 rounded-lg border border-yellow-300 shadow-inner flex items-center mb-2">
                                            <span className="text-xs font-bold text-yellow-800 w-24">
                                                {selectedDocType === 'purchase_contract' ? '收車本金' : selectedDocType === 'consignment_contract' ? '車主實收價' : '車輛售價'}
                                            </span>
                                            <span className="text-yellow-600 font-mono font-bold mr-1">$</span>
                                            <input 
                                                name="price" 
                                                type="number" 
                                                value={formData.price} 
                                                onChange={handleChange} 
                                                className="flex-1 bg-transparent text-right font-mono font-black text-lg outline-none text-slate-800" 
                                                placeholder="0"
                                            />
                                        </div>

                                        {/* ★ 獨立 VIP 折扣欄位 (連動合約條款與總價) */}
                                        <div className="bg-amber-50/70 p-2 rounded-lg border border-amber-300 shadow-inner flex items-center mb-3">
                                            <span className="text-xs font-bold text-amber-800 w-24">VIP 折扣</span>
                                            <span className="text-amber-600 font-mono font-bold mr-1">- $</span>
                                            <input 
                                                name="vipDiscount" 
                                                type="number" 
                                                value={formData.vipDiscount || ''} 
                                                onChange={handleChange} 
                                                className="flex-1 bg-transparent text-right font-mono font-black text-base outline-none text-amber-700" 
                                                placeholder="0"
                                            />
                                        </div>
                                    </>
                                )}

                                <div className="space-y-2 mb-3">
                                    {depositItems.map((item: any, idx: number) => (
                                        <div key={item.id} className="flex flex-col gap-2 bg-white p-2 rounded-lg border border-yellow-100 shadow-sm">
                                            <div className="flex items-center gap-2">
                                                <input value={item.label} onChange={(e) => { const newArr = [...depositItems]; newArr[idx].label = e.target.value; setDepositItems(newArr); }} className="flex-1 text-[11px] font-bold bg-transparent border-b border-dashed border-yellow-300 outline-none text-slate-700 focus:border-yellow-500 px-1" placeholder="例如：訂金 (Deposit)"/>
                                                <span className="text-xs font-bold text-slate-400">$</span>
                                                <input type="number" value={item.amount} onChange={(e) => { const newArr = [...depositItems]; newArr[idx].amount = Number(e.target.value); setDepositItems(newArr); }} className="w-24 bg-white border border-yellow-200 rounded px-1 text-right text-sm text-blue-600 font-black font-mono outline-none focus:bg-yellow-50" placeholder="金額"/>
                                                <button type="button" onClick={() => setDepositItems((prev: any[]) => prev.filter((i: any) => i.id !== item.id))} className="text-yellow-400 hover:text-red-500"><X size={14}/></button>
                                            </div>
                                            
                                            {/* ★ 每個收款項目獨立設定收款方式 */}
                                            <div className="flex items-center gap-2 pt-1 border-t border-slate-50">
                                                <span className="text-[9px] font-bold text-slate-400">收款方式:</span>
                                                <select 
                                                    value={item.method || 'Cheque'} 
                                                    onChange={(e) => { const newArr = [...depositItems]; newArr[idx].method = e.target.value; setDepositItems(newArr); }} 
                                                    className="flex-1 text-[10px] p-1 rounded border border-slate-200 bg-slate-50 font-bold text-slate-600 outline-none focus:border-yellow-400 cursor-pointer"
                                                >
                                                    <option value="Cheque">支票 (Cheque)</option>
                                                    <option value="Transfer">銀行轉帳 (Bank Transfer)</option>
                                                    <option value="FPS">轉數快 (FPS)</option>
                                                    <option value="Cash">現金 (Cash)</option>
                                                    <option value="Card">信用卡 (Credit Card)</option>
                                                    <option value="Trade-in">對數 (Trade-in)</option>
                                                </select>
                                                <input 
                                                    type="text" 
                                                    value={item.remark || ''} 
                                                    onChange={(e) => { const newArr = [...depositItems]; newArr[idx].remark = e.target.value; setDepositItems(newArr); }} 
                                                    placeholder="備註 (如支票號碼/過數日期)..." 
                                                    className="flex-[1.5] text-[10px] p-1 border-b border-dashed border-slate-300 outline-none focus:border-yellow-400 bg-transparent text-slate-600"
                                                />
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div className="text-right mb-3">
                                    <button type="button" onClick={() => setDepositItems([...depositItems, { id: Date.now().toString(), label: selectedDocType === 'receipt' ? 'Payment (本次收款)' : 'Deposit (訂金)', amount: 0, method: 'Cheque', remark: '' }])} className="text-[10px] font-bold bg-white text-yellow-700 px-3 py-1.5 rounded-lg border border-yellow-200 hover:bg-yellow-100 shadow-sm active:scale-95 transition-transform">
                                        <Plus size={12} className="inline mr-1"/>新增收款欄位
                                    </button>
                                </div>
                            </div>

                            {/* ★ 新增：寄賣條件設定卡 (最短寄賣期 + 費用選擇性豁免) */}
                            {selectedDocType === 'consignment_contract' && (
                                <div className="p-3 bg-purple-50/60 border border-purple-200 rounded-xl mb-3 space-y-2.5 animate-fade-in">
                                    <div className="text-[10px] font-bold text-purple-800 uppercase tracking-wider">
                                        🤝 寄賣條件設定 (Consignment Terms)
                                    </div>
                                    <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                                        <div className="flex items-center gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-purple-200">
                                            <span className="text-[10px] font-bold text-slate-600 whitespace-nowrap">最短寄賣期:</span>
                                            <select
                                                name="consignmentMonths"
                                                value={formData.consignmentMonths || '3'}
                                                onChange={handleChange}
                                                className="text-xs font-black text-purple-700 bg-transparent outline-none cursor-pointer"
                                            >
                                                <option value="3">3 個月 (預設)</option>
                                                <option value="4">4 個月</option>
                                                <option value="6">6 個月</option>
                                                <option value="12">12 個月</option>
                                            </select>
                                        </div>

                                        <label className="flex items-center gap-2 cursor-pointer bg-white px-2.5 py-1.5 rounded-lg border border-purple-200 flex-1">
                                            <input
                                                type="checkbox"
                                                checked={formData.waiveConsignmentFees !== false}
                                                onChange={e => setFormData((prev: any) => ({ ...prev, waiveConsignmentFees: e.target.checked }))}
                                                className="w-4 h-4 accent-purple-600"
                                            />
                                            <span className="text-xs font-bold text-slate-700">
                                                豁免客戶保養維護、停泊及宣傳費用
                                            </span>
                                        </label>
                                    </div>
                                </div>
                            )}

                            {(selectedDocType === 'purchase_contract' || selectedDocType === 'consignment_contract') && (
                                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl mb-3">
                                    <label className="flex items-center space-x-2 cursor-pointer group mb-2">
                                        <input 
                                            type="checkbox" 
                                            name="enablePaymentAuth" 
                                            checked={formData.enablePaymentAuth || false} 
                                            onChange={e => setFormData(prev => ({...prev, enablePaymentAuth: e.target.checked}))} 
                                            className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 transition-colors accent-blue-600"
                                        />
                                        <span className="text-xs font-bold text-slate-800 group-hover:text-blue-600 transition-colors">
                                            啟用第三方代收款授權 (Third-Party Payment Auth)
                                        </span>
                                    </label>
                                    
                                    {formData.enablePaymentAuth && (
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-2 pt-3 border-t border-slate-200 animate-fade-in">
                                            <div>
                                                <label className="block text-[9px] font-bold text-slate-500 mb-1 uppercase">指定受款人/公司名稱 (Payee Name)</label>
                                                <input type="text" name="authPayeeName" value={formData.authPayeeName || ''} onChange={handleChange} placeholder="例：CHAN TAI MAN" className="w-full px-2 py-1.5 border border-slate-200 rounded focus:ring-1 focus:ring-blue-500 outline-none text-xs bg-white font-bold"/>
                                            </div>
                                            <div>
                                                <label className="block text-[9px] font-bold text-slate-500 mb-1 uppercase">證件 / 商登號碼 (ID/BR No.)</label>
                                                <input type="text" name="authPayeeId" value={formData.authPayeeId || ''} onChange={handleChange} placeholder="例：Z123456(7)" className="w-full px-2 py-1.5 border border-slate-200 rounded focus:ring-1 focus:ring-blue-500 outline-none text-xs bg-white font-mono"/>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                            
                            {selectedDocType !== 'service_invoice' && selectedDocType !== 'receipt' && (
                                <div className="p-3 bg-cyan-50/50 rounded-xl border border-cyan-200 mb-3 animate-in fade-in">
                                <div className="flex justify-between items-center mb-2">
                                    <label className="flex items-center text-[10px] font-bold text-cyan-800 uppercase tracking-wider cursor-pointer">
                                        <input type="checkbox" checked={formData.isFinance} onChange={e => setFormData(prev => ({...prev, isFinance: e.target.checked}))} className="mr-2 accent-cyan-600"/>
                                        上會/分期安排 (Finance Options)
                                    </label>
                                    {formData.isFinance && (
                                        <button type="button" onClick={handleCalculateLoan} className="text-[10px] font-bold bg-cyan-600 text-white px-3 py-1.5 rounded-lg shadow-sm hover:bg-cyan-700 active:scale-95 transition-transform flex items-center">
                                            <Calculator size={12} className="mr-1"/> 自動計算
                                        </button>
                                    )}
                                </div>

                                {formData.isFinance && (
                                    <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mt-3 pt-3 border-t border-cyan-200">
                                        <div>
                                            <label className="text-[9px] font-bold text-cyan-600 mb-1 block">合約模式 (Type)</label>
                                            <select name="financeType" value={formData.financeType} onChange={handleChange} className="w-full text-xs p-1.5 border border-cyan-300 rounded bg-white outline-none cursor-pointer text-cyan-900 font-bold">
                                                <option value="HP">HP (租購)</option>
                                                <option value="Lease">Lease (租賃)</option>
                                            </select>
                                        </div>

                                        <div>
                                            <label className="text-[9px] font-bold text-cyan-600 mb-1 block">上會銀行 (Bank)</label>
                                            <select name="financeBank" value={formData.financeBank} onChange={handleChange} className="w-full text-xs p-1.5 border border-cyan-300 rounded bg-white outline-none cursor-pointer text-cyan-900 font-bold">
                                                <option value="OCBC">OCBC (華僑銀行)</option>
                                                <option value="Hitachi">Hitachi (日立)</option>
                                                <option value="Orix">Orix (歐力士)</option>
                                                <option value="Public">Public (大眾)</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="text-[9px] font-bold text-cyan-600 mb-1 block">貸款額 (Loan Amt)</label>
                                            <div className="relative">
                                                <span className="absolute left-2 top-1.5 text-cyan-400 text-xs">$</span>
                                                <input name="financeAmount" value={formData.financeAmount} onChange={handleChange} className="w-full text-xs p-1.5 pl-5 border border-cyan-300 rounded outline-none font-mono text-cyan-900 font-bold" />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="text-[9px] font-bold text-cyan-600 mb-1 block">期數 (Months)</label>
                                            <select name="financeMonths" value={formData.financeMonths} onChange={handleChange} className="w-full text-xs p-1.5 border border-cyan-300 rounded bg-white outline-none cursor-pointer text-cyan-900 font-bold font-mono">
                                                <option value="24">24</option>
                                                <option value="36">36</option>
                                                <option value="48">48</option>
                                                <option value="60">60</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="text-[9px] font-bold text-cyan-600 mb-1 block">平息 (Flat Rate %)</label>
                                            <input name="financeRate" type="number" step="0.01" value={formData.financeRate} onChange={handleChange} className="w-full text-xs p-1.5 border border-cyan-300 rounded outline-none font-mono text-cyan-900 font-bold" />
                                        </div>
                                        
                                        <div className="col-span-2 md:col-span-2 bg-white p-2 rounded border border-cyan-200 flex flex-col justify-center mt-1 shadow-sm">
                                            <label className="text-[9px] font-bold text-cyan-600 mb-0.5">每月供款 (Monthly)</label>
                                            <div className="text-base font-black text-red-600 font-mono">
                                                ${formatCurrency(Number(formData.financeMonthly))}
                                            </div>
                                        </div>

                                        {isAdmin ? (
                                            <div className="col-span-2 md:col-span-3 bg-slate-800 p-2 rounded border border-slate-700 flex flex-col justify-center mt-1 shadow-sm">
                                                <label className="text-[9px] font-bold text-slate-400 mb-0.5">內部參考: 預計車行回佣 (Comm.)</label>
                                                <div className="text-base font-black text-green-400 font-mono">
                                                    ${formatCurrency(Number(formData.financeCommission))}
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="col-span-2 md:col-span-3 flex items-center justify-center text-[10px] text-slate-400 italic mt-1">
                                                (佣金資料已隱藏)
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                            )}
                                
                            {selectedDocType !== 'receipt' && (
                                <div className="p-3 bg-green-50/50 rounded-xl border border-green-100 mb-3">
                                    <div className="text-[10px] font-bold text-green-700 mb-3 flex justify-between uppercase tracking-wider">
                                        <span>{selectedDocType === 'service_invoice' ? '服務與維修收費項目 (Service Items)' : '額外收費/附加項目 (Add-ons)'}</span>
                                        <span className="text-green-500/70">請勾選納入單據</span>
                                    </div>
                                <div className="space-y-2 mb-3">
                                    {docItems.map((item: any) => (
                                        <div key={item.id} className="flex items-center text-xs bg-white p-2 rounded-lg border border-green-100 shadow-sm transition-all">
                                            <input type="checkbox" checked={item.isSelected} onChange={() => toggleItem(item.id)} className="mr-2 accent-green-600 w-4 h-4 cursor-pointer"/>
                                            <input value={item.desc} onChange={(e) => { const newDesc = e.target.value; setDocItems((prev: any[]) => prev.map((i: any) => i.id === item.id ? { ...i, desc: newDesc } : i)); }} className={`flex-1 bg-transparent outline-none border-b border-transparent focus:border-blue-300 mr-2 ${item.isFree ? 'text-slate-400 line-through' : 'text-slate-700'}`} />
                                            
                                            <label className="flex items-center text-[10px] cursor-pointer text-green-700 font-bold mr-2 bg-green-50 px-2 py-1 rounded-md border border-green-200">
                                                <input type="checkbox" checked={item.isFree || false} onChange={() => {
                                                    setDocItems((prev: any[]) => prev.map((i: any) => i.id === item.id ? { ...i, isFree: !i.isFree } : i));
                                                }} className="mr-1 accent-green-600"/>贈送
                                            </label>

                                            <span className="font-mono font-bold mx-1 text-slate-400">$</span>
                                            <input type="number" value={item.amount} onChange={(e) => { const newAmt = Number(e.target.value); setDocItems((prev: any[]) => prev.map((i: any) => i.id === item.id ? { ...i, amount: newAmt } : i)); }} className={`w-20 bg-transparent outline-none border-b border-transparent focus:border-blue-300 text-right font-mono font-black ${item.isFree ? 'text-slate-300' : 'text-slate-800'}`} disabled={item.isFree} />
                                            <button type="button" onClick={() => deleteItem(item.id)} className="text-gray-400 hover:text-white hover:bg-red-500 p-1.5 rounded-md ml-2 transition-colors"><X size={14}/></button>
                                        </div>
                                    ))}
                                    {docItems.length === 0 && <div className="text-gray-400 text-xs text-center italic py-4 border border-dashed rounded-lg">無額外項目</div>}
                                </div>
                                <div className="flex flex-wrap sm:flex-nowrap gap-1.5 pt-3 border-t border-green-200 items-center">
                                    <input value={newItemDesc} onChange={e=>setNewItemDesc(e.target.value)} placeholder="新增項目 (如: 驗車/代辦)..." className="w-full sm:w-auto sm:flex-1 h-10 xl:h-auto text-xs border rounded-xl xl:rounded-lg p-2 outline-none focus:ring-2 ring-green-200 min-w-[110px]"/>
                                    <input type="date" value={newItemDate} onChange={e=>setNewItemDate(e.target.value)} title="到期日 (選填)" className="flex-1 sm:flex-none sm:w-[130px] xl:w-28 h-10 xl:h-auto min-w-0 text-[11px] xl:text-[10px] border rounded-xl xl:rounded-lg px-2 py-1.5 outline-none focus:ring-2 ring-green-200 text-slate-600 font-mono cursor-pointer"/>
                                    <input type="number" inputMode="decimal" value={newItemAmount} onChange={e=>setNewItemAmount(e.target.value)} placeholder="$ 金額" className="w-24 xl:w-20 h-10 xl:h-auto text-xs border rounded-xl xl:rounded-lg p-2 outline-none font-mono text-right focus:ring-2 ring-green-200 shrink-0"/>
                                    <button type="button" onClick={addItem} className="w-10 h-10 xl:w-auto xl:h-auto xl:px-3 xl:py-2 bg-green-600 text-white rounded-xl xl:rounded-lg text-xs font-bold hover:bg-green-700 shadow-xs flex items-center justify-center shrink-0 touch-manipulation"><Plus size={16}/></button>
                                </div>
                            </div>
                          )}
                                
                            <div className="p-3 bg-white rounded border border-slate-300">
                                <div className="flex justify-between items-center mb-2">
                                    <div className="text-[10px] font-bold text-slate-600">隨車附件</div>
                                    <label className="flex items-center text-[10px] cursor-pointer text-blue-600 font-bold hover:text-blue-800">
                                        <input type="checkbox" checked={showAttachments} onChange={e => setShowAttachments(e.target.checked)} className="mr-1.5 accent-blue-600"/>
                                        在合約中印出
                                    </label>
                                </div>
                                <div className="grid grid-cols-2 gap-2 mb-2">
                                    <label className="flex items-center text-xs cursor-pointer"><input type="checkbox" checked={checklist.vrd} onChange={e=>setChecklist((prev: any)=>({...prev, vrd: e.target.checked}))} className="mr-1 accent-slate-600"/> 牌薄</label>
                                    <label className="flex items-center text-xs cursor-pointer"><input type="checkbox" checked={checklist.keys} onChange={e=>setChecklist((prev: any)=>({...prev, keys: e.target.checked}))} className="mr-1 accent-slate-600"/> 後備匙</label>
                                    <label className="flex items-center text-xs cursor-pointer"><input type="checkbox" checked={checklist.tools} onChange={e=>setChecklist((prev: any)=>({...prev, tools: e.target.checked}))} className="mr-1 accent-slate-600"/> 工具</label>
                                    <label className="flex items-center text-xs cursor-pointer"><input type="checkbox" checked={checklist.manual} onChange={e=>setChecklist((prev: any)=>({...prev, manual: e.target.checked}))} className="mr-1 accent-slate-600"/> 說明書</label>
                                </div>
                                <input value={checklist.other} onChange={e=>setChecklist((prev: any)=>({...prev, other: e.target.value}))} placeholder="其他附件..." className="w-full text-xs border-b border-slate-200 outline-none focus:border-blue-400 p-2 mb-3"/>
                                
                                <label className="block text-[10px] font-bold text-slate-400 mb-1">備註 (Remarks) / 銀行轉帳資料</label>
                                <textarea name="remarks" value={formData.remarks} onChange={handleChange} className="w-full h-28 text-xs border rounded-lg p-3 bg-slate-50 resize-none outline-none focus:ring-2 ring-blue-100 font-mono text-slate-700" />
                            </div>
                        </div>
                    </div>
                </div>

                {/* ★ Live Preview 面板外層（支援全螢幕放大核對 / 復原） */}
                <div 
                    className={
                        isPreviewExpanded
                            ? 'fixed inset-0 z-[9990] bg-slate-900/90 backdrop-blur-sm flex flex-col overflow-hidden items-center pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] px-3 md:p-6 animate-fade-in'
                            : `flex-1 bg-slate-200/80 rounded-2xl xl:rounded-xl border border-slate-300 flex flex-col overflow-hidden items-center p-3 xl:p-4 relative ${mobileStep === 'preview' ? 'flex' : 'hidden lg:flex'}`
                    }
                >
                    
                    <div className={`w-full ${isPreviewExpanded ? 'max-w-[960px]' : 'max-w-[800px]'} flex flex-wrap justify-between items-center mb-2.5 xl:mb-3 flex-none gap-2`}>
                        <div className="text-xs font-bold text-slate-600 uppercase tracking-widest flex items-center bg-white/95 px-3 py-1.5 rounded-full shadow-2xs">
                            <Eye size={14} className="mr-1.5 text-blue-600"/>
                            {isPreviewExpanded ? '放大核對模式 (ESC 復原)' : 'Live Preview 實時預覽'}
                        </div>
                        
                        <div className="flex items-center gap-2 ml-auto">
                            <button 
                                type="button"
                                onClick={() => setShowStampAndSig(!showStampAndSig)}
                                className={`min-h-[36px] xl:min-h-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all shadow-2xs border cursor-pointer select-none touch-manipulation ${showStampAndSig ? 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100' : 'bg-white text-slate-400 border-slate-200 hover:bg-slate-50'}`}
                                title="切換顯示或隱藏單據上的電子印章與簽名"
                            >
                                {showStampAndSig ? <Check size={14} className="text-indigo-500 pointer-events-none" /> : <X size={14} className="text-slate-400 pointer-events-none" />}
                                <span>{showStampAndSig ? '印章：顯示' : '印章：隱藏'}</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setIsPreviewExpanded(!isPreviewExpanded)}
                                className={`min-h-[36px] xl:min-h-0 flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all shadow-2xs cursor-pointer select-none active:scale-95 touch-manipulation ${isPreviewExpanded ? 'bg-amber-500 hover:bg-amber-400 text-slate-950' : 'bg-white hover:bg-blue-50 text-blue-700 border border-blue-200'}`}
                                title={isPreviewExpanded ? '復原視窗' : '全螢幕放大核對'}
                            >
                                {isPreviewExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                                <span>{isPreviewExpanded ? '復原' : '放大核對'}</span>
                            </button>

                            <button 
                                type="button"
                                onClick={handlePrint}
                                className={`${isPreviewExpanded ? 'flex' : 'lg:hidden flex'} min-h-[36px] xl:min-h-0 bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 rounded-full text-xs font-bold items-center gap-1 shadow-md active:scale-95 transition-all cursor-pointer select-none touch-manipulation`}
                            >
                                <Printer size={14} className="pointer-events-none" />
                                <span>列印 PDF</span>
                            </button>
                        </div>
                    </div>

                    <div className="w-full h-full flex justify-center overflow-hidden pb-14 lg:pb-0">
                        <LivePreview />
                    </div>

                    {!isPreviewExpanded && (
                        <div className="lg:hidden fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 right-3 z-50 bg-slate-900/95 backdrop-blur-md text-white p-3 rounded-2xl shadow-2xl border border-white/10 flex items-center justify-between print:hidden animate-fade-in">
                            <div className="flex flex-col pl-1">
                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Action Required</span>
                                <span className="text-xs font-black text-white">確認單據內容無誤？</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setMobileStep('edit')}
                                    className="min-h-[40px] bg-slate-800 hover:bg-slate-700 text-slate-200 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer select-none transition-colors touch-manipulation"
                                >
                                    返回修改
                                </button>
                                <button
                                    type="button"
                                    onClick={handlePrint}
                                    className="min-h-[40px] bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-lg cursor-pointer select-none active:scale-95 transition-transform touch-manipulation"
                                >
                                    <Printer size={14} className="pointer-events-none" />
                                    <span>確認並列印 PDF</span>
                                </button>
                            </div>
                        </div>
                    )}

                </div>
            </div>

            {showSignaturePad && (
                <SignatureModal 
                    customerName={formData.customerName}
                    onClose={() => setShowSignaturePad(false)}
                    onSave={(imgBase64) => {
                        setFormData(prev => ({ ...prev, customerSignature: imgBase64 }));
                        setShowSignaturePad(false);
                        showToast("✅ 電子簽署已成功捕捉！");
                    }}
                />
            )}
        </div>
    );
}
