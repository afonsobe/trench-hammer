import { Warband, ValidationResult, ValidationError, ValidationWarning } from '../types/index.js';
import i18n from '../i18n/index.js';

const CAPPED_CULTIST_UNIT_IDS = new Set([
  'ha_chaos_cultist',
  'dg_chaos_cultist',
  'ec_chaos_cultist',
  'ts_tzeentch_cultist',
  'we_jakhal',
]);

// Game rule constants
const GAME_RULES = {
  minPointLimit: 200,
  maxPointLimit: 2000,
  minLeaders: 1,
  maxLeaders: 3,
  minTroops: 3,
  maxTroops: 20,
};

/** Total credits (non-glory) spent across all units and their wargear. */
export function calculateWarbandPoints(warband: Warband): number {
  return warband.units.reduce((total, unit) => total + (unit.totalCost || 0), 0);
}

/** Smaller Start table, indexed by campaign game 1-12. */
export const SMALLER_START_TABLE: ReadonlyArray<{ threshold: number; glory: number; fieldStrength: number; mercLimit: number }> =
  [500, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500, 1600].map((threshold, i) => ({
    threshold,
    glory: i * 2,
    fieldStrength: 8 + i,
    mercLimit: 3 + Math.floor(i / 3),
  }));

export function getSmallerStart(game: number) {
  return SMALLER_START_TABLE[Math.min(12, Math.max(1, Math.round(game))) - 1];
}

/** Field Strength: from the Smaller Start table when a game is given, otherwise estimated from the point limit. */
export function getFieldStrength(pointLimit: number, smallerStartGame?: number): number {
  if (smallerStartGame) return getSmallerStart(smallerStartGame).fieldStrength;
  return Math.min(19, Math.max(8, Math.round(pointLimit / 100) + 3));
}

/** Reinforcing: Glory Threshold is 2 x missions played; returns the allowance beyond Glory already held. */
export function getReinforceGloryAllowance(missionsPlayed: number, gloryHeld: number): number {
  return Math.max(0, 2 * Math.max(0, missionsPlayed) - gloryHeld);
}

/** Warband Power: 1 per 25 credits (rounded up) + 1 per Glory + 1 per 2 Elite Skills - 1 per 2 Traumas. */
export function calculateWarbandPower(warband: Warband): number {
  const skills = warband.units.reduce((n, u) => n + (u.campaignSkills?.length ?? 0), 0);
  const traumas = warband.units.reduce((n, u) => n + (u.traumas?.length ?? 0), 0);
  return Math.ceil(calculateWarbandPoints(warband) / 25) + calculateWarbandGlory(warband)
    + Math.floor(skills / 2) - Math.floor(traumas / 2);
}

/** Underdog: 1 BLESSING MARKER per full 2 points of Warband Power the opponent has over this warband. */
export function getUnderdogMarkers(ownPower: number, opponentPower: number): number {
  return Math.max(0, Math.floor((opponentPower - ownPower) / 2));
}

/** Models counted for Field Strength: Conscripts and Skavenslaves count as half, rounded up overall. */
export function calculateFieldStrengthModels(warband: Warband): number {
  const total = warband.units.reduce(
    (sum, unit) => sum + (unit.count || 1) * (/conscript|skavenslave/i.test(unit.unitId) ? 0.5 : 1),
    0,
  );
  return Math.ceil(total);
}

/** Max Mercenaries: one third of Field Strength (estimated from the point limit), rounded. */
export function getMercenaryLimit(pointLimit: number, smallerStartGame?: number): number {
  if (smallerStartGame) return getSmallerStart(smallerStartGame).mercLimit;
  return Math.round(getFieldStrength(pointLimit) / 3);
}

/** Total glory spent across all units, wargear, and hired mercenaries. */
export function calculateWarbandGlory(warband: Warband): number {
  const unitGlory = warband.units.reduce((total, unit) => total + (unit.totalGloryCost || 0), 0);
  const mercGlory = (warband.mercenaries ?? []).reduce(
    (total, merc) => total + (merc.gloryCost || 0) * (merc.count || 1),
    0,
  );
  return unitGlory + mercGlory;
}

export function calculateTotalModels(warband: Warband): number {
  return warband.units.reduce((total, unit) => total + (unit.count || 1), 0);
}

function isCultistCapUnit(unitId: string): boolean {
  return CAPPED_CULTIST_UNIT_IDS.has(unitId);
}

function countCultistModels(warband: Warband, excludedUnitIndex?: number): number {
  return warband.units.reduce((total, unit, index) => {
    if (excludedUnitIndex != null && index === excludedUnitIndex) return total;
    if (!isCultistCapUnit(unit.unitId)) return total;
    return total + (unit.count || 1);
  }, 0);
}

export function getCultistMaxCountForWarband(warband: Warband, excludedUnitIndex?: number): number {
  const totalModels = calculateTotalModels(warband);
  const cultistModels = countCultistModels(warband, excludedUnitIndex);
  return Math.max(0, totalModels - cultistModels);
}

export function getUnitMaxCountForWarband(warband: Warband, unitId: string, fallbackMax: number, excludedUnitIndex?: number): number {
  if (!isCultistCapUnit(unitId)) return fallbackMax;
  return Math.min(fallbackMax, getCultistMaxCountForWarband(warband, excludedUnitIndex));
}

export function calculateUnitCost(
  baseCostPerModel: number,
  count: number,
  wargearCosts: number[]
): number {
  const unitCost = baseCostPerModel * count;
  const wargearCost = wargearCosts.reduce((sum, w) => sum + w, 0);
  return unitCost + wargearCost;
}

export function validateWarband(warband: Warband): ValidationResult {
  const errors: ValidationError[] = [];
  const warnings: ValidationWarning[] = [];

  // Check credits limit
  const totalPoints = calculateWarbandPoints(warband);
  if (totalPoints > warband.pointLimit) {
    errors.push({
      code: 'POINTS_EXCEEDED',
      message: i18n.t('validation.pointsExceeded', { total: totalPoints, limit: warband.pointLimit }),
      severity: 'error',
    });
  }

  // Check glory limit.
  // gloryLimit = 0  → glory spending is completely disabled; any glory spent is an error.
  // gloryLimit > 0  → enforce the cap.
  const totalGlory = calculateWarbandGlory(warband);
  if (warband.gloryLimit === 0 && totalGlory > 0) {
    errors.push({
      code: 'GLORY_EXCEEDED',
      message: i18n.t('validation.gloryDisabled', { glory: totalGlory }),
      severity: 'error',
    });
  } else if (warband.gloryLimit > 0 && totalGlory > warband.gloryLimit) {
    errors.push({
      code: 'GLORY_EXCEEDED',
      message: i18n.t('validation.gloryExceeded', { glory: totalGlory, limit: warband.gloryLimit }),
      severity: 'error',
    });
  }

  // Mercenary Limit: one third of max Field Strength (Smaller Start table: 500 → 8 … 1600 → 19), rounded
  const ssGame = warband.campaign?.smallerStart ? warband.campaign.gameNumber : undefined;
  const mercLimit = getMercenaryLimit(warband.pointLimit, ssGame);
  const mercCount = (warband.mercenaries ?? []).reduce((n, m) => n + (m.count || 1), 0);
  if (mercCount > mercLimit) {
    errors.push({
      code: 'MERCENARY_LIMIT',
      message: i18n.t('validation.mercenaryLimit', { count: mercCount, limit: mercLimit }),
      severity: 'error',
    });
  }

  // Glory shop gate: Glory-priced battlekit costs at most the number of battles participated in
  const battles = warband.campaign?.battlesPlayed;
  if (battles != null) {
    const gated = warband.units.flatMap(u => u.selectedWargear ?? [])
      .filter(w => w.costCurrency === 'glory' && !w.isDefault && w.cost > battles);
    if (gated.length > 0) {
      warnings.push({
        code: 'GLORY_SHOP_GATE',
        message: i18n.t('validation.gloryShopGate', { items: [...new Set(gated.map(w => w.name))].join(', '), battles }),
      });
    }
  }

  const fieldStrengthMax = getFieldStrength(warband.pointLimit, ssGame);
  const fieldStrengthModels = calculateFieldStrengthModels(warband);
  if (fieldStrengthModels > fieldStrengthMax) {
    warnings.push({
      code: 'FIELD_STRENGTH',
      message: i18n.t('validation.fieldStrength', { count: fieldStrengthModels, limit: fieldStrengthMax }),
    });
  }

  // Check minimum models
  const totalModels = calculateTotalModels(warband);
  if (totalModels === 0) {
    errors.push({
      code: 'NO_MODELS',
      message: i18n.t('validation.noModels'),
      severity: 'error',
    });
  }

  // Check force organization
  const leaderCount = warband.units.filter(u => u.keywords.includes('LEADER')).length;
  const troopCount = warband.units.filter(u => u.unitType === 'troop').length;

  if (leaderCount < GAME_RULES.minLeaders) {
    warnings.push({
      code: 'MIN_LEADERS',
      message: i18n.t('validation.minLeaders', { min: GAME_RULES.minLeaders, count: leaderCount }),
    });
  }

  if (leaderCount > GAME_RULES.maxLeaders) {
    errors.push({
      code: 'MAX_LEADERS',
      message: i18n.t('validation.maxLeaders', { max: GAME_RULES.maxLeaders, count: leaderCount }),
      severity: 'error',
    });
  }

  if (troopCount < GAME_RULES.minTroops) {
    warnings.push({
      code: 'MIN_TROOPS',
      message: i18n.t('validation.minTroops', { min: GAME_RULES.minTroops, count: troopCount }),
    });
  }

  const cultistModels = warband.units.reduce((total, unit) => (
    isCultistCapUnit(unit.unitId) ? total + (unit.count || 1) : total
  ), 0);
  const nonCultistModels = totalModels - cultistModels;
  if (cultistModels > nonCultistModels) {
    errors.push({
      code: 'CULTIST_MAX_EXCEEDED',
      message: i18n.t('validation.cultistMax', { cultists: cultistModels, others: nonCultistModels }),
      severity: 'error',
    });
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
}

export function validateUnitSelection(
  unitCount: number,
  minCount: number,
  maxCount: number
): ValidationError[] {
  const errors: ValidationError[] = [];

  if (unitCount < minCount) {
    errors.push({
      code: 'UNIT_MIN',
      message: i18n.t('validation.unitMin', { min: minCount }),
      severity: 'error',
    });
  }

  if (unitCount > maxCount) {
    errors.push({
      code: 'UNIT_MAX',
      message: i18n.t('validation.unitMax', { max: maxCount }),
      severity: 'error',
    });
  }

  return errors;
}

export function validateKeywordSynergy(
  selectedFaction: string,
  unitKeywords: string[]
): ValidationError[] {
  const errors: ValidationError[] = [];

  // Check if unit belongs to selected faction
  const hasFactionKeyword = unitKeywords.some(k => k.toLowerCase().includes(selectedFaction.toLowerCase()));
  
  if (!hasFactionKeyword && !unitKeywords.includes('MERCENARY')) {
    errors.push({
      code: 'FACTION_MISMATCH',
      message: i18n.t('validation.factionMismatch'),
      severity: 'error',
    });
  }

  return errors;
}

export function checkWargearConflicts(
  selectedWargearIds: string[],
  allWargear: any[]
): ValidationError[] {
  const errors: ValidationError[] = [];

  for (const wargearId of selectedWargearIds) {
    const wargear = allWargear.find(w => w.id === wargearId);
    if (wargear && wargear.conflictsWith) {
      for (const conflictingId of wargear.conflictsWith) {
        if (selectedWargearIds.includes(conflictingId)) {
          errors.push({
            code: 'WARGEAR_CONFLICT',
            message: `${wargear.name} conflicts with selected equipment`,
            severity: 'error',
          });
        }
      }
    }
  }

  return errors;
}

export function getValidationSummary(result: ValidationResult): string {
  if (result.isValid) {
    return 'Warband is valid!';
  }

  const errorMessages = result.errors
    .map(e => `• ${e.message}`)
    .join('\n');

  return `Warband has errors:\n${errorMessages}`;
}
