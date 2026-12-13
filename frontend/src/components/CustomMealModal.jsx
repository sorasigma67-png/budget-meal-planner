import { useMemo, useState } from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { CATEGORIES, CATEGORY_LABELS, EQUIPMENT_OPTIONS } from '../data/meals.js';
import { PRODUCTS, PRODUCTS_BY_ID } from '../data/products.js';
import { calcMealNutrition } from '../utils/nutrition.js';

export default function CustomMealModal({ open, onClose, onCreate, customPrices }) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('lunch');
  const [equipment, setEquipment] = useState(['stove']);
  const [prepMinutes, setPrepMinutes] = useState(15);
  const [ingredients, setIngredients] = useState([
    { productId: 'chicken_fillet', grams: 150, scalable: true },
    { productId: 'buckwheat', grams: 80, scalable: true },
  ]);
  const [stepsText, setStepsText] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const previewStats = useMemo(() => {
    const validIngs = ingredients.filter(
      (i) => i.productId && Number(i.grams) > 0 && PRODUCTS_BY_ID[i.productId]
    );
    if (validIngs.length === 0) {
      return { cost: 0, protein: 0, fat: 0, carbs: 0, calories: 0 };
    }
    return calcMealNutrition(
      { ingredients: validIngs },
      PRODUCTS_BY_ID,
      customPrices,
      1
    );
  }, [ingredients, customPrices]);

  if (!open) return null;

  const toggleEq = (id) => {
    setEquipment((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const addIngredientRow = () => {
    const unused = PRODUCTS.find(
      (p) => !ingredients.some((i) => i.productId === p.id)
    );
    setIngredients((prev) => [
      ...prev,
      { productId: unused?.id ?? PRODUCTS[0].id, grams: 100, scalable: true },
    ]);
  };

  const updateIngredient = (idx, patch) => {
    setIngredients((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
  };

  const removeIngredient = (idx) => {
    setIngredients((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError('Введите название блюда (минимум 2 символа).');
      return;
    }

    const cleanedIngs = ingredients
      .map((i) => ({
        productId: i.productId,
        grams: Math.round(Number(i.grams) || 0),
        scalable: Boolean(i.scalable),
      }))
      .filter((i) => i.grams > 0 && PRODUCTS_BY_ID[i.productId]);

    if (cleanedIngs.length === 0) {
      setError('Добавьте хотя бы один продукт с граммовкой больше 0.');
      return;
    }

    const steps = stepsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    setError('');
    setSubmitting(true);
    try {
      await onCreate({
        name: trimmedName,
        category,
        equipment,
        prepMinutes: Math.max(1, Math.min(180, Math.round(Number(prepMinutes) || 10))),
        ingredients: cleanedIngs,
        shortSteps: steps.length > 0 ? steps : ['Собери и приготовь выбранные продукты.'],
      });
      setName('');
      setStepsText('');
      onClose();
    } catch (err) {
      setError(err?.message || 'Не удалось сохранить блюдо.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Добавить свое блюдо"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl bg-[#171A21] border border-[#262B36] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#E6EAF2]">Новое блюдо</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#949CAE] hover:text-[#E6EAF2] hover:bg-[#222733] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1">
            <span className="text-xs text-[#949CAE]">Название</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Например: Омлет с фасолью и сыром"
              className="w-full rounded-lg bg-[#0F1115] border border-[#262B36] px-3 py-2 text-sm text-[#E6EAF2] placeholder:text-[#6B7280] focus:outline-none focus:border-emerald-500/60"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs text-[#949CAE]">Категория</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg bg-[#0F1115] border border-[#262B36] px-3 py-2 text-sm text-[#E6EAF2] focus:outline-none focus:border-emerald-500/60"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-[#949CAE]">Время (мин)</span>
              <input
                type="number"
                min={1}
                max={180}
                value={prepMinutes}
                onChange={(e) => setPrepMinutes(e.target.value)}
                className="w-full rounded-lg bg-[#0F1115] border border-[#262B36] px-3 py-2 text-sm text-[#E6EAF2] tabular-nums focus:outline-none focus:border-emerald-500/60"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs text-[#949CAE]">Техника</span>
            <div className="flex flex-wrap gap-1.5">
              {EQUIPMENT_OPTIONS.map((opt) => {
                const active = equipment.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleEq(opt.id)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#222733] border-emerald-500/50 text-[#E6EAF2]'
                        : 'bg-[#0F1115] border-[#262B36] text-[#949CAE]'
                    }`}
                  >
                    {active && <Check className="w-3 h-3 text-emerald-400" />}
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#949CAE]">Ингредиенты</span>
              <button
                type="button"
                onClick={addIngredientRow}
                className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Добавить продукт
              </button>
            </div>

            <div className="space-y-2">
              {ingredients.map((row, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    value={row.productId}
                    onChange={(e) => updateIngredient(idx, { productId: e.target.value })}
                    className="flex-1 min-w-0 rounded-lg bg-[#0F1115] border border-[#262B36] px-2.5 py-1.5 text-xs text-[#E6EAF2] focus:outline-none focus:border-emerald-500/60"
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
                      max={3000}
                      value={row.grams}
                      onChange={(e) => updateIngredient(idx, { grams: e.target.value })}
                      className="w-full rounded-lg bg-[#0F1115] border border-[#262B36] px-2 py-1.5 pr-6 text-xs text-right text-[#E6EAF2] tabular-nums focus:outline-none focus:border-emerald-500/60"
                    />
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-[#6B7280] pointer-events-none">
                      г
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeIngredient(idx)}
                    disabled={ingredients.length <= 1}
                    title="Удалить ингредиент"
                    className="p-1.5 rounded-lg text-[#949CAE] hover:text-rose-400 disabled:opacity-30 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-xs text-[#949CAE]">
              Шаги приготовления (опционально, по строке на шаг)
            </span>
            <textarea
              rows={2}
              value={stepsText}
              onChange={(e) => setStepsText(e.target.value)}
              placeholder="1. Нарезать и смешать..."
              className="w-full rounded-lg bg-[#0F1115] border border-[#262B36] px-3 py-2 text-xs text-[#E6EAF2] placeholder:text-[#6B7280] focus:outline-none focus:border-emerald-500/60"
            />
          </label>

          {/* Auto-calculated preview */}
          <div className="rounded-lg bg-[#0F1115] border border-[#262B36] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
            <span className="text-[#949CAE]">Авторасчет порции:</span>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-emerald-400 font-semibold">Б {previewStats.protein} г</span>
              <span className="text-[#949CAE]">Ж {previewStats.fat} г</span>
              <span className="text-[#949CAE]">У {previewStats.carbs} г</span>
              <span className="text-[#E6EAF2]">{previewStats.calories} ккал</span>
              <span className="text-[#E6EAF2] font-semibold">{previewStats.cost} ₽</span>
            </div>
          </div>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-[#0F1115] border border-[#262B36] px-3.5 py-2 text-xs font-medium text-[#949CAE] hover:text-[#E6EAF2] cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#0B0D10] px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              {submitting ? 'Сохранение...' : 'Сохранить блюдо'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
