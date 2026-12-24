import { useState } from 'react';
import type { Gender, LevelDef } from './game/types';
import type { LevelSetup } from './logic/state';
import {
  clearAccount,
  clearSession,
  createAccount,
  loadAuth,
  loadSave,
  loadSessionUsername,
  persistSave,
  persistSession,
  verifyLogin,
  withGender,
  withLevelResult,
  withPurchasedItem,
  withSound,
  withTutorialDone,
  type SaveData,
} from './state/save';
import Auth from './ui/Auth';
import ErrorBoundary from './ui/ErrorBoundary';
import ChapterMap from './ui/ChapterMap';
import GameShell from './ui/GameShell';
import Help from './ui/Help';
import Menu from './ui/Menu';
import Settings from './ui/Settings';
import Setup from './ui/Setup';
import Shop from './ui/Shop';
import CloudSave from './ui/CloudSave';
import { pushCurrentSaveIfSignedIn } from './cloud/supabase';
import SignIn from './ui/SignIn';
import { LEVELS } from './data/levels';

type Screen = 'signin' | 'menu' | 'help' | 'shop' | 'cloud' | 'map' | 'setup' | 'game';

interface StoredSetup extends LevelSetup {
  startingCash: number;
}

export default function App() {
  const [save, setSave] = useState<SaveData>(loadSave);
  const [screen, setScreen] = useState<Screen>(() => (save.profile ? 'menu' : 'signin'));
  const [storedSetup, setStoredSetup] = useState<StoredSetup | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [unlocked, setUnlocked] = useState(() => {
    const account = loadAuth();
    const sessionUser = loadSessionUsername();
    return Boolean(
      account &&
        sessionUser &&
        account.username.toLowerCase() === sessionUser.toLowerCase(),
    );
  });
  const [hasAccount, setHasAccount] = useState(() => loadAuth() !== null);
  const [selectedLevelId, setSelectedLevelId] = useState(1);
  const LEVEL: LevelDef = LEVELS[selectedLevelId] ?? LEVELS[1];

  const applySave = (updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      persistSave(next);
      return next;
    });
  };

  const gender = save.profile?.gender ?? null;
  const unlockedLevels = Object.keys(LEVELS)
    .map(Number)
    .sort((a, b) => a - b)
    .filter((id) => id === 1 || (save.progress.stars[String(id - 1)] ?? 0) > 0);

  const startLevel = (setup: LevelSetup) => {
    // Permanent shop purchases stay active in every level.
    const owned = new Set(save.ownedItems ?? []);
    const boosted: LevelSetup = {
      ...setup,
      patienceBonus: (setup.patienceBonus ?? 0) + (owned.has('chairs') ? 3 : 0),
      deviceBonus: (setup.deviceBonus ?? 0) + (owned.has('device') ? 10 : 0),
      therapistSpeed: owned.has('light')
        ? (setup.therapistSpeed ?? 1) * 1.1
        : setup.therapistSpeed,
      cleaningPrice: owned.has('sterilizer')
        ? Math.max(1, LEVEL.prices.cleaning - 2)
        : setup.cleaningPrice,
      registrationSeconds: owned.has('records') ? 1.2 : setup.registrationSeconds,
    };
    setStoredSetup({
      ...boosted,
      startingCash:
        LEVEL.startingBudget -
        boosted.rentCost -
        boosted.beds * LEVEL.prices.bed -
        (boosted.extraEquipmentCost ?? 0) -
        (boosted.salariesCost ?? 0) -
        (boosted.upfrontFees ?? 0),
    });
    setScreen('game');
  };

  const toggleSound = () => applySave((prev) => withSound(prev, !prev.settings.sound));

  const handleCreateAccount = async (username: string, password: string, chosenGender: Gender) => {
    const data = await createAccount(username, password, chosenGender);
    setSave(data);
    setHasAccount(true);
    setUnlocked(true);
    setScreen('menu');
  };

  const handleLogin = async (username: string, password: string) => {
    const ok = await verifyLogin(username, password);
    if (ok) {
      persistSession(username);
      setUnlocked(true);
    }
    return ok;
  };

  const handleResetAccount = () => {
    clearAccount();
    setSave(loadSave());
    setHasAccount(false);
    setUnlocked(false);
    setScreen('signin');
  };

  if (!unlocked) {
    return (
      <Auth
        hasAccount={hasAccount}
        initialGender={save.profile?.gender ?? null}
        onCreate={handleCreateAccount}
        onLogin={handleLogin}
        onReset={handleResetAccount}
      />
    );
  }

  if (screen === 'signin' || gender === null) {
    return (
      <SignIn
        initialGender={gender}
        onSubmit={(chosen) => {
          applySave((prev) => withGender(prev, chosen));
          setScreen('menu');
        }}
      />
    );
  }

  if (screen === 'menu') {
    return (
      <>
        <Menu
          gender={gender}
          username={loadAuth()?.username ?? ''}
          totalStars={Object.values(save.progress.stars).reduce((sum, n) => sum + n, 0)}
          wallet={save.wallet ?? 0}
          ownedCount={(save.ownedItems ?? []).length}
          onPlay={() => setScreen('map')}
          onHelp={() => setScreen('help')}
          onShop={() => setScreen('shop')}
          onCloud={() => setScreen('cloud')}
          onSettings={() => setSettingsOpen(true)}
          onLogout={() => {
            clearSession();
            setUnlocked(false);
          }}
        />
        {settingsOpen && (
          <Settings
            sound={save.settings.sound}
            onToggleSound={toggleSound}
            onRestart={() => {
              setSettingsOpen(false);
              setScreen('setup');
            }}
            onClose={() => setSettingsOpen(false)}
          />
        )}
      </>
    );
  }

  if (screen === 'help') {
    return <Help onBack={() => setScreen('menu')} />;
  }

  if (screen === 'shop') {
    return (
      <Shop
        wallet={save.wallet ?? 0}
        ownedItems={save.ownedItems ?? []}
        onBack={() => setScreen('menu')}
        onBuy={(item) => {
          const next = withPurchasedItem(save, item.id, item.price);
          if (next) {
            setSave(next);
            persistSave(next);
            void pushCurrentSaveIfSignedIn();
          }
        }}
      />
    );
  }

  if (screen === 'cloud') {
    return (
      <CloudSave
        onBack={() => setScreen('menu')}
        onApplySave={(merged) => {
          setSave(merged);
          persistSave(merged);
        }}
      />
    );
  }

  if (screen === 'map') {
    return (
      <ChapterMap
        levelStars={save.progress.stars}
        unlockedLevels={unlockedLevels}
        onSelectLevel={(id) => {
          setSelectedLevelId(id);
          setScreen('setup');
        }}
        onBack={() => setScreen('menu')}
      />
    );
  }

  if (screen === 'setup') {
    return (
      <Setup
        level={LEVEL}
        playerGender={gender}
        ownedItems={save.ownedItems ?? []}
        onBack={() => setScreen('map')}
        onStart={startLevel}
      />
    );
  }

  if (!storedSetup) {
    return (
      <Setup
        level={LEVEL}
        playerGender={gender}
        ownedItems={save.ownedItems ?? []}
        onBack={() => setScreen('map')}
        onStart={startLevel}
      />
    );
  }

  return (
    <ErrorBoundary>
      <GameShell
      level={LEVEL}
      setup={storedSetup}
      sound={save.settings.sound}
      onToggleSound={toggleSound}
      onRestart={() => setScreen('setup')}
      onNextLevel={() => {
        setSelectedLevelId(LEVEL.id + 1);
        setScreen('setup');
      }}
      onExitMap={() => setScreen('map')}
      onLevelFinished={(report) => {
        applySave((prev) => withLevelResult(prev, LEVEL.id, report.stars, report.netProfit));
        void pushCurrentSaveIfSignedIn();
      }}
      tutorialDone={save.tutorialDone}
      onTutorialDone={() => applySave((prev) => withTutorialDone(prev))}
      />
    </ErrorBoundary>
  );
}
