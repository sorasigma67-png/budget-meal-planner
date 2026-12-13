import { CATEGORIES, SCALES } from '../data/meals.js';
import { calcMealNutrition, calcPlanTotals, isMealAllowed } from './nutrition.js';

function scoreCombo(protein, calories, targetProtein, targetCalories) {
  const safeTargetP = Math.max(1, targetProtein);
  const safeTargetC = Math.max(1, targetCalories);
  const pDef = Math.max(0, (safeTargetP - protein) / safeTargetP);
  const pExc = Math.max(0, (protein - safeTargetP) / safeTargetP);
  const cDiff = Math.abs(calories - safeTargetC) / safeTargetC;
  return pDef * 4.0 + pExc * 0.25 + cDiff * 1.5;
}

function buildSlotCandidates(
  category,
  currentPlan,
  settings,
  productsById,
  customPrices,
  meals,
  blacklistedIds = []
) {
  const existing = currentPlan?.[category];
  if (existing?.locked && existing.mealId) {
    const lockedMeal = meals.find((m) => m.id === existing.mealId);
    if (lockedMeal) {
      const scale = existing.scale ?? 1;
      const stats = calcMealNutrition(lockedMeal, productsById, customPrices, scale);
      return [
        {
          mealId: lockedMeal.id,
          scale,
          locked: true,
          cost: stats.rawCost,
          protein: stats.protein,
          calories: stats.calories,
        },
      ];
    }
  }

  const blacklistSet = new Set(blacklistedIds);
  const allowedByEquip = meals.filter(
    (m) => m.category === category && isMealAllowed(m, settings.equipment)
  );
  const notBlacklisted = allowedByEquip.filter((m) => !blacklistSet.has(m.id));
  const pool =
    notBlacklisted.length > 0
      ? notBlacklisted
      : allowedByEquip.length > 0
        ? allowedByEquip
        : meals.filter((m) => m.category === category);

  const candidates = [];
  for (const meal of pool) {
    for (const scale of SCALES) {
      const stats = calcMealNutrition(meal, productsById, customPrices, scale);
      candidates.push({
        mealId: meal.id,
        scale,
        locked: false,
        cost: stats.rawCost,
        protein: stats.protein,
        calories: stats.calories,
      });
    }
  }
  return candidates;
}

function prunePairs(listA, listB, targetProtein, targetCalories) {
  const rawPairs = [];
  for (const a of listA) {
    for (const b of listB) {
      const cost = a.cost + b.cost;
      const protein = a.protein + b.protein;
      const calories = a.calories + b.calories;
      // Local heuristic score favors high protein-to-target and reasonable calories
      const halfTargetP = Math.max(1, targetProtein / 2);
      const halfTargetC = Math.max(1, targetCalories / 2);
      const quality =
        Math.min(1.15, protein / halfTargetP) * 3.0 -
        Math.abs(calories - halfTargetC) / halfTargetC;
      rawPairs.push({ a, b, cost, protein, calories, quality });
    }
  }

  if (rawPairs.length <= 45) return rawPairs;

  const buckets = new Map();
  let cheapest = rawPairs[0];
  let highestProtein = rawPairs[0];

  for (const pair of rawPairs) {
    if (pair.cost < cheapest.cost) cheapest = pair;
    if (pair.protein > highestProtein.protein) highestProtein = pair;

    const bucketKey = Math.floor(pair.cost / 20);
    const list = buckets.get(bucketKey) ?? [];
    list.push(pair);
    if (list.length > 4) {
      list.sort((x, y) => y.quality - x.quality);
      list.length = 2;
    }
    buckets.set(bucketKey, list);
  }

  const result = [];
  const seen = new Set();
  const addUnique = (p) => {
    const key = `${p.a.mealId}:${p.a.scale}|${p.b.mealId}:${p.b.scale}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(p);
    }
  };

  addUnique(cheapest);
  addUnique(highestProtein);
  for (const list of buckets.values()) {
    list.sort((x, y) => y.quality - x.quality);
    for (const p of list.slice(0, 2)) {
      addUnique(p);
    }
  }

  return result;
}

function comboToPlan(pairAB, pairCD) {
  return {
    breakfast: {
      mealId: pairAB.a.mealId,
      scale: pairAB.a.scale,
      locked: pairAB.a.locked,
    },
    lunch: {
      mealId: pairAB.b.mealId,
      scale: pairAB.b.scale,
      locked: pairAB.b.locked,
    },
    dinner: {
      mealId: pairCD.a.mealId,
      scale: pairCD.a.scale,
      locked: pairCD.a.locked,
    },
    snack: {
      mealId: pairCD.b.mealId,
      scale: pairCD.b.scale,
      locked: pairCD.b.locked,
    },
  };
}

function isSamePlanMeals(planA, planB) {
  if (!planA || !planB) return false;
  return CATEGORIES.every((cat) => planA[cat]?.mealId === planB[cat]?.mealId);
}

export function buildDiagnosticHint({
  totals,
  settings,
  lockedCost = 0,
  minExtraRubForProtein = null,
}) {
  const budget = Math.max(0, Number(settings.budget) || 0);
  const targetProtein = Math.max(0, Number(settings.targetProtein) || 0);

  if (totals.cost > budget) {
    const overRub = totals.cost - budget;
    if (lockedCost > budget) {
      return `Закреплённые блюда уже стоят ${Math.round(lockedCost)} ₽ — не хватает ${overRub} ₽. Сними часть закреплений или увеличь бюджет.`;
    }
    return `Минимальный рацион превышает бюджет на ${overRub} ₽ (сейчас ${totals.cost} ₽). Увеличь бюджет минимум до ${totals.cost} ₽ или добавь базовые крупы и яйца.`;
  }

  const proteinGap = targetProtein - totals.protein;
  if (proteinGap >= 8 || (targetProtein > 0 && proteinGap / targetProtein >= 0.07)) {
    const extraMsg =
      minExtraRubForProtein && minExtraRubForProtein > 0
        ? `увеличь бюджет примерно на ${minExtraRubForProtein} ₽`
        : 'увеличь бюджет на 50–90 ₽';
    return `В бюджет ${budget} ₽ не хватает ${Math.round(proteinGap)} г белка — ${extraMsg} или выбери более бюджетный белок (яйца, творог 5%, куриное филе, чечевица).`;
  }

  return null;
}

export function buildMealPlan({
  settings,
  currentPlan = null,
  productsById,
  customPrices = {},
  meals,
  blacklistedIds = [],
  randomize = false,
}) {
  const budget = Math.max(0, Number(settings.budget) || 0);
  const targetProtein = Math.max(1, Number(settings.targetProtein) || 120);
  const targetCalories = Math.max(1, Number(settings.targetCalories) || 2200);

  const slotCandidates = {
    breakfast: buildSlotCandidates(
      'breakfast',
      currentPlan,
      settings,
      productsById,
      customPrices,
      meals,
      blacklistedIds
    ),
    lunch: buildSlotCandidates(
      'lunch',
      currentPlan,
      settings,
      productsById,
      customPrices,
      meals,
      blacklistedIds
    ),
    dinner: buildSlotCandidates(
      'dinner',
      currentPlan,
      settings,
      productsById,
      customPrices,
      meals,
      blacklistedIds
    ),
    snack: buildSlotCandidates(
      'snack',
      currentPlan,
      settings,
      productsById,
      customPrices,
      meals,
      blacklistedIds
    ),
  };

  const lockedCost = CATEGORIES.reduce((sum, cat) => {
    const first = slotCandidates[cat][0];
    return first?.locked ? sum + first.cost : sum;
  }, 0);

  const pairsAB = prunePairs(
    slotCandidates.breakfast,
    slotCandidates.lunch,
    targetProtein,
    targetCalories
  );
  const pairsCD = prunePairs(
    slotCandidates.dinner,
    slotCandidates.snack,
    targetProtein,
    targetCalories
  );

  const withinBudget = [];
  let cheapestOverBudget = null;
  let cheapestAchievingProtein = null;

  for (const ab of pairsAB) {
    for (const cd of pairsCD) {
      const cost = ab.cost + cd.cost;
      const protein = ab.protein + cd.protein;
      const calories = ab.calories + cd.calories;

      if (protein >= targetProtein * 0.95) {
        if (!cheapestAchievingProtein || cost < cheapestAchievingProtein.cost) {
          cheapestAchievingProtein = { cost, protein };
        }
      }

      if (cost <= budget) {
        const loss = scoreCombo(protein, calories, targetProtein, targetCalories);
        withinBudget.push({ ab, cd, cost, protein, calories, loss });
      } else {
        if (
          !cheapestOverBudget ||
          cost < cheapestOverBudget.cost - 1 ||
          (Math.abs(cost - cheapestOverBudget.cost) <= 1 && protein > cheapestOverBudget.protein)
        ) {
          cheapestOverBudget = { ab, cd, cost, protein, calories };
        }
      }
    }
  }

  const mealsById = Object.fromEntries(meals.map((m) => [m.id, m]));

  if (withinBudget.length === 0) {
    const chosenPlan = comboToPlan(cheapestOverBudget.ab, cheapestOverBudget.cd);
    const totals = calcPlanTotals(chosenPlan, mealsById, productsById, customPrices);
    const hint = buildDiagnosticHint({ totals, settings, lockedCost });
    return {
      plan: chosenPlan,
      totals,
      hint,
      status: 'over_budget',
    };
  }

  withinBudget.sort((x, y) => x.loss - y.loss);
  const best = withinBudget[0];

  let picked = best;
  if (randomize && withinBudget.length > 1) {
    const nearOptimal = withinBudget.filter((c) => c.loss <= best.loss + 0.08).slice(0, 6);
    const different = nearOptimal.filter(
      (c) => !isSamePlanMeals(comboToPlan(c.ab, c.cd), currentPlan)
    );
    const pool = different.length > 0 ? different : nearOptimal;
    picked = pool[Math.floor(Math.random() * pool.length)];
  }

  const chosenPlan = comboToPlan(picked.ab, picked.cd);
  const totals = calcPlanTotals(chosenPlan, mealsById, productsById, customPrices);

  const minExtraRubForProtein = cheapestAchievingProtein
    ? Math.max(0, Math.round(cheapestAchievingProtein.cost - budget))
    : null;

  const hint = buildDiagnosticHint({
    totals,
    settings,
    lockedCost,
    minExtraRubForProtein,
  });

  return {
    plan: chosenPlan,
    totals,
    hint,
    status: hint ? 'protein_short' : 'ok',
  };
}

export function findReplacementForSlot({
  category,
  currentPlan,
  settings,
  productsById,
  customPrices = {},
  meals,
  blacklistedIds = [],
  recentIds = [],
}) {
  const currentSlot = currentPlan?.[category];
  const currentMealId = currentSlot?.mealId;
  const blacklistSet = new Set(blacklistedIds);

  const allowed = meals.filter(
    (m) =>
      m.category === category &&
      m.id !== currentMealId &&
      !blacklistSet.has(m.id) &&
      isMealAllowed(m, settings.equipment)
  );
  const fallbackPool = meals.filter(
    (m) => m.category === category && m.id !== currentMealId && !blacklistSet.has(m.id)
  );
  const anyOtherPool = meals.filter(
    (m) => m.category === category && m.id !== currentMealId
  );
  const basePool =
    allowed.length > 0 ? allowed : fallbackPool.length > 0 ? fallbackPool : anyOtherPool;

  if (basePool.length === 0) {
    return { mealId: currentMealId, scale: currentSlot?.scale ?? 1 };
  }

  const nonRecent = basePool.filter((m) => !recentIds.includes(m.id));
  const pool = nonRecent.length > 0 ? nonRecent : basePool;

  let otherCost = 0;
  let otherProtein = 0;
  let otherCalories = 0;

  for (const cat of CATEGORIES) {
    if (cat === category) continue;
    const slot = currentPlan?.[cat];
    if (!slot) continue;
    const meal = meals.find((m) => m.id === slot.mealId);
    if (!meal) continue;
    const stats = calcMealNutrition(meal, productsById, customPrices, slot.scale ?? 1);
    otherCost += stats.rawCost;
    otherProtein += stats.protein;
    otherCalories += stats.calories;
  }

  const budget = Math.max(0, Number(settings.budget) || 0);
  const targetProtein = Math.max(1, Number(settings.targetProtein) || 120);
  const targetCalories = Math.max(1, Number(settings.targetCalories) || 2200);

  let bestWithin = null;
  let cheapestOver = null;

  for (const meal of pool) {
    for (const scale of SCALES) {
      const stats = calcMealNutrition(meal, productsById, customPrices, scale);
      const totalCost = otherCost + stats.rawCost;
      const totalProtein = otherProtein + stats.protein;
      const totalCalories = otherCalories + stats.calories;

      if (totalCost <= budget) {
        const loss = scoreCombo(totalProtein, totalCalories, targetProtein, targetCalories);
        if (!bestWithin || loss < bestWithin.loss) {
          bestWithin = { mealId: meal.id, scale, loss };
        }
      } else if (!cheapestOver || totalCost < cheapestOver.totalCost) {
        cheapestOver = { mealId: meal.id, scale, totalCost };
      }
    }
  }

  const chosen = bestWithin ?? cheapestOver;
  return {
    mealId: chosen.mealId,
    scale: chosen.scale,
  };
}
