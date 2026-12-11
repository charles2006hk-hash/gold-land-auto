// src/components/TouchComboInput.tsx
'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { ChevronDown, Search, X, Check, Plus } from 'lucide-react';

interface TouchComboInputProps {
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (val: string) => void;
  options: string[];
  placeholder?: string;
  title?: string;
  className?: string;
  uppercase?: boolean;
}

export default function TouchComboInput({
  name,
  value,
  defaultValue = '',
  onChange,
  options,
  placeholder = '選擇或輸入...',
  title = '選擇項目',
  className = '',
  uppercase = false,
}: TouchComboInputProps) {
  const isControlled = value !== undefined;
  const [internalVal, setInternalVal] = useState(defaultValue || '');
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!isControlled && defaultValue !== undefined) {
      setInternalVal(defaultValue || '');
    }
  }, [defaultValue, isControlled]);

  const currentVal = isControlled ? (value || '') : internalVal;

  const commitValue = (next: string) => {
    const formatted = uppercase ? next.toUpperCase() : next;
    if (!isControlled) setInternalVal(formatted);
    onChange?.(formatted);
  };

  const cleanOptions = useMemo(
    () => Array.from(new Set((options || []).map((o) => String(o || '').trim()).filter(Boolean))),
    [options]
  );

  const filtered = useMemo(() => {
    if (!search.trim()) return cleanOptions;
    const q = search.toLowerCase();
    return cleanOptions.filter((o) => o.toLowerCase().includes(q));
  }, [cleanOptions, search]);

  return (
    <div className="relative flex items-center w-full min-w-0">
      <input
        type="text"
        name={name}
        value={currentVal}
        onChange={(e) => commitValue(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        className={`${className} pr-7`}
      />
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setSearch('');
          setIsOpen(true);
        }}
        className="absolute right-0.5 inset-y-0 px-2 flex items-center justify-center text-slate-400 hover:text-blue-600 active:scale-95 touch-manipulation"
        title={title}
      >
        <ChevronDown size={15} />
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-[100000] bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setIsOpen(false)}
        >
          <div
            className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[78dvh] overflow-hidden pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-2.5 pb-2.5 px-4 border-b border-slate-100 bg-slate-50 flex flex-col items-center">
              <div className="w-10 h-1 bg-slate-300 rounded-full mb-2 sm:hidden" />
              <div className="w-full flex items-center justify-between">
                <span className="font-black text-slate-800 text-sm">{title}</span>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="w-9 h-9 rounded-full bg-slate-200/70 hover:bg-slate-300 flex items-center justify-center text-slate-700 touch-manipulation"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="p-3 border-b border-slate-100 bg-white">
              <div className="relative flex items-center">
                <Search size={16} className="absolute left-3 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="快速篩選或直接輸入新項目..."
                  className="w-full h-11 pl-9 pr-3 bg-slate-100 rounded-xl text-sm font-bold text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-blue-500"
                />
              </div>
              {search.trim() && !cleanOptions.some((o) => o.toLowerCase() === search.trim().toLowerCase()) && (
                <button
                  type="button"
                  onClick={() => {
                    commitValue(search.trim());
                    setIsOpen(false);
                  }}
                  className="mt-2 w-full h-11 bg-blue-600 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.99]"
                >
                  <Plus size={16} /> 使用新項目「{uppercase ? search.trim().toUpperCase() : search.trim()}」
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-3 grid grid-cols-2 sm:grid-cols-3 gap-2 bg-[#F2F4F8]">
              {filtered.map((opt) => {
                const active = currentVal.toLowerCase() === opt.toLowerCase();
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      commitValue(opt);
                      setIsOpen(false);
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-xl text-left text-xs sm:text-sm font-bold flex items-center justify-between border transition-all active:scale-95 touch-manipulation ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                        : 'bg-white text-slate-700 border-slate-200/90 hover:border-blue-400'
                    }`}
                  >
                    <span className="truncate">{opt}</span>
                    {active && <Check size={14} className="shrink-0 ml-1" />}
                  </button>
                );
              })}
              {filtered.length === 0 && (
                <div className="col-span-full py-8 text-center text-xs font-bold text-slate-400">
                  尚無預設選項，請直接在上方輸入並點擊套用
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
