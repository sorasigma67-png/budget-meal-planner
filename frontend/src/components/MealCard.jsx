import { useState } from 'react';
import {
  Ban,
  ChevronDown,
  ChevronUp,
  Clock,
  Lock,
  RefreshCw,
  Trash2,
  Unlock,
} from 'lucide-react';
import { CATEGORY_LABELS, EQUIPMENT_LABELS, SCALES } from '../data/meals.js';
import { calcMealNutrition } from '../utils/nutrition.js';

export default function MealCard({
  category,
  slot,
  meal,
  productsById,
  customPrices,
  batchDays = 1,
  onToggleLock,
  onReplace,
  onChangeScale,
  onBlacklist,
  onDeleteCustomMeal,
}) {
  const [expanded, setExpanded] = useState(false);

  if (!meal || !slot) return null;

  const scale = slot.scale ?? 1;
  const stats = calcMealNutrition(meal, productsById, customPrices, scale);
  const equipmentText = meal.equipment.map((eq) => EQUIPMENT_LABELS[eq] ?? eq).join(' / ');
  const isBatchSlot = batchDays > 1 && (category === 'lunch' || category === 'dinner');

  return (
    <article
      className={`rounded-xl bg-[#171A21] border transition-colors p-4 space-y-3 ${
        slot.locked ? 'border-emerald-500/45' : 'border-[#262B36]'
      }`}
    >
      {/* Top row: Category + Title + Price */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              {CATEGORY_LABELS[category]}
            </span>
            <span className="text-xs text-[#6B7280]">•</span>
            <span className="inline-flex items-center gap-1 text-xs text-[#949CAE]">
              <Clock className="w-3 h-3" />
              {meal.prepMinutes} мин
            </span>
            {isBatchSlot && (
              <span className="rounded bg-emerald-500/10 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                На {batchDays} дня
              </span>
            )}
            {meal.isCustom && (
              <span className="rounded bg-[#222733] border border-[#373E4D] px-1.5 py-0.5 text-[10px] font-medium text-[#CBD5E1]">
                Свое
              </span>
            )}
          </div>
          <h3 className="text-base font-semibold text-[#E6EAF2] leading-snug">
            {meal.name}
          </h3>
        </div>

        <div className="shrink-0 text-right">
          <div className="text-base font-semibold text-[#E6EAF2] tabular-nums">
            {stats.cost} ₽
          </div>
          <div className="text-[11px] text-[#949CAE]">{equipmentText}</div>
        </div>
      </div>

      {/* Macros + Portion scale */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums">
          <span className="text-emerald-400 font-semibold">Б {stats.protein} г</span>
          <span className="text-[#949CAE]">Ж {stats.fat} г</span>
          <span className="text-[#949CAE]">У {stats.carbs} г</span>
          <span className="text-[#E6EAF2] font-medium">{stats.calories} ккал</span>
        </div>

        <div
          className="inline-flex items-center rounded-lg bg-[#0F1115] border border-[#262B36] p-0.5"
          role="group"
          aria-label="Размер порции"
        >
          {SCALES.map((s) => {
            const active = scale === s;
            return (
              <button
                key={s}
                type="button"
                onClick={() => onChangeScale(category, s)}
                className={`px-2 py-0.5 text-[11px] font-medium rounded-md tabular-nums transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#222733] text-emerald-400'
                    : 'text-[#949CAE] hover:text-[#E6EAF2]'
                }`}
              >
                {s}x
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer actions + recipe toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#262B36]/80">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 text-xs text-[#949CAE] hover:text-[#E6EAF2] transition-colors cursor-pointer"
        >
          {expanded ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              Скрыть рецепт
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              Рецепт и состав
            </>
          )}
        </button>

        <div className="flex items-center gap-1.5">
          {meal.isCustom && onDeleteCustomMeal && (
            <button
              type="button"
              onClick={() => onDeleteCustomMeal(meal.id, category)}
              title="Удалить свое блюдо"
              className="p-1.5 rounded-lg bg-[#0F1115] border border-[#262B36] text-[#949CAE] hover:text-rose-400 hover:border-rose-500/40 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onBlacklist?.(meal.id, category)}
            title="Не предлагать это блюдо"
            aria-label="Не предлагать"
            className="p-1.5 rounded-lg bg-[#0F1115] border border-[#262B36] text-[#949CAE] hover:text-rose-400 hover:border-rose-500/40 transition-colors cursor-pointer"
          >
            <Ban className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onToggleLock(category)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              slot.locked
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-[#0F1115] border-[#262B36] text-[#949CAE] hover:text-[#E6EAF2] hover:border-[#373E4D]'
            }`}
          >
            {slot.locked ? (
              <>
                <Lock className="w-3.5 h-3.5" />
                Закреплено
              </>
            ) : (
              <>
                <Unlock className="w-3.5 h-3.5" />
                Закрепить
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onReplace(category)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F1115] border border-[#262B36] px-2.5 py-1.5 text-xs font-medium text-[#E6EAF2] hover:border-[#373E4D] hover:bg-[#1E232D] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#949CAE]" />
            Заменить
          </button>
        </div>
      </div>

      {/* Expandable mini-recipe */}
      {expanded && (
        <div className="pt-2 border-t border-[#262B36]/60 space-y-3 text-xs">
          <div>
            <div className="text-[#949CAE] font-medium mb-1.5">
              Продукты {scale !== 1 ? `(порция ${scale}x)` : ''}
              {isBatchSlot ? ` · на ${batchDays} дня (×${batchDays})` : ''}:
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[#D1D6E0]">
              {stats.ingredients.map((ing) => (
                <li
                  key={ing.productId}
                  className="flex items-center justify-between gap-2 rounded bg-[#0F1115]/70 px-2 py-1"
                >
                  <span className="truncate">{ing.name}</span>
                  <span className="shrink-0 tabular-nums text-[#949CAE]">
                    {isBatchSlot
                      ? `${ing.grams} г (×${batchDays} = ${ing.grams * batchDays} г)`
                      : `${ing.grams} г · ${Math.round(ing.cost)} ₽`}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <div className="text-[#949CAE] font-medium mb-1">Приготовление:</div>
            <ol className="space-y-1 list-decimal list-inside text-[#D1D6E0] leading-relaxed">
              {meal.shortSteps.map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </article>
  );
}
