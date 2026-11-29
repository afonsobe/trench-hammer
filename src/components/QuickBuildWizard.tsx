import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  quickBuild,
  PLAY_STYLE_LABELS,
  PLAY_STYLE_ICONS,
  PLAY_STYLE_DESCS,
  ROLE_ICONS,
  ROLE_LABELS,
  ROLE_TIPS,
  type PlayStyle,
  type QuickBuildResult,
} from '../utils/quickBuild.js';
import { allFactions } from '../data/factions_complete.js';
import { factionHasSubFactions, getSubFactions, getDefaultSubFactionId } from '../data/subfactions.js';
import type { WarbandUnit } from '../types/index.js';
import i18n from '../i18n';
import './QuickBuildWizard.css';

interface Props {
  onClose: () => void;
  onApplyBuild: (
    factionId: string,
    subfactionId: string,
    creditLimit: number,
    gloryLimit: number,
    units: WarbandUnit[],
  ) => void;
}

const ALL_PLAY_STYLES: PlayStyle[] = ['balanced', 'aggressive', 'ranged', 'horde', 'elite'];

const CREDIT_PRESETS = [500, 700, 1000, 1200, 1500];

export function QuickBuildWizard({ onClose, onApplyBuild }: Props) {
  const { t } = useTranslation();
  // ── Step 1 state ──────────────────────────────────────────────────────────
  const [creditLimit, setCreditLimit] = useState(700);
  const [gloryLimit,  setGloryLimit]  = useState(0);
  const [factionId,   setFactionId]   = useState<string>('__beginner__');
  const [subfactionId, setSubfactionId] = useState<string>('no_variant');
  const [playStyle,   setPlayStyle]   = useState<PlayStyle>('balanced');

  // ── Reset subfaction whenever faction changes ─────────────────────────────
  useEffect(() => {
    if (factionId !== '__beginner__') {
      setSubfactionId(getDefaultSubFactionId(factionId));
    } else {
      setSubfactionId('no_variant');
    }
  }, [factionId]);

  // ── Step 2 state ──────────────────────────────────────────────────────────
  const [step,    setStep]    = useState<1 | 2>(1);
  const [results, setResults] = useState<QuickBuildResult[]>([]);
  /** When "Best for Beginners" produces multiple options, drill into one */
  const [detail,  setDetail]  = useState<QuickBuildResult | null>(null);

  // ── Derived ───────────────────────────────────────────────────────────────
  const isBeginnerMode = factionId === '__beginner__';

  function handleGenerate() {
    const id = isBeginnerMode ? null : factionId;
    const built = quickBuild({ factionId: id, creditLimit, gloryLimit, playStyle, subfactionId: isBeginnerMode ? undefined : subfactionId });
    setResults(built);
    setDetail(isBeginnerMode ? null : (built[0] ?? null));
    setStep(2);
  }

  // Rebuild generated prose when the language changes on the results step.
  // Depend only on the language so merely entering/leaving step 2 does not regenerate.
  const language = i18n.language;
  useEffect(() => {
    if (step !== 2) return;
    const id = isBeginnerMode ? null : factionId;
    const built = quickBuild({ factionId: id, creditLimit, gloryLimit, playStyle, subfactionId: isBeginnerMode ? undefined : subfactionId });
    setResults(built);
    setDetail(isBeginnerMode ? null : (built[0] ?? null));
  }, [language]);

  function handleLoad(result: QuickBuildResult) {
    onApplyBuild(result.factionId, subfactionId, creditLimit, gloryLimit, result.warbandUnits);
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="qbw-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="qbw-modal">
        {/* Header */}
        <div className="qbw-header">
          <div className="qbw-header-left">
            <h2 className="qbw-title">{t('quickBuild.title')}</h2>
            <p className="qbw-subtitle">{t('quickBuild.subtitle')}</p>
          </div>
          <button className="qbw-close" onClick={onClose}>✕</button>
        </div>

        {step === 1 && (
          <div className="qbw-body">
            {/* Budget */}
            <section className="qbw-section">
              <h3 className="qbw-section-title">{t('quickBuild.budget')}</h3>
              <div className="qbw-budget-row">
                <div className="qbw-field">
                  <label className="qbw-label">{t('quickBuild.credits')}</label>
                  <div className="qbw-number-row">
                    <button className="qbw-spin" onClick={() => setCreditLimit(v => Math.max(200, v - 50))}>−</button>
                    <input
                      className="qbw-input"
                      type="number"
                      min={200} max={2000} step={50}
                      value={creditLimit}
                      onChange={e => setCreditLimit(Math.max(200, Math.min(2000, +e.target.value || 700)))}
                    />
                    <button className="qbw-spin" onClick={() => setCreditLimit(v => Math.min(2000, v + 50))}>+</button>
                  </div>
                  <div className="qbw-presets">
                    {CREDIT_PRESETS.map(p => (
                      <button
                        key={p}
                        className={`qbw-preset${creditLimit === p ? ' qbw-preset--active' : ''}`}
                        onClick={() => setCreditLimit(p)}
                      >{p}</button>
                    ))}
                  </div>
                </div>

                <div className="qbw-field">
                  <label className="qbw-label">{t('quickBuild.gloryPoints')}</label>
                  <div className="qbw-number-row">
                    <button className="qbw-spin" onClick={() => setGloryLimit(v => Math.max(0, v - 1))}>−</button>
                    <input
                      className="qbw-input qbw-input--sm"
                      type="number"
                      min={0} max={30} step={1}
                      value={gloryLimit}
                      onChange={e => setGloryLimit(Math.max(0, Math.min(30, +e.target.value || 0)))}
                    />
                    <button className="qbw-spin" onClick={() => setGloryLimit(v => Math.min(30, v + 1))}>+</button>
                  </div>
                  <p className="qbw-hint">{t('quickBuild.gloryHint')}</p>
                </div>
              </div>
            </section>

            {/* Faction */}
            <section className="qbw-section">
              <h3 className="qbw-section-title">{t('quickBuild.faction')}</h3>
              <select
                className="qbw-select"
                value={factionId}
                onChange={e => setFactionId(e.target.value)}
              >
                <option value="__beginner__">{t('quickBuild.beginnerOption')}</option>
                <optgroup label={t('quickBuild.allFactions')}>
                  {allFactions.map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </optgroup>
              </select>
              {isBeginnerMode && (
                <p className="qbw-hint qbw-hint--info">
                  {t('quickBuild.beginnerHint')}
                </p>
              )}
            </section>

            {/* Warband Variant (subfaction) — only when a specific faction is chosen and it has variants */}
            {!isBeginnerMode && factionHasSubFactions(factionId) && (
              <section className="qbw-section">
                <h3 className="qbw-section-title">{t('quickBuild.warbandVariant')}</h3>
                <select
                  className="qbw-select"
                  value={subfactionId}
                  onChange={e => setSubfactionId(e.target.value)}
                >
                  {(getSubFactions(factionId)?.subFactions ?? []).map(sf => (
                    <option key={sf.id} value={sf.id}>{sf.name}</option>
                  ))}
                </select>
              </section>
            )}

            {/* Play style */}
            <section className="qbw-section">
              <h3 className="qbw-section-title">{t('quickBuild.playStyle')}</h3>
              <div className="qbw-style-grid">
                {ALL_PLAY_STYLES.map(s => (
                  <button
                    key={s}
                    className={`qbw-style-card${playStyle === s ? ' qbw-style-card--active' : ''}`}
                    onClick={() => setPlayStyle(s)}
                  >
                    <span className="qbw-style-icon">{PLAY_STYLE_ICONS[s]}</span>
                    <span className="qbw-style-label">{PLAY_STYLE_LABELS[s]}</span>
                    <span className="qbw-style-desc">{PLAY_STYLE_DESCS[s]}</span>
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}

        {step === 2 && !detail && (
          /* ── Beginner multi-card view ───────────────────────────────────── */
          <div className="qbw-body">
            <p className="qbw-results-intro">
              {t('quickBuild.resultsStart')} <strong>{results.length}</strong> {t('quickBuild.resultsBuilds')}{' '}
              <strong>{creditLimit} {t('quickBuild.resultsCredits')}</strong>. {t('quickBuild.resultsEnd')}{' '}
              <em>{t('quickBuild.loadWord')}</em> {t('quickBuild.resultsTail')}
            </p>
            <div className="qbw-cards-grid">
              {results.map(r => (
                <div key={r.factionId} className="qbw-faction-card" onClick={() => setDetail(r)}>
                  <div className="qbw-fc-header">
                    <span className="qbw-fc-name">{r.factionName}</span>
                    <span className="qbw-fc-badge">{PLAY_STYLE_ICONS[r.playStyle]} {PLAY_STYLE_LABELS[r.playStyle]}</span>
                  </div>
                  <div className="qbw-fc-stats">
                    <span>{t('quickBuild.models', { count: r.totalModels })}</span>
                    <span>{r.totalCredits} cr</span>
                  </div>
                  <p className="qbw-fc-tip">{r.factionTip}</p>
                  <div className="qbw-fc-units">
                    {r.units.slice(0, 4).map((li, i) => (
                      <span key={i} className="qbw-fc-unit">
                        {li.count}× {li.unit.name}
                      </span>
                    ))}
                    {r.units.length > 4 && <span className="qbw-fc-unit qbw-fc-unit--more">{t('quickBuild.more', { count: r.units.length - 4 })}</span>}
                  </div>
                  <button className="qbw-load-btn" onClick={e => { e.stopPropagation(); handleLoad(r); }}>
                    {t('quickBuild.loadThisBuild')}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 2 && detail && (
          /* ── Detail / single-faction view ──────────────────────────────── */
          <div className="qbw-body">
            <div className="qbw-detail-header">
              <div>
                <h3 className="qbw-detail-title">{detail.buildLabel}</h3>
                <div className="qbw-detail-chips">
                  <span className="qbw-chip">{t('quickBuild.models', { count: detail.totalModels })}</span>
                  <span className="qbw-chip">{detail.totalCredits} / {creditLimit} cr</span>
                  <span className="qbw-chip">{PLAY_STYLE_ICONS[detail.playStyle]} {PLAY_STYLE_LABELS[detail.playStyle]}</span>
                </div>
              </div>
            </div>

            {/* Unit list */}
            <table className="qbw-unit-table">
              <thead>
                <tr>
                  <th>{t('quickBuild.unit')}</th>
                  <th>{t('quickBuild.type')}</th>
                  <th>{t('quickBuild.role')}</th>
                  <th className="qbw-th-r">×</th>
                  <th className="qbw-th-r">{t('quickBuild.ea')}</th>
                  <th className="qbw-th-r">{t('quickBuild.totalCol')}</th>
                </tr>
              </thead>
              <tbody>
                {detail.units.map((li, i) => (
                  <tr key={i} className={li.unit.unitType === 'elite' ? 'qbw-row-elite' : ''}>
                    <td>
                      {li.unit.name}
                      {li.appliedSubType && (
                        <span className="qbw-subtype-tag"> ({li.appliedSubType.name})</span>
                      )}
                    </td>
                    <td><span className={`qbw-type-badge qbw-type-badge--${li.unit.unitType}`}>{li.unit.unitType}</span></td>
                    <td>
                      <span
                        className={`qbw-role-badge qbw-role-badge--${li.tacticalRole}`}
                        title={ROLE_TIPS[li.tacticalRole]}
                      >
                        {ROLE_ICONS[li.tacticalRole]} {ROLE_LABELS[li.tacticalRole]}
                      </span>
                    </td>
                    <td className="qbw-td-r">{li.count}</td>
                    <td className="qbw-td-r">{li.unit.baseCost} cr</td>
                    <td className="qbw-td-r qbw-td-total">{li.creditCost} cr</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3} className="qbw-tfoot-label">{t('quickBuild.totalLabel')}</td>
                  <td className="qbw-td-r">{detail.totalModels}</td>
                  <td />
                  <td className="qbw-td-r qbw-td-total">{detail.totalCredits} cr</td>
                </tr>
              </tfoot>
            </table>

            {/* Tips */}
            <div className="qbw-tips-grid">
              <div className="qbw-tip-box qbw-tip-box--faction">
                <h4>{t('quickBuild.aboutFaction')}</h4>
                <p>{detail.factionTip}</p>
              </div>
              <div className="qbw-tip-box qbw-tip-box--style">
                <h4>{t('quickBuild.playStyleLine', { style: PLAY_STYLE_LABELS[detail.playStyle] })}</h4>
                <p>{detail.playstyleTip}</p>
              </div>
            </div>

            <details className="qbw-tips-expand">
              <summary>{t('quickBuild.beginnerTips')}</summary>
              <ul className="qbw-tips-list">
                {detail.generalTips.map((t, i) => <li key={i}>{t}</li>)}
              </ul>
            </details>
          </div>
        )}

        {/* Footer */}
        <div className="qbw-footer">
          {step === 1 && (
            <>
              <button className="qbw-btn qbw-btn--secondary" onClick={onClose}>{t('quickBuild.cancel')}</button>
              <button className="qbw-btn qbw-btn--primary" onClick={handleGenerate}>
                {t('quickBuild.generate')}
              </button>
            </>
          )}
          {step === 2 && !detail && (
            <>
              <button className="qbw-btn qbw-btn--secondary" onClick={() => setStep(1)}>{t('quickBuild.back')}</button>
              <span className="qbw-footer-note">{t('quickBuild.cardHint')}</span>
            </>
          )}
          {step === 2 && detail && (
            <>
              <button className="qbw-btn qbw-btn--secondary" onClick={() => {
                if (isBeginnerMode) setDetail(null);
                else setStep(1);
              }}>{t('quickBuild.back')}</button>
              <button className="qbw-btn qbw-btn--primary" onClick={() => handleLoad(detail)}>
                {t('quickBuild.loadThisBuild')}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
