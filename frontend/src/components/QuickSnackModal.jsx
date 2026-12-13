import { useMemo, useState } from 'react';
import { Check, Plus, ShoppingBag, Sparkles, Trash2, X } from 'lucide-react';
import { QUICK_SNACK_COMBOS } from '../data/meals.js';
import { PRODUCTS, PRODUCTS_BY_ID } from '../data/products.js';
import { calcMealNutrition } from '../utils/nutrition.js';

export default function QuickSnackModal({
  open,
  onClose,
  onAddSnack,
  effectivePrices,
  totals,
  settings,
}) {
  const [mode, setMode] = useState('combos'); // 'combos' | 'custom'
  const [fitDay, setFitDay] = useState(false);
  const [customItems, setCustomItems] = useState([
    { productId: 'cottage_cheese_5', grams: 200 },
    { productId: 'banana', grams: 120 },
  ]);

  const remaining = useMemo(() => {
    const budget = Math.max(0, Number(settings.budget) || 0);
    const targetProtein = Math.max(0, Number(settings.targetProtein) || 0);
    const targetCalories = Math.max(0, Number(settings.targetCalories) || 0);
    const targetFat = Math.max(0, Number(settings.targetFat) || 0);
    const targetCarbs = Math.max(0, Number(settings.targetCarbs) || 0);

    return {
      budget: Math.round(budget - totals.cost),
      protein: Math.round(targetProtein - totals.protein),
      calories: Math.round(targetCalories - totals.calories),
      fat: Math.round(targetFat - totals.fat),
      carbs: Math.round(targetCarbs - totals.carbs),
    };
  }, [totals, settings]);

  const evaluatedCombos = useMemo(() => {
    return QUICK_SNACK_COMBOS.map((combo) => {
      const stats = calcMealNutrition(combo, PRODUCTS_BY_ID, effectivePrices, 1);
      const fitsBudget = remaining.budget >= 0 && stats.cost <= remaining.budget + 25;
      const helpsProtein = remaining.protein >= 8 && stats.protein >= Math.min(12, remaining.protein * 0.45);
      const helpsCalories = remaining.calories >= 150 && stats.calories <= remaining.calories + 120;
      const closesRemainder = fitsBudget && (helpsProtein || helpsCalories);

      return {
        ...combo,
        stats,
        closesRemainder,
      };
    }).sort((a, b) => Number(b.closesRemainder) - Number(a.closesRemainder));
  }, [effectivePrices, remaining]);

  const customPreview = useMemo(() => {
    const valid = customItems.filter(
      (i) => i.productId && Number(i.grams) > 0 && PRODUCTS_BY_ID[i.productId]
    );
    if (valid.length === 0) {
      return { cost: 0, protein: 0, fat: 0, carbs: 0, calories: 0, valid: [] };
    }
    const stats = calcMealNutrition(
      { ingredients: valid },
      PRODUCTS_BY_ID,
      effectivePrices,
      1
    );
    return { ...stats, valid };
  }, [customItems, effectivePrices]);

  if (!open) return null;

  const updateRow = (idx, patch) => {
    setCustomItems((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const addRow = () => {
    if (customItems.length >= 3) return;
    const unused = PRODUCTS.find((p) => !customItems.some((i) => i.productId === p.id));
    const prod = unused ?? PRODUCTS[0];
    setCustomItems((prev) => [
      ...prev,
      { productId: prod.id, grams: prod.unitWeight ?? Math.min(200, prod.packWeightGrams) },
    ]);
  };

  const removeRow = (idx) => {
    if (customItems.length <= 1) return;
    setCustomItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handlePickCombo = (combo) => {
    onAddSnack(
      {
        id: `snack_store_${Date.now().toString(36)}`,
        name: combo.name,
        category: 'snack',
        equipment: ['none'],
        prepMinutes: 2,
        ingredients: combo.ingredients.map((i) => ({ ...i, scalable: false })),
        shortSteps: [combo.subtitle || 'Без готовки — готово сразу из магазина.'],
        isStoreSnack: true,
        locked: true,
        scale: 1,
      },
      fitDay
    );
    onClose();
  };

  const handleAddCustom = () => {
    if (customPreview.valid.length === 0) return;
    const title = customPreview.valid
      .map((i) => `${PRODUCTS_BY_ID[i.productId]?.name} (${Math.round(i.grams)} г)`)
      .join(' + ');

    onAddSnack(
      {
        id: `snack_store_${Date.now().toString(36)}`,
        name: title,
        category: 'snack',
        equipment: ['none'],
        prepMinutes: 2,
        ingredients: customPreview.valid.map((i) => ({
          productId: i.productId,
          grams: Math.round(Number(i.grams)),
          scalable: false,
        })),
        shortSteps: ['Собрано на ходу без готовки.'],
        isStoreSnack: true,
        locked: true,
        scale: 1,
      },
      fitDay
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Перекус из магазина"
    >
      <div className="w-full sm:max-w-lg max-h-[90vh] flex flex-col rounded-t-2xl sm:rounded-xl bg-[#171A21] border border-[#262B36] overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-[#262B36] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-emerald-400" />
            <h2 className="text-base font-semibold text-[#E6EAF2]">
              Перекус из магазина (без готовки)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#949CAE] hover:text-[#E6EAF2] hover:bg-[#222733] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Remaining today + mode tabs + fit-day option */}
        <div className="px-4 py-3 border-b border-[#262B36]/80 space-y-2.5 bg-[#13161C]">
          <div className="text-[11px] text-[#949CAE] tabular-nums flex flex-wrap gap-x-3 gap-y-1">
            <span>Остаток на сегодня:</span>
            <span className={remaining.budget >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              {remaining.budget} ₽
            </span>
            <span>Б {remaining.protein} г</span>
            <span>Ж {remaining.fat} г</span>
            <span>У {remaining.carbs} г</span>
            <span>{remaining.calories} ккал</span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#0F1115] border border-[#262B36] p-1">
            <button
              type="button"
              onClick={() => setMode('combos')}
              className={`rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                mode === 'combos'
                  ? 'bg-[#222733] text-emerald-400'
                  : 'text-[#949CAE] hover:text-[#E6EAF2]'
              }`}
            >
              Готовые комбо ({QUICK_SNACK_COMBOS.length})
            </button>
            <button
              type="button"
              onClick={() => setMode('custom')}
              className={`rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                mode === 'custom'
                  ? 'bg-[#222733] text-emerald-400'
                  : 'text-[#949CAE] hover:text-[#E6EAF2]'
              }`}
            >
              Собрать на ходу (1–3)
            </button>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={fitDay}
              onChange={(e) => setFitDay(e.target.checked)}
              className="sr-only"
            />
            <span
              className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                fitDay
                  ? 'bg-emerald-500 border-emerald-500 text-[#0B0D10]'
                  : 'bg-[#0F1115] border-[#373E4D]'
              }`}
            >
              {fitDay && <Check className="w-3 h-3 stroke-[3]" />}
            </span>
            <span className="inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              Подогнать остальной день под этот перекус
            </span>
          </label>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {mode === 'combos' ? (
            evaluatedCombos.map((combo) => (
              <button
                key={combo.id}
                type="button"
                onClick={() => handlePickCombo(combo)}
                className="w-full text-left rounded-xl bg-[#0F1115] border border-[#262B36] hover:border-emerald-500/50 p-3 space-y-1.5 transition-colors cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-medium text-[#E6EAF2]">
                        {combo.name}
                      </span>
                      {combo.closesRemainder && (
                        <span className="rounded bg-emerald-500/15 border border-emerald-500/35 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          Закроет остаток
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#949CAE]">{combo.subtitle}</p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-[#E6EAF2] tabular-nums">
                    {combo.stats.cost} ₽
                  </span>
                </div>

                <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] tabular-nums">
                  <span className="text-emerald-400 font-semibold">
                    Б {combo.stats.protein} г
                  </span>
                  <span className="text-[#949CAE]">Ж {combo.stats.fat} г</span>
                  <span className="text-[#949CAE]">У {combo.stats.carbs} г</span>
                  <span className="text-[#CBD5E1]">{combo.stats.calories} ккал</span>
                </div>
              </button>
            ))
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#949CAE]">Выберите 1–3 продукта:</span>
                {customItems.length < 3 && (
                  <button
                    type="button"
                    onClick={addRow}
                    className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Еще продукт
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {customItems.map((row, idx) => {
                  const prod = PRODUCTS_BY_ID[row.productId] ?? PRODUCTS[0];
                  return (
                    <div
                      key={idx}
                      className="rounded-lg bg-[#0F1115] border border-[#262B36] p-2.5 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <select
                          value={row.productId}
                          onChange={(e) => {
                            const nextProd = PRODUCTS_BY_ID[e.target.value];
                            updateRow(idx, {
                              productId: e.target.value,
                              grams:
                                nextProd?.unitWeight ??
                                Math.min(200, nextProd?.packWeightGrams || 100),
                            });
                          }}
                          className="flex-1 min-w-0 rounded-lg bg-[#171A21] border border-[#262B36] px-2.5 py-1.5 text-xs text-[#E6EAF2]"
                        >
                          {PRODUCTS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>

                        <div className="relative w-22 shrink-0">
                          <input
                            type="number"
                            min={1}
                            max={2000}
                            value={row.grams}
                            onChange={(e) => updateRow(idx, { grams: e.target.value })}
                            className="w-full rounded-lg bg-[#171A21] border border-[#262B36] px-2 py-1.5 pr-6 text-xs text-right text-[#E6EAF2] tabular-nums"
                          />
                          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-[#6B7280] pointer-events-none">
                            г
                          </span>
                        </div>

                        {customItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeRow(idx)}
                            className="p-1.5 text-[#949CAE] hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => updateRow(idx, { grams: prod.packWeightGrams })}
                          className="rounded bg-[#171A21] border border-[#262B36] px-2 py-0.5 text-[#949CAE] hover:text-[#E6EAF2] cursor-pointer"
                        >
                          1 уп ({prod.packWeightGrams} г)
                        </button>
                        {prod.unitWeight && (
                          <button
                            type="button"
                            onClick={() => updateRow(idx, { grams: prod.unitWeight })}
                            className="rounded bg-[#171A21] border border-[#262B36] px-2 py-0.5 text-[#949CAE] hover:text-[#E6EAF2] cursor-pointer"
                          >
                            1 шт ({prod.unitWeight} г)
                          </button>
                        )}
                        {[100, 150].map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => updateRow(idx, { grams: g })}
                            className="rounded bg-[#171A21] border border-[#262B36] px-2 py-0.5 text-[#949CAE] hover:text-[#E6EAF2] cursor-pointer"
                          >
                            {g} г
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-lg bg-[#0F1115] border border-[#262B36] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                <span className="text-[#949CAE]">Итого за перекус:</span>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-emerald-400 font-semibold">
                    Б {customPreview.protein} г
                  </span>
                  <span className="text-[#949CAE]">Ж {customPreview.fat} г</span>
                  <span className="text-[#949CAE]">У {customPreview.carbs} г</span>
                  <span className="text-[#E6EAF2]">{customPreview.calories} ккал</span>
                  <span className="text-[#E6EAF2] font-semibold">{customPreview.cost} ₽</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleAddCustom}
                disabled={customPreview.valid.length === 0}
                className="w-full rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#0B0D10] py-2.5 px-4 text-xs font-semibold cursor-pointer"
              >
                Добавить в рацион
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
