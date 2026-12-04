import { useState, useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import type { Warband, CampaignState, CampaignShopContact } from '../types/index.js';
import {
  MISSION_TABLES, getBracket, getExplorationDiceCount,
  getAvailableExplorationTables, EXPLORATION_TABLES, EXPLORATION_SKILL_DEFS,
} from '../data/campaignMissions.js';
import { getFactionResources, buildInitialFactionResources } from '../data/factionResources.js';
import { getSmallerStart, getReinforceGloryAllowance, calculateWarbandPower } from '../data/validation.js';
import {
  getPatronById, filterAbilitiesForSubfaction,
  PATRON_WARBAND_EFFECTS, PATRON_WARBAND_EFFECT_CATEGORY_LABELS,
} from '../data/patrons.js';
import type { PatronWarbandEffectCategory } from '../data/patrons.js';
import { getSubFactionById } from '../data/subfactions.js';
import { PatronAbilityChip } from './PatronAbilityChip.js';
import './CampaignManager.css';

interface Props {
  warband: Warband;
  selectedFaction: string;
  selectedSubFaction: string;
  onUpdateWarband: (fn: (prev: Warband) => Warband) => void;
  onClose: () => void;
}

const TAB_LABEL_KEYS = {
  overview: 'campaign.tabOverview',
  missions: 'campaign.tabMissions',
  exploration: 'campaign.tabExploration',
  resources: 'campaign.tabResources',
  skills: 'campaign.tabSkills',
  patron: 'campaign.tabPatron',
  guide: 'campaign.tabGuide',
} as const;

function rollDice(sides: number): number {
  return Math.floor(Math.random() * sides) + 1;
}

/** Initialise a fresh campaign state for this faction / subfaction. */
function initCampaign(factionId: string, subfactionId?: string): CampaignState {
  return {
    gameNumber: 1,
    campaignVP: 0,
    reserveCredits: 0,
    reserveGlory: 0,
    explorationSkills: [],
    factionResources: buildInitialFactionResources(factionId, subfactionId),
    exploredLocations: [],
    shopContacts: [],
    notes: '',
  };
}

export function CampaignManager({
  warband, selectedFaction, selectedSubFaction, onUpdateWarband, onClose,
}: Props) {
  // If campaign doesn't exist yet, we initialise on first render
  const campaign: CampaignState = warband.campaign ?? initCampaign(selectedFaction, selectedSubFaction);

  const update = useCallback((patch: Partial<CampaignState>) => {
    onUpdateWarband(prev => ({
      ...prev,
      campaign: { ...(prev.campaign ?? initCampaign(selectedFaction, selectedSubFaction)), ...patch },
    }));
  }, [onUpdateWarband, selectedFaction, selectedSubFaction]);

  // Ensure campaign object is persisted if it didn't exist
  if (!warband.campaign) {
    onUpdateWarband(prev => ({ ...prev, campaign: initCampaign(selectedFaction, selectedSubFaction) }));
  }

  const bracket = getBracket(campaign.gameNumber);
  const missionTable = MISSION_TABLES[bracket];
  const explorationDiceCount = getExplorationDiceCount(campaign.gameNumber);
  const availableTables = getAvailableExplorationTables(campaign.gameNumber);
  const factionResourceDefs = useMemo(
    () => getFactionResources(selectedFaction, selectedSubFaction),
    [selectedFaction, selectedSubFaction]
  );

  const currentSubFactionName = useMemo(
    () => getSubFactionById(selectedFaction, selectedSubFaction)?.name,
    [selectedFaction, selectedSubFaction]
  );

  const selectedPatron = useMemo(
    () => (warband.patron ? getPatronById(warband.patron, selectedFaction) : undefined),
    [warband.patron, selectedFaction]
  );

  const patronAbilities = useMemo(
    () => (selectedPatron ? filterAbilitiesForSubfaction(selectedPatron.abilities, currentSubFactionName) : []),
    [selectedPatron, currentSubFactionName]
  );

  /** Patron skills held by warband models that provide warband-wide campaign effects. */
  const activeWarbandEffects = useMemo(() => {
    const results: Array<{ skillName: string; unitName: string; category: PatronWarbandEffectCategory; summary: string }> = [];
    for (const unit of warband.units) {
      for (const skill of (unit.campaignSkills ?? [])) {
        if (skill.source === 'patron') {
          const effect = PATRON_WARBAND_EFFECTS[skill.name];
          if (effect) results.push({ skillName: skill.name, unitName: unit.name, ...effect });
        }
      }
    }
    return results;
  }, [warband.units]);

  // ── Local UI state ────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<'overview' | 'missions' | 'exploration' | 'resources' | 'skills' | 'patron' | 'guide'>('overview');
  const { t } = useTranslation();
  const patronGuideSteps = t('campaign.patronGuide', { returnObjects: true }) as unknown as PatronGuideStep[];
  const [missionRoll, setMissionRoll] = useState<number | null>(null);
  const [explorationDice, setExplorationDice] = useState<number[]>([]);
  const [explorationAssignment, setExplorationAssignment] = useState<Record<string, number[]>>({});

  // ── Mission roller ────────────────────────────────────────────
  const handleRollMission = () => {
    const max = bracket === 'finale' ? 3 : 6;
    setMissionRoll(rollDice(max));
  };

  // ── Exploration roller ────────────────────────────────────────
  const handleRollExploration = () => {
    const dice: number[] = [];
    for (let i = 0; i < explorationDiceCount; i++) dice.push(rollDice(6));
    setExplorationDice(dice);
    setExplorationAssignment({});
  };

  const assignDie = (dieIdx: number, table: string) => {
    setExplorationAssignment(prev => {
      const next = { ...prev };
      // Remove die from any existing assignment
      for (const t of Object.keys(next)) {
        next[t] = (next[t] || []).filter(i => i !== dieIdx);
        if (next[t].length === 0) delete next[t];
      }
      // Assign to new table
      if (!next[table]) next[table] = [];
      next[table] = [...next[table], dieIdx];
      return next;
    });
  };

  const getTableTotal = (table: string) =>
    (explorationAssignment[table] || []).reduce((sum, idx) => sum + explorationDice[idx], 0);

  const getExplorationResult = (table: string) => {
    const total = getTableTotal(table);
    if (total === 0) return null;
    const locations = EXPLORATION_TABLES[table as keyof typeof EXPLORATION_TABLES]?.locations || [];
    // Find largest result <= total
    let best = null;
    for (const loc of locations) {
      if (loc.result <= total && (!best || loc.result > best.result)) best = loc;
    }
    return best;
  };

  // ── Resource helpers ──────────────────────────────────────────
  const adjustResource = (id: string, delta: number) => {
    const current = campaign.factionResources[id] ?? 0;
    const next = Math.max(0, current + delta);
    update({ factionResources: { ...campaign.factionResources, [id]: next } });
  };

  // ── Shop contact helpers ──────────────────────────────────────
  const addShopContact = (contact: CampaignShopContact) => {
    if (campaign.shopContacts.some(c => c.name === contact.name)) return;
    update({ shopContacts: [...campaign.shopContacts, contact] });
  };

  const removeShopContact = (name: string) => {
    update({ shopContacts: campaign.shopContacts.filter(c => c.name !== name) });
  };

  // ── Exploration skill helpers ─────────────────────────────────
  const addExplorationSkill = (skill: string) => {
    update({ explorationSkills: [...campaign.explorationSkills, skill] });
  };

  const removeExplorationSkill = (idx: number) => {
    update({ explorationSkills: campaign.explorationSkills.filter((_, i) => i !== idx) });
  };

  return (
    <div className="campaign-overlay" onClick={onClose}>
      <div className="campaign-modal" onClick={e => e.stopPropagation()}>
        {/* ── Header ──────────────────────────────────────────── */}
        <div className="campaign-header">
          <h2>{t('campaign.title')}</h2>
          <button className="campaign-close" onClick={onClose}>✕</button>
        </div>

        {/* ── Tabs ────────────────────────────────────────────── */}
        <div className="campaign-tabs">
          {(['overview', 'missions', 'exploration', 'resources', 'skills', 'patron', 'guide'] as const).map(tab => (
            <button key={tab} className={activeTab === tab ? 'active' : ''} onClick={() => setActiveTab(tab)}>
              {t(TAB_LABEL_KEYS[tab])}
            </button>
          ))}
        </div>

        {/* ── Body ────────────────────────────────────────────── */}
        <div className="campaign-body">
          {/* ── OVERVIEW TAB ──────────────────────────────────── */}
          {activeTab === 'overview' && (
            <div className="campaign-overview">
              <div className="campaign-stat-grid">
                <div className="campaign-stat">
                  <label>{t('campaign.game')}</label>
                  <div className="campaign-stat-controls">
                    <button onClick={() => update({ gameNumber: Math.max(1, campaign.gameNumber - 1) })}>−</button>
                    <span className="campaign-stat-value">{campaign.gameNumber}</span>
                    <button onClick={() => update({ gameNumber: Math.min(12, campaign.gameNumber + 1) })}>+</button>
                  </div>
                  <div className="campaign-stat-sub">{t('campaign.bracket', { label: missionTable.label })}</div>
                </div>

                <div className="campaign-stat">
                  <label>{t('campaign.campaignVP')}</label>
                  <div className="campaign-stat-controls">
                    <button onClick={() => update({ campaignVP: Math.max(0, campaign.campaignVP - 1) })}>−</button>
                    <span className="campaign-stat-value">{campaign.campaignVP}</span>
                    <button onClick={() => update({ campaignVP: campaign.campaignVP + 1 })}>+</button>
                  </div>
                </div>

                <div className="campaign-stat">
                  <label>{t('campaign.reserveCredits')}</label>
                  <div className="campaign-stat-controls">
                    <button onClick={() => update({ reserveCredits: Math.max(0, campaign.reserveCredits - 25) })}>−25</button>
                    <span className="campaign-stat-value">{campaign.reserveCredits}</span>
                    <button onClick={() => update({ reserveCredits: campaign.reserveCredits + 25 })}>+25</button>
                  </div>
                </div>

                <div className="campaign-stat">
                  <label>{t('campaign.reserveGlory')}</label>
                  <div className="campaign-stat-controls">
                    <button onClick={() => update({ reserveGlory: Math.max(0, campaign.reserveGlory - 1) })}>−</button>
                    <span className="campaign-stat-value">{campaign.reserveGlory}</span>
                    <button onClick={() => update({ reserveGlory: campaign.reserveGlory + 1 })}>+</button>
                  </div>
                </div>

                <div className="campaign-stat">
                  <label>{t('campaign.missionsPlayed')}</label>
                  <div className="campaign-stat-controls">
                    <button onClick={() => update({ missionsPlayed: Math.max(0, (campaign.missionsPlayed ?? 0) - 1) })}>−</button>
                    <span className="campaign-stat-value">{campaign.missionsPlayed ?? 0}</span>
                    <button onClick={() => update({ missionsPlayed: (campaign.missionsPlayed ?? 0) + 1 })}>+</button>
                  </div>
                  <div className="campaign-stat-sub">
                    {t('campaign.reinforceAllowance', { glory: getReinforceGloryAllowance(campaign.missionsPlayed ?? 0, warband.totalGlory || 0), threshold: 2 * (campaign.missionsPlayed ?? 0) })}
                  </div>
                </div>

                <div className="campaign-stat">
                  <label>{t('campaign.battlesPlayed')}</label>
                  <div className="campaign-stat-controls">
                    <button onClick={() => update({ battlesPlayed: Math.max(0, (campaign.battlesPlayed ?? 0) - 1) })}>−</button>
                    <span className="campaign-stat-value">{campaign.battlesPlayed ?? 0}</span>
                    <button onClick={() => update({ battlesPlayed: (campaign.battlesPlayed ?? 0) + 1 })}>+</button>
                  </div>
                  <div className="campaign-stat-sub">{t('campaign.gloryShopHint', { max: campaign.battlesPlayed ?? 0 })}</div>
                </div>

                <div className="campaign-stat">
                  <label>{t('campaign.smallerStart')}</label>
                  <div className="campaign-stat-controls">
                    <input
                      type="checkbox"
                      checked={!!campaign.smallerStart}
                      onChange={e => update({ smallerStart: e.target.checked })}
                    />
                  </div>
                  <div className="campaign-stat-sub">
                    {t('campaign.smallerStartInfo', {
                      threshold: getSmallerStart(campaign.gameNumber).threshold,
                      glory: getSmallerStart(campaign.gameNumber).glory,
                      field: getSmallerStart(campaign.gameNumber).fieldStrength,
                      merc: getSmallerStart(campaign.gameNumber).mercLimit,
                    })}
                  </div>
                </div>

                <div className="campaign-stat">
                  <label>{t('campaign.warbandPower')}</label>
                  <span className="campaign-stat-value">{calculateWarbandPower(warband)}</span>
                  <div className="campaign-stat-sub">{t('campaign.warbandPowerHint')}</div>
                </div>
              </div>

              {/* Shop contacts */}
              <div className="campaign-section">
                <h3>{t('campaign.shopContacts')}</h3>
                {campaign.shopContacts.length === 0 ? (
                  <p className="campaign-empty">{t('campaign.noShopContacts')}</p>
                ) : (
                  <div className="campaign-contact-list">
                    {campaign.shopContacts.map(c => (
                      <div key={c.name} className="campaign-contact">
                        <span>{c.name} {t('campaign.upTo')} {c.maxGloryCost} {t('campaign.glory')}</span>
                        <button onClick={() => removeShopContact(c.name)} title={t('campaign.remove')}>✕</button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="campaign-contact-add">
                  <button onClick={() => addShopContact({ name: 'Supplier', maxGloryCost: 3 })}>{t('campaign.addSupplier')}</button>
                  <button onClick={() => addShopContact({ name: 'Black Market', maxGloryCost: 7 })}>{t('campaign.addBlackMarket')}</button>
                  <button onClick={() => addShopContact({ name: 'Secret Dealer', maxGloryCost: 999 })}>{t('campaign.addSecretDealer')}</button>
                </div>
              </div>

              {/* Notes field */}
              <div className="campaign-section">
                <h3>{t('campaign.campaignNotes')}</h3>
                <textarea
                  className="campaign-notes"
                  value={campaign.notes}
                  onChange={e => update({ notes: e.target.value })}
                  placeholder={t('campaign.notesPlaceholder')}
                  rows={4}
                />
              </div>
            </div>
          )}

          {/* ── MISSIONS TAB ─────────────────────────────────── */}
          {activeTab === 'missions' && (
            <div className="campaign-missions">
              <div className="campaign-section">
                <h3>{missionTable.label} {t('campaign.roll')} {missionTable.diceType}</h3>
                <button className="campaign-roll-btn" onClick={handleRollMission}>
                  {t('campaign.rollMission')}
                </button>
                {missionRoll !== null && (
                  <div className="campaign-roll-result">
                    {t('campaign.rolled')} <strong>{missionRoll}</strong>
                  </div>
                )}
              </div>

              <div className="campaign-mission-list">
                {missionTable.missions.map(m => (
                  <div
                    key={m.roll}
                    className={`campaign-mission${missionRoll === m.roll ? ' highlight' : ''}`}
                  >
                    <div className="campaign-mission-roll">{m.roll}</div>
                    <div className="campaign-mission-info">
                      <strong>{m.name}</strong>
                      {m.isOriginal && <span className="mission-tag-original">{t('campaign.tc')}</span>}
                      <p>{m.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── EXPLORATION TAB ──────────────────────────────── */}
          {activeTab === 'exploration' && (
            <div className="campaign-exploration">
              <div className="campaign-section">
                <h3>{t('campaign.exploration')} {explorationDiceCount} {t('campaign.dice')}</h3>
                <p className="campaign-hint">
                  {t('campaign.availableTables')} {availableTables.map(t => EXPLORATION_TABLES[t].label).join(', ')}
                </p>
                <button className="campaign-roll-btn" onClick={handleRollExploration}>
                  🎲 {t('campaign.rollExploration')} {explorationDiceCount} {t('campaign.explorationDice')}
                </button>
              </div>

              {explorationDice.length > 0 && (
                <>
                  <div className="campaign-dice-row">
                    {explorationDice.map((val, idx) => {
                      // Find which table this die is assigned to
                      let assignedTable = '';
                      for (const [table, indices] of Object.entries(explorationAssignment)) {
                        if (indices.includes(idx)) assignedTable = table;
                      }
                      return (
                        <div key={idx} className="campaign-die">
                          <div className="campaign-die-value">{val}</div>
                          <div className="campaign-die-assign">
                            {availableTables.map(t => (
                              <button
                                key={t}
                                className={assignedTable === t ? 'active' : ''}
                                onClick={() => assignDie(idx, t)}
                              >
                                {t[0].toUpperCase()}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Results per table */}
                  <div className="campaign-exploration-results">
                    {availableTables.map(table => {
                      const total = getTableTotal(table);
                      const location = getExplorationResult(table);
                      if (total === 0) return null;
                      return (
                        <div key={table} className="campaign-explore-result">
                          <h4>{EXPLORATION_TABLES[table].label} {t('campaign.tableTotal')} {total}</h4>
                          {location ? (
                            <div className="explore-location">
                              <div className="explore-location-name">
                                <strong>{location.name}</strong> ({t('campaign.result')} {location.result}+)
                              </div>
                              {location.universalChoices.length > 0 && (
                                <div className="explore-choices">
                                  <div className="explore-choices-label">{t('campaign.universal')}</div>
                                  {location.universalChoices.map(c => (
                                    <div key={c.name} className="explore-choice">
                                      <strong>{c.name}:</strong> {c.description}
                                    </div>
                                  ))}
                                </div>
                              )}
                              {location.factionChoices.length > 0 && (
                                <div className="explore-choices faction">
                                  <div className="explore-choices-label">{t('campaign.factionSpecific')}</div>
                                  {location.factionChoices.map(c => (
                                    <div key={c.name} className="explore-choice">
                                      <strong>{c.name}</strong> <span className="explore-condition">{c.conditionLabel}</span>: {c.description}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="explore-location-empty">
                              {t('campaign.noLocation')}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {/* Explored history */}
              {campaign.exploredLocations.length > 0 && (
                <div className="campaign-section">
                  <h3>{t('campaign.exploredLocations')}</h3>
                  <div className="campaign-explored-list">
                    {campaign.exploredLocations.map((name, i) => (
                      <span key={i} className="explored-tag">{name}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── RESOURCES TAB ────────────────────────────────── */}
          {activeTab === 'resources' && (
            <div className="campaign-resources">
              {factionResourceDefs.length === 0 ? (
                <div className="campaign-empty">
                  {t('campaign.noResources')}
                </div>
              ) : (
                <div className="campaign-resource-grid">
                  {factionResourceDefs.map(r => (
                    <div key={r.id} className="campaign-resource">
                      <div className="campaign-resource-info">
                        <strong>{r.name}</strong>
                        <span className="campaign-resource-desc">{r.description}</span>
                      </div>
                      <div className="campaign-stat-controls">
                        <button onClick={() => adjustResource(r.id, -1)}>−</button>
                        <span className="campaign-stat-value">{campaign.factionResources[r.id] ?? 0}</span>
                        <button onClick={() => adjustResource(r.id, 1)}>+</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── SKILLS TAB ───────────────────────────────────── */}
          {activeTab === 'skills' && (            <div className="campaign-skills">
              <div className="campaign-section">
                <h3>{t('campaign.explorationSkills')}</h3>
                {campaign.explorationSkills.length === 0 ? (
                  <p className="campaign-empty">{t('campaign.noSkills')}</p>
                ) : (
                  <div className="campaign-skill-list">
                    {campaign.explorationSkills.map((skill, i) => (
                      <div key={i} className="campaign-skill-tag">
                        <strong>{skill}</strong>
                        {EXPLORATION_SKILL_DEFS[skill] && (
                          <span className="campaign-skill-desc"> — {EXPLORATION_SKILL_DEFS[skill]}</span>
                        )}
                        <button onClick={() => removeExplorationSkill(i)} title={t('campaign.remove')}>✕</button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="campaign-skill-add">
                  <span>{t('campaign.addSkill')}</span>
                  {Object.keys(EXPLORATION_SKILL_DEFS).map(skill => (
                    <button key={skill} onClick={() => addExplorationSkill(skill)}>
                      {skill}
                    </button>
                  ))}
                </div>
              </div>

              {/* Skill reference */}
              <div className="campaign-section">
                <h3>{t('campaign.skillReference')}</h3>
                <div className="campaign-skill-ref">
                  {Object.entries(EXPLORATION_SKILL_DEFS).map(([name, desc]) => (
                    <div key={name} className="skill-ref-entry">
                      <strong>{name}</strong>
                      <span>{desc}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ── PATRON TAB ───────────────────────────────────── */}
          {activeTab === 'patron' && (
            <div className="campaign-patron">
              {!selectedPatron ? (
                <div className="campaign-empty">
                  <p>{t('campaign.noPatron')}</p>
                  <p className="campaign-hint">{t('campaign.selectPatron')}</p>
                </div>
              ) : (
                <>
                  <div className="campaign-patron-header">
                    <span className="campaign-patron-icon">⚜</span>
                    <div>
                      <h3 className="campaign-patron-name">{selectedPatron.name}</h3>
                      <p className="campaign-patron-desc">{selectedPatron.description}</p>
                    </div>
                  </div>

                  <div className="campaign-section">
                    <h3>{t('campaign.patronSkills')}</h3>
                    <p className="campaign-hint">
                      {t('campaign.patronSkillsDesc')}
                    </p>
                    <ul className="campaign-patron-skills">
                      {patronAbilities.map((ability, i) => (
                        <li key={i} className="campaign-patron-skill-item">
                          <PatronAbilityChip ability={ability} />
                        </li>
                      ))}
                    </ul>
                  </div>

                  {activeWarbandEffects.length > 0 && (
                    <div className="campaign-section">
                      <h3>{t('campaign.activeEffects')}</h3>
                      <p className="campaign-hint">
                        {t('campaign.activeEffectsDesc')}
                      </p>
                      {(['cost', 'limit', 'income', 'battle'] as PatronWarbandEffectCategory[]).map(cat => {
                        const effects = activeWarbandEffects.filter(e => e.category === cat);
                        if (effects.length === 0) return null;
                        return (
                          <div key={cat} className="campaign-warband-effect-group">
                            <div className="campaign-warband-effect-cat-label">
                              {PATRON_WARBAND_EFFECT_CATEGORY_LABELS[cat]}
                            </div>
                            {effects.map((e, i) => (
                              <div key={i} className="campaign-warband-effect-row">
                                <div className="campaign-warband-effect-top">
                                  <span className="campaign-warband-effect-name">⚜ {e.skillName}</span>
                                  <span className="campaign-warband-effect-holder">{e.unitName}</span>
                                </div>
                                <p className="campaign-warband-effect-summary">{e.summary}</p>
                              </div>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="campaign-section campaign-patrons-visit">
                    <h3>{t('campaign.patronsVisit')}</h3>
                    <p className="campaign-hint">
                      {t('campaign.patronsVisitDesc')}
                    </p>
                    <div className="campaign-patrons-visit-row">
                      <div className="campaign-patrons-visit-stat">
                        <span className="campaign-patrons-visit-label">{t('campaign.reserveGlory')}</span>
                        <span className="campaign-patrons-visit-value">{campaign.reserveGlory}</span>
                      </div>
                      <button
                        className="campaign-patrons-visit-btn"
                        disabled={campaign.reserveGlory < 1}
                        onClick={() => update({
                          reserveGlory: campaign.reserveGlory - 1,
                          campaignVP: campaign.campaignVP + 1,
                        })}
                      >
                        {t('campaign.exchange')}
                      </button>
                      <div className="campaign-patrons-visit-stat">
                        <span className="campaign-patrons-visit-label">{t('campaign.campaignVP')}</span>
                        <span className="campaign-patrons-visit-value">{campaign.campaignVP}</span>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ── GUIDE TAB ─────────────────────────────────────── */}
          {activeTab === 'guide' && (
            <div className="campaign-guide">
              <p className="campaign-guide-intro">
                {t('campaign.guideIntro')} <strong>{t('campaign.patronSystem')}</strong> {t('campaign.guideOutro')}
              </p>
              {patronGuideSteps.map((step, i) => (
                <div key={i} className="campaign-guide-step">
                  <div className="campaign-guide-step-marker">
                    <span className="campaign-guide-step-num">{i + 1}</span>
                    {i < patronGuideSteps.length - 1 && <div className="campaign-guide-step-line" />}
                  </div>
                  <div className="campaign-guide-step-body">
                    <div className="campaign-guide-step-header">
                      <span className="campaign-guide-step-icon">{PATRON_GUIDE_ICONS[i]}</span>
                      <div>
                        <div className="campaign-guide-step-phase">{step.phase}</div>
                        <h3 className="campaign-guide-step-title">{step.title}</h3>
                      </div>
                    </div>
                    <p className="campaign-guide-step-desc">{step.description}</p>
                    {step.bullets && (
                      <ul className="campaign-guide-step-bullets">
                        {step.bullets.map((b, j) => <li key={j}>{b}</li>)}
                      </ul>
                    )}
                    {step.tip && (
                      <div className="campaign-guide-tip">
                        <span className="campaign-guide-tip-label">{t('campaign.tip')}</span>
                        {step.tip}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Patron Guide step icons (text lives in locale catalogs) ─────────────────
const PATRON_GUIDE_ICONS = ["⚜","🗺","⚔","🎲","💰","📋","⭐","🏆"];

interface PatronGuideStep { phase: string; title: string; description: string; bullets?: string[]; tip?: string }

