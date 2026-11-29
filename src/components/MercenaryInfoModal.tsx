import React from 'react';
import { useTranslation } from 'react-i18next';
import { Mercenary } from '../types/index.js';
import { KeywordChip } from './KeywordChip.js';
import './MercenaryInfoModal.css';

interface MercenaryInfoModalProps {
  mercenary: Mercenary;
  onClose: () => void;
}

export const MercenaryInfoModal: React.FC<MercenaryInfoModalProps> = ({ mercenary, onClose }) => {
  const { t } = useTranslation();
  const hasPsychic = (mercenary.psychicPowers?.length ?? 0) > 0;

  return (
    <div className="merc-info-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="merc-info-panel" role="dialog" aria-modal aria-label={t('mercenaryInfo.infoLabel', { name: mercenary.name })}>

        {/* ── Header ───────────────────────────────────────── */}
        <div className="merc-info-header">
          <div className="merc-info-header-left">
            <h2 className="merc-info-name">{mercenary.name}</h2>
            <div className="merc-info-subcat">{mercenary.subcategory}</div>
          </div>
          <div className="merc-info-header-right">
            <div className="merc-info-glory-badge">
              {mercenary.gloryCost} <span>{t('mercenaryInfo.glory')}</span>
            </div>
            <button className="merc-info-close-btn" onClick={onClose} aria-label={t('mercenaryInfo.close')}>✕</button>
          </div>
        </div>

        {/* ── Stats ────────────────────────────────────────── */}
        {mercenary.stats && (
          <div className="merc-info-section">
            <div className="merc-info-section-title">{t('mercenaryInfo.stats')}</div>
            <div className="merc-info-stats-row">
              {[
                { label: t('battle.movement'), value: mercenary.stats.movement },
                { label: t('battle.ranged'), value: mercenary.stats.ranged },
                { label: t('battle.melee'), value: mercenary.stats.melee },
                { label: t('battle.armour'), value: mercenary.stats.armour },
                { label: t('battle.base'), value: mercenary.stats.base },
              ].map(({ label, value }) => (
                <div key={label} className="merc-info-stat-cell">
                  <div className="merc-info-stat-label">{label}</div>
                  <div className="merc-info-stat-value">{value}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Keywords ─────────────────────────────────────── */}
        {mercenary.keywords && mercenary.keywords.length > 0 && (
          <div className="merc-info-keywords-row">
            {mercenary.keywords.map((kw) => (
              <KeywordChip key={kw} keyword={kw} className="merc-info-keyword-tag" />
            ))}
          </div>
        )}

        {/* ── Battlekit ────────────────────────────────────── */}
        {mercenary.weapons && mercenary.weapons.length > 0 && (
          <div className="merc-info-section">
            <div className="merc-info-section-title">{t('mercenaryInfo.battlekit')}</div>
            <table className="merc-info-weapon-table">
              <thead>
                <tr>
                  <th>{t('mercenaryInfo.name')}</th>
                  <th>{t('mercenaryInfo.profileRules')}</th>
                </tr>
              </thead>
              <tbody>
                {mercenary.weapons.map((w, i) => (
                  <tr key={i} className={i % 2 === 1 ? 'alt' : ''}>
                    <td className="weapon-name">{w.name}</td>
                    <td className="weapon-profile">{w.profile}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* ── Abilities ────────────────────────────────────── */}
        {mercenary.abilities && mercenary.abilities.length > 0 && (
          <div className="merc-info-section">
            <div className="merc-info-section-title">{t('mercenaryInfo.abilities')}</div>
            <div className="merc-info-abilities">
              {mercenary.abilities.map((ab, i) => (
                <div key={i} className="merc-info-ability">
                  <span className="merc-info-ability-name">{ab.name}:</span>
                  <span className="merc-info-ability-desc"> {ab.description}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Psychic Powers ───────────────────────────────── */}
        {hasPsychic && (
          <div className="merc-info-section merc-info-section--psychic">
            <div className="merc-info-section-title">{t('mercenaryInfo.psychicPowers')}</div>
            <div className="merc-info-abilities">
              {mercenary.psychicPowers!.map((p, i) => (
                <div key={i} className="merc-info-ability">
                  <span className="merc-info-ability-name">{p.name}:</span>
                  <span className="merc-info-ability-desc"> {p.description}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Description note (if any) ─────────────────────── */}
        {mercenary.description && (
          <div className="merc-info-description">{mercenary.description}</div>
        )}

        {/* ── Footer ───────────────────────────────────────── */}
        <div className="merc-info-footer">
          <button className="merc-info-done-btn" onClick={onClose}>{t('mercenaryInfo.close')}</button>
        </div>
      </div>
    </div>
  );
};

export default MercenaryInfoModal;
