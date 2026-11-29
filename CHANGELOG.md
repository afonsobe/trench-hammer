# Changelog

All notable changes to the Trench Hammer Army Builder application are documented here.

---

## [2.0.11] - 2026-11-29

### Changed
- Translated the remaining hardcoded UI text to pt-BR: the Patron Guide tab in Campaign Manager and the Sisterhood path labels (Novitiate / Battle Sister / Repentia).

---

## [2.0.10] - 2026-11-29

### Added
- Completed the remaining `pt-BR` translations across desktop and mobile: toast/import messages, campaign tabs, battle/matchup labels, unit-info badges, wargear categories/tool tips, Quick Build tips/prose, tactical analysis prose, and the PWA manifest metadata.
- Generated Quick Build and tactical text now follows the selected language, including when the language changes while results are open.

### Fixed
- Default warband names are translated at creation without falsely flagging saved drafts as restored/unsaved.
- Bumped the service worker cache so returning visitors pick up the localized manifest and latest assets.

---

## [2.0.9] - 2026-11-29

### Changed
- Replaced the browser tab/page icon with a new trench helmet and hammer design. Added a vector favicon, PNG fallbacks, and updated the PWA manifest and service worker cache.

---

## [2.0.8] - 2026-11-29

### Fixed
- Fixed horizontal overflow in the desktop selected-units panel: translated unit action buttons and validation badges now wrap, and the unit name stays visible.
- Completed the `pt-BR` layout audit across the remaining desktop modals/panels and the mobile UI at 390px; no further horizontal overflow was found.

---

## [2.0.7] - 2026-11-29

### Changed
- Translated the remaining UI chrome in `App.tsx`: the "session restored" and "shared warband loaded" toasts now follow the selected language. All other remaining English text is game data/rules and stays unchanged.

---

## [2.0.6] - 2026-11-29

### Changed
- Widened the desktop sidebar (360px, no flex shrink) so the pt-BR Warband Tools labels stay on one line. Long phrases such as "Link de Compartilhamento" still wrap at word boundaries, but tokens like ".md" are never split.

---

## [2.0.5] - 2026-11-29

### Fixed
- Fixed the Warband Settings buttons overflowing the sidebar in `pt-BR`: the two-column grid now keeps equal columns and long translated labels wrap instead of pushing the buttons outside the panel.
- Applied the same fix to the mobile button rows so long translations wrap without widening the row.

---

## [2.0.4] - 2026-11-16

### Added
- **Phase 3 i18n**: translated the remaining modals and panels â€” `QuickBuildWizard`, `TerrainGenerator`, `TacticalAnalysis`, `RulesReference`, `BattleReportLog`, `PsychicPanel`, `MutationsPanel`, `SavedArmiesModal`, `MercenaryPanel`, `UpgradePanel`, `EliteProgressionModal`, the Wargear/Mercenary/SubType/Lore/WarbandLore info modals, and the Sisterhood Path banner in `ArmyBuilder` â€” in both `en` and `pt-BR`.
- Wargear slot validation messages now resolve through `i18n.t` (`wargearValidation.*`).

### Fixed
- Fixed the `BattleMode` rules button using the long label instead of the short one.
- Removed a duplicated `.md / .thjson` suffix in the opponent paste hint.
- Fixed the Campaign guide intro rendering literal `t()` calls, and wired the existing Patron/Exploration hint keys into `CampaignManager`.

---

## [2.0.3] - 2026-11-13

### Added
- **Phase 2 i18n**: translated `WargearPanel`, `UnitInfoModal`, `CampaignManager` and `BattleMode` UI chrome, plus warband-level validation messages and localized export dates, in both `en` and `pt-BR`.

### Changed
- Validation messages now resolve through `i18n.t` (utils-level), keeping fallback to English for any untranslated token.

---

## [2.0.2] - 2026-11-13

### Added
- **Phase 1 i18n**: translated the main UI chrome of `ArmyBuilder.tsx` and `MobileApp.tsx` (sidebar settings, summary, warband tools, validation, available/selected units, unit card actions, hired mercenaries, dialogs) in both `en` and `pt-BR`, reusing shared keys across desktop and mobile.
- Added a `mobile` namespace for the mobile-only Tools cards.

### Changed
- `npm run i18n:check` now covers 2 namespaces (`common`, `mobile`).

---

## [2.0.1] - 2026-11-13

### Added
- **Internationalization (i18n)**: added `react-i18next` with an English reference catalog and a `pt-BR` translation. A segmented **EN | PT** switcher is available in the desktop header, the desktop About panel and the mobile About card.
- Language choice is persisted in `localStorage` (`th.lang`), detected from the browser on first visit, and applied to `<html lang>`, the document title, the meta description and the About date format.
- `npm run i18n:check` verifies that every locale mirrors the English key set.

### Changed
- Phase 0 scope translated: header, About panels, mobile tab labels and the mobile model counter. Game data (units, weapons, lore, rules) stays in English on purpose.

---

## [2.0.0] - 2026-11-13

### Changed
- **Deploy**: Removed the legacy `gh-pages` deploy path (`predeploy`/`deploy` scripts and the `gh-pages` devDependency). Publishing now relies exclusively on the GitHub Actions workflow (`.github/workflows/deploy.yml`), triggered by pushes to `master`.
- **Docs**: Updated `.github/copilot-instructions.md` deploy rules, dev server URL, root path and current version.
- **About**: Refreshed the "Last Updated" date to November 13, 2026 in both the desktop and mobile About panels.

### Notes
- Versioning continues from `2.0.0`; each following release increments the patch by `0.0.1` (2.0.1, 2.0.2, ...).

---

## [1.4.3] - 2026-07-02

### Changed
- **Validation workflow reset**: Decommissioned Vitest runner usage from active development workflow and moved legacy test files from `src/test` to `archive/legacy-tests`.
- Added lightweight validation scripts:
	- `npm run typecheck` for static TypeScript validation
	- `npm run qa:scan` for instruction-vs-data sanity scanning (`scripts/qa_scan.mjs`)
- Removed Vitest-specific config from `vite.config.ts` and `tsconfig.json`, and removed test-runner script entries from `package.json`.

---

## [1.4.2] - 2026-05-30

### Fixed
- **Foetid Blight-Drone weapon mutual exclusion**: The Drone's three integrated weapon options (Fleshmower, Twin Plague Spewers, Twin Blight Launchers) can now only be equipped one at a time â€” adding any one of them blocks the other two, matching the "choose one" rule from the Death Guard roster. Added `conflictsWith` support to the `Weapon` type and extended `validateAddWargear` / `validateLoadout` in `wargearSlotValidation.ts` to enforce weapon-level conflicts.

---

## [1.4.1] - 2026-05-27

### Fixed
- **Astartes Bike NaN cost bug (mobile)**: Equipping an Astartes Bike on any unit in the mobile layout (`MobileApp.tsx`) caused the unit's price to display "NaN Cr." and contribute 0 to the warband total. Root cause: the auto-added Twin Boltgun bonus weapon was pushed into `selectedWargear` without a `quantity` field, causing `w.cost * w.quantity = 0 * undefined = NaN` in `recalcUnitCosts`. Fixed by building the full `SelectedWargear` object (with `quantity: 1`, `type`, `costCurrency`, `grantsKeywords`) to match the desktop implementation in `ArmyBuilder.tsx`.

---

## [1.0.5] - 2026-03-02

### Added

#### Faction Weapon Databases
Added dedicated weapon arrays for 8 factions that previously had no purchasable weapons in the wargear panel. Each faction now has a full set of faction-specific weapons available in the Army Builder.

| Faction | New Weapons |
|---|---|
| Drukhari | 36 |
| Aeldari | 46 |
| Harlequins | 19 |
| Tyranids | 36 |
| T'au Empire | 48 |
| Slanni | 32 |
| Orks | 44 |
| Chaos Daemons | 14 |
| **Total** | **275** |

Weapon categories covered per faction include: basic ranged, special ranged, heavy ranged, pistols, melee, and thrown weapons as appropriate to each faction's identity.

#### Wargear Pool Integration
- Added 8 `_WEAPON_IDS` arrays in `faction_wargear.ts` mapping each faction's weapons to its purchasable wargear pool.
- Updated `FACTION_WARGEAR` entries for all 8 factions with correct base pool + faction-specific wargear + faction weapon IDs.
- Updated `factionSpecificWeaponIds` Set in `weapons.ts` with all 275 new weapon IDs.
- Updated `allWeapons` export to include all 8 new weapon arrays.

### Fixed

- **Harlequins wargear pool** was missing four shared Aeldari-family ranged weapon IDs (`shuriken_catapult`, `shuriken_rifle`, `shuriken_pistol`, `twin_shuriken_pistols`). These weapons are defined in the Aeldari weapon array and are also valid Harlequins weapons; they have been explicitly added to `HARLEQUINS_WEAPON_IDS`.

---

## [1.0.4] - 2025-02-28

### Added
- Wargear panel with per-model equipment and weapon purchasing
- Unit info modal with full stat block, keywords, and description display
- Wargear info modal with weapon/equipment detail view
- Unit sub-type selection modal (e.g. T'au Drone variants)
- Saved armies modal for local storage management
- PDF export via jsPDF
- Mobile layout (`MobileApp.tsx`) with Capacitor Android build support
- Wargear slot validation engine (`wargearSlotValidation.ts`)
- Keyword glossary data (`keywordGlossary.ts`)
- Unit abilities data (`unit_abilities.ts`)
- Faction-specific wargear data (`faction_wargear.ts`)
- Fixed-kit units database (`fixed_kit_units.ts`) for units with non-standard weapon configurations
- Complete unit definitions for all 33 factions in `factions_complete.ts`

### Changed
- Migrated from `factions.ts` to `factions_complete.ts` with full unit stat blocks for all factions
- Expanded `weapons.ts` with faction-specific weapon arrays for Necrons, Leagues of Votann, Adeptus Mechanicus, Adeptus Custodes, Vermintide, Inquisition, Adeptus Ministorum, Officio Assassinorum, and Chaos Cults

---

## [1.0.3] - 2025-02-24

### Added
- Export utilities for JSON and plain text army list formats (`exportUtils.ts`, `export.ts`)
- Local storage integration for saving and loading armies
- Validation engine (`validation.ts`) with points limit, force organisation, and keyword synergy checks

---

## [1.0.2] - 2025-02-22

### Added
- `UnitInfoModal` component for detailed unit stat viewing
- `WargearPanel` component for in-builder equipment management
- Dark theme CSS overhaul across all components
- `useMobile` hook for responsive layout detection

---

## [1.0.1] - 2025-02-21

### Added
- All 33 playable factions across Imperial, Chaos, Xenos, and Outlaw groups
- 28 stat templates covering all faction archetypes
- Faction color schemes and lore descriptions
- Shared weapon databases: basic ranged, special ranged, heavy ranged, melee, thrown, pistols
- Shared equipment database: armour, shields, field gear

---

## [1.0.0] - 2025-02-20

### Added
- Initial release of the Trench Hammer Army Builder
- React 19 + TypeScript + Vite project scaffold
- `ArmyBuilder` component with faction selector, unit roster, and real-time point calculation
- 3 initial factions: Adeptus Astartes, Astra Militarum, Adeptus Custodes
- 29 weapon definitions, 18 equipment pieces
- PWA manifest and service worker
- Capacitor configuration for Android build target
