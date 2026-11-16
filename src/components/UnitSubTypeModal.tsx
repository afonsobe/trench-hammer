import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { UnitOption, UnitSubType } from '../types/index.js';
import { KeywordChip } from './KeywordChip.js';
import './UnitSubTypeModal.css';

interface Props {
  unit: UnitOption;
  onConfirm: (subType: UnitSubType) => void;
  onCancel: () => void;
}

function costBadge(mod: number): string {
  if (mod === 0) return '';
  return mod > 0 ? `+${mod}` : `${mod}`;
}

export function UnitSubTypeModal({ unit, onConfirm, onCancel }: Props) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<string | null>(null);

  const subTypes = unit.unitSubTypes ?? [];
  const chosenSubType = subTypes.find(st => st.id === selected) ?? null;

  return (
    <div className="subtype-modal-overlay" onClick={onCancel}>
      <div className="subtype-modal" onClick={e => e.stopPropagation()}>
        <div className="subtype-modal-header">
          <h2>{t('subType.recruit', { name: unit.name })}</h2>
          <p className="subtype-modal-prompt">
            {t('subType.chooseHint')}
          </p>
          <button className="subtype-modal-close" onClick={onCancel} aria-label={t('subType.close')}>×</button>
        </div>

        <div className="subtype-options-list">
          {subTypes.map(st => {
            const badge = costBadge(st.creditCostModifier);
            const finalCost = unit.baseCost + st.creditCostModifier;
            const isSelected = selected === st.id;
            return (
              <button
                key={st.id}
                className={`subtype-option-card${isSelected ? ' selected' : ''}`}
                onClick={() => setSelected(st.id)}
              >
                <div className="subtype-option-titlerow">
                  <span className="subtype-option-name">{st.name}</span>
                  <span className="subtype-option-badges">
                    {badge && <span className="subtype-cost-badge">{badge} {t('builder.credits')}</span>}
                    {st.limit != null && (
                      <span className="subtype-limit-badge">{t('subType.limit', { limit: st.limit })}</span>
                    )}
                    <span className="subtype-final-cost">{t('subType.perModel', { cost: finalCost })}</span>
                  </span>
                </div>
                {st.grantedKeywords && st.grantedKeywords.length > 0 && (
                  <div className="subtype-keywords">
                    {st.grantedKeywords.map(kw => (
                      <KeywordChip key={kw} keyword={kw} className="subtype-keyword-chip" />
                    ))}
                  </div>
                )}
                <p className="subtype-option-desc">{st.description}</p>
              </button>
            );
          })}
        </div>

        <div className="subtype-modal-footer">
          <button className="btn-cancel" onClick={onCancel}>{t('subType.cancel')}</button>
          <button
            className="btn-confirm"
            disabled={!chosenSubType}
            onClick={() => chosenSubType && onConfirm(chosenSubType)}
          >
            {t('subType.add', { name: chosenSubType ? chosenSubType.name : unit.name })}
          </button>
        </div>
      </div>
    </div>
  );
}
