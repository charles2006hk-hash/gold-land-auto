// src/components/CrossBorderView.tsx
'use client';

import React, { useState, useEffect } from 'react';
import { 
  FileText, Plus, Check, ChevronUp, ChevronDown, 
  Trash2, Edit, X, ArrowRight, ImageIcon, Loader2, 
  DownloadCloud, Upload, DollarSign, Car, ChevronLeft, ChevronRight,
  AlertTriangle, Clock, Building2, RefreshCw, History, Database,
  Printer, CalendarDays
} from 'lucide-react';
import { Vehicle, CrossBorderTask, Payment, SystemSettings } from '@/types';
import { COMPANY_INFO } from '@/config/constants';
import { compressImage } from '@/utils/imageHelpers';

// --- 財務精度保護與安全跳脫工具 ---
// ★ 消除 JavaScript IEEE-754 浮點數運算誤差（精確至小數點後兩位）
const roundMoney = (val: number) => Math.round(((Number(val) || 0) + Number.EPSILON) * 100) / 100;

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('zh-HK', { style: 'currency', currency: 'HKD', maximumFractionDigits: 0 }).format(roundMoney(amount || 0));

// ★ 防範 DOM XSS：列印 HTML 視窗專用字串跳脫
const escapeHtml = (unsafe: string) =>
  String(unsafe || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');

const getDaysRemaining = (targetDate?: string) => {
  if (!targetDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(targetDate);
  const diffTime = target.getTime() - today.getTime();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
};

// --- 內部組件 1：文件交收打卡 Modal（升級 Bottom Sheet 觸控與邊角避讓） ---
const DocumentCustodyModal = ({ vehicle, onClose, onSaveLog, staffId }: any) => {
  const [action, setAction] = useState<'CheckIn' | 'CheckOut'>('CheckIn');
  const [docName, setDocName] = useState('牌簿 (VRD)');
  const [target, setTarget] = useState(action === 'CheckIn' ? (vehicle.customerName || '客戶') : '客戶');
  const [photo, setPhoto] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [isCompressing, setIsCompressing] = useState(false);
  const [previewZoom, setPreviewZoom] = useState<string | null>(null);

  const commonDocs = ['牌簿 (VRD)', '行車證', '香港身份證', '回鄉證', '公司註冊證 (CI)', '商業登記 (BR)', '批文卡', '禁區紙', '驗車紙'];

  const getCurrentStatus = () => {
    const statusMap: Record<string, string> = {};
    (vehicle.crossBorder?.documentLogs || []).forEach((log: any) => {
      statusMap[log.docName] = log.action === 'CheckIn' ? '🏢 在公司' : `📤 在 ${log.direction}`;
    });
    return statusMap;
  };
  const currentStatus = getCurrentStatus();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setIsCompressing(true);
      try {
        // 限制壓縮品質以減緩 Firestore 單一文件 1MiB 容量壓力
        const compressedDataUrl = await compressImage(file, 85);
        setPhoto(compressedDataUrl);
      } catch {
        alert("圖片處理失敗，請重試");
      } finally {
        setIsCompressing(false);
      }
    }
  };

  const handleSubmit = () => {
    if (!target.trim()) { alert("請輸入來源/去向"); return; }
    onSaveLog({ docName, action, direction: target.trim(), handler: staffId || 'Staff', note: note.trim(), photoUrl: photo });
    setPhoto(null);
    setNote('');
    alert("紀錄已保存！");
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/80 flex items-end md:items-center justify-center p-0 md:p-4 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white w-full md:max-w-md rounded-t-3xl md:rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92dvh] md:max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 pt-3.5 pb-3 bg-slate-900 text-white flex justify-between items-center flex-none">
          <div>
            <h3 className="font-bold text-base md:text-lg">📁 文件交收打卡</h3>
            <p className="text-xs text-slate-400 font-mono">{vehicle.regMark}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 xl:w-9 xl:h-9 flex items-center justify-center bg-white/10 hover:bg-white/20 active:bg-white/30 rounded-xl xl:rounded-full touch-manipulation"
            aria-label="關閉"
          >
            <X size={20}/>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5 scrollbar-thin">
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
            <h4 className="text-xs font-bold text-slate-500 mb-2 uppercase">當前文件位置</h4>
            <div className="flex flex-wrap gap-2">
              {Object.entries(currentStatus).map(([name, status]: any) => (
                <div key={name} className={`px-2 py-1 rounded-lg text-xs border flex items-center gap-1 ${status.includes('在公司') ? 'bg-green-100 text-green-700 border-green-200' : 'bg-gray-100 text-gray-600'}`}>
                  <span className="font-bold">{name}:</span> {status}
                </div>
              ))}
              {Object.keys(currentStatus).length === 0 && <span className="text-xs text-gray-400">尚無紀錄</span>}
            </div>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => { setAction('CheckIn'); setTarget(vehicle.customerName || '客戶'); }}
                className={`min-h-[44px] xl:min-h-0 py-2 rounded-lg text-sm font-bold flex items-center justify-center transition-all touch-manipulation ${action === 'CheckIn' ? 'bg-white shadow-xs text-green-600' : 'text-gray-500'}`}
              >
                <ArrowRight size={16} className="mr-1 rotate-180"/> 收件 (Check In)
              </button>
              <button
                type="button"
                onClick={() => { setAction('CheckOut'); setTarget('客戶'); }}
                className={`min-h-[44px] xl:min-h-0 py-2 rounded-lg text-sm font-bold flex items-center justify-center transition-all touch-manipulation ${action === 'CheckOut' ? 'bg-white shadow-xs text-red-500' : 'text-gray-500'}`}
              >
                交出 (Check Out) <ArrowRight size={16} className="ml-1"/>
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-500 mb-1.5">文件項目</label>
              <div className="flex flex-wrap gap-2 mb-2">
                {commonDocs.map(d => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDocName(d)}
                    className={`min-h-[36px] xl:min-h-0 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors touch-manipulation ${docName === d ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-700 hover:bg-gray-50'}`}
                  >
                    {d}
                  </button>
                ))}
              </div>
              <input
                value={docName}
                onChange={e => setDocName(e.target.value)}
                className="w-full h-11 xl:h-9 border-b-2 border-slate-200 px-2 text-sm font-bold outline-none bg-transparent focus:border-blue-500"
                placeholder="輸入文件名稱..."
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-500 mb-1">{action === 'CheckIn' ? '來自' : '交給'}</label>
              <input
                value={target}
                onChange={e => setTarget(e.target.value)}
                className="w-full h-11 xl:h-auto bg-slate-50 border border-slate-200 p-3 rounded-xl text-sm outline-none font-bold focus:bg-white focus:border-blue-500"
              />
              <div className="flex flex-wrap gap-2 mt-2">
                {['客戶', '運輸署', '中檢', '快遞'].map(t => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTarget(t)}
                    className="min-h-[32px] xl:min-h-0 text-xs xl:text-[10px] bg-slate-100 hover:bg-slate-200 px-3 py-1 rounded-lg text-slate-700 font-bold touch-manipulation"
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <label className={`w-16 h-16 shrink-0 rounded-xl flex flex-col items-center justify-center text-gray-500 cursor-pointer border border-dashed transition-colors touch-manipulation ${isCompressing ? 'bg-gray-200 cursor-not-allowed' : 'bg-slate-50 hover:bg-slate-100 border-slate-300'}`}>
                {isCompressing ? <Loader2 size={20} className="animate-spin text-blue-600"/> : <ImageIcon size={20}/>}
                <span className="text-[10px] mt-0.5 font-bold">{isCompressing ? '壓縮中' : '拍照/圖片'}</span>
                <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} disabled={isCompressing}/>
              </label>
              {photo && (
                <div className="relative w-16 h-16 shrink-0 rounded-xl overflow-hidden border cursor-zoom-in" onClick={() => setPreviewZoom(photo)}>
                  <img src={photo} className="w-full h-full object-cover" alt="preview"/>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setPhoto(null); }}
                    className="absolute top-0 right-0 bg-red-600 text-white p-1"
                  >
                    <X size={12}/>
                  </button>
                </div>
              )}
              <input
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder="交收備註..."
                className="flex-1 text-sm xl:text-xs border border-slate-200 rounded-xl px-3 h-16 outline-none bg-slate-50 focus:bg-white focus:border-blue-500"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100">
            <h4 className="text-xs font-bold text-slate-500 mb-2">最近紀錄</h4>
            <div className="space-y-2 max-h-40 overflow-y-auto scrollbar-thin">
              {[...(vehicle.crossBorder?.documentLogs || [])].reverse().slice(0, 10).map((log: any, idx: number) => (
                <div key={idx} className="flex justify-between items-center text-xs p-2.5 bg-slate-50 rounded-xl border border-slate-200/80">
                  <div>
                    <div className="font-bold text-slate-800">
                      {log.docName}{' '}
                      <span className={log.action === 'CheckIn' ? 'text-green-600' : 'text-red-500'}>
                        {log.action === 'CheckIn' ? '收' : '交'}
                      </span>
                    </div>
                    <div className="text-[11px] text-gray-400">{(log.timestamp || '').split(' ')[0]} - {log.handler}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-gray-600 font-medium">{log.direction}</span>
                    {log.photoUrl && (
                      <button
                        type="button"
                        onClick={() => setPreviewZoom(log.photoUrl)}
                        className="min-h-[32px] text-blue-600 flex items-center bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200 font-bold touch-manipulation"
                      >
                        <ImageIcon size={12} className="mr-1"/> 查看
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:pb-4 border-t bg-slate-50 flex-none">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isCompressing}
            className={`w-full min-h-[48px] xl:min-h-0 py-3 rounded-xl text-white font-bold text-sm shadow-lg active:scale-[0.99] transition-transform flex items-center justify-center touch-manipulation ${action === 'CheckIn' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-500 hover:bg-red-600'} ${isCompressing ? 'opacity-50' : ''}`}
          >
            {isCompressing ? '處理中...' : (action === 'CheckIn' ? <><DownloadCloud size={18} className="mr-2"/> 確認收件紀錄</> : <><Upload size={18} className="mr-2"/> 確認交出紀錄</>)}
          </button>
        </div>
      </div>

      {previewZoom && (
        <div
          className="fixed inset-0 z-[110] bg-black/95 flex items-center justify-center p-4 animate-in fade-in"
          onClick={(e) => { e.stopPropagation(); setPreviewZoom(null); }}
        >
          <img src={previewZoom} className="max-w-full max-h-[85dvh] object-contain rounded-lg" alt="zoom" />
          <button
            type="button"
            onClick={() => setPreviewZoom(null)}
            className="absolute top-[max(1rem,env(safe-area-inset-top))] right-[max(1rem,env(safe-area-inset-right))] w-11 h-11 flex items-center justify-center bg-white/20 text-white rounded-full touch-manipulation"
          >
            <X size={24}/>
          </button>
        </div>
      )}
    </div>
  );
};

// --- 主組件：中港業務管家 ---
interface CrossBorderViewProps {
  inventory: Vehicle[];
  settings: SystemSettings;
  dbEntries: any[];
  activeCbVehicleId: string | null;
  setActiveCbVehicleId: (id: string | null) => void;
  setEditingVehicle: (v: Vehicle | null) => void;
  addCbTask: (vid: string, task: CrossBorderTask) => void;
  updateCbTask: (vid: string, task: CrossBorderTask) => void;
  deleteCbTask: (vid: string, tid: string) => void;
  addPayment: (vid: string, p: Payment) => void;
  deletePayment: (vid: string, pid: string) => void;
  updateVehicle: any;
  primaryImages: Record<string, string>;
  onJumpToDoc: (docData: any) => void;
  staffId?: string;
}

export default function CrossBorderView({ 
  inventory, settings, dbEntries, activeCbVehicleId, setActiveCbVehicleId, 
  setEditingVehicle, addCbTask, updateCbTask, deleteCbTask, addPayment, 
  deletePayment, updateVehicle, primaryImages, onJumpToDoc,
  staffId = 'Staff'
}: CrossBorderViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [showExpired, setShowExpired] = useState(false); 
  const [showSoon, setShowSoon] = useState(false);
  
  const [isRelatedDocsOpen, setIsRelatedDocsOpen] = useState(true);
  const [previewDoc, setPreviewDoc] = useState<any | null>(null);
  
  const [isMobileDetail, setIsMobileDetail] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [showDocModal, setShowDocModal] = useState(false); 
  const [newTaskDate, setNewTaskDate] = useState('');
  const [pendingTasks, setPendingTasks] = useState<{item: string, fee: number, note: string, days: string}[]>([]);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<CrossBorderTask>>({});
  const [expandedPaymentTaskId, setExpandedPaymentTaskId] = useState<string | null>(null);
  const [newPayAmount, setNewPayAmount] = useState('');
  const [newPayMethod, setNewPayMethod] = useState('Cash');
  const [reportModalData, setReportModalData] = useState<{ title: string, type: 'expired' | 'soon', items: any[] } | null>(null);

  const [reportSelectedIds, setReportSelectedIds] = useState<string[]>([]);
  const [reportNotes, setReportNotes] = useState<Record<string, string>>({});
  const [reportActionDates, setReportActionDates] = useState<Record<string, string>>({});

  const [isCombineModalOpen, setIsCombineModalOpen] = useState(false);
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  // ★ 觸控友善：取代原生 prompt() 的批量結清方式選擇狀態
  const [showBatchMethodPicker, setShowBatchMethodPicker] = useState(false);

  const [isCrossCombineModalOpen, setIsCrossCombineModalOpen] = useState(false);
  const [crossTargetName, setCrossTargetName] = useState('');
  const [crossAvailableTasks, setCrossAvailableTasks] = useState<any[]>([]);

  // 直立手機 (<768px) 點選車輛時進入全螢幕詳情；iPhone Duo 展開 (>=768px) 與桌面直接左右雙欄顯示
  useEffect(() => {
    if (activeCbVehicleId && typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsMobileDetail(true);
    }
  }, [activeCbVehicleId]);

  const handleBackToList = () => {
    setIsMobileDetail(false);
    setActiveCbVehicleId(null);
  };

  // 匯出為 Apple/Google 行事曆 (.ics)
  const exportToCalendar = (item: any, note: string, actionDateStr: string) => {
    const targetDate = actionDateStr || item.date;
    const dateStr = targetDate.replace(/-/g, '');
    const summary = `[${item.plate}] ${item.item}`;
    const description = note
      ? `${note}\\n\\n(原本到期日: ${item.date})\\n系統自動排程`
      : `車牌: ${item.plate}\\n項目: ${item.item}\\n原本到期: ${item.date}\\n\\n系統自動排程`;
    const icsData = `BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nDTSTART;VALUE=DATE:${dateStr}\nSUMMARY:${summary}\nDESCRIPTION:${description}\nEND:VEVENT\nEND:VCALENDAR`;
    const blob = new Blob([icsData], { type: 'text/calendar;charset=utf-8' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${item.plate}_${item.item}.ics`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  // 輸出列印行動清單 PDF (已修補 DOM XSS 漏洞)
  const printActionList = () => {
    if (!reportModalData) return;
    const selectedItems = reportModalData.items.filter(it => reportSelectedIds.includes(it.id));
    if (selectedItems.length === 0) return alert("請至少勾選一個項目列印");

    const printWin = window.open('', '_blank');
    if (!printWin) return alert("請允許彈出視窗以進行列印");

    const grouped: Record<string, typeof selectedItems> = {};
    selectedItems.forEach(it => {
      const date = reportActionDates[it.id];
      const groupKey = date ? date : '待定日期 (TBC)';
      if (!grouped[groupKey]) grouped[groupKey] = [];
      grouped[groupKey].push(it);
    });

    const sortedDates = Object.keys(grouped).sort((a, b) => {
      if (a === '待定日期 (TBC)') return 1;
      if (b === '待定日期 (TBC)') return -1;
      return a.localeCompare(b);
    });

    const getWeekday = (d: string) => ['日', '一', '二', '三', '四', '五', '六'][new Date(d).getDay()];

    let contentHtml = '';
    sortedDates.forEach(dateKey => {
      const isTBC = dateKey === '待定日期 (TBC)';
      const weekStr = isTBC ? '' : ` (星期${getWeekday(dateKey)})`;
      
      contentHtml += `
        <div class="date-section">
          <div class="date-header">
            📅 辦事日期：${escapeHtml(dateKey)}${escapeHtml(weekStr)} <span style="font-size:12px; margin-left:10px; font-weight:normal; opacity:0.8;">共 ${grouped[dateKey].length} 項</span>
          </div>
          <div class="task-list">
            ${grouped[dateKey].map(it => {
              const safeNote = reportNotes[it.id] ? escapeHtml(reportNotes[it.id]) : '';
              return `
                <div class="task-row">
                  <div class="checkbox-col"><div class="checkbox"></div></div>
                  <div class="content-col">
                    <div class="task-header">
                      <span class="plate-badge">${escapeHtml(it.plate)}</span>
                      <span class="task-title">${escapeHtml(it.item)}</span>
                      <span class="due-badge ${it.days < 0 ? 'overdue' : ''}">原本期限: ${escapeHtml(it.date)} (${it.days < 0 ? '已逾期' : '剩餘'} ${Math.abs(it.days)} 天)</span>
                    </div>
                    <div class="task-note">
                      <b>行動備註：</b>${safeNote || '<span style="color:#cbd5e1;">(手寫區) __________________________________________________________________</span>'}
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    });

    const html = `
      <html><head><title>行動清單 Action List</title>
      <style>
        @page { size: A4; margin: 15mm; }
        body { font-family: 'Helvetica Neue', Helvetica, 'PingFang SC', 'Microsoft YaHei', sans-serif; padding: 0; margin: 0; color: #1e293b; line-height: 1.5; }
        .header-area { text-align: center; border-bottom: 3px solid #1e293b; padding-bottom: 15px; margin-bottom: 20px; }
        h1 { margin: 0 0 5px 0; font-size: 26px; letter-spacing: 2px; }
        .meta-info { color: #64748b; font-size: 12px; }
        .date-section { margin-bottom: 25px; page-break-inside: avoid; }
        .date-header { background: #334155; color: #f8fafc; padding: 8px 15px; font-size: 16px; font-weight: bold; border-radius: 6px; display: flex; align-items: baseline; margin-bottom: 10px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .task-list { border: 2px solid #e2e8f0; border-radius: 6px; padding: 5px 15px; }
        .task-row { display: flex; align-items: stretch; border-bottom: 1px dashed #cbd5e1; padding: 15px 0; }
        .task-row:last-child { border-bottom: none; }
        .checkbox-col { width: 35px; display: flex; align-items: flex-start; padding-top: 2px; }
        .checkbox { width: 20px; height: 20px; border: 2px solid #64748b; border-radius: 4px; }
        .content-col { flex: 1; min-width: 0; }
        .task-header { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; flex-wrap: wrap; }
        .plate-badge { background: #FFD600; color: #000; padding: 2px 8px; border: 2px solid #000; border-radius: 4px; font-family: monospace; font-weight: 900; font-size: 14px; box-shadow: 2px 2px 0px rgba(0,0,0,0.15); -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .task-title { font-size: 16px; font-weight: bold; color: #0f172a; }
        .due-badge { font-size: 11px; padding: 2px 6px; border-radius: 4px; background: #fef3c7; color: #d97706; border: 1px solid #fde68a; font-weight: bold; margin-left: auto; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .due-badge.overdue { background: #fee2e2; color: #dc2626; border-color: #fca5a5; }
        .task-note { background: #f8fafc; padding: 8px 10px; border-left: 4px solid #3b82f6; font-size: 14px; color: #334155; min-height: 24px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .footer { text-align: center; font-size: 10px; color: #94a3b8; margin-top: 40px; border-top: 1px solid #e2e8f0; padding-top: 10px; }
      </style>
      </head><body>
        <div class="header-area">
          <h1>📋 業務行動排程清單 (Action List)</h1>
          <div class="meta-info">列印日期: ${escapeHtml(new Date().toLocaleDateString('zh-HK'))} | 負責人: ${escapeHtml(staffId || '業務部')} | 共 ${selectedItems.length} 項任務</div>
        </div>
        ${contentHtml}
        <div class="footer">-- GOLD LAND AUTO 金田汽車 內部行動文件 --</div>
      </body></html>
    `;
    printWin.document.write(html);
    printWin.document.close();
    setTimeout(() => { printWin.print(); printWin.close(); }, 350);
  };

  const settingsCbItems = (settings.cbItems || []).map((i: any) => (typeof i === 'string' ? i : i.name));
  const defaultServiceItems = ['代辦驗車', '代辦保險', '申請禁區紙', '批文延期', '更換司機', '代辦免檢', '海關年檢', '其他服務'];
  const serviceOptions = Array.from(new Set([...(settings.serviceItems || []), ...settingsCbItems, ...defaultServiceItems])).filter(Boolean);
  const dateFields = {
    dateHkInsurance: '香港保險', dateReservedPlate: '留牌紙', dateBr: '商業登記(BR)',
    dateLicenseFee: '香港牌費', dateMainlandJqx: '內地交強險', dateMainlandSyx: '內地商業險',
    dateClosedRoad: '禁區紙', dateApproval: '批文卡', dateMainlandLicense: '內地行駛證',
    dateHkInspection: '香港驗車'
  };

  const findItemDefaults = (itemName: string) => {
    const settingItem = (settings.cbItems || []).find((i: any) => (typeof i === 'string' ? i : i.name) === itemName);
    let fee = '0';
    let days = '7';
    if (settingItem && typeof settingItem !== 'string') {
      fee = settingItem.defaultFee?.toString() || '0';
      days = settingItem.defaultDays || '7';
    }
    return { fee, days };
  };

  const cbVehicles = inventory.filter((v: any) => {
    const cb = v.crossBorder;
    if (!cb) return false;
    return cb.isEnabled || !!cb.mainlandPlate || !!cb.quotaNumber || (cb.tasks && cb.tasks.length > 0);
  });
  
  const filteredVehicles = cbVehicles
    .filter((v: any) => (v.regMark || '').includes(searchTerm.toUpperCase()) || (v.crossBorder?.mainlandPlate || '').includes(searchTerm))
    .sort((a: any, b: any) => {
      const timeA = a.updatedAt?.seconds || (typeof a.updatedAt === 'string' ? new Date(a.updatedAt).getTime() / 1000 : 0) || a.createdAt?.seconds || 0;
      const timeB = b.updatedAt?.seconds || (typeof b.updatedAt === 'string' ? new Date(b.updatedAt).getTime() / 1000 : 0) || b.createdAt?.seconds || 0;
      return timeB - timeA;
    });

  const activeCar = inventory.find((v: any) => v.id === activeCbVehicleId) || filteredVehicles[0];

  const expiredMap = new Map();
  const soonMap = new Map();

  cbVehicles.forEach((v: any) => { 
    Object.entries(dateFields).forEach(([fieldKey, label]) => { 
      const dateStr = (v.crossBorder as any)?.[fieldKey]; 
      const reminderKey = fieldKey.replace('date', 'cb_remind_');
      const isRemind = (v.crossBorder as any)?.[reminderKey] !== false;
      
      if (dateStr && isRemind) { 
        const days = getDaysRemaining(dateStr); 
        if (days !== null) { 
          const itemData = { id: `${v.id}-${label}`, vid: v.id!, plate: v.regMark || '未出牌', item: label, date: dateStr, days: days };
          if (days < 0) expiredMap.set(`${v.id}-${label}`, itemData); 
          else if (days <= 30) soonMap.set(`${v.id}-${label}`, itemData); 
        } 
      } 
    }); 

    const isYueGang = (v.crossBorder?.ports || []).some((p: string) => ['皇崗', '深圳灣', '蓮塘', '沙頭角', '文錦渡', '港珠澳大橋(港)'].includes(p)) || (v.crossBorder?.mainlandPlate || '').includes('港');
    
    if (isYueGang) {
      const anyCar = v as any;
      const lastOutDate = anyCar.lastOutboundDate || anyCar.crossBorder?.lastOutboundDate;
      if (lastOutDate) {
        const deadline = new Date(new Date(lastOutDate).getTime() + 90 * 24 * 60 * 60 * 1000);
        const days = Math.ceil((deadline.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
        const itemData = { id: `${v.id}-loop`, vid: v.id!, plate: v.regMark || '未出牌', item: '⚠️ 3個月兜圈', date: lastOutDate, days: days }; 
        if (days < 0) expiredMap.set(`${v.id}-loop`, itemData); 
        else if (days <= 30) soonMap.set(`${v.id}-loop`, itemData); 
      }
    }
  });
  
  const expiredItems = Array.from(expiredMap.values()).sort((a, b) => a.days - b.days); 
  const soonItems = Array.from(soonMap.values()).sort((a, b) => a.days - b.days);

  const openAddModal = () => {
    if (!activeCar) { alert("請先選擇車輛"); return; }
    setNewTaskDate(new Date().toISOString().split('T')[0]);
    setPendingTasks([]);
    setIsAddModalOpen(true);
  };

  const toggleServiceItem = (item: string) => {
    const exists = pendingTasks.find(t => t.item === item);
    if (exists) {
      setPendingTasks(prev => prev.filter(t => t.item !== item));
    } else {
      const defaults = findItemDefaults(item);
      setPendingTasks(prev => [...prev, { item: item, fee: roundMoney(Number(defaults.fee) || 0), note: '', days: defaults.days }]);
    }
  };

  const updatePendingTask = (item: string, field: 'fee' | 'note', value: any) => {
    setPendingTasks(prev => prev.map(t => t.item === item ? { ...t, [field]: field === 'fee' ? roundMoney(Number(value)) : value } : t));
  };

  const duplicateTasks = (tasksToCopy: any[]) => {
    if (!activeCar) return;
    if (!confirm(`確定要複製這 ${tasksToCopy.length} 個項目為「全新未繳費」的待辦事項嗎？\n(系統將自動把新項目的日期設為今日)`)) return;
    
    const newItems = tasksToCopy.map((t, i) => ({
      ...t,
      id: Date.now().toString() + '_' + i,
      date: new Date().toISOString().split('T')[0],
      fee: roundMoney(Number(t.fee) || 0),
      isPaid: false,
      isBilled: false
    }));
    
    const existingTasks = activeCar.crossBorder?.tasks || [];
    updateVehicle(activeCar.id!, { crossBorder: { ...activeCar.crossBorder, tasks: [...existingTasks, ...newItems] } });
  };

  const handleAddBatchTasks = () => {
    if (!activeCar) return;
    if (pendingTasks.length === 0) { alert("請至少選擇一個項目"); return; }
    
    const newTasks = pendingTasks.map((t, idx) => ({
      id: Date.now().toString() + idx + Math.random().toString(36).slice(2, 7), 
      date: newTaskDate, 
      item: t.item, 
      fee: roundMoney(t.fee), 
      days: t.days || '7', 
      institution: '公司', 
      handler: staffId || '', 
      currency: 'HKD', 
      note: t.note || '', 
      isPaid: false 
    }));
    
    const existingTasks = activeCar.crossBorder?.tasks || [];
    updateVehicle(activeCar.id!, { 
      crossBorder: { ...activeCar.crossBorder, tasks: [...existingTasks, ...newTasks] } 
    });
    
    setIsAddModalOpen(false);
  };

  const startEditing = (task: CrossBorderTask) => {
    setEditingTaskId(task.id);
    setEditForm({ ...task });
  };

  const saveEdit = () => {
    if (!activeCar || !editingTaskId || !editForm.item) return;
    const updatedTask = { ...editForm, fee: roundMoney(Number(editForm.fee) || 0), id: editingTaskId } as CrossBorderTask;
    updateCbTask(activeCar.id!, updatedTask);
    setEditingTaskId(null);
  };

  const handleAddPartPayment = (task: CrossBorderTask) => { 
    const amount = roundMoney(Number(newPayAmount));
    if (!activeCar || amount <= 0) return; 
    addPayment(activeCar.id!, {
      id: Date.now().toString(),
      date: new Date().toISOString().split('T')[0],
      amount: amount,
      type: 'Service Fee',
      method: newPayMethod as any,
      relatedTaskId: task.id,
      note: `Payment for: ${task.item}`
    }); 
    setNewPayAmount(''); 
  };

  const convertDateToTask = (dateKey: string, dateLabel: string, dateVal: string) => {
    if (!activeCar) return;
    const defaults = findItemDefaults(dateLabel) || { fee: '0', days: '7' };
    if (confirm(`確定轉收費？\n項目: 代辦${dateLabel}\n預設費用: $${defaults.fee}`)) {
      addCbTask(activeCar.id!, {
        id: Date.now().toString(),
        date: new Date().toISOString().split('T')[0],
        item: `代辦${dateLabel}`,
        fee: roundMoney(Number(defaults.fee) || 0),
        days: defaults.days,
        institution: '公司',
        handler: staffId || '',
        currency: 'HKD',
        note: `來自日期提醒 (${dateVal})`,
        isPaid: false
      });
    }
  };

  const handleSaveDocLog = (logData: any) => {
    if (!activeCar || !updateVehicle) return;
    const newLog = { id: Date.now().toString(), timestamp: new Date().toLocaleString(), ...logData };
    const newLogs = [...(activeCar.crossBorder?.documentLogs || []), newLog];
    updateVehicle(activeCar.id, { crossBorder: { ...activeCar.crossBorder, documentLogs: newLogs } });
  };

  // ★ 雙欄位同步更新兜圈出境日期，確保與 DashboardModule 預警 100% 同步
  const handleUpdateOutboundDate = (newDate: string) => {
    if (!activeCar) return;
    updateVehicle(activeCar.id!, {
      lastOutboundDate: newDate,
      crossBorder: {
        ...activeCar.crossBorder,
        lastOutboundDate: newDate
      }
    } as any);
  };

  // ★ 執行批量結清（僅結清剩餘未付差額，並寫入標準化 method 代碼）
  const executeBatchSettle = (methodCode: string) => {
    if (!activeCar || selectedTaskIds.length === 0) return;
    const today = new Date().toISOString().split('T')[0];
    let count = 0;
    const newPayments = [...(activeCar.payments || [])];

    selectedTaskIds.forEach(tid => {
      const t = activeCar.crossBorder?.tasks?.find((x: any) => x.id === tid);
      if (t) {
        const alreadyPaid = roundMoney(
          newPayments
            .filter((p: any) => p.relatedTaskId === t.id)
            .reduce((sum: number, p: any) => sum + (Number(p.amount) || 0), 0)
        );
        const remain = roundMoney((Number(t.fee) || 0) - alreadyPaid);
        if (remain > 0) {
          newPayments.push({
            id: `batch_${Date.now()}_${count++}_${Math.random().toString(36).slice(2, 7)}`,
            date: today,
            type: 'Service Fee',
            amount: remain,
            method: methodCode as any,
            relatedTaskId: t.id,
            note: `批量結清 (${t.item})`
          });
        }
      }
    });

    if (count === 0) {
      setShowBatchMethodPicker(false);
      return alert("所選項目皆已結清，無須重複入帳！");
    }

    updateVehicle(activeCar.id!, { payments: newPayments });
    setShowBatchMethodPicker(false);
    setIsCombineModalOpen(false);
    alert(`✅ 成功批量結清 ${count} 個項目！`);
  };

  const ScrollableList = ({ items, type }: { items: typeof expiredItems, type: 'expired' | 'soon' }) => (
    <div className="bg-black/20 mt-3 rounded-lg overflow-hidden text-xs border-t border-white/10 flex-1 min-h-0">
      <div className="overflow-y-auto h-28 md:h-32 scrollbar-thin scrollbar-thumb-white/20 p-1 space-y-1">
        {items.length === 0 ? (
          <div className="p-4 text-white/50 text-center flex flex-col items-center justify-center h-full"><span>無項目</span></div>
        ) : (
          items.map((it, idx) => (
            <div
              key={`${it.vid}-${idx}`}
              onClick={() => setActiveCbVehicleId(it.vid)}
              className="flex justify-between items-center p-2.5 xl:p-2 hover:bg-white/10 active:bg-white/20 cursor-pointer rounded-lg xl:rounded border-b border-white/5 last:border-0 transition-colors touch-manipulation"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold font-mono bg-black/30 px-1.5 py-0.5 rounded text-white shadow-sm whitespace-nowrap">{it.plate}</span>
                <span className="text-white/90 truncate">{it.item}</span>
              </div>
              <div className={`text-right font-mono font-bold whitespace-nowrap ml-2 ${type === 'expired' ? 'text-red-300' : 'text-amber-300'}`}>
                {type === 'expired' ? `${Math.abs(it.days)}天前` : `剩${it.days}天`}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );

  return (
    <div className="flex flex-col h-full gap-3 xl:gap-4 relative">
      {/* ★★★ 業務行動排程中心 (Action List Center) ★★★ */}
      {reportModalData && (
        <div
          className="fixed inset-0 z-[120] flex items-end md:items-center justify-center bg-black/75 backdrop-blur-sm p-0 md:p-4 animate-in fade-in duration-200"
          onClick={() => setReportModalData(null)}
        >
          <div
            className="bg-white w-full md:max-w-2xl rounded-t-3xl md:rounded-2xl shadow-2xl flex flex-col max-h-[92dvh] md:max-h-[90vh] overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className={`px-4 pt-3.5 pb-3 text-white flex justify-between items-center shrink-0 ${reportModalData.type === 'expired' ? 'bg-gradient-to-r from-red-800 to-red-600' : 'bg-gradient-to-r from-amber-600 to-orange-500'}`}>
              <div>
                <h3 className="font-bold text-base md:text-lg flex items-center gap-2">
                  <Check size={20}/> 業務行動排程中心
                </h3>
                <p className="text-xs opacity-85 mt-0.5">{reportModalData.title} · 共 {reportModalData.items.length} 項</p>
              </div>
              <button
                type="button"
                onClick={() => setReportModalData(null)}
                className="w-11 h-11 xl:w-9 xl:h-9 flex items-center justify-center bg-white/15 hover:bg-white/25 rounded-xl xl:rounded-full transition-colors touch-manipulation"
              >
                <X size={20}/>
              </button>
            </div>

            <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex justify-between items-center shrink-0">
              <label className="flex items-center gap-2.5 min-h-[40px] text-sm font-bold text-slate-700 cursor-pointer select-none touch-manipulation">
                <input 
                  type="checkbox" 
                  className="w-5 h-5 xl:w-4 xl:h-4 accent-blue-600"
                  checked={reportSelectedIds.length === reportModalData.items.length && reportModalData.items.length > 0}
                  onChange={(e) => {
                    if (e.target.checked) setReportSelectedIds(reportModalData.items.map(it => it.id));
                    else setReportSelectedIds([]);
                  }}
                />
                全選 ({reportSelectedIds.length})
              </label>
              <button 
                type="button"
                onClick={printActionList}
                className="min-h-[40px] xl:min-h-0 bg-slate-800 hover:bg-slate-900 text-white px-4 py-2 rounded-xl xl:rounded-lg text-xs font-bold shadow-md flex items-center gap-1.5 transition-transform active:scale-95 touch-manipulation"
              >
                <Printer size={14}/> 輸出列印 PDF
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-3 bg-slate-100/60 scrollbar-thin">
              {reportModalData.items.map(it => {
                const isChecked = reportSelectedIds.includes(it.id);
                return (
                  <div key={it.id} className={`p-3.5 md:p-4 rounded-2xl xl:rounded-xl border transition-all ${isChecked ? 'bg-white border-blue-400 shadow-md ring-1 ring-blue-100' : 'bg-white border-slate-200 shadow-xs opacity-85 hover:opacity-100'}`}>
                    <div className="flex gap-3">
                      <input 
                        type="checkbox" 
                        checked={isChecked}
                        onChange={(e) => {
                          if (e.target.checked) setReportSelectedIds([...reportSelectedIds, it.id]);
                          else setReportSelectedIds(reportSelectedIds.filter(id => id !== it.id));
                        }}
                        className="w-5 h-5 mt-1 accent-blue-600 cursor-pointer shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-1.5">
                          <span className="bg-[#FFD600] text-black border border-black font-black font-mono text-[10px] px-1.5 py-0.5 rounded shadow-xs">
                            {it.plate}
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${it.days < 0 ? 'bg-red-50 text-red-600 border-red-200 animate-pulse' : 'bg-amber-50 text-amber-600 border-amber-200'}`}>
                            {it.days < 0 ? `已逾期 ${Math.abs(it.days)} 天` : `剩餘 ${it.days} 天`}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono ml-auto">
                            到期: {it.date}
                          </span>
                        </div>
                        
                        {/* ★ 已移除原本重複渲染兩次的 it.item */}
                        <div className="font-bold text-slate-800 text-sm mb-2">{it.item}</div>
                        
                        <div className={`mt-2 flex flex-col sm:flex-row gap-2 transition-opacity duration-200 ${isChecked ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
                          <div className="flex-none w-full sm:w-44 relative">
                            <input 
                              type="date"
                              title="選擇辦事日期"
                              value={reportActionDates[it.id] || ''}
                              onChange={e => setReportActionDates({...reportActionDates, [it.id]: e.target.value})}
                              className="w-full h-11 xl:h-auto text-xs p-2 rounded-xl xl:rounded-lg border outline-none bg-blue-50/50 border-blue-200 focus:border-blue-400 focus:bg-white text-blue-700 font-bold"
                            />
                            {reportActionDates[it.id] && (
                              <span className="absolute right-8 top-1/2 -translate-y-1/2 text-[10px] font-bold text-blue-500 pointer-events-none bg-blue-50 px-1">
                                週{['日', '一', '二', '三', '四', '五', '六'][new Date(reportActionDates[it.id]).getDay()]}
                              </span>
                            )}
                          </div>
                          <input 
                            type="text"
                            placeholder="輸入行動備註 (例如：皇崗裝牌、聯絡車主)..."
                            value={reportNotes[it.id] || ''}
                            onChange={e => setReportNotes({...reportNotes, [it.id]: e.target.value})}
                            className="flex-1 h-11 xl:h-auto text-xs p-2 rounded-xl xl:rounded-lg border outline-none bg-blue-50/50 border-blue-200 focus:border-blue-400 focus:bg-white text-slate-700"
                          />
                        </div>

                        <div className="flex justify-end mt-3">
                          <button 
                            type="button"
                            onClick={() => exportToCalendar(it, reportNotes[it.id] || '', reportActionDates[it.id] || '')}
                            disabled={!isChecked}
                            className="min-h-[38px] xl:min-h-0 text-xs xl:text-[10px] bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 px-3 py-1.5 rounded-xl xl:rounded-lg font-bold flex items-center shadow-xs transition-colors disabled:opacity-50 touch-manipulation"
                          >
                            <CalendarDays size={14} className="mr-1.5 text-blue-600"/> 加入 iPhone/系統行事曆
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ★ 修復：傳入真實登入員工 staffId，不再寫死 "Staff" */}
      {showDocModal && activeCar && (
        <DocumentCustodyModal
          vehicle={activeCar}
          staffId={staffId}
          onClose={() => setShowDocModal(false)}
          onSaveLog={handleSaveDocLog}
        />
      )}

      {/* ★ 新增代辦項目彈窗：手機 Bottom Sheet 適配，桌面 xl 維持置中 500px */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-end md:items-center justify-center bg-black/65 backdrop-blur-sm p-0 md:p-4 animate-in fade-in duration-150"
          onClick={() => setIsAddModalOpen(false)}
        >
          <div
            className="bg-white w-full md:w-[520px] p-4 md:p-5 rounded-t-3xl md:rounded-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[90dvh]"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-3 flex-none">
              <h3 className="font-bold text-base md:text-lg flex items-center">
                <FileText size={20} className="mr-2 text-blue-600"/> 新增代辦項目
              </h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="w-10 h-10 xl:w-8 xl:h-8 flex items-center justify-center rounded-xl bg-slate-100 text-slate-500 hover:bg-slate-200 touch-manipulation"
              >
                <X size={18}/>
              </button>
            </div>

            <div className="space-y-4 flex-1 overflow-y-auto pr-1 scrollbar-thin">
              <div>
                <label className="text-xs font-bold text-gray-500 mb-1 block">日期</label>
                <input
                  type="date"
                  value={newTaskDate}
                  onChange={e => setNewTaskDate(e.target.value)}
                  className="w-full h-11 xl:h-auto border border-slate-200 p-2.5 xl:p-2 rounded-xl xl:rounded text-sm font-mono bg-slate-50 focus:bg-white outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-500 mb-2 block">1. 點選代辦項目 (可多選)</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {serviceOptions.map((opt, idx) => {
                    const isSelected = pendingTasks.some(t => t.item === opt);
                    return (
                      <button
                        type="button"
                        key={idx}
                        onClick={() => toggleServiceItem(opt)}
                        className={`min-h-[42px] xl:min-h-0 p-2.5 xl:p-2 rounded-xl xl:rounded border text-left text-xs xl:text-[11px] flex items-center transition-all touch-manipulation ${
                          isSelected ? 'bg-blue-50 border-blue-500 text-blue-700 font-bold shadow-xs' : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        <div className={`w-4 h-4 xl:w-3.5 xl:h-3.5 rounded border mr-2 flex items-center justify-center shrink-0 ${isSelected ? 'bg-blue-600 border-blue-600' : 'bg-white border-slate-300'}`}>
                          {isSelected && <Check size={10} className="text-white"/>}
                        </div>
                        <span className="truncate">{opt}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {pendingTasks.length > 0 && (
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <label className="text-xs font-bold text-gray-500 mb-2 block">2. 確認費用與備註</label>
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1 scrollbar-thin">
                    {pendingTasks.map((task, idx) => (
                      <div key={idx} className="flex flex-col sm:flex-row sm:items-center gap-2 bg-white p-2.5 rounded-xl border border-slate-200 shadow-xs">
                        <span className="text-xs font-bold sm:w-1/3 truncate text-slate-800" title={task.item}>{task.item}</span>
                        <div className="flex-1 flex gap-2">
                          <div className="relative w-28 shrink-0">
                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-bold">$</span>
                            <input
                              type="number"
                              inputMode="decimal"
                              value={task.fee}
                              onChange={(e) => updatePendingTask(task.item, 'fee', Number(e.target.value))}
                              className="w-full h-10 xl:h-8 border border-slate-200 rounded-lg p-1 pl-6 pr-2 text-xs font-mono font-bold text-right outline-none focus:border-blue-500"
                            />
                          </div>
                          <input
                            type="text"
                            value={task.note}
                            onChange={(e) => updatePendingTask(task.item, 'note', e.target.value)}
                            className="flex-1 h-10 xl:h-8 border border-slate-200 rounded-lg px-2.5 text-xs outline-none focus:border-blue-500"
                            placeholder="備註..."
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 mt-4 border-t pt-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:pb-0 flex-none">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="min-h-[44px] xl:min-h-0 px-5 py-2 text-xs font-bold bg-slate-100 text-slate-700 rounded-xl xl:rounded hover:bg-slate-200 touch-manipulation"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleAddBatchTasks}
                className="flex-1 sm:flex-none min-h-[44px] xl:min-h-0 px-6 py-2 text-xs bg-blue-600 text-white rounded-xl xl:rounded font-bold hover:bg-blue-700 shadow-md active:scale-95 transition-transform touch-manipulation"
              >
                確認建立 ({pendingTasks.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 頂部「已過期 / 即將到期」雙卡看板 */}
      <div className={`grid grid-cols-2 gap-2.5 flex-none ${isMobileDetail ? 'hidden md:grid' : ''}`}> 
        <div className="bg-gradient-to-br from-red-900 to-slate-900 rounded-2xl xl:rounded-xl p-3 text-white shadow-md border border-red-800/30 relative overflow-hidden flex flex-col">
          <div className="flex justify-between items-start z-10">
            <div>
              <div className="flex items-center gap-1 mb-1">
                <AlertTriangle size={14} className="text-red-400"/>
                <span className="text-xs font-bold text-red-100 opacity-85">已過期</span>
              </div>
              <div className="text-xl font-black font-mono leading-none">{expiredItems.length}</div>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setReportSelectedIds(expiredItems.map(i => i.id)); setReportModalData({ title: '已過期項目', type: 'expired', items: expiredItems }); }}
                className="w-9 h-9 xl:w-auto xl:h-auto xl:p-1.5 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded-lg touch-manipulation"
                title="開啟行動排程清單"
              >
                <FileText size={16}/>
              </button>
              <button
                type="button"
                onClick={() => setShowExpired(!showExpired)}
                className="w-9 h-9 xl:w-auto xl:h-auto xl:p-1.5 flex items-center justify-center bg-white/5 hover:bg-white/15 rounded-lg touch-manipulation"
              >
                {showExpired ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}
              </button>
            </div>
          </div>
          {expiredItems.length > 0 && showExpired && <ScrollableList items={expiredItems} type="expired" />}
        </div>

        <div className="bg-gradient-to-br from-amber-800 to-slate-900 rounded-2xl xl:rounded-xl p-3 text-white shadow-md border border-amber-800/30 relative overflow-hidden flex flex-col">
          <div className="flex justify-between items-start z-10">
            <div>
              <div className="flex items-center gap-1 mb-1">
                <Clock size={14} className="text-amber-400"/>
                <span className="text-xs font-bold text-amber-100 opacity-85">即將到期</span>
              </div>
              <div className="text-xl font-black font-mono leading-none">{soonItems.length}</div>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setReportSelectedIds(soonItems.map(i => i.id)); setReportModalData({ title: '即將到期', type: 'soon', items: soonItems }); }}
                className="w-9 h-9 xl:w-auto xl:h-auto xl:p-1.5 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded-lg touch-manipulation"
                title="開啟行動排程清單"
              >
                <FileText size={16}/>
              </button>
              <button
                type="button"
                onClick={() => setShowSoon(!showSoon)}
                className="w-9 h-9 xl:w-auto xl:h-auto xl:p-1.5 flex items-center justify-center bg-white/5 hover:bg-white/15 rounded-lg touch-manipulation"
              >
                {showSoon ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}
              </button>
            </div>
          </div>
          {soonItems.length > 0 && showSoon && <ScrollableList items={soonItems} type="soon" />}
        </div>
      </div>

      {/* 主工作台：iPhone Duo (>=768px) 與桌面左右雙欄並排；直立窄屏點選進入全屏詳情 */}
      <div className="flex flex-1 gap-3 xl:gap-4 overflow-hidden min-h-0 relative">
        
        {/* 左欄：中港車輛清單 */}
        <div className={`w-full md:w-[30%] xl:w-1/4 bg-white rounded-2xl xl:rounded-xl shadow-xs border border-slate-200/90 flex flex-col overflow-hidden ${isMobileDetail ? 'hidden md:flex' : 'flex'}`}>
          <div className="p-2.5 xl:p-3 border-b bg-slate-50/80">
            <input
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="搜尋香港或內地車牌..."
              className="w-full h-10 xl:h-auto px-3 xl:px-2.5 py-1.5 text-sm xl:text-xs bg-white border border-slate-200 rounded-xl xl:rounded-lg outline-none focus:border-blue-500"
            />
          </div>
          <div className="flex-1 overflow-y-auto p-2 pb-24 md:pb-16 space-y-2 scrollbar-thin">
            {filteredVehicles.map((car: any) => {
              let expiredCount = 0;
              Object.keys(dateFields).forEach(k => { 
                const d = (car.crossBorder as any)?.[k]; 
                const reminderKey = k.replace('date', 'cb_remind_');
                const isRemind = (car.crossBorder as any)?.[reminderKey] !== false;
                if (d && isRemind && getDaysRemaining(d)! < 0) expiredCount++; 
              });
              
              const isYueGang = (car.crossBorder?.ports || []).some((p: string) => ['皇崗', '深圳灣', '蓮塘', '沙頭角', '文錦渡', '港珠澳大橋(港)'].includes(p)) || (car.crossBorder?.mainlandPlate || '').includes('港');
              if (isYueGang) {
                const anyCar = car as any;
                const lastOut = anyCar.lastOutboundDate || anyCar.crossBorder?.lastOutboundDate;
                if (lastOut) {
                  const deadline = new Date(new Date(lastOut).getTime() + 90 * 24 * 60 * 60 * 1000);
                  if (deadline.getTime() < new Date().getTime()) expiredCount++;
                }
              }
              
              const ports = car.crossBorder?.ports || [];
              const cbTags = [];
              const isHk = ports.some((p: string) => ['皇崗', '深圳灣', '蓮塘', '沙頭角', '文錦渡', '港珠澳大橋(港)'].includes(p));
              const isMo = ports.some((p: string) => ['港珠澳大橋(澳)', '關閘(拱北)', '橫琴', '青茂'].includes(p));
              if (isHk) cbTags.push({ label: '粵港', color: 'bg-indigo-600 border-indigo-800 text-white' });
              if (isMo) cbTags.push({ label: '粵澳', color: 'bg-emerald-600 border-emerald-800 text-white' });
              if (!isHk && !isMo) cbTags.push({ label: '中港', color: 'bg-slate-600 border-slate-800 text-white' });

              return (
                <div
                  key={car.id}
                  onClick={() => setActiveCbVehicleId(car.id)}
                  onDoubleClick={() => setEditingVehicle(car)}
                  className={`p-2.5 rounded-xl xl:rounded-lg cursor-pointer border transition-all flex gap-3 items-center touch-manipulation active:scale-[0.99] ${
                    activeCar?.id === car.id ? 'bg-blue-50/90 border-blue-400 shadow-xs ring-1 ring-blue-100' : 'bg-white border-slate-200/80 hover:border-blue-200'
                  }`}
                  title="單擊切換右側中港資訊，雙擊開啟車輛詳細資料"
                >
                  <div className="w-24 h-16 rounded-lg xl:rounded-md overflow-visible relative flex-shrink-0 bg-slate-100 border border-slate-200 shadow-xs flex items-center justify-center">
                    {(() => {
                      const thumbUrl = primaryImages[car.id] || (car.photos && car.photos.length > 0 ? (typeof car.photos[0] === 'string' ? car.photos[0] : (car.photos[0] as any).url) : null);
                      if (thumbUrl) return <img src={thumbUrl} className="w-full h-full object-cover rounded-lg xl:rounded-md" alt="thumbnail" loading="lazy" />;
                      return <Car size={24} className="text-slate-300"/>;
                    })()}
                    {expiredCount > 0 ? (
                      <div className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-red-500 border border-white rounded-full flex items-center justify-center animate-pulse shadow-sm z-10">
                        <span className="text-[9px] text-white font-bold leading-none">{expiredCount}</span>
                      </div>
                    ) : (
                      <div className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-green-500 border border-white rounded-full shadow-sm z-10"></div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col justify-center py-0.5">
                    <div className="flex justify-between items-start mb-1.5">
                      <div className="flex flex-col gap-1 items-start">
                        <span className="bg-[#FFD600] text-black border border-black font-black font-mono text-xs px-1.5 rounded-[2px] leading-tight shadow-xs">
                          {car.regMark || '未出牌'}
                        </span>
                        {car.crossBorder?.mainlandPlate && (
                          <span className={`${car.crossBorder.mainlandPlate.startsWith('粵Z') ? 'bg-black text-white border-white' : 'bg-[#003399] text-white border-white'} border font-bold font-mono text-[10px] px-1.5 rounded-[2px] leading-tight shadow-xs`}>
                            {car.crossBorder.mainlandPlate}
                          </span>
                        )}
                      </div>
                      <ChevronRight size={16} className={`ml-auto mt-0.5 ${activeCar?.id === car.id ? 'text-blue-600' : 'text-gray-300'}`}/>
                    </div>
                    <div className="flex flex-wrap gap-1 items-center justify-between mt-1">
                      <div className="flex gap-1">
                        {cbTags.map((tag: any, i: number) => (
                          <span key={i} className={`text-[9px] px-1 py-0.5 rounded font-bold ${tag.color}`}>{tag.label}</span>
                        ))}
                      </div>
                      {car.crossBorder?.quotaNumber && (
                        <span className="text-[9px] font-mono text-gray-400 truncate max-w-[68px]">#{car.crossBorder.quotaNumber}</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 右欄：車輛中港詳情面板（★ 直立全屏 z-[55] 蓋過底部導航並避開頂部右上角系統電量膠囊） */}
        <div className={`flex-1 bg-white rounded-2xl xl:rounded-xl shadow-xs border border-slate-200/90 overflow-hidden flex flex-col ${isMobileDetail ? 'fixed inset-0 z-[55] m-0 rounded-none' : 'hidden md:flex'}`}>
          {activeCar ? (
            <>
              {/* ★ 頂部 Header：自動套用 safe-area-inset 避開右上角時間/電量圓環，返回鍵擴大為 44x44px */}
              <div
                className={`border-b bg-white/95 xl:bg-slate-50 backdrop-blur-md flex flex-wrap justify-between items-center gap-2 flex-none ${
                  isMobileDetail
                    ? 'pt-[max(0.75rem,env(safe-area-inset-top))] pb-2.5 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]'
                    : 'p-3.5 xl:p-4'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={handleBackToList}
                    className="md:hidden w-11 h-11 flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-slate-700 shrink-0 touch-manipulation"
                    aria-label="返回列表"
                  >
                    <ChevronLeft size={24}/>
                  </button>
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
                    <span className="bg-[#FFD600] text-black border-2 border-black font-black font-mono text-base xl:text-lg px-2 py-0.5 rounded shadow-xs leading-none">
                      {activeCar.regMark || '未出牌'}
                    </span>
                    {activeCar.crossBorder?.mainlandPlate && (
                      <span className={`${activeCar.crossBorder.mainlandPlate.startsWith('粵Z') || activeCar.crossBorder.mainlandPlate.startsWith('粤Z') ? 'bg-black text-white border-white' : 'bg-[#003399] text-white border-white'} border-2 font-bold font-mono text-base xl:text-lg px-2 py-0.5 rounded shadow-xs leading-none`}>
                        {activeCar.crossBorder.mainlandPlate}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setShowDocModal(true)}
                    className="min-h-[40px] xl:min-h-0 px-3 py-2 bg-slate-800 text-white rounded-xl xl:rounded text-xs font-bold hover:bg-slate-700 active:scale-95 flex items-center shadow-sm touch-manipulation"
                  >
                    <FileText size={14} className="mr-1"/> 文件交收
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingVehicle(activeCar)}
                    className="min-h-[40px] xl:min-h-0 px-3.5 xl:px-4 py-2 bg-white border border-slate-300 rounded-xl xl:rounded text-xs font-bold text-slate-700 hover:bg-slate-50 active:scale-95 flex items-center touch-manipulation"
                  >
                    <Edit size={13} className="mr-1"/> 編輯<span className="hidden sm:inline">資料</span>
                  </button>
                </div>
              </div>

              {/* 滾動內容區：直立全屏模式包辦下方全部區塊，滑動更順暢 */}
              <div className="flex-1 overflow-y-auto flex flex-col min-h-0 pb-[max(2rem,env(safe-area-inset-bottom))] md:pb-0 scrollbar-thin">

                {/* ★ 粵港車強制 3 個月兜圈管理看板（已修復深色框內日期黑底隱形問題） */}
                {(() => {
                  const isYueGang = (activeCar.crossBorder?.ports || []).some((p: string) => ['皇崗', '深圳灣', '蓮塘', '沙頭角', '文錦渡', '港珠澳大橋(港)'].includes(p)) || (activeCar.crossBorder?.mainlandPlate || '').includes('港');
                  if (!isYueGang) return null;

                  const anyCar = activeCar as any;
                  const lastOutDate = anyCar.lastOutboundDate || anyCar.crossBorder?.lastOutboundDate;
                  
                  let loopDiff: number | null = null;
                  let deadlineStr = '無';
                  if (lastOutDate) {
                    const deadline = new Date(new Date(lastOutDate).getTime() + 90 * 24 * 60 * 60 * 1000);
                    loopDiff = Math.ceil((deadline.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
                    deadlineStr = deadline.toISOString().split('T')[0];
                  }
                  
                  return (
                    <div className="bg-slate-900 text-white flex flex-col lg:flex-row justify-between items-stretch lg:items-center p-3.5 md:px-4 border-b border-slate-800 shadow-inner flex-none gap-3">
                      <div className="flex items-center gap-3">
                        <div className="bg-white/10 p-2.5 rounded-xl shrink-0">
                          {lastOutDate 
                            ? <RefreshCw size={20} className={loopDiff !== null && loopDiff <= 14 ? 'text-red-400 animate-spin-slow' : 'text-amber-400'}/> 
                            : <Building2 size={20} className="text-emerald-400" />
                          }
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-bold text-sm flex flex-wrap items-center gap-2 tracking-wide">
                            <span>強制 3 個月兜圈管理</span>
                            {lastOutDate ? (
                              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold font-mono border ${loopDiff !== null && loopDiff < 0 ? 'bg-red-500/20 text-red-300 border-red-500/50' : loopDiff !== null && loopDiff <= 30 ? 'bg-amber-500/20 text-amber-300 border-amber-500/50' : 'bg-green-500/20 text-green-300 border-green-500/50'}`}>
                                {loopDiff !== null && loopDiff < 0 ? `已逾期 ${Math.abs(loopDiff)} 天` : `剩餘 ${loopDiff} 天`}
                              </span>
                            ) : (
                              <span className="text-[10px] px-2 py-0.5 rounded-full font-bold border bg-slate-800 text-emerald-400 border-emerald-500/30">
                                📍 在港停留 (無須計時)
                              </span>
                            )}
                          </h4>
                          <div className="text-[11px] xl:text-[10px] text-slate-300 mt-1 font-mono flex flex-wrap gap-x-3 gap-y-0.5">
                            <span>出境狀態：<b className={lastOutDate ? 'text-amber-300' : 'text-emerald-300'}>{lastOutDate ? `已出境 (${lastOutDate})` : '目前在香港'}</b></span>
                            {lastOutDate && <span>強制死線：<b className={loopDiff !== null && loopDiff < 0 ? 'text-red-400' : 'text-white'}>{deadlineStr}</b></span>}
                          </div>
                        </div>
                      </div>
                      
                      <div className="flex flex-col sm:flex-row w-full lg:w-auto gap-2 items-stretch sm:items-center">
                        <div className="relative flex-1 lg:w-44">
                          <input 
                            type="date" 
                            value={lastOutDate || ''}
                            max={new Date().toISOString().split('T')[0]}
                            onChange={(e) => handleUpdateOutboundDate(e.target.value)}
                            className="w-full min-h-[44px] xl:min-h-[36px] bg-slate-800/95 border border-slate-600 text-white text-sm xl:text-xs px-3 py-2 rounded-xl xl:rounded-lg outline-none cursor-pointer focus:border-blue-400 transition-colors font-mono [color-scheme:dark]"
                            title="手動指定出境日期"
                          />
                          {!lastOutDate && (
                            <span className="xl:hidden pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 bg-slate-800 pr-2">
                              自訂出境日...
                            </span>
                          )}
                        </div>

                        {lastOutDate ? (
                          <button 
                            type="button"
                            onClick={() => {
                              handleUpdateOutboundDate('');
                              alert('✅ 司機已回港！已停止兜圈計時。');
                            }}
                            className="min-h-[44px] xl:min-h-[36px] bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-xl xl:rounded-lg text-xs font-bold shadow-md transition-transform active:scale-95 flex items-center justify-center whitespace-nowrap touch-manipulation"
                          >
                            <Check size={15} className="mr-1"/> 已回港 (解除計時)
                          </button>
                        ) : (
                          <button 
                            type="button"
                            onClick={() => {
                              const todayStr = new Date().toISOString().split('T')[0];
                              handleUpdateOutboundDate(todayStr);
                              alert('🚗 登記出境成功！已開始 90 天兜圈倒數。');
                            }}
                            className="min-h-[44px] xl:min-h-[36px] bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl xl:rounded-lg text-xs font-bold shadow-md transition-transform active:scale-95 flex items-center justify-center whitespace-nowrap touch-manipulation"
                          >
                            <ArrowRight size={15} className="mr-1"/> 登記出境 (開始計時)
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* ★ 證件到期日卡片：手機/Duo 自動網格等寬排滿不切邊；桌面 xl 維持原單行橫排與 hover 轉收費 */}
                {Object.entries(dateFields).some(([k]) => !!(activeCar.crossBorder as any)?.[k]) && (
                  <div className="p-3.5 xl:p-4 border-b bg-slate-50/40 flex-none grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:flex xl:overflow-x-auto xl:whitespace-nowrap gap-2.5 xl:gap-3 scrollbar-hide">
                    {Object.entries(dateFields).map(([key, label]) => {
                      const dateVal = (activeCar.crossBorder as any)?.[key];
                      if (!dateVal) return null;
                      const days = getDaysRemaining(dateVal);
                      let color = "bg-green-50 border-green-200 text-green-700";
                      if (days! < 0) color = "bg-red-50 border-red-200 text-red-700 font-bold";
                      else if (days! <= 30) color = "bg-amber-50 border-amber-200 text-amber-700 font-bold";

                      return (
                        <div key={key} className={`p-2.5 xl:p-2 rounded-xl xl:rounded-lg border text-center xl:min-w-[105px] ${color} group relative flex flex-col justify-between`}>
                          <div>
                            <div className="text-[11px] xl:text-[10px] opacity-80 mb-0.5 truncate">{label}</div>
                            <div className="text-xs sm:text-sm font-mono font-bold">{dateVal}</div>
                            <div className="text-[10px] mt-0.5">{days! < 0 ? `過期 ${Math.abs(days!)}天` : `剩 ${days}天`}</div>
                          </div>
                          {/* 觸控端直接顯示輕量「+轉收費」按鈕；桌面 xl 維持原本 Hover 藍色遮罩 */}
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); convertDateToTask(key, label, dateVal); }}
                            className="xl:hidden mt-1.5 py-1 px-2 rounded-lg bg-white/80 active:bg-blue-600 active:text-white border border-current/20 text-[10px] font-bold flex items-center justify-center touch-manipulation"
                          >
                            <DollarSign size={10} className="mr-0.5"/> 轉收費
                          </button>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); convertDateToTask(key, label, dateVal); }}
                            className="hidden xl:flex absolute inset-0 bg-blue-600/90 text-white text-[10px] font-bold opacity-0 group-hover:opacity-100 items-center justify-center rounded-lg transition-opacity"
                          >
                            <DollarSign size={12} className="mr-1"/> 轉收費
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* 文件交收即時狀態條 */}
                {(activeCar.crossBorder?.documentLogs?.length || 0) > 0 && (
                  <div className="px-4 py-2.5 bg-yellow-50 border-b border-yellow-100 flex items-center gap-3 overflow-x-auto whitespace-nowrap scrollbar-hide flex-none">
                    <span className="text-[10px] font-bold text-yellow-800 uppercase">文件狀態:</span>
                    {(() => {
                      const logs = activeCar.crossBorder!.documentLogs!;
                      const lastLog = logs[logs.length - 1];
                      return (
                        <span className="text-xs text-slate-700 flex items-center">
                          <span className={`w-2 h-2 rounded-full mr-1.5 ${lastLog.action === 'CheckIn' ? 'bg-green-500' : 'bg-red-500'}`}></span>
                          {lastLog.docName} {lastLog.action === 'CheckIn' ? '已收' : '已交'} ({lastLog.handler} @ {(lastLog.timestamp || '').split(' ')[0]})
                        </span>
                      );
                    })()}
                    <button type="button" onClick={() => setShowDocModal(true)} className="text-xs xl:text-[10px] font-bold text-blue-600 underline ml-auto py-1 touch-manipulation">
                      查看詳情
                    </button>
                  </div>
                )}

                {/* 智能模糊關聯資料庫文件雷達 */}
                {(() => {
                  const normalize = (p?: string) => (p || '').replace(/[^A-Za-z0-9\u4e00-\u9fa5]/ig, '').toUpperCase();

                  const carFeatures = [
                    normalize(activeCar.regMark),
                    normalize(activeCar.crossBorder?.mainlandPlate),
                    normalize(activeCar.chassisNo),
                    normalize(activeCar.crossBorder?.quotaNumber),
                    normalize(activeCar.crossBorder?.hkCompany),
                    normalize(activeCar.crossBorder?.mainlandCompany),
                    normalize(activeCar.crossBorder?.driver1),
                    normalize(activeCar.crossBorder?.driver2),
                    normalize(activeCar.crossBorder?.driver3)
                  ].filter(k => k.length > 1);

                  const hiddenDocs = activeCar.crossBorder?.hiddenDocs || [];

                  const relatedDocs = dbEntries?.filter(entry => {
                    if (hiddenDocs.includes(entry.id)) return false;

                    if (entry.category === 'Vehicle' || entry.docType === '牌簿 (VRD)') {
                      const docPlates = [
                        normalize(entry.plateNoHK), normalize(entry.plateNoCN), 
                        normalize(entry.relatedPlateNo), normalize(entry.chassisNo)
                      ].filter(k => k.length > 1);
                      
                      const currentCarPlates = [
                        normalize(activeCar.regMark), normalize(activeCar.crossBorder?.mainlandPlate), 
                        normalize(activeCar.chassisNo)
                      ].filter(k => k.length > 1);

                      return docPlates.some(dp => currentCarPlates.some(cp => dp.includes(cp) || cp.includes(dp)));
                    }

                    const entryFields = [
                      normalize(entry.plateNoHK),
                      normalize(entry.plateNoCN),
                      normalize(entry.relatedPlateNo),
                      normalize(entry.chassisNo),
                      normalize(entry.quotaNo),
                      normalize(entry.name)
                    ].filter(k => k.length > 1);
                    
                    if (entryFields.length === 0) return false;

                    return carFeatures.some(carFeat => 
                      entryFields.some(entryFeat => carFeat.includes(entryFeat) || entryFeat.includes(carFeat))
                    );
                  }) || [];

                  if (relatedDocs.length === 0) return null;

                  return (
                    <div className="px-4 py-2.5 bg-slate-100/90 border-b border-slate-200 flex-none transition-all">
                      <div 
                        className="flex justify-between items-center cursor-pointer select-none min-h-[36px] xl:min-h-0 touch-manipulation"
                        onClick={() => setIsRelatedDocsOpen(!isRelatedDocsOpen)}
                      >
                        <h4 className="text-xs font-bold text-slate-600 flex items-center">
                          <Database size={14} className="mr-1.5 text-slate-400"/> 
                          關聯資料庫文件 ({relatedDocs.length})
                        </h4>
                        <div className="bg-white px-2.5 py-1 rounded-lg shadow-xs border border-slate-200 flex items-center gap-1 text-[11px] xl:text-[10px] text-slate-600 font-bold">
                          {isRelatedDocsOpen ? '收起隱藏' : '點擊展開'}
                          {isRelatedDocsOpen ? <ChevronUp size={12}/> : <ChevronDown size={12}/>}
                        </div>
                      </div>
                      
                      {isRelatedDocsOpen && (
                        <div className="flex gap-3 overflow-x-auto pt-3 pb-2 scrollbar-thin">
                          {relatedDocs.map(docItem => {
                            const thumbUrl = docItem.attachments?.[0]?.data || docItem.images?.[0] || null;
                            return (
                              <div 
                                key={docItem.id} 
                                onClick={() => setPreviewDoc(docItem)} 
                                className="w-32 bg-white border border-slate-200 rounded-xl p-2 flex flex-col gap-1.5 hover:border-blue-400 hover:shadow-md transition-all cursor-pointer group flex-shrink-0 relative mt-1 touch-manipulation"
                              >
                                {/* 觸控端常駐顯示輕量移除鍵，桌面端 Hover 顯示 */}
                                <button 
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (confirm('確定要取消關聯此文件嗎？\n(這只會在此車輛面板隱藏該文件，不會刪除資料庫檔案)')) {
                                      const currentHidden = activeCar.crossBorder?.hiddenDocs || [];
                                      updateVehicle(activeCar.id!, {
                                        crossBorder: {
                                          ...activeCar.crossBorder,
                                          hiddenDocs: [...currentHidden, docItem.id]
                                        }
                                      } as any);
                                    }
                                  }}
                                  className="absolute -top-2 -right-2 w-6 h-6 xl:w-5 xl:h-5 bg-slate-800 hover:bg-red-600 text-white rounded-full flex items-center justify-center opacity-90 xl:opacity-0 group-hover:opacity-100 transition-all shadow-md z-30 touch-manipulation"
                                  title="隱藏此關聯文件"
                                >
                                  <X size={12} />
                                </button>

                                <div className="h-20 bg-slate-50 rounded-lg overflow-hidden relative flex-shrink-0 border border-slate-100 flex items-center justify-center">
                                  {thumbUrl ? (
                                    <img src={thumbUrl} alt="doc" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" loading="lazy" />
                                  ) : (
                                    <FileText size={24} className="text-slate-300 opacity-50"/>
                                  )}
                                  <div className="absolute top-1 left-1 bg-black/70 text-white text-[9px] font-bold px-1.5 py-0.5 rounded backdrop-blur-xs z-20">
                                    {docItem.docType || '文件'}
                                  </div>
                                </div>
                                <div className="text-[10px] font-bold text-slate-800 truncate px-1 text-center" title={docItem.name}>{docItem.name}</div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* 收費項目清單區 */}
                <div className="flex-1 md:overflow-y-auto p-3.5 md:p-4 pb-24 md:pb-20 bg-white scrollbar-thin">
                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2.5 mb-3">
                    <h4 className="font-bold text-slate-800 text-sm">收費項目 ({activeCar.crossBorder?.tasks?.length || 0})</h4>
                    <div className="flex flex-wrap gap-2">
                      <button 
                        type="button"
                        onClick={() => {
                          const targetName = activeCar.crossBorder?.hkCompany || activeCar.crossBorder?.mainlandCompany || activeCar.customerName;
                          if (!targetName) return alert("⚠️ 此車輛未填寫「香港公司 / 內地公司 / 客戶名稱」，系統無法尋找名下其他車輛！");

                          const relatedCars = inventory.filter(v => 
                            v.crossBorder?.hkCompany === targetName || 
                            v.crossBorder?.mainlandCompany === targetName || 
                            v.customerName === targetName
                          );

                          if (relatedCars.length <= 1) return alert(`客戶「${targetName}」名下目前只有這 1 台車。直接使用一般的「項目合併開單」即可。`);

                          const allCrossCarItems: any[] = [];
                          relatedCars.forEach(car => {
                            const plate = car.crossBorder?.mainlandPlate || car.regMark || '未出牌';
                            const unpaidTasks = (car.crossBorder?.tasks || []).filter((t: any) => !(car.payments || []).some((p: any) => p.relatedTaskId === t.id));
                            unpaidTasks.forEach((t: any) => {
                              allCrossCarItems.push({
                                ...t,
                                crossId: `${car.id}__${t.id}`,
                                carId: car.id,
                                plateStr: plate
                              });
                            });
                          });

                          if (allCrossCarItems.length === 0) return alert(`客戶「${targetName}」名下的 ${relatedCars.length} 台車目前都沒有未繳費項目！`);
                          
                          setCrossTargetName(targetName);
                          setCrossAvailableTasks(allCrossCarItems);
                          setSelectedTaskIds(allCrossCarItems.map(t => t.crossId));
                          setIsCrossCombineModalOpen(true);
                        }}
                        className="min-h-[38px] xl:min-h-0 text-xs bg-purple-600 text-white border border-purple-700 px-3 py-1.5 rounded-xl xl:rounded hover:bg-purple-700 flex items-center font-bold shadow-xs transition-transform active:scale-95 touch-manipulation"
                      >
                        <Database size={14} className="mr-1"/> 跨車合併開單
                      </button>

                      {(activeCar.crossBorder?.tasks || []).length > 0 && (
                        <button 
                          type="button"
                          onClick={() => {
                            const tasks = activeCar.crossBorder?.tasks || [];
                            if (tasks.length === 0) return;

                            const dateCounts: Record<string, number> = {};
                            tasks.forEach((t: any) => {
                              if (t.date) dateCounts[t.date] = (dateCounts[t.date] || 0) + 1;
                            });
                            
                            let maxCount = 0;
                            let defaultDate = '';
                            Object.entries(dateCounts).forEach(([date, count]) => {
                              if (count > maxCount) {
                                maxCount = count;
                                defaultDate = date;
                              }
                            });

                            const autoSelectedIds = tasks
                              .filter((t: any) => t.date === defaultDate)
                              .map((t: any) => t.id);

                            setSelectedTaskIds(autoSelectedIds);
                            setShowBatchMethodPicker(false);
                            setIsCombineModalOpen(true);
                          }}
                          className="min-h-[38px] xl:min-h-0 text-xs bg-indigo-600 text-white border border-indigo-700 px-3 py-1.5 rounded-xl xl:rounded hover:bg-indigo-700 flex items-center font-bold shadow-xs transition-transform active:scale-95 touch-manipulation"
                        >
                          🧾 項目合併開單
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={openAddModal}
                        className="min-h-[38px] xl:min-h-0 text-xs bg-blue-600 text-white px-3.5 py-1.5 rounded-xl xl:rounded hover:bg-blue-700 flex items-center font-bold shadow-xs transition-transform active:scale-95 ml-auto sm:ml-0 touch-manipulation"
                      >
                        <Plus size={14} className="mr-1"/> 新增項目
                      </button>
                    </div>
                  </div>

                  {/* 智能收費清單區塊 (進行中 vs 歷史歸檔) */}
                  {(() => {
                    const cbTasks = activeCar.crossBorder?.tasks || [];
                    // ★ 精準判斷：累計已付金額 >= 項目費用（且費用 > 0 或已有綁定收款）才算結清歸檔
                    const isTaskSettled = (t: any) => {
                      const tPays = (activeCar.payments || []).filter((p: any) => p.relatedTaskId === t.id);
                      if (tPays.length === 0) return false;
                      const paidSum = roundMoney(tPays.reduce((s: number, p: any) => s + (Number(p.amount) || 0), 0));
                      return paidSum >= roundMoney(Number(t.fee) || 0);
                    };

                    const pendingActiveTasks = cbTasks.filter((t: any) => !isTaskSettled(t));
                    const historyTasks = cbTasks.filter((t: any) => isTaskSettled(t));

                    const historyByDate: Record<string, any[]> = {};
                    historyTasks.forEach((t: any) => {
                      if (!historyByDate[t.date]) historyByDate[t.date] = [];
                      historyByDate[t.date].push(t);
                    });

                    const renderTaskRow = (task: any, isHistory: boolean) => {
                      const isEditing = editingTaskId === task.id;
                      const taskPayments = (activeCar.payments || []).filter((p: any) => p.relatedTaskId === task.id);
                      const paid = roundMoney(taskPayments.reduce((s: number, p: any) => s + (Number(p.amount) || 0), 0));
                      const remaining = Math.max(0, roundMoney((Number(task.fee) || 0) - paid));
                      const isExpanded = expandedPaymentTaskId === task.id;

                      if (isEditing && !isHistory) {
                        return (
                          <tr key={task.id} className="bg-blue-50/50">
                            <td className="p-2"><input type="date" value={editForm.date || ''} onChange={e => setEditForm({...editForm, date: e.target.value})} className="w-full h-9 xl:h-auto text-xs p-1.5 border rounded-lg bg-white"/></td>
                            <td className="p-2"><input type="text" value={editForm.item || ''} onChange={e => setEditForm({...editForm, item: e.target.value})} className="w-full h-9 xl:h-auto text-xs p-1.5 border rounded-lg bg-white"/></td>
                            <td className="p-2"><input type="number" inputMode="decimal" value={editForm.fee ?? 0} onChange={e => setEditForm({...editForm, fee: roundMoney(Number(e.target.value))})} className="w-24 h-9 xl:h-auto text-xs p-1.5 border rounded-lg text-right bg-white font-mono"/></td>
                            <td className="p-2 text-center text-xs text-blue-600 font-bold">編輯中</td>
                            <td className="p-2 text-center">
                              <div className="flex justify-center gap-1">
                                <button type="button" onClick={saveEdit} className="w-9 h-9 xl:w-auto xl:h-auto text-green-600 p-1.5 bg-green-50 hover:bg-green-100 rounded-lg flex items-center justify-center touch-manipulation"><Check size={16}/></button>
                                <button type="button" onClick={() => setEditingTaskId(null)} className="w-9 h-9 xl:w-auto xl:h-auto text-slate-500 p-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center justify-center touch-manipulation"><X size={16}/></button>
                              </div>
                            </td>
                          </tr>
                        );
                      }

                      return (
                        <React.Fragment key={task.id}>
                          <tr className={`hover:bg-slate-50 transition-colors ${isExpanded ? 'bg-slate-50' : ''} ${isHistory ? 'opacity-85' : ''}`}>
                            <td className="p-2.5 xl:p-2 text-xs font-mono text-gray-500 whitespace-nowrap">{task.date}</td>
                            <td className="p-2.5 xl:p-2 min-w-[120px]">
                              <div className="font-bold text-slate-800 flex flex-wrap items-center gap-1.5">
                                <span>{task.item}</span>
                                {task.isBilled && <span className="text-[9px] bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded border border-indigo-200 whitespace-nowrap">已開單</span>}
                                {isHistory && (
                                  <button
                                    type="button"
                                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); duplicateTasks([task]); }}
                                    className="text-[10px] bg-white border border-slate-300 text-slate-600 hover:text-blue-600 hover:border-blue-300 px-2 py-0.5 rounded-md shadow-xs font-bold transition-colors touch-manipulation"
                                  >
                                    📋 複製
                                  </button>
                                )}
                              </div>
                              {(task.remark || task.note) && (
                                <div className="text-[11px] xl:text-[10px] text-slate-500 mt-0.5 truncate max-w-[220px]" title={task.remark || task.note}>
                                  {task.remark || task.note}
                                </div>
                              )}
                            </td>
                            <td className="p-2.5 xl:p-2 text-right font-mono font-bold text-slate-800 whitespace-nowrap">{formatCurrency(task.fee)}</td>
                            <td className="p-2.5 xl:p-2 text-center cursor-pointer whitespace-nowrap" onClick={() => setExpandedPaymentTaskId(isExpanded ? null : task.id)}>
                              <div className={`inline-flex items-center gap-1 text-[11px] xl:text-[10px] font-bold px-2.5 py-1 xl:py-0.5 rounded-full border transition-all touch-manipulation ${isHistory ? 'bg-green-100 text-green-700 border-green-200' : (paid > 0 ? 'bg-amber-100 text-amber-700 border-amber-200' : 'bg-red-50 text-red-600 border-red-200')}`}>
                                {isHistory ? '已結清' : (paid > 0 ? `欠 ${formatCurrency(remaining)}` : '未付款')} {isExpanded ? <ChevronUp size={11}/> : <ChevronDown size={11}/>}
                              </div>
                            </td>
                            <td className="p-2.5 xl:p-2 text-center whitespace-nowrap">
                              <div className="flex justify-center gap-1 items-center">
                                {!isHistory && (
                                  <button type="button" onClick={() => startEditing(task)} className="w-9 h-9 xl:w-auto xl:h-auto flex items-center justify-center text-blue-500 hover:text-blue-700 p-1.5 hover:bg-blue-50 rounded-lg touch-manipulation"><Edit size={15}/></button>
                                )}
                                <button type="button" onClick={() => deleteCbTask(activeCar.id!, task.id)} className="w-9 h-9 xl:w-auto xl:h-auto flex items-center justify-center text-red-400 hover:text-red-600 p-1.5 hover:bg-red-50 rounded-lg touch-manipulation"><Trash2 size={15}/></button>
                              </div>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="bg-slate-50/90 border-b-2 border-slate-100 shadow-inner">
                              <td colSpan={5} className="p-3 sm:pl-6">
                                <div className="flex flex-col sm:flex-row gap-4 sm:gap-6 items-stretch sm:items-start">
                                  {!isHistory && (
                                    <div className="w-full sm:w-64 bg-white p-3 rounded-xl border border-slate-200 shadow-xs shrink-0">
                                      <h5 className="text-xs font-bold text-gray-500 mb-2">新增收款</h5>
                                      <div className="flex flex-col gap-2">
                                        <input
                                          type="number"
                                          inputMode="decimal"
                                          value={newPayAmount}
                                          onChange={e => setNewPayAmount(e.target.value)}
                                          placeholder={`輸入金額 (餘額: ${remaining})`}
                                          className="h-10 xl:h-8 border border-slate-200 px-2.5 text-xs rounded-lg w-full outline-none focus:border-blue-500 font-mono"
                                        />
                                        <select
                                          value={newPayMethod}
                                          onChange={e => setNewPayMethod(e.target.value)}
                                          className="h-10 xl:h-8 border border-slate-200 px-2 text-xs rounded-lg w-full bg-slate-50 font-bold outline-none focus:border-blue-500"
                                        >
                                          <option value="Cash">現金 (Cash)</option>
                                          <option value="Transfer">銀行轉帳 (Transfer)</option>
                                          <option value="FPS">轉數快 (FPS)</option>
                                          <option value="Cheque">支票 (Cheque)</option>
                                          <option value="Card">信用卡 / 電子支付</option>
                                          <option value="Trade-in">對數 (Trade-in)</option>
                                        </select>
                                        <button
                                          type="button"
                                          onClick={() => handleAddPartPayment(task)}
                                          className="min-h-[40px] xl:min-h-0 bg-blue-600 text-white py-2 xl:py-1.5 rounded-lg text-xs font-bold hover:bg-blue-700 active:scale-95 transition-transform touch-manipulation"
                                        >
                                          確認收款
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                  <div className="flex-1 min-w-0">
                                    <h5 className="text-xs font-bold text-gray-500 mb-2">收款紀錄 ({taskPayments.length})</h5>
                                    {taskPayments.length === 0 ? (
                                      <p className="text-xs text-gray-400 italic">尚無收款紀錄</p>
                                    ) : (
                                      <table className="w-full text-xs text-left border-collapse">
                                        <thead><tr className="border-b text-gray-400"><th className="pb-1">日期</th><th className="pb-1">金額</th><th className="pb-1">方式</th><th className="pb-1 text-right">操作</th></tr></thead>
                                        <tbody>
                                          {taskPayments.map((p: any) => (
                                            <tr key={p.id} className="border-b last:border-0 h-9">
                                              <td className="font-mono text-gray-600">{p.date}</td>
                                              <td className="font-bold text-green-600 font-mono">{formatCurrency(p.amount)}</td>
                                              <td>{p.method}</td>
                                              <td className="text-right">
                                                <button type="button" onClick={() => deletePayment(activeCar.id!, p.id)} className="p-1.5 text-red-400 hover:text-red-600 touch-manipulation"><X size={14}/></button>
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    )}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    };

                    return (
                      <div className="w-full">
                        <div className="mb-6">
                          <h4 className="text-xs font-bold text-slate-500 mb-2 pl-1">進行中 / 待繳費 ({pendingActiveTasks.length})</h4>
                          <div className="w-full overflow-x-auto rounded-xl border border-slate-200 shadow-xs bg-white">
                            <table className="w-full min-w-[460px] text-sm border-collapse">
                              <thead className="bg-slate-50 font-bold text-xs text-slate-600">
                                <tr className="border-b border-slate-200">
                                  <th className="p-2.5 xl:p-2 text-left">日期</th>
                                  <th className="p-2.5 xl:p-2 text-left">項目</th>
                                  <th className="p-2.5 xl:p-2 text-right">費用</th>
                                  <th className="p-2.5 xl:p-2 text-center">收款狀態</th>
                                  <th className="p-2.5 xl:p-2 text-center">操作</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {pendingActiveTasks.length === 0 ? (
                                  <tr><td colSpan={5} className="text-center py-8 text-slate-400 text-xs bg-slate-50/40">目前無待繳費項目</td></tr>
                                ) : (
                                  pendingActiveTasks.map((t: any) => renderTaskRow(t, false))
                                )}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        {historyTasks.length > 0 && (
                          <details className="group bg-slate-50 border border-slate-200 rounded-2xl xl:rounded-xl overflow-hidden mt-6 mb-10">
                            <summary className="p-3.5 xl:p-3 text-sm font-bold text-slate-600 cursor-pointer hover:bg-slate-100 list-none flex items-center justify-between outline-none touch-manipulation">
                              <span className="flex items-center"><History size={16} className="mr-2"/> 查看歷史歸檔紀錄 (已結清 {historyTasks.length} 筆)</span>
                              <ChevronDown size={18} className="transition-transform group-open:rotate-180"/>
                            </summary>
                            <div className="p-3.5 xl:p-4 pt-2 space-y-4 border-t border-slate-200 bg-slate-100/50">
                              {Object.entries(historyByDate).sort((a, b) => new Date(b[0]).getTime() - new Date(a[0]).getTime()).map(([date, tasks]) => (
                                <div key={date} className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
                                  <div className="bg-slate-100 px-3 py-2 border-b border-slate-200 flex justify-between items-center">
                                    <span className="text-xs font-bold text-slate-600 font-mono">📅 {date} 批次</span>
                                    <button
                                      type="button"
                                      onClick={(e) => { e.preventDefault(); duplicateTasks(tasks); }}
                                      className="min-h-[32px] xl:min-h-0 text-[11px] xl:text-[10px] bg-white border border-slate-300 text-slate-700 hover:text-blue-600 hover:border-blue-300 px-2.5 py-1 rounded-lg shadow-xs font-bold transition-colors touch-manipulation"
                                    >
                                      📋 批量複製此批項目
                                    </button>
                                  </div>
                                  <div className="w-full overflow-x-auto">
                                    <table className="w-full min-w-[460px] text-sm border-collapse">
                                      <tbody className="divide-y divide-slate-100">
                                        {tasks.map((t: any) => renderTaskRow(t, true))}
                                      </tbody>
                                    </table>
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
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-300">
              <p>請選擇車輛以管理中港業務</p>
            </div>
          )}
        </div>
      </div>

      {/* ★★★ 單車合併開單與一鍵批量結清彈窗 ★★★ */}
      {isCombineModalOpen && activeCar && (
        <div
          className="fixed inset-0 z-[95] flex items-end md:items-center justify-center bg-black/65 backdrop-blur-sm p-0 md:p-4 animate-in fade-in duration-150"
          onClick={() => setIsCombineModalOpen(false)}
        >
          <div
            className="bg-white w-full md:max-w-lg rounded-t-3xl md:rounded-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[88dvh] overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-4 bg-gradient-to-r from-indigo-700 to-slate-950 text-white flex justify-between items-center shrink-0">
              <div>
                <h3 className="font-bold text-sm md:text-base flex items-center gap-1.5">🧾 選擇本次開單 / 結清項目明細</h3>
                <p className="text-[11px] text-indigo-200 mt-0.5">{activeCar.regMark} · 已自動預選同日期最集中之項目</p>
              </div>
              <button
                type="button"
                onClick={() => setIsCombineModalOpen(false)}
                className="w-10 h-10 xl:w-8 xl:h-8 flex items-center justify-center hover:bg-white/20 rounded-xl xl:rounded-full text-white touch-manipulation"
              >
                <X size={18}/>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-slate-50/60 scrollbar-thin">
              {(activeCar.crossBorder?.tasks || []).map((task: any) => {
                const isChecked = selectedTaskIds.includes(task.id);
                return (
                  <div 
                    key={task.id}
                    onClick={() => {
                      setSelectedTaskIds(prev => prev.includes(task.id) ? prev.filter(id => id !== task.id) : [...prev, task.id]);
                    }}
                    className={`p-3.5 xl:p-3 rounded-xl border cursor-pointer flex items-center justify-between transition-all active:scale-[0.99] touch-manipulation ${isChecked ? 'bg-indigo-50 border-indigo-400 shadow-xs' : 'bg-white border-slate-200 hover:bg-slate-50'}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-5 h-5 xl:w-4 xl:h-4 rounded border flex items-center justify-center flex-none transition-colors ${isChecked ? 'bg-indigo-600 border-indigo-600' : 'bg-white border-slate-300'}`}>
                        {isChecked && <Check size={12} className="text-white font-black" />}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-800 truncate">{task.item}</div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5 truncate">{task.date} {task.note && `· ${task.note}`}</div>
                      </div>
                    </div>
                    <div className="text-xs font-mono font-bold text-slate-700 bg-white px-2.5 py-1 rounded-lg border border-slate-200 shrink-0 ml-2">
                      {formatCurrency(task.fee)}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:pb-4 bg-white border-t border-slate-200 shrink-0 flex flex-col gap-3">
              {/* ★ 觸控友善批量收款方式選擇器（取代原生 prompt） */}
              {showBatchMethodPicker && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2 animate-in fade-in">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-emerald-800">請點選批量結清之收款方式：</span>
                    <button type="button" onClick={() => setShowBatchMethodPicker(false)} className="text-xs text-slate-500 px-2 py-0.5">取消</button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { code: 'Transfer', label: '銀行轉帳' },
                      { code: 'FPS', label: '轉數快 FPS' },
                      { code: 'Cash', label: '現金' },
                      { code: 'Cheque', label: '支票' },
                      { code: 'Card', label: '信用卡/電子' },
                      { code: 'Trade-in', label: '對數' }
                    ].map(m => (
                      <button
                        key={m.code}
                        type="button"
                        onClick={() => executeBatchSettle(m.code)}
                        className="min-h-[40px] bg-white hover:bg-emerald-600 hover:text-white active:bg-emerald-700 active:text-white text-emerald-800 border border-emerald-300 rounded-lg text-xs font-bold shadow-xs transition-colors touch-manipulation"
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2.5">
                <div className="text-xs text-slate-600 font-medium">
                  已選取 <span className="font-mono font-bold text-indigo-600">{selectedTaskIds.length}</span> 項
                  (共 {formatCurrency(roundMoney((activeCar.crossBorder?.tasks || []).filter((t: any) => selectedTaskIds.includes(t.id)).reduce((sum: number, t: any) => sum + (Number(t.fee) || 0), 0)))})
                </div>
                <div className="flex flex-wrap gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setIsCombineModalOpen(false)}
                    className="min-h-[42px] xl:min-h-0 px-4 py-2 text-xs bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-bold touch-manipulation"
                  >
                    取消
                  </button>
                  
                  <button 
                    type="button" 
                    onClick={() => {
                      if (selectedTaskIds.length === 0) return alert("請勾選項目");
                      setShowBatchMethodPicker(prev => !prev);
                    }}
                    className="min-h-[42px] xl:min-h-0 px-4 py-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-sm transition-transform active:scale-95 touch-manipulation"
                  >
                    💰 一鍵批量結清
                  </button>

                  <button 
                    type="button" 
                    onClick={() => {
                      if (selectedTaskIds.length === 0) return alert("請至少勾選一個項目開單！");
                      if (!onJumpToDoc) return alert("開單系統連動未就緒");

                      const mainlandPlate = activeCar.crossBorder?.mainlandPlate || '';
                      const combinedPlates = mainlandPlate ? `${activeCar.regMark} / ${mainlandPlate}` : activeCar.regMark || '';
                      
                      const finalInvoiceItems = (activeCar.crossBorder?.tasks || [])
                        .filter((t: any) => selectedTaskIds.includes(t.id))
                        .map((t: any) => {
                          const remarkText = t.remark || t.note ? ` - ${t.remark || t.note}` : '';
                          return {
                            id: t.id,
                            desc: mainlandPlate ? `[中港代辦] ${t.item}${remarkText} (${mainlandPlate})` : `[中港代辦] ${t.item}${remarkText}`,
                            amount: roundMoney(Number(t.fee) || 0), 
                            isSelected: true
                          };
                        });

                      const updatedTasks = (activeCar.crossBorder?.tasks || []).map((t: any) => 
                        selectedTaskIds.includes(t.id) ? { ...t, isBilled: true } : t
                      );
                      updateVehicle(activeCar.id!, { crossBorder: { ...activeCar.crossBorder, tasks: updatedTasks } });

                      const invoiceData = {
                        id: null,
                        type: 'service_invoice', 
                        vehicleId: activeCar.id,
                        formData: {
                          companyNameEn: COMPANY_INFO?.name_en || '', 
                          companyNameCh: COMPANY_INFO?.name_ch || '',
                          customerName: activeCar.crossBorder?.hkCompany || activeCar.customerName || '', 
                          customerPhone: activeCar.customerPhone || '', 
                          regMark: combinedPlates, 
                          make: activeCar.make || '', model: activeCar.model || '', chassisNo: activeCar.chassisNo || '', engineNo: activeCar.engineNo || '', year: activeCar.year || '',
                          price: '0',
                          docDate: new Date().toISOString().split('T')[0], deliveryDate: new Date().toISOString().split('T')[0],
                          remarks: mainlandPlate ? `【中港車牌：${mainlandPlate}】\n代辦業務收費` : '代辦業務收費'
                        },
                        checklist: { vrd: false, keys: false, tools: false, manual: false, other: '' },
                        docItems: finalInvoiceItems,
                        depositItems: [], showTerms: false
                      };

                      setIsCombineModalOpen(false);
                      onJumpToDoc(invoiceData); 
                    }}
                    className="min-h-[42px] xl:min-h-0 px-5 py-2 text-xs bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-md transition-transform active:scale-95 touch-manipulation"
                  >
                    產生發票草稿 ↗
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ★★★ 跨車項目合併開單彈窗 ★★★ */}
      {isCrossCombineModalOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-end md:items-center justify-center bg-black/65 backdrop-blur-sm p-0 md:p-4 animate-in fade-in duration-150"
          onClick={() => setIsCrossCombineModalOpen(false)}
        >
          <div
            className="bg-white w-full md:max-w-lg rounded-t-3xl md:rounded-2xl shadow-2xl border border-purple-200 flex flex-col max-h-[88dvh] overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-4 bg-gradient-to-r from-purple-700 to-indigo-900 text-white flex justify-between items-center shrink-0">
              <div>
                <h3 className="font-bold text-sm md:text-base flex items-center gap-1.5"><Database size={16}/> 跨車合併開單</h3>
                <p className="text-[11px] text-purple-200 mt-0.5">客戶：{crossTargetName} · 請勾選要合併的項目</p>
              </div>
              <button
                type="button"
                onClick={() => setIsCrossCombineModalOpen(false)}
                className="w-10 h-10 xl:w-8 xl:h-8 flex items-center justify-center hover:bg-white/20 rounded-xl xl:rounded-full text-white touch-manipulation"
              >
                <X size={18}/>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-slate-50/60 scrollbar-thin">
              {crossAvailableTasks.map((task: any) => {
                const isChecked = selectedTaskIds.includes(task.crossId);
                return (
                  <div 
                    key={task.crossId}
                    onClick={() => {
                      setSelectedTaskIds(prev => prev.includes(task.crossId) ? prev.filter(id => id !== task.crossId) : [...prev, task.crossId]);
                    }}
                    className={`p-3.5 xl:p-3 rounded-xl border cursor-pointer flex items-center justify-between transition-all active:scale-[0.99] touch-manipulation ${isChecked ? 'bg-purple-50 border-purple-400 shadow-xs' : 'bg-white border-slate-200 hover:bg-slate-50'}`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-5 h-5 xl:w-4 xl:h-4 rounded border flex items-center justify-center flex-none transition-colors ${isChecked ? 'bg-purple-600 border-purple-600' : 'bg-white border-slate-300'}`}>
                        {isChecked && <Check size={12} className="text-white font-black" />}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-[10px] bg-slate-800 text-white px-1.5 py-[1px] rounded font-mono font-bold shrink-0">{task.plateStr}</span>
                          <span className="text-xs font-bold text-slate-800 truncate">{task.item}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono truncate">{task.date} {task.note && `· ${task.note}`}</div>
                      </div>
                    </div>
                    <div className="text-xs font-mono font-bold text-purple-700 bg-white px-2.5 py-1 rounded-lg border border-purple-100 shrink-0 ml-2">
                      {formatCurrency(task.fee)}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:pb-4 bg-white border-t border-slate-200 shrink-0 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2.5">
              <div className="text-xs text-slate-600 font-medium">
                已選取 <span className="font-mono font-bold text-purple-600">{selectedTaskIds.length}</span> 項
                (共 {formatCurrency(roundMoney(crossAvailableTasks.filter(t => selectedTaskIds.includes(t.crossId)).reduce((sum, t) => sum + (Number(t.fee) || 0), 0)))})
              </div>
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setIsCrossCombineModalOpen(false)}
                  className="min-h-[42px] xl:min-h-0 px-4 py-2 text-xs bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-bold touch-manipulation"
                >
                  取消
                </button>
                <button 
                  type="button" 
                  onClick={() => {
                    if (selectedTaskIds.length === 0) return alert("請至少勾選一個項目開單！");
                    if (!onJumpToDoc) return alert("開單系統連動未就緒");

                    const finalItems = crossAvailableTasks.filter(t => selectedTaskIds.includes(t.crossId));
                    const involvedPlates = Array.from(new Set(finalItems.map(t => t.plateStr)));

                    const carsToUpdate = new Set(finalItems.map(t => t.carId));
                    carsToUpdate.forEach(cid => {
                      const carObj = inventory.find(v => v.id === cid);
                      if (carObj) {
                        const taskIdsToMark = finalItems.filter(t => t.carId === cid).map(t => t.id);
                        const updatedTasks = (carObj.crossBorder?.tasks || []).map((t: any) => 
                          taskIdsToMark.includes(t.id) ? { ...t, isBilled: true } : t
                        );
                        updateVehicle(cid, { crossBorder: { ...carObj.crossBorder, tasks: updatedTasks } });
                      }
                    });

                    const invoiceData = {
                      id: null,
                      type: 'service_invoice',
                      vehicleId: activeCar!.id,
                      formData: {
                        companyNameEn: COMPANY_INFO?.name_en || '', 
                        companyNameCh: COMPANY_INFO?.name_ch || '',
                        customerName: crossTargetName, 
                        customerPhone: activeCar!.customerPhone || '', 
                        regMark: '詳見明細 (Multiple)', 
                        make: '車隊結帳', model: '', chassisNo: '', engineNo: '', year: '',
                        price: '0',
                        docDate: new Date().toISOString().split('T')[0], deliveryDate: new Date().toISOString().split('T')[0],
                        remarks: `【車隊跨車合併帳單】\n包含車輛：${involvedPlates.join(', ')}`
                      },
                      checklist: { vrd: false, keys: false, tools: false, manual: false, other: '' },
                      docItems: finalItems.map(t => ({
                        id: t.crossId,
                        desc: `[${t.plateStr}] ${t.item}${t.remark || t.note ? ` - ${t.remark || t.note}` : ''}`,
                        amount: roundMoney(Number(t.fee) || 0),
                        isSelected: true
                      })),
                      depositItems: [], showTerms: false
                    };

                    setIsCrossCombineModalOpen(false);
                    onJumpToDoc(invoiceData); 
                  }}
                  className="min-h-[42px] xl:min-h-0 px-6 py-2 text-xs bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold shadow-md transition-transform active:scale-95 touch-manipulation"
                >
                  產生跨車發票 ↗
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ★★★ 綜合文件與圖片預覽 Modal ★★★ */}
      {previewDoc && (
        <div 
          className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4 animate-in fade-in" 
          onClick={() => setPreviewDoc(null)}
        >
          <div 
            className="bg-white rounded-t-3xl md:rounded-2xl w-full md:max-w-2xl max-h-[92dvh] md:max-h-[90vh] flex flex-col overflow-hidden shadow-2xl" 
            onClick={e => e.stopPropagation()}
          >
            <div className="bg-slate-900 px-4 pt-3.5 pb-3 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold flex items-center text-sm md:text-base"><Database size={16} className="mr-2 text-blue-400"/> 文件資料預覽</h3>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="w-10 h-10 xl:w-8 xl:h-8 flex items-center justify-center bg-white/10 hover:bg-white/20 rounded-xl xl:rounded-full transition-colors touch-manipulation"
              >
                <X size={18}/>
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-4 md:p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] bg-slate-50 flex flex-col gap-4 scrollbar-thin">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs col-span-2 sm:col-span-1">
                  <span className="text-[10px] text-slate-400 font-bold block mb-0.5">名稱 (Name)</span>
                  <span className="font-black text-slate-800 text-base md:text-lg leading-tight">{previewDoc.name || '-'}</span>
                </div>
                <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs col-span-2 sm:col-span-1">
                  <span className="text-[10px] text-slate-400 font-bold block mb-0.5">文件分類</span>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded text-xs font-bold">{previewDoc.category || '未分類'}</span>
                    {previewDoc.docType && <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded text-xs border">{previewDoc.docType}</span>}
                  </div>
                </div>
                <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
                  <span className="text-[10px] text-slate-400 font-bold block mb-0.5">電話 (Phone)</span>
                  <span className="font-mono font-bold text-slate-700 text-sm">{previewDoc.phone || '-'}</span>
                </div>
                <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
                  <span className="text-[10px] text-slate-400 font-bold block mb-0.5">證件號碼 (ID/BR)</span>
                  <span className="font-mono font-bold text-slate-700 text-sm">{previewDoc.idNumber || '-'}</span>
                </div>
              </div>

              {previewDoc.description && (
                <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs">
                  <span className="text-[10px] text-slate-400 font-bold block mb-1">備註 (Remarks)</span>
                  <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">{previewDoc.description}</p>
                </div>
              )}

              {(() => {
                const imgUrl = previewDoc.attachments?.[0]?.data || previewDoc.images?.[0];
                if (!imgUrl) return null;
                return (
                  <div className="mt-1">
                    <span className="text-[10px] text-slate-400 font-bold block mb-2 px-1">附件圖片預覽</span>
                    <div className="bg-white border border-slate-200 rounded-xl p-2 shadow-xs">
                      <img src={imgUrl} className="w-full h-auto max-h-[50vh] object-contain rounded-lg" alt="Document Attachment" />
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
