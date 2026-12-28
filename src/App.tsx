import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BusinessModal, BusinessTab } from './components/BusinessModal';
import { GarageModal } from './components/GarageModal';
import { HudOverlay } from './components/HudOverlay';
import { MarketModal, MarketTab } from './components/MarketModal';
import { MobileControls } from './components/MobileControls';
import { PauseModal } from './components/PauseModal';
import { TitleScreen } from './components/TitleScreen';
import { BUSINESS_DEFS, STAFF_DEFS } from './game/catalog';
import {
  advanceDay,
  applyXp,
  clearStorageSave,
  computeNetWorth,
  createHiredStaff,
  createInitialSave,
  deserializeSave,
  formatRub,
  getBusinessUpgradePrice,
  getCarDamageBreakdown,
  getCarTrueValue,
  getInspectionCost,
  getItemRepairCost,
  getItemTrueValue,
  getRepairCostDiscount,
  getSellPriceBonus,
  loadSaveFromStorage,
  saveToStorage,
  serializeSave,
  upgradeSkillCost,
} from './game/economy';
import { GameEngine } from './game/engine';
import {
  BusinessId,
  CarTuning,
  DamagePartId,
  GameSaveData,
  GameScreenState,
  GraphicsQuality,
  HudSnapshot,
  SkillId,
  StaffRoleId,
  ToastMessage,
  ZoneId,
} from './game/types';

type ActiveOverlay =
  | { type: 'none' }
  | { type: 'garage' }
  | { type: 'market'; tab: MarketTab; focusCarId?: string | null }
  | { type: 'business'; tab: BusinessTab };

const INITIAL_HUD: HudSnapshot = {
  speedKmh: 0,
  gear: 1,
  rpm: 900,
  drifting: false,
  playerX: 0,
  playerZ: 24,
  playerHeading: Math.PI,
  nearbyZone: null,
  nearbyCarId: null,
  fps: 60,
  isSoftwareGl: false,
  dayProgress: 0,
};

function isTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 820;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const toastIdRef = useRef(1);

  const [existingSaveFound] = useState<boolean>(() => loadSaveFromStorage() !== null);
  const [save, setSave] = useState<GameSaveData>(() => loadSaveFromStorage() ?? createInitialSave());
  const saveRef = useRef<GameSaveData>(save);
  saveRef.current = save;

  const [screen, setScreen] = useState<GameScreenState>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' ? 'playing' : 'title';
  });
  const screenRef = useRef<GameScreenState>(screen);
  screenRef.current = screen;

  const [overlay, setOverlay] = useState<ActiveOverlay>({ type: 'none' });
  const overlayRef = useRef<ActiveOverlay>(overlay);
  overlayRef.current = overlay;

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isTouchViewport, setIsTouchViewport] = useState<boolean>(() => isTouchDevice());

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const commitSave = useCallback((mutator: (draft: GameSaveData) => void) => {
    setSave((prev) => {
      const draft: GameSaveData = JSON.parse(JSON.stringify(prev));
      mutator(draft);
      const nw = computeNetWorth(draft);
      if (nw > draft.bestNetWorth) draft.bestNetWorth = nw;
      draft.lastSavedAt = Date.now();
      saveToStorage(draft);
      saveRef.current = draft;
      return draft;
    });
  }, []);

  const openZoneOverlay = useCallback((zoneId: ZoneId, focusCarId: string | null) => {
    engineRef.current?.getSound().playClick();
    if (zoneId === 'garage') {
      setOverlay({ type: 'garage' });
      engineRef.current?.setGarageMode(true);
    } else if (zoneId === 'car_market') {
      setOverlay({ type: 'market', tab: 'cars', focusCarId });
    } else if (zoneId === 'electronics') {
      setOverlay({ type: 'market', tab: 'gadgets' });
    } else if (zoneId === 'real_estate') {
      setOverlay({ type: 'market', tab: 'properties' });
    } else if (zoneId === 'hq') {
      setOverlay({ type: 'business', tab: 'business' });
    }
  }, []);

  const closeOverlay = useCallback(() => {
    const wasGarage = overlayRef.current.type === 'garage';
    setOverlay({ type: 'none' });
    if (wasGarage) {
      engineRef.current?.setGarageMode(false);
    }
    engineRef.current?.setModalOpen(false);
    (document.activeElement as HTMLElement | null)?.blur?.();
  }, []);

  const handleTogglePause = useCallback(() => {
    setScreen((prev) => {
      if (prev === 'playing') return 'paused';
      if (prev === 'paused') return 'playing';
      return prev;
    });
  }, []);

  const handleToggleMute = useCallback(() => {
    commitSave((d) => {
      d.settings.muted = !d.settings.muted;
      engineRef.current?.setMuted(d.settings.muted);
    });
  }, [commitSave]);

  const handleDayTick = useCallback(() => {
    let summaryText = '';
    commitSave((d) => {
      const { summary, repairedCount } = advanceDay(d);
      const sign = summary.netPerDay >= 0 ? '+' : '';
      summaryText = `День ${d.day}: ${sign}${formatRub(summary.netPerDay)}`;
      if (repairedCount > 0) summaryText += ` · Механик подтянул ${repairedCount} авто`;
    });
    if (summaryText) pushToast(summaryText, 'info');
  }, [commitSave, pushToast]);

  // Sync body dataset.state for game shell contract & automated tests
  useEffect(() => {
    document.body.dataset.state = screen;
    engineRef.current?.setScreenState(screen);
  }, [screen]);

  // Sync modal open flag to engine
  useEffect(() => {
    engineRef.current?.setModalOpen(overlay.type !== 'none' && overlay.type !== 'garage');
  }, [overlay]);

  // Mount isolated Three.js engine once
  useEffect(() => {
    if (!mountRef.current) return;
    const initSave = saveRef.current;
    const activeCar =
      initSave.ownedCars.find((c) => c.id === initSave.activeCarId) ?? initSave.ownedCars[0];

    const engine = new GameEngine(mountRef.current, activeCar, initSave.marketCars, {
      onHudUpdate: (snap) => {
        setHud(snap);
      },
      onInteractZone: (zoneId, carId) => {
        if (screenRef.current === 'playing') {
          openZoneOverlay(zoneId, carId);
        }
      },
      onTogglePause: () => handleTogglePause(),
      onToggleMute: () => handleToggleMute(),
      onDayTick: () => handleDayTick(),
    });
    engine.setMuted(initSave.settings.muted);
    engine.applyGraphicsQuality(initSave.settings.graphicsQuality);
    engine.setScreenState(screenRef.current);
    engineRef.current = engine;

    const onResize = () => setIsTouchViewport(isTouchDevice());
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync active car & market cars into 3D scene when save updates
  useEffect(() => {
    const activeCar = save.ownedCars.find((c) => c.id === save.activeCarId) ?? save.ownedCars[0];
    if (activeCar) {
      engineRef.current?.syncActiveCar(activeCar);
    }
  }, [save.activeCarId, save.ownedCars]);

  useEffect(() => {
    engineRef.current?.syncMarketCars(save.marketCars);
  }, [save.marketCars]);

  // Title Screen keyboard handshake (Enter / Space starts)
  useEffect(() => {
    if (screen !== 'title') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur?.();
        setScreen('playing');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen]);

  const startNewGame = useCallback(() => {
    clearStorageSave();
    const fresh = createInitialSave();
    saveToStorage(fresh);
    setSave(fresh);
    saveRef.current = fresh;
    setOverlay({ type: 'none' });
    engineRef.current?.setGarageMode(false);
    engineRef.current?.resetToSpawn();
    setScreen('playing');
    (document.activeElement as HTMLElement | null)?.blur?.();
    pushToast('Добро пожаловать в Перекуп 3D! Заедьте в Гараж или на Авторынок.', 'info');
  }, [pushToast]);

  const continueGame = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    setScreen('playing');
  }, []);

  // Market & Garage Economy Handlers
  const handleInspectCar = useCallback(
    (carId: string) => {
      commitSave((d) => {
        const car = d.marketCars.find((c) => c.id === carId);
        if (!car || car.inspectLevelDone >= 4) return;
        const cost = getInspectionCost(car.baseMarketPrice, d.skills.diagnost);
        if (d.cash < cost) return;
        d.cash -= cost;
        // Diagnost >= 1 inspects 2 zones per pass, >= 3 inspects entire car at once!
        const steps = d.skills.diagnost >= 3 ? 4 : d.skills.diagnost >= 1 ? 2 : 1;
        for (let s = 0; s < steps && car.inspectLevelDone < 4; s++) {
          car.damages[car.inspectLevelDone].inspected = true;
          car.inspectLevelDone += 1;
        }
        const xpRes = applyXp(d, 18);
        engineRef.current?.getSound().playInspect();
        if (xpRes.leveledUp) {
          engineRef.current?.getSound().playLevelUp();
          pushToast(`Новый уровень ${xpRes.newLevel}! +1 очко навыков`, 'success');
        }
      });
    },
    [commitSave, pushToast],
  );

  const handleBuyCar = useCallback(
    (carId: string, finalPrice: number) => {
      commitSave((d) => {
        const idx = d.marketCars.findIndex((c) => c.id === carId);
        if (idx === -1 || d.cash < finalPrice) {
          engineRef.current?.getSound().playError();
          return;
        }
        const [car] = d.marketCars.splice(idx, 1);
        d.cash -= finalPrice;
        car.owned = true;
        car.purchasePrice = finalPrice;
        car.damages.forEach((dm) => (dm.inspected = true));
        car.inspectLevelDone = 4;
        d.ownedCars.push(car);
        d.activeCarId = car.id;
        d.dealsCompleted += 1;
        const xpRes = applyXp(d, 55);
        engineRef.current?.getSound().playCash();
        pushToast(`Куплено: ${car.brand} ${car.name} за ${formatRub(finalPrice)}!`, 'success');
        if (xpRes.leveledUp) {
          engineRef.current?.getSound().playLevelUp();
          pushToast(`Новый уровень ${xpRes.newLevel}! +1 очко навыков`, 'success');
        }
      });
    },
    [commitSave, pushToast],
  );

  const handleInspectItem = useCallback(
    (itemId: string) => {
      commitSave((d) => {
        const item = d.marketItems.find((i) => i.id === itemId);
        if (!item || item.inspected) return;
        const cost = getInspectionCost(item.baseMarketPrice, d.skills.diagnost);
        if (d.cash < cost) return;
        d.cash -= cost;
        item.inspected = true;
        item.defects.forEach((df) => (df.inspected = true));
        applyXp(d, 15);
        engineRef.current?.getSound().playInspect();
      });
    },
    [commitSave],
  );

  const handleBuyItem = useCallback(
    (itemId: string, finalPrice: number) => {
      commitSave((d) => {
        const idx = d.marketItems.findIndex((i) => i.id === itemId);
        if (idx === -1 || d.cash < finalPrice) {
          engineRef.current?.getSound().playError();
          return;
        }
        const [item] = d.marketItems.splice(idx, 1);
        d.cash -= finalPrice;
        item.owned = true;
        item.purchasePrice = finalPrice;
        item.inspected = true;
        item.defects.forEach((df) => (df.inspected = true));
        d.ownedItems.push(item);
        d.dealsCompleted += 1;
        const xpRes = applyXp(d, 40);
        engineRef.current?.getSound().playCash();
        pushToast(`Куплено: ${item.name} за ${formatRub(finalPrice)}`, 'success');
        if (xpRes.leveledUp) {
          engineRef.current?.getSound().playLevelUp();
          pushToast(`Новый уровень ${xpRes.newLevel}! +1 очко навыков`, 'success');
        }
      });
    },
    [commitSave, pushToast],
  );

  const handleRepairPart = useCallback(
    (carId: string, partId: DamagePartId) => {
      commitSave((d) => {
        const car = d.ownedCars.find((c) => c.id === carId);
        if (!car) return;
        const part = car.damages.find((p) => p.id === partId);
        if (!part || part.severity <= 0.01) return;
        const dmg = getCarDamageBreakdown(car).parts.find((p) => p.id === partId);
        if (!dmg) return;
        const cost = Math.round(dmg.repairCost * (1 - getRepairCostDiscount(d)));
        if (d.cash < cost) return;
        d.cash -= cost;
        part.severity = 0;
        part.defectNote = 'Отремонтировано';
        applyXp(d, 16);
        engineRef.current?.getSound().playWrench();
        pushToast(`Узел «${part.label}» восстановлен!`, 'success');
      });
    },
    [commitSave, pushToast],
  );

  const handleWashCar = useCallback(
    (carId: string) => {
      commitSave((d) => {
        const car = d.ownedCars.find((c) => c.id === carId);
        if (!car) return;
        const hasWash = d.businesses.some((b) => b.id === 'car_wash');
        const cost = hasWash ? 0 : Math.round(6000 * (1 - getRepairCostDiscount(d)));
        if (d.cash < cost) return;
        d.cash -= cost;
        car.tuning.cleanliness = 100;
        engineRef.current?.getSound().playInspect();
        pushToast('Автомобиль отмыт и отполирован!', 'success');
      });
    },
    [commitSave, pushToast],
  );

  const handleUpdateTuning = useCallback(
    (carId: string, patch: Partial<CarTuning>, cost: number) => {
      commitSave((d) => {
        const car = d.ownedCars.find((c) => c.id === carId);
        if (!car || d.cash < cost) return;
        d.cash -= cost;
        car.tuning = { ...car.tuning, ...patch };
        if (cost > 0) applyXp(d, 12);
        engineRef.current?.getSound().playWrench();
      });
    },
    [commitSave],
  );

  const handleSellCar = useCallback(
    (carId: string) => {
      commitSave((d) => {
        if (d.ownedCars.length <= 1) return;
        const idx = d.ownedCars.findIndex((c) => c.id === carId);
        if (idx === -1) return;
        const car = d.ownedCars[idx];
        const salePrice = Math.round(
          getCarTrueValue(car, d.trends) * (1 + getSellPriceBonus(d, 'car')),
        );
        const profit = salePrice - (car.purchasePrice ?? car.baseMarketPrice);
        d.ownedCars.splice(idx, 1);
        d.cash += salePrice;
        d.totalProfit += profit;
        d.dealsCompleted += 1;
        if (d.activeCarId === carId) d.activeCarId = d.ownedCars[0].id;
        const xpRes = applyXp(d, 65);
        engineRef.current?.getSound().playCash();
        pushToast(
          `Продано: ${car.brand} ${car.name} за ${formatRub(salePrice)} (${profit >= 0 ? '+' : ''}${formatRub(profit)})`,
          profit >= 0 ? 'success' : 'warn',
        );
        if (xpRes.leveledUp) {
          engineRef.current?.getSound().playLevelUp();
          pushToast(`Новый уровень ${xpRes.newLevel}! +1 очко навыков`, 'success');
        }
      });
    },
    [commitSave, pushToast],
  );

  const handleUpgradeSkill = useCallback(
    (skillId: SkillId) => {
      commitSave((d) => {
        const cur = d.skills[skillId] ?? 0;
        const cost = upgradeSkillCost(skillId, cur);
        if (cost === null || d.skillPoints < cost) return;
        d.skillPoints -= cost;
        d.skills[skillId] = cur + 1;
        engineRef.current?.getSound().playLevelUp();
        pushToast('Навык успешно улучшен!', 'success');
      });
    },
    [commitSave, pushToast],
  );

  const handleHireStaff = useCallback(
    (roleId: StaffRoleId) => {
      commitSave((d) => {
        const def = STAFF_DEFS.find((s) => s.id === roleId);
        if (!def || d.cash < def.hireCost) return;
        d.cash -= def.hireCost;
        d.staff.push(createHiredStaff(roleId, d.day));
        engineRef.current?.getSound().playCash();
        pushToast(`Нанят сотрудник: ${def.name}!`, 'success');
      });
    },
    [commitSave, pushToast],
  );

  const handleFireStaff = useCallback(
    (staffId: string) => {
      commitSave((d) => {
        d.staff = d.staff.filter((s) => s.id !== staffId);
        pushToast('Сотрудник уволен.', 'info');
      });
    },
    [commitSave, pushToast],
  );

  const handleBuyBusiness = useCallback(
    (id: BusinessId) => {
      commitSave((d) => {
        const def = BUSINESS_DEFS.find((b) => b.id === id);
        if (!def) return;
        const existing = d.businesses.find((b) => b.id === id);
        const curLvl = existing?.level ?? 0;
        if (curLvl >= def.maxLevel) return;
        const price = getBusinessUpgradePrice(id, curLvl);
        if (d.cash < price) return;
        d.cash -= price;
        if (existing) existing.level += 1;
        else d.businesses.push({ id, level: 1 });
        const xpRes = applyXp(d, 90);
        engineRef.current?.getSound().playCash();
        pushToast(
          existing ? `${def.name} улучшен до ур. ${existing.level}!` : `Куплен бизнес: ${def.name}!`,
          'success',
        );
        if (xpRes.leveledUp) {
          engineRef.current?.getSound().playLevelUp();
          pushToast(`Новый уровень ${xpRes.newLevel}! +1 очко навыков`, 'success');
        }
      });
    },
    [commitSave, pushToast],
  );

  const handleRepairItem = useCallback(
    (itemId: string) => {
      commitSave((d) => {
        const item = d.ownedItems.find((i) => i.id === itemId);
        if (!item) return;
        const hasService = d.businesses.some((b) => b.id === 'service');
        const cost = getItemRepairCost(item, d.skills.mechanic, hasService);
        if (d.cash < cost) return;
        d.cash -= cost;
        item.defects = [];
        item.condition = 100;
        item.renovated = true;
        applyXp(d, 20);
        engineRef.current?.getSound().playWrench();
        pushToast(`${item.name} полностью восстановлен!`, 'success');
      });
    },
    [commitSave, pushToast],
  );

  const handleSellItem = useCallback(
    (itemId: string) => {
      commitSave((d) => {
        const idx = d.ownedItems.findIndex((i) => i.id === itemId);
        if (idx === -1) return;
        const item = d.ownedItems[idx];
        const salePrice = Math.round(
          getItemTrueValue(item, d.trends) * (1 + getSellPriceBonus(d, item.category)),
        );
        const profit = salePrice - (item.purchasePrice ?? item.baseMarketPrice);
        d.ownedItems.splice(idx, 1);
        d.cash += salePrice;
        d.totalProfit += profit;
        d.dealsCompleted += 1;
        applyXp(d, 45);
        engineRef.current?.getSound().playCash();
        pushToast(
          `Продано: ${item.name} за ${formatRub(salePrice)} (${profit >= 0 ? '+' : ''}${formatRub(profit)})`,
          profit >= 0 ? 'success' : 'warn',
        );
      });
    },
    [commitSave, pushToast],
  );

  const handleSetGraphics = useCallback(
    (q: GraphicsQuality) => {
      commitSave((d) => {
        d.settings.graphicsQuality = q;
      });
      engineRef.current?.applyGraphicsQuality(q);
      pushToast('Качество графики обновлено', 'info');
    },
    [commitSave, pushToast],
  );

  const handleSetMobileControls = useCallback(
    (m: 'auto' | 'on' | 'off') => {
      commitSave((d) => {
        d.settings.mobileControls = m;
      });
    },
    [commitSave],
  );

  const handleExportSave = useCallback(() => {
    const blob = new Blob([serializeSave(saveRef.current)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `perekup3d_save_day${saveRef.current.day}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Файл сохранения скачан', 'success');
  }, [pushToast]);

  const handleImportSave = useCallback(
    (raw: string) => {
      const parsed = deserializeSave(raw);
      if (!parsed) {
        pushToast('Неверный формат JSON сохранения', 'error');
        return;
      }
      saveToStorage(parsed);
      setSave(parsed);
      saveRef.current = parsed;
      engineRef.current?.applyGraphicsQuality(parsed.settings.graphicsQuality);
      pushToast('Сохранение успешно загружено!', 'success');
    },
    [pushToast],
  );

  const showMobilePad =
    screen === 'playing' &&
    overlay.type === 'none' &&
    (save.settings.mobileControls === 'on' ||
      (save.settings.mobileControls === 'auto' && isTouchViewport));

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#1e242d]">
      {/* Isolated Three.js Canvas Mount — React UI updates never tear it down */}
      <div ref={mountRef} className="fixed inset-0" />

      {screen === 'title' && (
        <TitleScreen
          hasExistingSave={existingSaveFound}
          onStartNew={startNewGame}
          onContinue={continueGame}
        />
      )}

      {screen === 'playing' && overlay.type === 'none' && (
        <HudOverlay
          save={save}
          hud={hud}
          muted={save.settings.muted}
          onInteract={openZoneOverlay}
          onOpenBusiness={(tab) => setOverlay({ type: 'business', tab })}
          onOpenGarage={() => openZoneOverlay('garage', null)}
          onTogglePause={handleTogglePause}
          onToggleMute={handleToggleMute}
          onCycleCamera={() => {
            const p = engineRef.current?.cycleCameraPreset();
            if (p) pushToast(`Камера: ${p === 'chase' ? 'Позади' : p === 'far' ? 'Дальняя' : 'От капота'}`, 'info');
          }}
          onTeleport={(zoneId) => engineRef.current?.teleportToZone(zoneId)}
          hideQuickDock={showMobilePad}
        />
      )}

      <MobileControls
        visible={showMobilePad}
        onChange={(partial) => engineRef.current?.setTouchInput(partial)}
      />

      {screen === 'playing' && overlay.type === 'market' && (
        <MarketModal
          save={save}
          initialTab={overlay.tab}
          focusCarId={overlay.focusCarId}
          onClose={closeOverlay}
          onInspectCar={handleInspectCar}
          onBuyCar={handleBuyCar}
          onInspectItem={handleInspectItem}
          onBuyItem={handleBuyItem}
          onRefreshDay={handleDayTick}
          onPlayClick={() => engineRef.current?.getSound().playClick()}
        />
      )}

      {screen === 'playing' && overlay.type === 'garage' && (
        <GarageModal
          save={save}
          onClose={closeOverlay}
          onSelectCar={(id) =>
            commitSave((d) => {
              d.activeCarId = id;
              engineRef.current?.getSound().playClick();
            })
          }
          onRepairPart={handleRepairPart}
          onWashCar={handleWashCar}
          onUpdateTuning={handleUpdateTuning}
          onSellCar={handleSellCar}
        />
      )}

      {screen === 'playing' && overlay.type === 'business' && (
        <BusinessModal
          save={save}
          initialTab={overlay.tab}
          onClose={closeOverlay}
          onUpgradeSkill={handleUpgradeSkill}
          onHireStaff={handleHireStaff}
          onFireStaff={handleFireStaff}
          onBuyBusiness={handleBuyBusiness}
          onRepairItem={handleRepairItem}
          onSellItem={handleSellItem}
          onNextDay={handleDayTick}
          onSetGraphics={handleSetGraphics}
          onSetMobileControls={handleSetMobileControls}
          onExportSave={handleExportSave}
          onImportSave={handleImportSave}
        />
      )}

      {screen === 'paused' && (
        <PauseModal
          save={save}
          netWorth={computeNetWorth(save)}
          fps={hud.fps}
          onResume={() => setScreen('playing')}
          onSaveNow={() => {
            saveToStorage(saveRef.current);
            pushToast('Прогресс сохранён!', 'success');
          }}
          onSetGraphics={handleSetGraphics}
          onSetMobileControls={handleSetMobileControls}
          onRestartNew={startNewGame}
          onBackToTitle={() => {
            setOverlay({ type: 'none' });
            engineRef.current?.setGarageMode(false);
            setScreen('title');
          }}
        />
      )}

      {/* Non-blocking Toast Feed (Top-Center Safe Margin) */}
      {toasts.length > 0 && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-1.5 pointer-events-none max-w-[92vw]">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`px-4 py-2 rounded-lg text-xs font-bold shadow-xl border ${
                t.tone === 'success'
                  ? 'bg-emerald-950/95 border-emerald-500/60 text-emerald-200'
                  : t.tone === 'error'
                    ? 'bg-rose-950/95 border-rose-500/60 text-rose-200'
                    : t.tone === 'warn'
                      ? 'bg-amber-950/95 border-amber-500/60 text-amber-200'
                      : 'bg-slate-900/95 border-white/20 text-slate-100'
              }`}
            >
              {t.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
