import React, { useMemo, useRef, useState } from 'react';
import { Keyboard, Plus, SlidersHorizontal } from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations';
import {
  calculateAmount,
  calculateBricks,
  formatCleanNumber,
  normalizeNumericInput,
  parsePositiveNumber,
} from '../utils/ledger';
import { NumberWheelPicker } from './NumberWheelPicker';

interface EntryFormProps {
  rate: number;
  existingNames: string[];
  onAddEntry: (name: string, qty1: number, qty2: number) => void;
  t: TranslationStrings;
}

export const EntryForm: React.FC<EntryFormProps> = ({
  rate,
  existingNames,
  onAddEntry,
  t,
}) => {
  const [name, setName] = useState('');
  const [inputMode, setInputMode] = useState<'wheel' | 'keypad'>('wheel');
  const [qty1Raw, setQty1Raw] = useState('12');
  const [qty2Raw, setQty2Raw] = useState('112');
  const [keepName, setKeepName] = useState(true);
  const [keepNumbers, setKeepNumbers] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const qty1InputRef = useRef<HTMLInputElement>(null);

  const wheelQty1 = useMemo(() => {
    const n = parsePositiveNumber(qty1Raw);
    return Number.isFinite(n) && n > 0 ? n : 12;
  }, [qty1Raw]);

  const wheelQty2 = useMemo(() => {
    const n = parsePositiveNumber(qty2Raw);
    return Number.isFinite(n) && n > 0 ? n : 112;
  }, [qty2Raw]);

  const preview = useMemo(() => {
    const q1 = parsePositiveNumber(qty1Raw);
    const q2 = parsePositiveNumber(qty2Raw);
    if (!Number.isFinite(q1) || !Number.isFinite(q2) || q1 <= 0 || q2 <= 0) {
      return null;
    }
    const bricks = calculateBricks(q1, q2);
    const amount = calculateAmount(bricks, rate);
    return { q1, q2, bricks, amount };
  }, [qty1Raw, qty2Raw, rate]);

  const handleSelectSavedName = (selectedName: string) => {
    setName(selectedName);
    if (error) setError(null);
    if (inputMode === 'keypad') {
      qty1InputRef.current?.focus();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError(t.validationName);
      nameInputRef.current?.focus();
      return;
    }

    const q1 = parsePositiveNumber(qty1Raw);
    const q2 = parsePositiveNumber(qty2Raw);
    if (!Number.isFinite(q1) || !Number.isFinite(q2) || q1 <= 0 || q2 <= 0) {
      setError(t.validationNumbers);
      if (inputMode === 'keypad' && (!Number.isFinite(q1) || q1 <= 0)) {
        qty1InputRef.current?.focus();
      }
      return;
    }

    setError(null);
    onAddEntry(trimmedName, q1, q2);

    if (!keepNumbers) {
      setQty1Raw('');
      setQty2Raw('');
    }

    if (!keepName) {
      setName('');
      nameInputRef.current?.focus();
    } else if (inputMode === 'keypad' && !keepNumbers) {
      qty1InputRef.current?.focus();
    }
  };

  return (
    <section
      aria-label={t.formHeading}
      className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 transition-colors"
    >
      <form onSubmit={handleSubmit} noValidate>
        {/* Name first */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="entry-name-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {t.nameLabel}
            </label>

            {/* Input Mode Toggle: Wheel (default) vs Keypad */}
            <div
              role="group"
              aria-label="Number input mode"
              className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg"
            >
              <button
                type="button"
                onClick={() => {
                  setInputMode('wheel');
                  if (!parsePositiveNumber(qty1Raw)) setQty1Raw('12');
                  if (!parsePositiveNumber(qty2Raw)) setQty2Raw('112');
                }}
                aria-pressed={inputMode === 'wheel'}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  inputMode === 'wheel'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                <span>{t.wheelModeLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => setInputMode('keypad')}
                aria-pressed={inputMode === 'keypad'}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                  inputMode === 'keypad'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Keyboard className="w-3 h-3" aria-hidden="true" />
                <span>{t.keypadModeLabel}</span>
              </button>
            </div>
          </div>

          <input
            ref={nameInputRef}
            id="entry-name-input"
            type="text"
            list="ledger-name-suggestions"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError(null);
            }}
            placeholder={t.namePlaceholder}
            autoComplete="off"
            className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-emerald-500/25 focus:border-slate-900 dark:focus:border-emerald-500 transition-colors"
          />
          <datalist id="ledger-name-suggestions">
            {existingNames.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </div>

        {/* 1-tap Saved Names bar */}
        {existingNames.length > 0 && (
          <div className="mt-2.5">
            <div className="text-[11px] font-medium text-slate-400 dark:text-slate-500 mb-1.5">
              {t.quickPickNamesLabel}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {existingNames.slice(0, 12).map((savedName) => {
                const isSelected =
                  name.trim().toLowerCase() === savedName.toLowerCase();
                return (
                  <button
                    key={savedName}
                    type="button"
                    onClick={() => handleSelectSavedName(savedName)}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-slate-900 dark:bg-emerald-600 text-white border-slate-900 dark:border-emerald-600'
                        : 'bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {savedName}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Number Input Area: Wheel Mode OR Keypad Mode */}
        {inputMode === 'wheel' ? (
          <div className="mt-3.5 space-y-3">
            <NumberWheelPicker
              qty1={wheelQty1}
              qty2={wheelQty2}
              onChangeQty1={(val) => {
                setQty1Raw(formatCleanNumber(val));
                if (error) setError(null);
              }}
              onChangeQty2={(val) => {
                setQty2Raw(formatCleanNumber(val));
                if (error) setError(null);
              }}
              t={t}
            />

            <button
              type="submit"
              className="w-full h-12 px-5 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-sm font-semibold hover:bg-slate-800 dark:hover:bg-emerald-500 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-emerald-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{t.addButton}</span>
              {preview && (
                <span className="font-mono tabular-nums text-xs opacity-90">
                  ({formatCleanNumber(preview.q1)} × {formatCleanNumber(preview.q2)} ={' '}
                  {formatCleanNumber(preview.bricks)})
                </span>
              )}
            </button>
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-[1fr_auto_1fr_auto] gap-2 sm:gap-3 items-end">
            <div>
              <label
                htmlFor="entry-qty1-input"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                {t.qty1Label}
              </label>
              <input
                ref={qty1InputRef}
                id="entry-qty1-input"
                type="text"
                inputMode="decimal"
                value={qty1Raw}
                onChange={(e) => {
                  setQty1Raw(normalizeNumericInput(e.target.value));
                  if (error) setError(null);
                }}
                placeholder={t.qty1Placeholder}
                autoComplete="off"
                className="w-full h-11 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-emerald-500/25 focus:border-slate-900 dark:focus:border-emerald-500 transition-colors"
              />
            </div>

            <div
              aria-hidden="true"
              className="flex h-11 items-center justify-center text-slate-400 dark:text-slate-500 font-mono text-base select-none"
            >
              ×
            </div>

            <div>
              <label
                htmlFor="entry-qty2-input"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                {t.qty2Label}
              </label>
              <input
                id="entry-qty2-input"
                type="text"
                inputMode="decimal"
                value={qty2Raw}
                onChange={(e) => {
                  setQty2Raw(normalizeNumericInput(e.target.value));
                  if (error) setError(null);
                }}
                placeholder={t.qty2Placeholder}
                autoComplete="off"
                className="w-full h-11 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-emerald-500/25 focus:border-slate-900 dark:focus:border-emerald-500 transition-colors"
              />
            </div>

            <button
              type="submit"
              className="h-11 px-4 sm:px-5 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-sm font-semibold hover:bg-slate-800 dark:hover:bg-emerald-500 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-emerald-500 focus-visible:ring-offset-2 transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{t.addButton}</span>
            </button>
          </div>
        )}

        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={keepName}
                onChange={(e) => setKeepName(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-slate-900 dark:text-emerald-500 focus:ring-slate-900 dark:focus:ring-emerald-500 cursor-pointer"
              />
              <span>{t.keepNameToggle}</span>
            </label>

            <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={keepNumbers}
                onChange={(e) => setKeepNumbers(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-slate-900 dark:text-emerald-500 focus:ring-slate-900 dark:focus:ring-emerald-500 cursor-pointer"
              />
              <span>{t.keepNumbersToggle}</span>
            </label>
          </div>

          {preview ? (
            <div className="font-mono tabular-nums text-slate-700 dark:text-slate-300 flex items-center gap-2 flex-wrap">
              <span className="font-sans text-slate-500 dark:text-slate-400">
                {t.previewLabel}:
              </span>
              <span>
                {formatCleanNumber(preview.q1)} × {formatCleanNumber(preview.q2)} ={' '}
                <strong className="text-slate-900 dark:text-white">
                  {formatCleanNumber(preview.bricks)}
                </strong>
              </span>
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                = {formatCleanNumber(preview.amount)} {t.currencyUnit}
              </span>
            </div>
          ) : (
            <p className="text-slate-400 dark:text-slate-500">{t.formulaNote}</p>
          )}
        </div>

        {error && (
          <p role="alert" className="mt-2.5 text-xs font-medium text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
      </form>
    </section>
  );
};
