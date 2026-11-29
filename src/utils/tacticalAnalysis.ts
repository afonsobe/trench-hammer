/**
 * tacticalAnalysis.ts
 *
 * Pure analysis utility — takes a Warband + the resolved unit definitions
 * and returns a TacticalReport with scores, advantages, disadvantages, and
 * play-style recommendations.
 *
 * No React imports; safe to call from anywhere.
 */

import type { Warband, UnitOption } from '../types/index.js';
import i18n from '../i18n/index.js';

// ─── Output types ─────────────────────────────────────────────────────────────

export interface TacticalReport {
  /** 0–10 */
  mobilityScore:    number;
  durabilityScore:  number;
  rangedScore:      number;
  meleeScore:       number;
  stealthScore:     number;
  psychicScore:     number;

  /** 0 = pure melee … 10 = pure ranged */
  combatStyle: number;
  /** 0 = pure objectives … 10 = pure combat */
  playstyleScore: number;

  combatStyleLabel: string;
  playstyleLabel:   string;
  /** One-sentence description of the play-style recommendation. */
  playstyleNote: string;

  advantages:      string[];
  disadvantages:   string[];
  recommendations: string[];

  totalModels:    number;
  eliteCount:     number;
  troopCount:     number;
  avgMovement:    number;
  avgArmourSave:  number;
}

// ─── Helper ───────────────────────────────────────────────────────────────────

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

// ─── Main analysis function ───────────────────────────────────────────────────

export function analyseTactical(
  warband: Warband,
  allAvailableUnits: UnitOption[],
): TacticalReport {
  const { units } = warband;

  if (units.length === 0) return emptyReport();

  // ── Basic counts ──────────────────────────────────────────────────────────

  const totalModels = units.reduce((s, u) => s + u.count, 0);
  const eliteCount  = units.filter(u => u.unitType === 'elite').reduce((s, u) => s + u.count, 0);
  const troopCount  = totalModels - eliteCount;

  // ── Keyword aggregation (weighted by model count) ─────────────────────────

  /** Returns how many individual models carry at least one keyword matching `pattern`. */
  const kwModels = (pattern: string): number =>
    units.reduce((sum, wu) => {
      const hit = wu.keywords.some(k => k.toUpperCase().includes(pattern.toUpperCase()));
      return sum + (hit ? wu.count : 0);
    }, 0);

  const hasKw = (pattern: string) => kwModels(pattern) > 0;

  // ── Movement & Armour averages ─────────────────────────────────────────────

  let movSum = 0, movN = 0;
  let armSum = 0, armN = 0;

  for (const wu of units) {
    const def = allAvailableUnits.find(u => u.id === wu.unitId);
    if (!def) continue;

    // Movement: prefer movementOverride from wargear, then add stat deltas
    const moveOverride = wu.selectedWargear.find(sw => sw.movementOverride != null)?.movementOverride ?? null;
    const wargearMovDelta = wu.selectedWargear.reduce((s, sw) => s + (sw.statModifiers?.movement ?? 0), 0);
    const subMov = wu.appliedSubType?.statModifiers?.movement ?? 0;
    const effectiveMov = moveOverride != null
      ? moveOverride
      : def.stats.movement + wargearMovDelta + subMov;

    movSum += effectiveMov * wu.count;
    movN   += wu.count;

    // Armour
    const wargearArmDelta = wu.selectedWargear.reduce((s, sw) => s + (sw.statModifiers?.armourSave ?? 0), 0);
    const subArm = wu.appliedSubType?.statModifiers?.armourSave ?? 0;
    const effectiveArm = (def.stats.armourSave ?? 0) + wargearArmDelta + subArm;
    armSum += effectiveArm * wu.count;
    armN   += wu.count;
  }

  const avgMovement   = movN > 0 ? movSum / movN : 5;
  const avgArmourSave = armN > 0 ? armSum / armN : 0;

  // ── Weapon analysis ───────────────────────────────────────────────────────

  type WeaponType = 'ranged' | 'melee' | 'thrown' | 'heavy';

  let rangedWeaponModels = 0;
  let meleeWeaponModels  = 0;
  let hasBlast     = false;
  let hasCleave    = false;
  let hasAP        = false;
  let hasCritical  = false;
  let hasAutomatic = false;
  let hasDeadly    = false;
  let hasHeavy     = false;

  for (const wu of units) {
    const def = allAvailableUnits.find(u => u.id === wu.unitId);
    if (!def) continue;

    // Build a lookup: id → weapon type + keywords
    const weaponMap = new Map<string, { wType: WeaponType; kws: string[] }>();
    for (const item of [...def.defaultWargear, ...def.availableWargear]) {
      if (!('type' in item)) continue;
      const w = item as { id: string; type?: string; keywords?: string[] };
      if (!w.type || !['ranged', 'melee', 'thrown', 'heavy'].includes(w.type)) continue;
      weaponMap.set(w.id, { wType: w.type as WeaponType, kws: w.keywords ?? [] });
    }

    // Determine what weapons this unit actually has equipped
    // Prefer selectedWargear weapons; fall back to defaultWargear
    const replacedDefaultIds = new Set(
      wu.selectedWargear.map(sw => sw.replacesDefaultId).filter(Boolean) as string[],
    );
    const selectedWeaponIds = new Set(
      wu.selectedWargear.filter(sw => sw.type === 'weapon').map(sw => sw.id),
    );

    // Collect effective weapon IDs
    const effectiveWeaponIds: string[] = [
      // defaults that haven't been replaced
      ...def.defaultWargear
        .filter(item => {
          const w = item as { id?: string; type?: string };
          if (!w.type || !['ranged', 'melee', 'thrown', 'heavy'].includes(w.type)) return false;
          return !replacedDefaultIds.has(w.id ?? '');
        })
        .map(item => (item as { id: string }).id),
      // player-selected weapons
      ...Array.from(selectedWeaponIds),
    ];

    // Deduplicate
    const seen = new Set<string>();
    for (const id of effectiveWeaponIds) {
      if (seen.has(id)) continue;
      seen.add(id);

      const entry = weaponMap.get(id);
      if (!entry) continue;

      const { wType, kws } = entry;
      const kwsUpper = kws.map(k => k.toUpperCase());

      if (wType === 'ranged' || wType === 'heavy' || wType === 'thrown') {
        rangedWeaponModels += wu.count;
        if (wType === 'heavy') hasHeavy = true;
      } else {
        meleeWeaponModels += wu.count;
      }

      if (kwsUpper.some(k => k.startsWith('BLAST')))           hasBlast     = true;
      if (kwsUpper.some(k => k.startsWith('CLEAVE')))          hasCleave    = true;
      if (kwsUpper.some(k => k.startsWith('ARMOUR PIERCING'))) hasAP        = true;
      if (kwsUpper.includes('CRITICAL'))                        hasCritical  = true;
      if (kwsUpper.some(k => k.startsWith('AUTOMATIC')))       hasAutomatic = true;
      if (kwsUpper.includes('DEADLY'))                          hasDeadly    = true;
    }
  }

  const totalWeaponModels = rangedWeaponModels + meleeWeaponModels;

  // ── Psychic powers ────────────────────────────────────────────────────────

  const totalPsychicPowers = units.reduce((s, u) => s + (u.selectedPsychicPowers?.length ?? 0), 0);

  // ── Scores ────────────────────────────────────────────────────────────────

  // Mobility (0–10)
  let mobilityScore =
    avgMovement <= 4  ? 2 :
    avgMovement <= 5  ? 4 :
    avgMovement <= 6  ? 5 :
    avgMovement <= 7  ? 7 :
    avgMovement <= 8  ? 8 :
    avgMovement <= 9  ? 9 : 10;
  if (hasKw('FLYING'))     mobilityScore = clamp(mobilityScore + 2, 0, 10);
  if (hasKw('SCOUT'))      mobilityScore = clamp(mobilityScore + 1, 0, 10);
  if (hasKw('INFILTRATOR'))mobilityScore = clamp(mobilityScore + 1, 0, 10);
  if (hasKw('FAST'))       mobilityScore = clamp(mobilityScore + 1, 0, 10);
  if (hasKw('BEAST'))      mobilityScore = clamp(mobilityScore + 1, 0, 10);

  // Durability (0–10)
  let durabilityScore =
    avgArmourSave >= 0    ? 1 :
    avgArmourSave >= -0.5 ? 2 :
    avgArmourSave >= -1   ? 3 :
    avgArmourSave >= -1.5 ? 4 :
    avgArmourSave >= -2   ? 5 :
    avgArmourSave >= -2.5 ? 6 :
    avgArmourSave >= -3   ? 7 :
    avgArmourSave >= -3.5 ? 8 :
    avgArmourSave >= -4   ? 9 : 10;
  if (hasKw('TOUGH'))      durabilityScore = clamp(durabilityScore + 2, 0, 10);
  if (hasKw('VEHICLE'))    durabilityScore = clamp(durabilityScore + 2, 0, 10);
  if (hasKw('BLESSED'))    durabilityScore = clamp(durabilityScore + 1, 0, 10);
  if (hasKw('LARGE'))      durabilityScore = clamp(durabilityScore + 1, 0, 10);
  if (hasKw('DEMONIC'))    durabilityScore = clamp(durabilityScore + 1, 0, 10);
  if (hasKw('ARTIFICIAL')) durabilityScore = clamp(durabilityScore + 1, 0, 10);

  // Ranged Power (0–10)
  let rangedScore = totalWeaponModels > 0
    ? Math.round((rangedWeaponModels / totalWeaponModels) * 6)
    : 3;
  if (hasAutomatic) rangedScore = clamp(rangedScore + 2, 0, 10);
  if (hasBlast)     rangedScore = clamp(rangedScore + 1, 0, 10);
  if (hasHeavy)     rangedScore = clamp(rangedScore + 1, 0, 10);
  if (hasAP)        rangedScore = clamp(rangedScore + 1, 0, 10);

  // Melee Power (0–10)
  let meleeScore = totalWeaponModels > 0
    ? Math.round((meleeWeaponModels / totalWeaponModels) * 6)
    : 3;
  if (hasCleave)    meleeScore = clamp(meleeScore + 2, 0, 10);
  if (hasCritical)  meleeScore = clamp(meleeScore + 1, 0, 10);
  if (hasDeadly)    meleeScore = clamp(meleeScore + 1, 0, 10);
  if (hasKw('FEAR'))meleeScore = clamp(meleeScore + 1, 0, 10);

  // Stealth (0–10)
  const stealthScore = clamp(
    Math.min(4, kwModels('STEALTH'))
    + Math.min(3, kwModels('INFILTRATOR'))
    + Math.min(2, kwModels('DEATH CULT'))
    + Math.min(1, kwModels('SCOUT')),
    0, 10,
  );

  // Psychic (0–10)
  let psychicScore = 0;
  if (hasKw('PSYKER')) psychicScore += 4;
  psychicScore += Math.min(6, totalPsychicPowers * 2);
  psychicScore = clamp(psychicScore, 0, 10);

  // ── Combat Style (0 = melee … 10 = ranged) ────────────────────────────────

  const combatStyle = totalWeaponModels > 0
    ? Math.round((rangedWeaponModels / totalWeaponModels) * 10)
    : 5;

  // ── Playstyle (0 = objectives … 10 = combat) ─────────────────────────────

  let playstyleScore = 5;

  // Model count
  if      (totalModels >= 15) playstyleScore -= 3;
  else if (totalModels >= 12) playstyleScore -= 2;
  else if (totalModels >= 9)  playstyleScore -= 1;
  else if (totalModels <= 5)  playstyleScore += 2;
  else if (totalModels <= 7)  playstyleScore += 1;

  // Stealth/infiltration → objective grabbers
  if      (stealthScore >= 5) playstyleScore -= 2;
  else if (stealthScore >= 3) playstyleScore -= 1;

  // Combat power
  if (meleeScore >= 8 || rangedScore >= 8) playstyleScore += 2;
  else if (meleeScore >= 6 || rangedScore >= 6) playstyleScore += 1;

  // Keywords
  if (hasKw('TOUGH') || hasKw('VEHICLE')) playstyleScore += 1;
  if (hasKw('FEAR'))                      playstyleScore += 1;
  if (hasKw('DEEP STRIKE'))               playstyleScore -= 1;

  playstyleScore = clamp(playstyleScore, 0, 10);

  // ── Labels ────────────────────────────────────────────────────────────────

  const combatStyleLabel =
    combatStyle <= 1 ? i18n.t('tactical.combatPureMelee') :
    combatStyle <= 3 ? i18n.t('tactical.combatMeleeHeavy') :
    combatStyle <= 4 ? i18n.t('tactical.combatMeleeLeaning') :
    combatStyle <= 6 ? i18n.t('tactical.balanced') :
    combatStyle <= 7 ? i18n.t('tactical.combatRangedLeaning') :
    combatStyle <= 9 ? i18n.t('tactical.combatRangedHeavy') : i18n.t('tactical.combatPureRanged');

  const playstyleLabel =
    playstyleScore <= 2 ? i18n.t('tactical.playObjectiveSpecialist') :
    playstyleScore <= 4 ? i18n.t('tactical.playObjectiveFocused') :
    playstyleScore <= 6 ? i18n.t('tactical.balanced') :
    playstyleScore <= 8 ? i18n.t('tactical.playCombatOriented') : i18n.t('tactical.playCombatMonster');

  const playstyleNote =
    playstyleScore <= 2
      ? i18n.t('tactical.noteObjectiveSpecialist')
    : playstyleScore <= 4
      ? i18n.t('tactical.noteObjectiveFocused')
    : playstyleScore <= 6
      ? i18n.t('tactical.noteBalanced')
    : playstyleScore <= 8
      ? i18n.t('tactical.noteCombatOriented')
      : i18n.t('tactical.noteCombatMonster');

  // ── Advantages ────────────────────────────────────────────────────────────

  const advantages: string[] = [];

  if      (mobilityScore >= 8) advantages.push(i18n.t('tactical.advExceptionalMobility'));
  else if (mobilityScore >= 6) advantages.push(i18n.t('tactical.advGoodMobility'));

  if (hasKw('FLYING'))      advantages.push(i18n.t('tactical.advFlying'));
  if (hasKw('INFILTRATOR')) advantages.push(i18n.t('tactical.advInfiltrators'));
  if (hasKw('DEEP STRIKE')) advantages.push(i18n.t('tactical.advDeepStrike'));
  if (hasKw('SCOUT'))       advantages.push(i18n.t('tactical.advScout'));
  if (hasKw('STEALTH'))     advantages.push(i18n.t('tactical.advStealth'));

  if      (durabilityScore >= 8) advantages.push(i18n.t('tactical.advHeavilyArmoured'));
  else if (durabilityScore >= 6) advantages.push(i18n.t('tactical.advSolidArmour'));

  if (hasKw('TOUGH'))       advantages.push(i18n.t('tactical.advTough'));
  if (hasKw('VEHICLE'))     advantages.push(i18n.t('tactical.advVehicle'));
  if (hasKw('FEAR'))        advantages.push(i18n.t('tactical.advFear'));
  if (hasKw('BLESSED'))     advantages.push(i18n.t('tactical.advBlessed'));

  if      (meleeScore >= 8) advantages.push(i18n.t('tactical.advDominantMelee'));
  else if (meleeScore >= 6) advantages.push(i18n.t('tactical.advStrongMelee'));

  if      (rangedScore >= 8) advantages.push(i18n.t('tactical.advSuperiorFirepower'));
  else if (rangedScore >= 6) advantages.push(i18n.t('tactical.advGoodRanged'));

  if (hasBlast)     advantages.push(i18n.t('tactical.advBlast'));
  if (hasAutomatic) advantages.push(i18n.t('tactical.advAutomatic'));
  if (hasAP)        advantages.push(i18n.t('tactical.advArmourPiercing'));
  if (hasCleave)    advantages.push(i18n.t('tactical.advCleave'));
  if (hasCritical)  advantages.push(i18n.t('tactical.advCritical'));
  if (hasDeadly)    advantages.push(i18n.t('tactical.advDeadly'));

  if (psychicScore >= 5) advantages.push(i18n.t('tactical.advPsychic'));

  if (totalModels >= 12)
    advantages.push(i18n.t('tactical.advLargeWarband', { count: totalModels }));

  // ── Disadvantages ─────────────────────────────────────────────────────────

  const disadvantages: string[] = [];

  if      (totalModels <= 5) disadvantages.push(i18n.t('tactical.disVerySmall', { count: totalModels }));
  else if (totalModels <= 7) disadvantages.push(i18n.t('tactical.disSmall', { count: totalModels }));

  if      (mobilityScore <= 3) disadvantages.push(i18n.t('tactical.disVerySlow'));
  else if (mobilityScore <= 4) disadvantages.push(i18n.t('tactical.disBelowAverageMovement'));

  if      (durabilityScore <= 2) disadvantages.push(i18n.t('tactical.disFragile'));
  else if (durabilityScore <= 4) disadvantages.push(i18n.t('tactical.disLightArmour'));

  if (!hasKw('STEALTH') && !hasKw('INFILTRATOR'))
    disadvantages.push(i18n.t('tactical.disNoStealth'));

  if (totalWeaponModels > 0 && rangedScore <= 2)
    disadvantages.push(i18n.t('tactical.disLimitedRanged'));
  if (totalWeaponModels > 0 && meleeScore <= 2)
    disadvantages.push(i18n.t('tactical.disWeakMelee'));

  if (!hasAP)
    disadvantages.push(i18n.t('tactical.disNoAP'));

  if (eliteCount === 0)
    disadvantages.push(i18n.t('tactical.disNoElite'));
  if (troopCount === 0)
    disadvantages.push(i18n.t('tactical.disNoTroops'));

  // ── Recommendations ───────────────────────────────────────────────────────

  const recommendations: string[] = [];

  if (playstyleScore <= 3) {
    recommendations.push(i18n.t('tactical.recControlFocus'));
    recommendations.push(i18n.t('tactical.recDefensiveTrade'));
  } else if (playstyleScore <= 6) {
    recommendations.push(i18n.t('tactical.recBalanceAggression'));
    recommendations.push(i18n.t('tactical.recReadScenario'));
  } else {
    recommendations.push(i18n.t('tactical.recAggressive'));
    recommendations.push(i18n.t('tactical.recDenial'));
  }

  if (hasKw('INFILTRATOR') && hasKw('STEALTH')) {
    recommendations.push(i18n.t('tactical.recInfiltratorStealth'));
  } else if (hasKw('INFILTRATOR')) {
    recommendations.push(i18n.t('tactical.recInfiltrator'));
  }

  if (hasKw('DEEP STRIKE')) {
    recommendations.push(i18n.t('tactical.recDeepStrike'));
  }

  if (mobilityScore >= 7 && playstyleScore >= 5) {
    recommendations.push(i18n.t('tactical.recMobility'));
  }

  if (durabilityScore <= 3) {
    recommendations.push(i18n.t('tactical.recCover'));
  }

  if (psychicScore >= 4) {
    recommendations.push(i18n.t('tactical.recPsykers'));
  }

  if (hasBlast) {
    recommendations.push(i18n.t('tactical.recBlast'));
  }

  if (avgArmourSave <= -3) {
    recommendations.push(i18n.t('tactical.recStrongArmour'));
  }

  if (meleeScore >= 7 && mobilityScore >= 6) {
    recommendations.push(i18n.t('tactical.recMobileMelee'));
  }

  if (!hasAP && durabilityScore <= 3) {
    recommendations.push(i18n.t('tactical.recMercenaries'));
  }

  // ── Return ────────────────────────────────────────────────────────────────

  return {
    mobilityScore,
    durabilityScore,
    rangedScore,
    meleeScore,
    stealthScore,
    psychicScore,
    combatStyle,
    playstyleScore,
    combatStyleLabel,
    playstyleLabel,
    playstyleNote,
    advantages,
    disadvantages,
    recommendations,
    totalModels,
    eliteCount,
    troopCount,
    avgMovement:   Math.round(avgMovement   * 10) / 10,
    avgArmourSave: Math.round(avgArmourSave * 10) / 10,
  };
}

function emptyReport(): TacticalReport {
  return {
    mobilityScore: 0, durabilityScore: 0, rangedScore: 0, meleeScore: 0,
    stealthScore: 0,  psychicScore: 0,
    combatStyle: 5, playstyleScore: 5,
    combatStyleLabel: '—', playstyleLabel: '—',
    playstyleNote: i18n.t('tactical.emptyNote'),
    advantages: [], disadvantages: [],
    recommendations: [i18n.t('tactical.emptyRecommendation')],
    totalModels: 0, eliteCount: 0, troopCount: 0,
    avgMovement: 0, avgArmourSave: 0,
  };
}
