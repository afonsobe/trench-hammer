import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Warband } from '../types/index.js';
import { getAllWarbands, deleteWarbandLocal, exportWarbandToMDFile } from '../utils/export.js';
import './SavedArmiesModal.css';

interface Props {
  onLoad: (warband: Warband) => void;
  onClose: () => void;
}

export function SavedArmiesModal({ onLoad, onClose }: Props) {
  const { t } = useTranslation();
  const [warbands, setWarbands] = useState<Warband[]>(() => getAllWarbands());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleDelete = (id: string) => {
    deleteWarbandLocal(id);
    setWarbands(getAllWarbands());
    setConfirmDeleteId(null);
  };

  return (
    <div className="sam-overlay" onClick={onClose}>
      <div className="sam-modal" onClick={e => e.stopPropagation()}>
        <div className="sam-header">
          <h2>{t('savedArmies.title')}</h2>
          <button className="sam-close" onClick={onClose} title={t('savedArmies.close')}>✕</button>
        </div>

        <div className="sam-body">
          {warbands.length === 0 ? (
            <p className="sam-empty">{t('savedArmies.empty')}</p>
          ) : (
            <ul className="sam-list">
              {warbands.map(wb => {
                const totalCredits = wb.units.reduce((s, u) => s + u.totalCost, 0);
                const totalGlory   = wb.units.reduce((s, u) => s + u.totalGloryCost, 0);
                const totalModels  = wb.units.reduce((s, u) => s + u.count, 0);
                const isConfirming = confirmDeleteId === wb.id;

                return (
                  <li key={wb.id} className="sam-item">
                    <div className="sam-item-info">
                      <span className="sam-item-name">{wb.name}</span>
                      <div className="sam-item-tags">
                        <span className="sam-item-faction">{wb.faction.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())}</span>
                        {wb.subfactionName && (
                          <span className="sam-item-variant">{wb.subfactionName}</span>
                        )}
                      </div>
                      <div className="sam-item-stats">
                        <span className="sam-stat">{t('savedArmies.creditsOfLimit', { total: totalCredits, limit: wb.pointLimit })}</span>
                        {(wb.gloryLimit > 0 || totalGlory > 0) && (
                          <span className="sam-stat">{wb.gloryLimit > 0 ? t('savedArmies.gloryOfLimit', { total: totalGlory, limit: wb.gloryLimit }) : t('savedArmies.glory', { total: totalGlory })}</span>
                        )}
                        <span className="sam-stat">{t('savedArmies.models', { count: totalModels })}</span>
                        <span className="sam-stat">{t('savedArmies.units', { count: wb.units.length })}</span>
                      </div>
                    </div>
                    <div className="sam-item-actions">
                      <button
                        className="sam-btn sam-btn-load"
                        onClick={() => { onLoad(wb); onClose(); }}
                        title={t('savedArmies.loadTitle')}
                      >{t('savedArmies.load')}</button>
                      <button
                        className="sam-btn sam-btn-export"
                        onClick={() => exportWarbandToMDFile(wb)}
                        title={t('savedArmies.shareTitle')}
                      >{t('savedArmies.share')}</button>
                      {isConfirming ? (
                        <>
                          <button
                            className="sam-btn sam-btn-delete"
                            onClick={() => handleDelete(wb.id)}
                          >{t('savedArmies.confirm')}</button>
                          <button
                            className="sam-btn sam-btn-cancel"
                            onClick={() => setConfirmDeleteId(null)}
                          >{t('savedArmies.cancel')}</button>
                        </>
                      ) : (
                        <button
                          className="sam-btn sam-btn-delete"
                          onClick={() => setConfirmDeleteId(wb.id)}
                          title={t('savedArmies.deleteTitle')}
                        >{t('savedArmies.delete')}</button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
