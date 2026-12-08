// src/components/TradePlateWidget.tsx
'use client';

import React, { useState, useEffect } from 'react';
import {
    collection, query, orderBy, onSnapshot, addDoc, updateDoc,
    deleteDoc, doc, serverTimestamp, limit, getDocs, where, Timestamp
} from 'firebase/firestore';
import {
    Play, Square, Download, Edit, CarFront, Clock, CheckCircle,
    Trash2, Calendar, X, MapPin, PlusCircle, History
} from 'lucide-react';

type TradePlateLog = {
    id: string;
    status: 'in_use' | 'returned';
    startTime: any;
    endTime: any;
    vehicle: string;
    remark: string;
    user: string;
    startLocation?: string;
    endLocation?: string;
    isBackfilled?: boolean; // ★ 標記是否為事後補登紀錄
    createdBy?: string;
};

// ★ 預設的授權使用人（建議日後移至系統設置或環境變數以避免硬編碼身份證號）
const DEFAULT_AUTHORIZED_USER = process.env.NEXT_PUBLIC_DEFAULT_TPLATE_USER || "YU FAT KEUNG Z603876(0)";
const DEFAULT_START_LOCATION = "新界沙田翠湖花園停車場";

// --- 時間輔助轉換工具（確保本地時區 YYYY-MM-DD 與 HH:mm 無誤差轉換） ---
const toLocalDateStr = (d: Date) => {
    const yr = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${yr}-${mo}-${day}`;
};

const toLocalTimeStr = (d: Date) => {
    const hr = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${hr}:${min}`;
};

const extractDateObj = (ts: any): Date | null => {
    if (!ts) return null;
    if (typeof ts.toDate === 'function') return ts.toDate();
    if (ts instanceof Date) return ts;
    if (ts.seconds) return new Date(ts.seconds * 1000);
    const parsed = new Date(ts);
    return isNaN(parsed.getTime()) ? null : parsed;
};

export default function TradePlateWidget({ db, appId, staffId }: { db: any, appId: string, staffId: string }) {
    const [logs, setLogs] = useState<TradePlateLog[]>([]);
    const [activeLog, setActiveLog] = useState<TradePlateLog | null>(null);
    const [editingLog, setEditingLog] = useState<TradePlateLog | null>(null);
    const [editDate, setEditDate] = useState('');
    const [editStartTime, setEditStartTime] = useState('');
    const [editEndTime, setEditEndTime] = useState('');
    const [isExporting, setIsExporting] = useState(false);

    // ★ 事後補登彈窗狀態
    const [isBackfillOpen, setIsBackfillOpen] = useState(false);
    const [isSavingBackfill, setIsSavingBackfill] = useState(false);
    const [backfillForm, setBackfillForm] = useState(() => ({
        date: toLocalDateStr(new Date()),
        startTime: '14:00',
        endTime: '16:00',
        vehicle: '',
        remark: '',
        startLocation: DEFAULT_START_LOCATION,
        endLocation: '',
        user: DEFAULT_AUTHORIZED_USER
    }));

    // 日期區間選擇狀態（供匯出運輸署 Excel/CSV 用）
    const [exportStart, setExportStart] = useState(() => {
        const d = new Date();
        d.setDate(1);
        return toLocalDateStr(d);
    });
    const [exportEnd, setExportEnd] = useState(() => {
        return toLocalDateStr(new Date());
    });

    useEffect(() => {
        if (!db || !appId) return;
        const q = query(
            collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 't_plate_logs'),
            orderBy('startTime', 'desc'),
            limit(60)
        );
        const unsubscribe = onSnapshot(q, (snapshot) => {
            const logData: TradePlateLog[] = [];
            let currentActive: TradePlateLog | null = null;
            snapshot.forEach((docSnap) => {
                const data = { id: docSnap.id, ...docSnap.data() } as TradePlateLog;
                logData.push(data);
                if (data.status === 'in_use' && !currentActive) {
                    currentActive = data;
                }
            });
            setLogs(logData);
            setActiveLog(currentActive);
        });
        return () => unsubscribe();
    }, [db, appId]);

    // 開啟編輯視窗時，同步帶入該筆紀錄的日期與起訖時間
    const openEditModal = (log: TradePlateLog) => {
        const sd = extractDateObj(log.startTime) || new Date();
        const ed = extractDateObj(log.endTime);
        setEditDate(toLocalDateStr(sd));
        setEditStartTime(toLocalTimeStr(sd));
        setEditEndTime(ed ? toLocalTimeStr(ed) : '');
        setEditingLog(log);
    };

    // 即時打卡借出
    const handleCheckout = async () => {
        if (activeLog) return alert("⚠️ 試車牌目前正在使用中！");
        try {
            await addDoc(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 't_plate_logs'), {
                status: 'in_use',
                startTime: serverTimestamp(),
                endTime: null,
                vehicle: '',
                remark: '',
                startLocation: DEFAULT_START_LOCATION,
                endLocation: '',
                user: DEFAULT_AUTHORIZED_USER,
                isBackfilled: false,
                createdBy: staffId || ''
            });
        } catch (e) {
            console.error(e);
            alert("打卡失敗，請檢查網路連線！");
        }
    };

    // 即時打卡歸還
    const handleReturn = async () => {
        if (!activeLog) return;
        try {
            const now = new Date();
            await updateDoc(doc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 't_plate_logs', activeLog.id), {
                status: 'returned',
                endTime: serverTimestamp()
            });
            openEditModal({ ...activeLog, status: 'returned', endTime: now });
        } catch (e) {
            alert("歸還失敗！");
        }
    };

    // ★ 新增：儲存事後補登紀錄（直接寫入為已歸還 returned，不影響當前借出狀態）
    const handleSaveBackfill = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!db || !appId) return;

        const startDt = new Date(`${backfillForm.date}T${backfillForm.startTime}:00`);
        const endDt = new Date(`${backfillForm.date}T${backfillForm.endTime}:00`);

        if (isNaN(startDt.getTime()) || isNaN(endDt.getTime())) {
            return alert("⚠️ 請輸入有效的日期與起訖時間！");
        }
        if (endDt.getTime() <= startDt.getTime()) {
            return alert("⚠️ 歸還時間必須晚於借出時間！（如跨日請分開登記或確認時間）");
        }

        setIsSavingBackfill(true);
        try {
            await addDoc(collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 't_plate_logs'), {
                status: 'returned',
                startTime: Timestamp.fromDate(startDt),
                endTime: Timestamp.fromDate(endDt),
                vehicle: backfillForm.vehicle.trim(),
                remark: backfillForm.remark.trim(),
                startLocation: backfillForm.startLocation.trim() || DEFAULT_START_LOCATION,
                endLocation: backfillForm.endLocation.trim(),
                user: backfillForm.user.trim() || DEFAULT_AUTHORIZED_USER,
                isBackfilled: true,
                createdBy: staffId || '',
                createdAt: serverTimestamp()
            });

            setIsBackfillOpen(false);
            setBackfillForm(prev => ({
                ...prev,
                vehicle: '',
                remark: '',
                endLocation: ''
            }));
            alert("✅ 試車牌補打紀錄已成功儲存！");
        } catch (err) {
            console.error(err);
            alert("❌ 補登儲存失敗，請檢查網路連線！");
        } finally {
            setIsSavingBackfill(false);
        }
    };

    // 儲存編輯修改（支援同步修正日期與起訖時間）
    const saveEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingLog) return;

        const updates: any = {
            vehicle: (editingLog.vehicle || '').trim(),
            remark: (editingLog.remark || '').trim(),
            startLocation: (editingLog.startLocation || '').trim(),
            endLocation: (editingLog.endLocation || '').trim(),
            user: (editingLog.user || DEFAULT_AUTHORIZED_USER).trim()
        };

        if (editDate && editStartTime) {
            const newStart = new Date(`${editDate}T${editStartTime}:00`);
            if (!isNaN(newStart.getTime())) {
                updates.startTime = Timestamp.fromDate(newStart);
            }
            if (editingLog.status === 'returned' && editEndTime) {
                const newEnd = new Date(`${editDate}T${editEndTime}:00`);
                if (isNaN(newEnd.getTime()) || newEnd.getTime() <= newStart.getTime()) {
                    return alert("⚠️ 歸還時間必須晚於借出時間！");
                }
                updates.endTime = Timestamp.fromDate(newEnd);
            }
        }

        try {
            await updateDoc(doc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 't_plate_logs', editingLog.id), updates);
            setEditingLog(null);
        } catch (e) {
            alert("資料儲存失敗！");
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm("確定要刪除這筆試車牌紀錄嗎？\n(注意：刪除後無法復原！)")) return;
        try {
            await deleteDoc(doc(db, 'artifacts', appId, 'staff', 'CHARLES_data', 't_plate_logs', id));
        } catch (e) {
            alert("刪除失敗！");
        }
    };

    // ★ 智能 CSV 匯出引擎 (完美對齊運輸署 10 欄位格式，改用 Blob 防止特殊字元截斷)
    const handleExportCSV = async () => {
        if (!exportStart || !exportEnd) return alert("請先選擇完整的日期區間！");
        setIsExporting(true);

        const startD = new Date(`${exportStart}T00:00:00`);
        const endD = new Date(`${exportEnd}T23:59:59.999`);

        try {
            const q = query(
                collection(db, 'artifacts', appId, 'staff', 'CHARLES_data', 't_plate_logs'),
                where('startTime', '>=', Timestamp.fromDate(startD)),
                where('startTime', '<=', Timestamp.fromDate(endD)),
                orderBy('startTime', 'asc')
            );
            const snapshot = await getDocs(q);
            const exportData: TradePlateLog[] = [];
            snapshot.forEach(docSnap => exportData.push({ id: docSnap.id, ...docSnap.data() } as TradePlateLog));

            if (exportData.length === 0) {
                setIsExporting(false);
                return alert(`📅 ${exportStart} 至 ${exportEnd} 期間沒有任何打卡紀錄！`);
            }

            // 第一行表頭 (含 UTF-8 BOM 防 Excel 中文亂碼)
            let csvRows = "\uFEFF日期,時間,,地點,,使用目的,車輛詳情,,使用人,\n";

            exportData.forEach(log => {
                // 1. 日期與時間處理（相容即時打卡與事後補登 Timestamp）
                let dateStr = "";
                let startTimeStr = "";
                let endTimeStr = "";

                const sd = extractDateObj(log.startTime);
                const ed = extractDateObj(log.endTime);

                if (sd) {
                    dateStr = `${sd.getFullYear()}/${sd.getMonth() + 1}/${sd.getDate()}`;
                    startTimeStr = `${String(sd.getHours()).padStart(2, '0')}${String(sd.getMinutes()).padStart(2, '0')}`;
                }
                if (ed) {
                    endTimeStr = `${String(ed.getHours()).padStart(2, '0')}${String(ed.getMinutes()).padStart(2, '0')}`;
                }

                // 2. 地點與目的
                const startLoc = `"${(log.startLocation || '').replace(/"/g, '""')}"`;
                const endLoc = `"${(log.endLocation || '').replace(/"/g, '""')}"`;
                const remark = `"${(log.remark || '').replace(/"/g, '""')}"`;

                // 3. 智能拆解車輛 (例: "TOYOTA BK1335" -> 廠牌 "TOYOTA", 詳情 "PRIVATE CAR BK1335")
                let vehMake = '';
                let vehDetails = '';
                const vehParts = (log.vehicle || '').trim().split(/\s+/);
                if (vehParts.length > 1) {
                    vehMake = vehParts[0].toUpperCase();
                    vehDetails = vehParts.slice(1).join(' ').toUpperCase();
                    if (!vehDetails.includes("PRIVATE CAR") && !vehDetails.includes("GOODS VEHICLE")) {
                        vehDetails = `PRIVATE CAR ${vehDetails}`;
                    }
                } else {
                    vehMake = (log.vehicle || '').toUpperCase();
                }
                vehMake = `"${vehMake.replace(/"/g, '""')}"`;
                vehDetails = `"${vehDetails.replace(/"/g, '""')}"`;

                // 4. 智能拆解使用人 (例: "YU FAT KEUNG Z603876(0)" -> 姓名 + 證件號碼)
                const rawUser = (log.user || DEFAULT_AUTHORIZED_USER).trim();
                let userName = rawUser;
                let userId = '';
                const userParts = rawUser.split(/\s+/);
                if (userParts.length > 1) {
                    const lastPart = userParts[userParts.length - 1];
                    if (/\d/.test(lastPart)) {
                        userId = lastPart;
                        userName = userParts.slice(0, -1).join(' ');
                    }
                }
                userName = `"${userName.replace(/"/g, '""')}"`;
                userId = `"${userId.replace(/"/g, '""')}"`;

                // 組合單行 10 欄數據
                csvRows += `${dateStr},${startTimeStr},${endTimeStr},${startLoc},${endLoc},${remark},${vehMake},${vehDetails},${userName},${userId}\n`;
            });

            const blob = new Blob([csvRows], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.setAttribute("download", `T牌運輸署登記冊_${exportStart}_至_${exportEnd}.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        } catch (e) {
            console.error(e);
            alert("匯出失敗，請檢查資料庫權限或網路狀態！");
        } finally {
            setIsExporting(false);
        }
    };

    // 常用用途快捷標籤
    const quickPurposeTags = ['客睇車（來回）', '驗車', '維修', '交收', '入油 / 洗車'];

    return (
        <div className="bg-white p-4 md:p-6 flex flex-col md:flex-row gap-5 flex-none relative overflow-hidden h-full min-h-[420px]">

            {/* 左側：極速打卡與事後補登區 */}
            <div className="flex-shrink-0 w-full md:w-1/3 flex flex-col justify-center items-center p-5 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50">
                <div className="flex flex-col items-center justify-center mb-5">
                    <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mb-2 shadow-inner">
                        <CarFront size={28} />
                    </div>
                    <h3 className="font-black text-slate-800 text-lg tracking-wide">T牌 極速打卡</h3>
                </div>

                {activeLog ? (
                    <div className="w-full text-center animate-fade-in">
                        <div className="text-red-600 font-bold text-xs md:text-sm mb-3 animate-pulse flex items-center justify-center gap-1.5 bg-red-50 py-1.5 rounded-lg border border-red-100 overflow-hidden px-2">
                            <Clock size={16} className="flex-shrink-0" />
                            <span className="truncate">使用中 ({(activeLog.user || '').split(' ')[0]})</span>
                        </div>
                        <button
                            type="button"
                            onClick={handleReturn}
                            className="w-full bg-red-500 hover:bg-red-600 text-white font-black py-3.5 rounded-xl shadow-lg active:scale-95 transition-all flex justify-center items-center gap-2"
                        >
                            <Square size={18} fill="currentColor" />
                            歸還 T牌
                        </button>
                    </div>
                ) : (
                    <div className="w-full text-center animate-fade-in">
                        <div className="text-emerald-600 font-bold text-sm mb-3 flex items-center justify-center gap-1.5 bg-emerald-50 py-1.5 rounded-lg border border-emerald-100">
                            <CheckCircle size={16} /> 在店內 (可借用)
                        </div>
                        <button
                            type="button"
                            onClick={handleCheckout}
                            className="w-full bg-emerald-500 hover:bg-emerald-600 text-white font-black py-3.5 rounded-xl shadow-lg active:scale-95 transition-all flex justify-center items-center gap-2"
                        >
                            <Play size={18} fill="currentColor" />
                            立即借出
                        </button>
                    </div>
                )}

                {/* ★ 新增：事後補打按鈕 */}
                <div className="w-full pt-3 mt-3 border-t border-slate-200/80">
                    <button
                        type="button"
                        onClick={() => {
                            setBackfillForm(prev => ({ ...prev, date: toLocalDateStr(new Date()) }));
                            setIsBackfillOpen(true);
                        }}
                        className="w-full bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold py-2.5 rounded-xl shadow-sm active:scale-95 transition-all flex justify-center items-center gap-1.5 text-sm"
                    >
                        <History size={16} />
                        事後補打紀錄
                    </button>
                </div>
            </div>

            {/* 右側：近期紀錄與日期篩選匯出 */}
            <div className="flex-1 flex flex-col min-w-0">
                <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center mb-3 gap-2 border-b border-slate-100 pb-3">
                    <span className="text-sm font-bold text-slate-700 flex items-center gap-1.5">
                        <Calendar size={16} className="text-slate-400" />
                        最近使用紀錄
                    </span>

                    <div className="flex flex-wrap items-center gap-1.5 bg-slate-50 p-1.5 rounded-xl border border-slate-200">
                        <input
                            type="date"
                            value={exportStart}
                            onChange={e => setExportStart(e.target.value)}
                            className="text-xs p-1.5 rounded-lg border border-slate-200 outline-none focus:ring-1 focus:ring-blue-500 text-slate-600 font-mono"
                        />
                        <span className="text-xs text-slate-400 font-bold px-1">至</span>
                        <input
                            type="date"
                            value={exportEnd}
                            onChange={e => setExportEnd(e.target.value)}
                            className="text-xs p-1.5 rounded-lg border border-slate-200 outline-none focus:ring-1 focus:ring-blue-500 text-slate-600 font-mono"
                        />
                        <button
                            type="button"
                            onClick={handleExportCSV}
                            disabled={isExporting}
                            className="text-xs flex items-center gap-1 text-white bg-blue-600 hover:bg-blue-700 px-3 py-1.5 rounded-lg transition-colors font-bold shadow-sm disabled:opacity-50 ml-1"
                        >
                            {isExporting ? <Clock size={14} className="animate-spin" /> : <Download size={14} />}
                            {isExporting ? '處理中' : '匯出 Excel'}
                        </button>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto pr-2 space-y-2.5 scrollbar-thin">
                    {logs.map(log => {
                        const sd = extractDateObj(log.startTime);
                        const ed = extractDateObj(log.endTime);
                        const dateDisplay = sd ? `${sd.getMonth() + 1}/${sd.getDate()}` : '';
                        const startDisplay = sd ? sd.toLocaleTimeString('zh-HK', { hour: '2-digit', minute: '2-digit' }) : '';
                        const endDisplay = ed ? ed.toLocaleTimeString('zh-HK', { hour: '2-digit', minute: '2-digit' }) : '';

                        return (
                            <div key={log.id} className="flex justify-between items-center bg-white p-3 rounded-xl border border-slate-100 shadow-[0_2px_10px_rgba(0,0,0,0.02)] text-sm group hover:border-blue-200 transition-colors">
                                <div className="flex flex-col min-w-0 flex-1">
                                    <div className="flex items-center gap-2 mb-1.5">
                                        <span className={`flex-shrink-0 px-2 py-0.5 rounded-[5px] font-bold text-[10px] ${log.status === 'in_use' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600'}`}>
                                            {log.status === 'in_use' ? '使用中' : '已還'}
                                        </span>
                                        {log.isBackfilled && (
                                            <span className="flex-shrink-0 px-1.5 py-0.5 rounded-[4px] font-bold text-[10px] bg-indigo-50 text-indigo-600 border border-indigo-200">
                                                補登
                                            </span>
                                        )}
                                        <span className="font-bold text-slate-700 truncate text-sm">{(log.user || '').split(' ')[0]}</span>
                                        <span className="text-slate-400 font-mono text-[10px] md:text-xs ml-auto whitespace-nowrap">
                                            {dateDisplay && <span className="mr-1.5 text-slate-500 font-bold">{dateDisplay}</span>}
                                            {startDisplay}{endDisplay ? ` - ${endDisplay}` : ''}
                                        </span>
                                    </div>
                                    <div className="text-slate-500 truncate text-xs flex items-center gap-1">
                                        {log.vehicle ? <span>🚘 {log.vehicle}</span> : <span className="text-red-400 font-bold">⚠️ 尚未填寫車輛</span>}
                                        {log.remark && <span className="text-slate-300 mx-1">|</span>}
                                        {log.remark && <span>📝 {log.remark}</span>}
                                    </div>
                                </div>

                                <div className="flex gap-1 ml-3 flex-shrink-0 opacity-100 md:opacity-0 group-hover:opacity-100 transition-opacity">
                                    <button type="button" onClick={() => openEditModal(log)} className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="編輯修改">
                                        <Edit size={16} />
                                    </button>
                                    <button type="button" onClick={() => handleDelete(log.id)} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="刪除紀錄">
                                        <Trash2 size={16} />
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                    {logs.length === 0 && <div className="text-center text-slate-400 text-sm py-8">暫無任何打卡紀錄</div>}
                </div>
            </div>

            {/* ★ 新增：事後補打紀錄 Modal */}
            {isBackfillOpen && (
                <div className="absolute inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-3 md:p-4 animate-fade-in">
                    <div className="bg-white rounded-2xl w-full max-w-lg shadow-[0_10px_40px_rgba(0,0,0,0.25)] flex flex-col overflow-hidden max-h-[92%]">
                        <div className="p-4 bg-indigo-900 text-white flex justify-between items-center flex-none">
                            <h3 className="font-bold flex items-center gap-2 text-sm md:text-base">
                                <PlusCircle size={18} /> 事後補打 T牌 使用紀錄
                            </h3>
                            <button type="button" onClick={() => setIsBackfillOpen(false)} className="text-white/70 hover:text-white p-1 rounded-full hover:bg-white/10 transition-colors">
                                <X size={18} />
                            </button>
                        </div>

                        <form onSubmit={handleSaveBackfill} className="p-4 md:p-5 space-y-3.5 overflow-y-auto scrollbar-thin">
                            {/* 日期與起訖時間 */}
                            <div className="grid grid-cols-3 gap-2.5 bg-indigo-50/60 p-3 rounded-xl border border-indigo-100">
                                <div>
                                    <label className="block text-[10px] font-bold text-indigo-800 mb-1 uppercase">使用日期</label>
                                    <input
                                        type="date"
                                        required
                                        value={backfillForm.date}
                                        onChange={e => setBackfillForm({ ...backfillForm, date: e.target.value })}
                                        className="w-full px-2 py-2 border border-indigo-200 rounded-lg text-xs font-mono font-bold bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold text-indigo-800 mb-1 uppercase">借出時間</label>
                                    <input
                                        type="time"
                                        required
                                        value={backfillForm.startTime}
                                        onChange={e => setBackfillForm({ ...backfillForm, startTime: e.target.value })}
                                        className="w-full px-2 py-2 border border-indigo-200 rounded-lg text-xs font-mono font-bold bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold text-indigo-800 mb-1 uppercase">歸還時間</label>
                                    <input
                                        type="time"
                                        required
                                        value={backfillForm.endTime}
                                        onChange={e => setBackfillForm({ ...backfillForm, endTime: e.target.value })}
                                        className="w-full px-2 py-2 border border-indigo-200 rounded-lg text-xs font-mono font-bold bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                            </div>

                            {/* 車輛與目的 */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">廠牌與車牌 / 車型 (空格隔開)</label>
                                    <div className="relative">
                                        <CarFront size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                        <input
                                            type="text"
                                            required
                                            value={backfillForm.vehicle}
                                            onChange={e => setBackfillForm({ ...backfillForm, vehicle: e.target.value })}
                                            placeholder="例：TOYOTA BK1335 或 24 Bentayga"
                                            className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm bg-slate-50 focus:bg-white"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">使用目的</label>
                                    <input
                                        type="text"
                                        required
                                        value={backfillForm.remark}
                                        onChange={e => setBackfillForm({ ...backfillForm, remark: e.target.value })}
                                        placeholder="例：客睇車（來回） / 驗車"
                                        className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm bg-slate-50 focus:bg-white"
                                    />
                                </div>
                            </div>

                            {/* 快捷目的標籤 */}
                            <div className="flex flex-wrap gap-1.5">
                                {quickPurposeTags.map(tag => (
                                    <button
                                        key={tag}
                                        type="button"
                                        onClick={() => setBackfillForm(prev => ({ ...prev, remark: tag }))}
                                        className={`text-[11px] px-2.5 py-1 rounded-full border font-bold transition-colors ${
                                            backfillForm.remark === tag
                                                ? 'bg-indigo-600 text-white border-indigo-600'
                                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-indigo-50 hover:text-indigo-700'
                                        }`}
                                    >
                                        {tag}
                                    </button>
                                ))}
                            </div>

                            {/* 起點與終點 */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">駛出地點 (起點)</label>
                                    <div className="relative">
                                        <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                        <input
                                            type="text"
                                            required
                                            value={backfillForm.startLocation}
                                            onChange={e => setBackfillForm({ ...backfillForm, startLocation: e.target.value })}
                                            placeholder="例：新界沙田翠湖花園停車場"
                                            className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm bg-slate-50 focus:bg-white"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">目的地 (終點)</label>
                                    <div className="relative">
                                        <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                        <input
                                            type="text"
                                            value={backfillForm.endLocation}
                                            onChange={e => setBackfillForm({ ...backfillForm, endLocation: e.target.value })}
                                            placeholder="例：九龍灣驗車中心"
                                            className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm bg-slate-50 focus:bg-white"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* 授權使用人 */}
                            <div>
                                <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">授權使用人 (姓名 + 證件號碼)</label>
                                <input
                                    type="text"
                                    required
                                    value={backfillForm.user}
                                    onChange={e => setBackfillForm({ ...backfillForm, user: e.target.value })}
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none text-sm bg-blue-50 text-blue-900 font-mono font-bold"
                                />
                            </div>

                            <div className="pt-2 border-t border-slate-100 flex gap-3">
                                <button type="button" onClick={() => setIsBackfillOpen(false)} className="flex-1 p-2.5 bg-slate-100 text-slate-700 rounded-xl font-bold text-sm hover:bg-slate-200 transition-colors">
                                    取消
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSavingBackfill}
                                    className="flex-1 p-2.5 bg-indigo-600 text-white rounded-xl font-bold text-sm hover:bg-indigo-700 shadow-md active:scale-95 transition-all disabled:opacity-50"
                                >
                                    {isSavingBackfill ? '儲存中...' : '確認補登'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* 編輯/補填資料 Overlay（已升級支援修改日期與起訖時間） */}
            {editingLog && (
                <div className="absolute inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-3 md:p-4 animate-fade-in">
                    <div className="bg-white rounded-2xl w-full max-w-lg shadow-[0_10px_40px_rgba(0,0,0,0.2)] flex flex-col overflow-hidden max-h-[92%]">
                        <div className="p-4 bg-slate-800 text-white flex justify-between items-center flex-none">
                            <h3 className="font-bold flex items-center gap-2 text-sm md:text-base"><Edit size={16} /> 運輸署 T牌 紀錄補齊 / 修改</h3>
                            <button type="button" onClick={() => setEditingLog(null)} className="text-white/60 hover:text-white p-1 rounded-full hover:bg-white/10 transition-colors">
                                <X size={18} />
                            </button>
                        </div>
                        <form onSubmit={saveEdit} className="p-4 md:p-5 space-y-3.5 overflow-y-auto scrollbar-thin">

                            {/* 日期與時間修改列 */}
                            <div className="grid grid-cols-3 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">使用日期</label>
                                    <input
                                        type="date"
                                        required
                                        value={editDate}
                                        onChange={e => setEditDate(e.target.value)}
                                        className="w-full px-2 py-2 border border-slate-200 rounded-lg text-xs font-mono font-bold bg-white outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">借出時間</label>
                                    <input
                                        type="time"
                                        required
                                        value={editStartTime}
                                        onChange={e => setEditStartTime(e.target.value)}
                                        className="w-full px-2 py-2 border border-slate-200 rounded-lg text-xs font-mono font-bold bg-white outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">歸還時間</label>
                                    <input
                                        type="time"
                                        disabled={editingLog.status === 'in_use'}
                                        required={editingLog.status === 'returned'}
                                        value={editEndTime}
                                        onChange={e => setEditEndTime(e.target.value)}
                                        className="w-full px-2 py-2 border border-slate-200 rounded-lg text-xs font-mono font-bold bg-white outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-40"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">廠牌與車牌 (空格隔開)</label>
                                    <div className="relative">
                                        <CarFront size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                        <input
                                            type="text"
                                            required
                                            className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-slate-50 focus:bg-white"
                                            value={editingLog.vehicle || ''}
                                            onChange={e => setEditingLog({ ...editingLog, vehicle: e.target.value })}
                                            placeholder="例：TOYOTA BK1335"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">使用目的</label>
                                    <input
                                        type="text"
                                        required
                                        className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-slate-50 focus:bg-white"
                                        value={editingLog.remark || ''}
                                        onChange={e => setEditingLog({ ...editingLog, remark: e.target.value })}
                                        placeholder="例：維修保養 / 交接車輛"
                                    />
                                </div>
                            </div>

                            {/* 快捷目的標籤 */}
                            <div className="flex flex-wrap gap-1.5">
                                {quickPurposeTags.map(tag => (
                                    <button
                                        key={tag}
                                        type="button"
                                        onClick={() => setEditingLog(prev => prev ? ({ ...prev, remark: tag }) : null)}
                                        className={`text-[11px] px-2.5 py-1 rounded-full border font-bold transition-colors ${
                                            editingLog.remark === tag
                                                ? 'bg-blue-600 text-white border-blue-600'
                                                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-blue-50 hover:text-blue-700'
                                        }`}
                                    >
                                        {tag}
                                    </button>
                                ))}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">駛出地點 (起點)</label>
                                    <div className="relative">
                                        <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                        <input
                                            type="text"
                                            required
                                            className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-slate-50 focus:bg-white"
                                            value={editingLog.startLocation || ''}
                                            onChange={e => setEditingLog({ ...editingLog, startLocation: e.target.value })}
                                            placeholder="例：沙田翠湖花園"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">目的地 (終點)</label>
                                    <div className="relative">
                                        <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                        <input
                                            type="text"
                                            className="w-full pl-8 pr-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-slate-50 focus:bg-white"
                                            value={editingLog.endLocation || ''}
                                            onChange={e => setEditingLog({ ...editingLog, endLocation: e.target.value })}
                                            placeholder="例：大昌行集團大廈"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div>
                                <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">授權使用人 (姓名 + 證件號碼)</label>
                                <input
                                    type="text"
                                    required
                                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-blue-50 text-blue-900 font-mono font-bold"
                                    value={editingLog.user || DEFAULT_AUTHORIZED_USER}
                                    onChange={e => setEditingLog({ ...editingLog, user: e.target.value })}
                                />
                            </div>

                            <div className="pt-2 border-t border-slate-100 flex gap-3">
                                <button type="button" onClick={() => setEditingLog(null)} className="flex-1 p-2.5 bg-slate-100 text-slate-700 rounded-xl font-bold text-sm hover:bg-slate-200 transition-colors">
                                    取消
                                </button>
                                <button type="submit" className="flex-1 p-2.5 bg-blue-600 text-white rounded-xl font-bold text-sm hover:bg-blue-700 shadow-md active:scale-95 transition-all">
                                    儲存修改
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
