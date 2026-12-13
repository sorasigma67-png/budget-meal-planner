import { useState, useEffect, useRef } from 'react';
import {
  Ban,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { EQUIPMENT_OPTIONS } from '../data/meals.js';

function NumberField({ label, unit, value, min, max, onCommit }) {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const handleChange = (e) => {
    const raw = e.target.value;
    setDraft(raw);
    const parsed = Number(raw);
    if (raw !== '' && Number.isFinite(parsed) && parsed >= 0) {
      onCommit(Math.min(max, Math.round(parsed)));
    }
  };

  const handleBlur = () => {
    const parsed = Number(draft);
    const safe =
      draft === '' || !Number.isFinite(parsed)
        ? value
        : Math.max(min, Math.min(max, Math.round(parsed)));
    setDraft(String(safe));
    onCommit(safe);
  };

  return (
    <label className="block space-y-1">
      <span className="text-xs text-[#949CAE]">{label}</span>
      <div className="relative flex items-center">
        <input
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={draft}
          onChange={handleChange}
          onBlur={handleBlur}
          className="w-full rounded-lg bg-[#0F1115] border border-[#262B36] px-3 py-2 pr-12 text-sm text-[#E6EAF2] tabular-nums focus:outline-none focus:border-emerald-500/60 transition-colors"
        />
        <span className="absolute right-3 text-xs text-[#6B7280] pointer-events-none">
          {unit}
        </span>
      </div>
    </label>
  );
}

export default function ParametersPanel({
  settings,
  onUpdateSettings,
  onGenerate,
  onOpenBjuCalculator,
  blacklistedMealIds = [],
  mealsById = {},
  onRestoreBlacklisted,
  onRestoreAllBlacklisted,
  onExportData,
  onImportData,
}) {
  const [blacklistOpen, setBlacklistOpen] = useState(false);
  const [transferMsg, setTransferMsg] = useState('');
  const fileInputRef = useRef(null);

  const handleImportChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      onImportData?.(parsed);
      setTransferMsg('Данные импортированы');
    } catch {
      setTransferMsg('Некорректный JSON-файл');
    }
    setTimeout(() => setTransferMsg(''), 3000);
  };

  const toggleEquipment = (id) => {
    if (id === 'none') return;
    const exists = settings.equipment.includes(id);
    const next = exists
      ? settings.equipment.filter((item) => item !== id)
      : [...settings.equipment, id];
    onUpdateSettings({ equipment: next });
  };

  const prepMode = settings.prepMode === 'batch' ? 'batch' : 'daily';
  const batchDays = settings.batchDays === 3 ? 3 : 2;

  return (
    <section className="rounded-xl bg-[#171A21] border border-[#262B36] p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight text-[#E6EAF2]">
          Параметры подбора
        </h2>
        <button
          type="button"
          onClick={onOpenBjuCalculator}
          className="inline-flex items-center gap-1 rounded-lg bg-[#0F1115] border border-[#262B36] px-2.5 py-1 text-[11px] font-medium text-emerald-400 hover:border-emerald-500/50 transition-colors cursor-pointer"
        >
          <Calculator className="w-3.5 h-3.5" />
          Рассчитать БЖУ
        </button>
      </div>

      <div className="space-y-3">
        <NumberField
          label="Дневной бюджет"
          unit="₽"
          value={settings.budget}
          min={50}
          max={10000}
          onCommit={(budget) => onUpdateSettings({ budget })}
        />

        <div className="grid grid-cols-2 gap-3">
          <NumberField
            label="Белки"
            unit="г"
            value={settings.targetProtein}
            min={20}
            max={400}
            onCommit={(targetProtein) => onUpdateSettings({ targetProtein })}
          />
          <NumberField
            label="Калории"
            unit="ккал"
            value={settings.targetCalories}
            min={800}
            max={6000}
            onCommit={(targetCalories) => onUpdateSettings({ targetCalories })}
          />
          <NumberField
            label="Жиры"
            unit="г"
            value={settings.targetFat ?? 65}
            min={15}
            max={250}
            onCommit={(targetFat) => onUpdateSettings({ targetFat })}
          />
          <NumberField
            label="Углеводы"
            unit="г"
            value={settings.targetCarbs ?? 260}
            min={20}
            max={700}
            onCommit={(targetCarbs) => onUpdateSettings({ targetCarbs })}
          />
        </div>
      </div>

      {/* Prep mode: daily vs batch cooking */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[#949CAE]">Режим готовки</span>
          {prepMode === 'batch' && (
            <div className="inline-flex rounded-md bg-[#0F1115] border border-[#262B36] p-0.5">
              {[2, 3].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onUpdateSettings({ batchDays: d })}
                  className={`px-2 py-0.5 text-[11px] font-medium rounded cursor-pointer transition-colors ${
                    batchDays === d
                      ? 'bg-[#222733] text-emerald-400'
                      : 'text-[#949CAE] hover:text-[#E6EAF2]'
                  }`}
                >
                  {d} дня
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#0F1115] border border-[#262B36] p-1">
          <button
            type="button"
            onClick={() => onUpdateSettings({ prepMode: 'daily' })}
            className={`rounded-md py-1.5 px-2 text-xs font-medium transition-colors cursor-pointer ${
              prepMode === 'daily'
                ? 'bg-[#222733] text-emerald-400'
                : 'text-[#949CAE] hover:text-[#E6EAF2]'
            }`}
          >
            Разные каждый день
          </button>
          <button
            type="button"
            onClick={() => onUpdateSettings({ prepMode: 'batch' })}
            className={`rounded-md py-1.5 px-2 text-xs font-medium transition-colors cursor-pointer ${
              prepMode === 'batch'
                ? 'bg-[#222733] text-emerald-400'
                : 'text-[#949CAE] hover:text-[#E6EAF2]'
            }`}
          >
            С запасом (2–3 дня)
          </button>
        </div>

        {prepMode === 'batch' && (
          <p className="text-[11px] text-[#6B7280] leading-snug">
            Обед и ужин закрепляются на {batchDays} дня, чтобы готовить сразу с запасом.
          </p>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-[#949CAE]">Доступная техника</span>
          <span className="text-[11px] text-[#6B7280]">Без готовки — всегда</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {EQUIPMENT_OPTIONS.map((opt) => {
            const isBaseline = opt.id === 'none';
            const active = isBaseline || settings.equipment.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => toggleEquipment(opt.id)}
                disabled={isBaseline}
                title={isBaseline ? 'Блюда без готовки доступны всегда' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  isBaseline
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 cursor-default'
                    : active
                      ? 'bg-[#222733] border-emerald-500/50 text-[#E6EAF2] hover:border-emerald-400 cursor-pointer'
                      : 'bg-[#0F1115] border-[#262B36] text-[#949CAE] hover:text-[#E6EAF2] hover:border-[#373E4D] cursor-pointer'
                }`}
              >
                {active && <Check className="w-3 h-3 text-emerald-400" />}
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={onGenerate}
        className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 active:bg-emerald-600 text-[#0B0D10] font-semibold text-sm py-2.5 px-4 transition-colors cursor-pointer"
      >
        <Sparkles className="w-4 h-4" />
        Собрать рацион
      </button>

      {blacklistedMealIds.length > 0 && (
        <div className="pt-2 border-t border-[#262B36]/80 space-y-2">
          <button
            type="button"
            onClick={() => setBlacklistOpen((v) => !v)}
            className="w-full flex items-center justify-between text-xs text-[#949CAE] hover:text-[#E6EAF2] cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <Ban className="w-3.5 h-3.5 text-rose-400" />
              Скрытые блюда ({blacklistedMealIds.length})
            </span>
            {blacklistOpen ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          {blacklistOpen && (
            <div className="space-y-1.5 pt-1">
              {blacklistedMealIds.map((id) => {
                const meal = mealsById[id];
                return (
                  <div
                    key={id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[#0F1115] border border-[#262B36] px-2.5 py-1.5 text-xs"
                  >
                    <span className="truncate text-[#CBD5E1]">
                      {meal?.name || id}
                    </span>
                    <button
                      type="button"
                      onClick={() => onRestoreBlacklisted?.(id)}
                      className="shrink-0 text-[11px] text-emerald-400 hover:text-emerald-300 cursor-pointer"
                    >
                      Вернуть
                    </button>
                  </div>
                );
              })}
              {blacklistedMealIds.length > 1 && (
                <button
                  type="button"
                  onClick={onRestoreAllBlacklisted}
                  className="inline-flex items-center gap-1 text-[11px] text-[#949CAE] hover:text-[#E6EAF2] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Вернуть все блюда
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Export / Import JSON */}
      <div className="pt-2 border-t border-[#262B36]/80 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[#949CAE]">Перенос данных (JSON)</span>
          {transferMsg && (
            <span className="text-[11px] text-emerald-400">{transferMsg}</span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              onExportData?.();
              setTransferMsg('Файл сохранен');
              setTimeout(() => setTransferMsg(''), 2500);
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F1115] border border-[#262B36] px-2.5 py-1.5 text-xs font-medium text-[#E6EAF2] hover:border-[#373E4D] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            Экспорт JSON
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F1115] border border-[#262B36] px-2.5 py-1.5 text-xs font-medium text-[#E6EAF2] hover:border-[#373E4D] transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-[#949CAE]" />
            Импорт JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportChange}
            className="hidden"
          />
        </div>
      </div>
    </section>
  );
}
