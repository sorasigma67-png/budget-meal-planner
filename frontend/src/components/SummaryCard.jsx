import { AlertTriangle, CheckCircle2 } from 'lucide-react';

function getBudgetColor(cost, budget) {
  if (budget <= 0) return { bar: 'bg-rose-500', text: 'text-rose-400' };
  if (cost <= budget) return { bar: 'bg-emerald-500', text: 'text-emerald-400' };
  if (cost <= budget * 1.1) return { bar: 'bg-amber-500', text: 'text-amber-400' };
  return { bar: 'bg-rose-500', text: 'text-rose-400' };
}

function getProteinColor(protein, target) {
  if (target <= 0) return { bar: 'bg-emerald-500', text: 'text-emerald-400' };
  const ratio = protein / target;
  if (ratio >= 0.92) return { bar: 'bg-emerald-500', text: 'text-emerald-400' };
  if (ratio >= 0.75) return { bar: 'bg-amber-500', text: 'text-amber-400' };
  return { bar: 'bg-rose-500', text: 'text-rose-400' };
}

function getCaloriesColor(calories, target) {
  if (target <= 0) return { bar: 'bg-emerald-500', text: 'text-emerald-400' };
  const diffRatio = Math.abs(calories - target) / target;
  if (diffRatio <= 0.12) return { bar: 'bg-emerald-500', text: 'text-emerald-400' };
  return { bar: 'bg-amber-500', text: 'text-amber-400' };
}

function ProgressRow({ label, valueText, subText, percent, barClass, textClass }) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-[#949CAE] font-medium">{label}</span>
        <div className="tabular-nums flex items-baseline gap-1.5">
          <span className={`font-semibold text-sm ${textClass}`}>{valueText}</span>
          {subText && <span className="text-[#6B7280]">{subText}</span>}
        </div>
      </div>
      <div className="h-1.5 w-full rounded-full bg-[#222733] overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barClass}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

export default function SummaryCard({ totals, settings, hint }) {
  const budget = Math.max(0, Number(settings.budget) || 0);
  const targetProtein = Math.max(0, Number(settings.targetProtein) || 0);
  const targetCalories = Math.max(0, Number(settings.targetCalories) || 0);

  // Reference macro estimates derived from target calories & protein
  const targetFat = Math.max(40, Math.round((targetCalories * 0.28) / 9));
  const targetCarbs = Math.max(
    80,
    Math.round(Math.max(0, targetCalories - targetProtein * 4 - targetFat * 9) / 4)
  );

  const budgetColor = getBudgetColor(totals.cost, budget);
  const proteinColor = getProteinColor(totals.protein, targetProtein);
  const caloriesColor = getCaloriesColor(totals.calories, targetCalories);

  const budgetPct = budget > 0 ? (totals.cost / budget) * 100 : 100;
  const proteinPct = targetProtein > 0 ? (totals.protein / targetProtein) * 100 : 100;
  const caloriesPct = targetCalories > 0 ? (totals.calories / targetCalories) * 100 : 100;
  const fatPct = targetFat > 0 ? (totals.fat / targetFat) * 100 : 0;
  const carbsPct = targetCarbs > 0 ? (totals.carbs / targetCarbs) * 100 : 0;

  const isOverBudget = totals.cost > budget;

  return (
    <section className="rounded-xl bg-[#171A21] border border-[#262B36] p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-tight text-[#E6EAF2]">
          Сводка за день
        </h2>
        {!hint ? (
          <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            В рамках цели
          </span>
        ) : (
          <span
            className={`inline-flex items-center gap-1 text-xs ${
              isOverBudget ? 'text-rose-400' : 'text-amber-400'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            {isOverBudget ? 'Превышен бюджет' : 'Дефицит белка'}
          </span>
        )}
      </div>

      <div className="space-y-3">
        <ProgressRow
          label="Потрачено / Бюджет"
          valueText={`${totals.cost} ₽`}
          subText={`/ ${budget} ₽`}
          percent={budgetPct}
          barClass={budgetColor.bar}
          textClass={budgetColor.text}
        />

        <ProgressRow
          label="Белки"
          valueText={`${totals.protein} г`}
          subText={`/ ${targetProtein} г`}
          percent={proteinPct}
          barClass={proteinColor.bar}
          textClass={proteinColor.text}
        />

        <ProgressRow
          label="Калории"
          valueText={`${totals.calories} ккал`}
          subText={`/ ${targetCalories}`}
          percent={caloriesPct}
          barClass={caloriesColor.bar}
          textClass={caloriesColor.text}
        />

        <div className="grid grid-cols-2 gap-3 pt-1">
          <ProgressRow
            label="Жиры"
            valueText={`${totals.fat} г`}
            subText={`~${targetFat} г`}
            percent={fatPct}
            barClass="bg-slate-400"
            textClass="text-[#E6EAF2]"
          />
          <ProgressRow
            label="Углеводы"
            valueText={`${totals.carbs} г`}
            subText={`~${targetCarbs} г`}
            percent={carbsPct}
            barClass="bg-slate-400"
            textClass="text-[#E6EAF2]"
          />
        </div>
      </div>

      {hint && (
        <div
          className={`rounded-lg border px-3 py-2.5 text-xs leading-relaxed flex gap-2 items-start ${
            isOverBudget
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
          }`}
        >
          <AlertTriangle
            className={`w-4 h-4 shrink-0 mt-0.5 ${
              isOverBudget ? 'text-rose-400' : 'text-amber-400'
            }`}
          />
          <span>{hint}</span>
        </div>
      )}
    </section>
  );
}
