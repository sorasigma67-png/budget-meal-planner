import { useMemo, useState } from 'react';
import { Calculator, X } from 'lucide-react';
import { calculateBjuNorm } from '../utils/nutrition.js';

export default function BjuCalculatorModal({ open, onClose, onApply }) {
  const [sex, setSex] = useState('male');
  const [age, setAge] = useState(25);
  const [weightKg, setWeightKg] = useState(75);
  const [heightCm, setHeightCm] = useState(178);
  const [activity, setActivity] = useState('medium');
  const [goal, setGoal] = useState('maintain');

  const norm = useMemo(
    () => calculateBjuNorm({ sex, age, weightKg, heightCm, activity, goal }),
    [sex, age, weightKg, heightCm, activity, goal]
  );

  if (!open) return null;

  const handleApply = () => {
    onApply(norm);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Калькулятор нормы БЖУ"
    >
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-xl bg-[#171A21] border border-[#262B36] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-emerald-400" />
            <h2 className="text-base font-semibold text-[#E6EAF2]">
              Расчет нормы БЖУ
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

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#0F1115] border border-[#262B36] p-1">
            {[
              { id: 'male', label: 'Мужской' },
              { id: 'female', label: 'Женский' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSex(opt.id)}
                className={`rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  sex === opt.id
                    ? 'bg-[#222733] text-emerald-400'
                    : 'text-[#949CAE] hover:text-[#E6EAF2]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="block space-y-1">
              <span className="text-xs text-[#949CAE]">Возраст</span>
              <input
                type="number"
                min={14}
                max={100}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="w-full rounded-lg bg-[#0F1115] border border-[#262B36] px-2.5 py-2 text-sm text-[#E6EAF2] tabular-nums focus:outline-none focus:border-emerald-500/60"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-[#949CAE]">Вес (кг)</span>
              <input
                type="number"
                min={35}
                max={250}
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="w-full rounded-lg bg-[#0F1115] border border-[#262B36] px-2.5 py-2 text-sm text-[#E6EAF2] tabular-nums focus:outline-none focus:border-emerald-500/60"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-[#949CAE]">Рост (см)</span>
              <input
                type="number"
                min={120}
                max={230}
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                className="w-full rounded-lg bg-[#0F1115] border border-[#262B36] px-2.5 py-2 text-sm text-[#E6EAF2] tabular-nums focus:outline-none focus:border-emerald-500/60"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs text-[#949CAE]">Уровень активности</span>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'low', label: 'Низкая' },
                { id: 'medium', label: 'Средняя' },
                { id: 'high', label: 'Высокая' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setActivity(opt.id)}
                  className={`rounded-lg border py-1.5 px-2 text-xs font-medium transition-colors cursor-pointer ${
                    activity === opt.id
                      ? 'bg-[#222733] border-emerald-500/50 text-emerald-300'
                      : 'bg-[#0F1115] border-[#262B36] text-[#949CAE] hover:text-[#E6EAF2]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs text-[#949CAE]">Цель</span>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'lose', label: 'Похудение' },
                { id: 'maintain', label: 'Поддержание' },
                { id: 'gain', label: 'Набор' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setGoal(opt.id)}
                  className={`rounded-lg border py-1.5 px-2 text-xs font-medium transition-colors cursor-pointer ${
                    goal === opt.id
                      ? 'bg-[#222733] border-emerald-500/50 text-emerald-300'
                      : 'bg-[#0F1115] border-[#262B36] text-[#949CAE] hover:text-[#E6EAF2]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Formula preview */}
        <div className="rounded-lg bg-[#0F1115] border border-[#262B36] p-3 space-y-2">
          <div className="text-[11px] text-[#949CAE]">
            По формуле Миффлина — Сан Жеора:
          </div>
          <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
            <div>
              <div className="text-sm font-semibold text-[#E6EAF2]">{norm.targetCalories}</div>
              <div className="text-[10px] text-[#949CAE]">ккал</div>
            </div>
            <div>
              <div className="text-sm font-semibold text-emerald-400">{norm.targetProtein} г</div>
              <div className="text-[10px] text-[#949CAE]">белки</div>
            </div>
            <div>
              <div className="text-sm font-semibold text-[#E6EAF2]">{norm.targetFat} г</div>
              <div className="text-[10px] text-[#949CAE]">жиры</div>
            </div>
            <div>
              <div className="text-sm font-semibold text-[#E6EAF2]">{norm.targetCarbs} г</div>
              <div className="text-[10px] text-[#949CAE]">углеводы</div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#0F1115] border border-[#262B36] px-3.5 py-2 text-xs font-medium text-[#949CAE] hover:text-[#E6EAF2] cursor-pointer"
          >
            Отмена
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B0D10] px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            Применить в рацион
          </button>
        </div>
      </div>
    </div>
  );
}
