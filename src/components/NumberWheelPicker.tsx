import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookmarkPlus, ChevronDown, ChevronUp, X } from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations';
import { formatCleanNumber, normalizeNumericInput, parsePositiveNumber } from '../utils/ledger';

export interface NumberPreset {
  id: string;
  qty1: number;
  qty2: number;
}

const PRESETS_STORAGE_KEY = 'brick_kiln_number_presets_v1';

const DEFAULT_PRESETS: NumberPreset[] = [
  { id: 'preset_12_112', qty1: 12, qty2: 112 },
  { id: 'preset_10_112', qty1: 10, qty2: 112 },
  { id: 'preset_12_25', qty1: 12, qty2: 25 },
  { id: 'preset_15_112', qty1: 15, qty2: 112 },
];

export function loadNumberPresets(): NumberPreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_STORAGE_KEY);
    if (!raw) return DEFAULT_PRESETS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const valid = parsed.filter(
        (p): p is NumberPreset =>
          typeof p === 'object' &&
          p !== null &&
          typeof p.id === 'string' &&
          typeof p.qty1 === 'number' &&
          typeof p.qty2 === 'number' &&
          p.qty1 > 0 &&
          p.qty2 > 0
      );
      if (valid.length > 0) return valid;
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_PRESETS;
}

function saveNumberPresets(presets: NumberPreset[]): void {
  try {
    localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // Ignore storage errors
  }
}

interface SingleWheelColumnProps {
  label: string;
  value: number;
  min?: number;
  max: number;
  onChange: (nextValue: number) => void;
}

const ITEM_HEIGHT = 44;

const SingleWheelColumn: React.FC<SingleWheelColumnProps> = ({
  label,
  value,
  min = 1,
  max,
  onChange,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const isProgrammaticRef = useRef(false);
  const [editingCustom, setEditingCustom] = useState(false);
  const [customRaw, setCustomRaw] = useState('');

  const options = useMemo(() => {
    const arr: number[] = [];
    for (let i = min; i <= max; i++) {
      arr.push(i);
    }
    return arr;
  }, [min, max]);

  const scrollToValue = (targetVal: number, behavior: ScrollBehavior = 'smooth') => {
    const el = containerRef.current;
    if (!el) return;
    const rounded = Math.round(targetVal);
    const clamped = Math.max(min, Math.min(max, rounded));
    const idx = clamped - min;
    const targetTop = idx * ITEM_HEIGHT;
    if (Math.abs(el.scrollTop - targetTop) < 2) return;
    isProgrammaticRef.current = true;
    el.scrollTo({ top: targetTop, behavior });
    window.setTimeout(() => {
      isProgrammaticRef.current = false;
    }, behavior === 'auto' ? 40 : 280);
  };

  useEffect(() => {
    scrollToValue(value, 'auto');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    scrollToValue(value, 'smooth');
  }, [value]);

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current);
      }
    };
  }, []);

  const handleScroll = () => {
    if (isProgrammaticRef.current) return;
    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current);
    }
    scrollTimerRef.current = window.setTimeout(() => {
      const el = containerRef.current;
      if (!el) return;
      const idx = Math.round(el.scrollTop / ITEM_HEIGHT);
      const nextVal = Math.max(min, Math.min(max, min + idx));
      if (nextVal !== Math.round(value)) {
        onChange(nextVal);
      }
    }, 75);
  };

  const stepBy = (delta: number) => {
    const next = Math.max(min, Math.round((value || min) + delta));
    onChange(next);
  };

  const openCustomInput = () => {
    setCustomRaw(formatCleanNumber(value));
    setEditingCustom(true);
  };

  const commitCustomInput = () => {
    const parsed = parsePositiveNumber(customRaw);
    if (Number.isFinite(parsed) && parsed > 0) {
      onChange(parsed);
    }
    setEditingCustom(false);
  };

  return (
    <div className="flex flex-col items-center">
      <div className="w-full flex items-center justify-between mb-1.5 px-1">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {label}
        </span>
        <span className="font-mono tabular-nums text-xs font-bold text-emerald-700 dark:text-emerald-400">
          {formatCleanNumber(value)}
        </span>
      </div>

      <div className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 overflow-hidden select-none">
        {/* Step Up */}
        <button
          type="button"
          onClick={() => stepBy(-1)}
          aria-label={`${label} -1`}
          className="w-full h-9 flex items-center justify-center border-b border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 active:bg-slate-200 dark:active:bg-slate-800 transition-colors cursor-pointer"
        >
          <ChevronUp className="w-4 h-4" aria-hidden="true" />
        </button>

        {/* Scroll Snap Drum (3 visible rows = 132px) */}
        <div className="relative h-[132px]">
          {/* Center Highlight Band */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-1.5 top-[44px] h-[44px] rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 shadow-2xs"
          />

          {/* Top & Bottom Fade */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-9 bg-gradient-to-b from-slate-50 dark:from-slate-950 to-transparent z-10"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-9 bg-gradient-to-t from-slate-50 dark:from-slate-950 to-transparent z-10"
          />

          {editingCustom ? (
            <div className="relative z-20 h-full flex items-center justify-center px-3">
              <input
                type="text"
                inputMode="decimal"
                autoFocus
                value={customRaw}
                onChange={(e) => setCustomRaw(normalizeNumericInput(e.target.value))}
                onBlur={commitCustomInput}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitCustomInput();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setEditingCustom(false);
                  }
                }}
                aria-label={label}
                className="w-full h-11 px-2 rounded-lg border-2 border-slate-900 dark:border-emerald-500 bg-white dark:bg-slate-900 text-center font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
          ) : (
            <div
              ref={containerRef}
              onScroll={handleScroll}
              role="listbox"
              aria-label={label}
              className="relative z-10 h-full overflow-y-auto snap-y snap-mandatory no-scrollbar"
            >
              {/* Top spacer */}
              <div className="h-[44px]" aria-hidden="true" />
              {options.map((num) => {
                const isSelected = Math.round(value) === num;
                return (
                  <button
                    key={num}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      if (isSelected) {
                        openCustomInput();
                      } else {
                        onChange(num);
                      }
                    }}
                    className={`w-full h-[44px] snap-center flex items-center justify-center font-mono tabular-nums transition-all cursor-pointer ${
                      isSelected
                        ? 'text-lg font-bold text-slate-950 dark:text-white'
                        : 'text-sm font-medium text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                    }`}
                  >
                    {num}
                  </button>
                );
              })}
              {/* Bottom spacer */}
              <div className="h-[44px]" aria-hidden="true" />
            </div>
          )}
        </div>

        {/* Step Down */}
        <button
          type="button"
          onClick={() => stepBy(1)}
          aria-label={`${label} +1`}
          className="w-full h-9 flex items-center justify-center border-t border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900 active:bg-slate-200 dark:active:bg-slate-800 transition-colors cursor-pointer"
        >
          <ChevronDown className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};

interface NumberWheelPickerProps {
  qty1: number;
  qty2: number;
  onChangeQty1: (val: number) => void;
  onChangeQty2: (val: number) => void;
  t: TranslationStrings;
}

export const NumberWheelPicker: React.FC<NumberWheelPickerProps> = ({
  qty1,
  qty2,
  onChangeQty1,
  onChangeQty2,
  t,
}) => {
  const [presets, setPresets] = useState<NumberPreset[]>(() => loadNumberPresets());

  const handleApplyPreset = (preset: NumberPreset) => {
    onChangeQty1(preset.qty1);
    onChangeQty2(preset.qty2);
  };

  const handleSaveCurrentPreset = () => {
    if (!(qty1 > 0 && qty2 > 0)) return;
    const duplicate = presets.some((p) => p.qty1 === qty1 && p.qty2 === qty2);
    if (duplicate) return;
    const next: NumberPreset[] = [
      { id: `preset_${Date.now()}`, qty1, qty2 },
      ...presets,
    ].slice(0, 10);
    setPresets(next);
    saveNumberPresets(next);
  };

  const handleRemovePreset = (id: string) => {
    if (presets.length <= 1) return;
    const next = presets.filter((p) => p.id !== id);
    setPresets(next);
    saveNumberPresets(next);
  };

  const currentAlreadySaved = presets.some((p) => p.qty1 === qty1 && p.qty2 === qty2);

  return (
    <div className="space-y-3">
      {/* Saved Code Presets Bar */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {t.presetCodesLabel}
          </span>
          {!currentAlreadySaved && qty1 > 0 && qty2 > 0 && (
            <button
              type="button"
              onClick={handleSaveCurrentPreset}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.savePresetButton}</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {presets.map((preset) => {
            const isActive = preset.qty1 === qty1 && preset.qty2 === qty2;
            return (
              <div
                key={preset.id}
                className={`inline-flex items-center rounded-lg border transition-colors ${
                  isActive
                    ? 'bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-600'
                    : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleApplyPreset(preset)}
                  className="min-h-[34px] px-2.5 font-mono tabular-nums text-xs font-semibold cursor-pointer"
                >
                  {formatCleanNumber(preset.qty1)} × {formatCleanNumber(preset.qty2)}
                </button>
                {presets.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemovePreset(preset.id)}
                    aria-label="Remove preset"
                    className={`pr-2 pl-0.5 h-[34px] inline-flex items-center opacity-60 hover:opacity-100 cursor-pointer ${
                      isActive ? 'text-white' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Dual Scroll Wheel Columns */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
        <SingleWheelColumn
          label={t.qty1Label}
          value={qty1}
          min={1}
          max={300}
          onChange={onChangeQty1}
        />

        <div
          aria-hidden="true"
          className="pt-5 font-mono text-lg font-semibold text-slate-400 dark:text-slate-500 select-none"
        >
          ×
        </div>

        <SingleWheelColumn
          label={t.qty2Label}
          value={qty2}
          min={1}
          max={500}
          onChange={onChangeQty2}
        />
      </div>

      <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center">
        {t.tapWheelNumberHint}
      </p>
    </div>
  );
};
