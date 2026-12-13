import { CATEGORIES, SCALES } from '../data/meals.js';
import { calcMealNutrition, calcPlanTotals, isMealAllowed } from './nutrition.js';

function getDefaultMacroTargets(settings) {
  const targetProtein = Math.max(1, Number(settings.targetProtein) || 120);
  const targetCalories = Math.max(1, Number(settings.targetCalories) || 2200);
  const targetFat =
    Number(settings.targetFat) > 0
      ? Number(settings.targetFat)
      : Math.max(40, Math.round((targetCalories * 0.28) / 9));
  const targetCarbs =
    Number(settings.targetCarbs) > 0
      ? Number(settings.targetCarbs)
      : Math.max(
          50,
          Math.round(Math.max(0, targetCalories - targetProtein * 4 - targetFat * 9) / 4)
        );
  return { targetProtein, targetCalories, targetFat, targetCarbs };
}

function scoreCombo(protein, fat, carbs, calories, targets) {
  const { targetProtein, targetCalories, targetFat, targetCarbs } = targets;
  const pDef = Math.max(0, (targetProtein - protein) / targetProtein);
  const pExc = Math.max(0, (protein - targetProtein) / targetProtein);
  const cDiff = Math.abs(calories - targetCalories) / targetCalories;
  const fDiff = Math.abs(fat - targetFat) / targetFat;
  const cbDiff = Math.abs(carbs - targetCarbs) / targetCarbs;
  return pDef * 3.5 + pExc * 0.35 + cDiff * 1.8 + fDiff * 1.2 + cbDiff * 1.2;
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
          fat: stats.fat,
          carbs: stats.carbs,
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
        fat: stats.fat,
        carbs: stats.carbs,
        calories: stats.calories,
      });
    }
  }
  return candidates;
}

function prunePairs(listA, listB, targets, currentSet, recentSet, randomize) {
  const rawPairs = [];
  const halfP = Math.max(1, targets.targetProtein / 2);
  const halfC = Math.max(1, targets.targetCalories / 2);
  const halfF = Math.max(1, targets.targetFat / 2);
  const halfCb = Math.max(1, targets.targetCarbs / 2);

  for (const a of listA) {
    for (const b of listB) {
      const cost = a.cost + b.cost;
      const protein = a.protein + b.protein;
      const fat = a.fat + b.fat;
      const carbs = a.carbs + b.carbs;
      const calories = a.calories + b.calories;

      let penalty = 0;
      if (randomize) {
        if (!a.locked) {
          if (currentSet.has(a.mealId)) penalty += 0.6;
          if (recentSet.has(a.mealId)) penalty += 0.45;
        }
        if (!b.locked) {
          if (currentSet.has(b.mealId)) penalty += 0.6;
          if (recentSet.has(b.mealId)) penalty += 0.45;
        }
      }

      const quality =
        Math.min(1.15, protein / halfP) * 2.8 -
        Math.abs(calories - halfC) / halfC -
        (Math.abs(fat - halfF) / halfF) * 0.6 -
        (Math.abs(carbs - halfCb) / halfCb) * 0.6 -
        penalty;

      rawPairs.push({ a, b, cost, protein, fat, carbs, calories, quality });
    }
  }

  if (rawPairs.length <= 60) return rawPairs;

  const buckets = new Map();
  let cheapest = rawPairs[0];
  let highestProtein = rawPairs[0];

  for (const pair of rawPairs) {
    if (pair.cost < cheapest.cost) cheapest = pair;
    if (pair.protein > highestProtein.protein) highestProtein = pair;

    const bucketKey = Math.floor(pair.cost / 20);
    const list = buckets.get(bucketKey) ?? [];
    list.push(pair);
    if (list.length > 6) {
      list.sort((x, y) => y.quality - x.quality);
      list.length = 3;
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
    for (const p of list.slice(0, 3)) {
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

function sumExtraSnacks(extraSnacks, productsById, customPrices) {
  let cost = 0;
  let protein = 0;
  let fat = 0;
  let carbs = 0;
  let calories = 0;

  for (const snack of extraSnacks ?? []) {
    const stats = calcMealNutrition(snack, productsById, customPrices, snack.scale ?? 1);
    cost += stats.rawCost;
    protein += stats.protein;
    fat += stats.fat;
    carbs += stats.carbs;
    calories += stats.calories;
  }

  return { cost, protein, fat, carbs, calories };
}

export function buildMealPlan({
  settings,
  currentPlan = null,
  productsById,
  customPrices = {},
  meals,
  blacklistedIds = [],
  recentMealIds = [],
  extraSnacks = [],
  randomize = false,
}) {
  const budget = Math.max(0, Number(settings.budget) || 0);
  const targets = getDefaultMacroTargets(settings);
  const extras = sumExtraSnacks(extraSnacks, productsById, customPrices);

  const currentMealIds = new Set(
    CATEGORIES.map((cat) => currentPlan?.[cat]?.mealId).filter(Boolean)
  );
  const recentSet = new Set(recentMealIds);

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

  const lockedCost =
    extras.cost +
    CATEGORIES.reduce((sum, cat) => {
      const first = slotCandidates[cat][0];
      return first?.locked ? sum + first.cost : sum;
    }, 0);

  const remainingTargets = {
    targetProtein: Math.max(10, targets.targetProtein - extras.protein),
    targetCalories: Math.max(200, targets.targetCalories - extras.calories),
    targetFat: Math.max(10, targets.targetFat - extras.fat),
    targetCarbs: Math.max(20, targets.targetCarbs - extras.carbs),
  };

  const pairsAB = prunePairs(
    slotCandidates.breakfast,
    slotCandidates.lunch,
    remainingTargets,
    currentMealIds,
    recentSet,
    randomize
  );
  const pairsCD = prunePairs(
    slotCandidates.dinner,
    slotCandidates.snack,
    remainingTargets,
    currentMealIds,
    recentSet,
    randomize
  );

  const withinBudget = [];
  let cheapestOverBudget = null;
  let cheapestAchievingProtein = null;

  for (const ab of pairsAB) {
    for (const cd of pairsCD) {
      const cost = ab.cost + cd.cost + extras.cost;
      const protein = ab.protein + cd.protein + extras.protein;
      const fat = ab.fat + cd.fat + extras.fat;
      const carbs = ab.carbs + cd.carbs + extras.carbs;
      const calories = ab.calories + cd.calories + extras.calories;

      if (protein >= targets.targetProtein * 0.95) {
        if (!cheapestAchievingProtein || cost < cheapestAchievingProtein.cost) {
          cheapestAchievingProtein = { cost, protein };
        }
      }

      if (cost <= budget) {
        const baseLoss = scoreCombo(protein, fat, carbs, calories, targets);
        let rotationPenalty = 0;
        if (randomize) {
          for (const slot of [ab.a, ab.b, cd.a, cd.b]) {
            if (!slot.locked) {
              if (currentMealIds.has(slot.mealId)) rotationPenalty += 0.35;
              if (recentSet.has(slot.mealId)) rotationPenalty += 0.25;
            }
          }
        }
        withinBudget.push({
          ab,
          cd,
          cost,
          protein,
          fat,
          carbs,
          calories,
          baseLoss,
          rankLoss: baseLoss + rotationPenalty,
        });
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
    const totals = calcPlanTotals(chosenPlan, mealsById, productsById, customPrices, extraSnacks);
    const hint = buildDiagnosticHint({ totals, settings, lockedCost });
    return {
      plan: chosenPlan,
      totals,
      hint,
      status: 'over_budget',
    };
  }

  withinBudget.sort((x, y) => x.rankLoss - y.rankLoss);
  const best = withinBudget[0];

  let picked = best;
  if (randomize && withinBudget.length > 1) {
    const topPool = withinBudget.filter((c) => c.rankLoss <= best.rankLoss + 0.14).slice(0, 6);
    picked = topPool[Math.floor(Math.random() * topPool.length)];
  }

  const chosenPlan = comboToPlan(picked.ab, picked.cd);
  const totals = calcPlanTotals(chosenPlan, mealsById, productsById, customPrices, extraSnacks);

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
  extraSnacks = [],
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

  const extras = sumExtraSnacks(extraSnacks, productsById, customPrices);
  let otherCost = extras.cost;
  let otherProtein = extras.protein;
  let otherFat = extras.fat;
  let otherCarbs = extras.carbs;
  let otherCalories = extras.calories;

  for (const cat of CATEGORIES) {
    if (cat === category) continue;
    const slot = currentPlan?.[cat];
    if (!slot) continue;
    const meal = meals.find((m) => m.id === slot.mealId);
    if (!meal) continue;
    const stats = calcMealNutrition(meal, productsById, customPrices, slot.scale ?? 1);
    otherCost += stats.rawCost;
    otherProtein += stats.protein;
    otherFat += stats.fat;
    otherCarbs += stats.carbs;
    otherCalories += stats.calories;
  }

  const budget = Math.max(0, Number(settings.budget) || 0);
  const targets = getDefaultMacroTargets(settings);

  let bestWithin = null;
  let cheapestOver = null;

  for (const meal of pool) {
    for (const scale of SCALES) {
      const stats = calcMealNutrition(meal, productsById, customPrices, scale);
      const totalCost = otherCost + stats.rawCost;
      const totalProtein = otherProtein + stats.protein;
      const totalFat = otherFat + stats.fat;
      const totalCarbs = otherCarbs + stats.carbs;
      const totalCalories = otherCalories + stats.calories;

      if (totalCost <= budget) {
        const loss = scoreCombo(totalProtein, totalFat, totalCarbs, totalCalories, targets);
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
