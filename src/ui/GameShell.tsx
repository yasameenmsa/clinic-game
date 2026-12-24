import { useEffect, useRef, useState } from 'react';
import type { LevelDef, LevelEventDef } from '../game/types';
import type { LevelSetup } from '../logic/state';
import { playSound, setSoundEnabled } from '../audio/sound';
import { ClinicSession, type HudSnapshot, type TutorialInfo } from '../app/session';
import type { ReportData } from '../logic/report';
import { createClinicView } from '../render/scene';
import FeedbackLayer, { type Floater } from './feedback';
import Hud from './Hud';
import Report from './Report';
import Settings from './Settings';

interface GameShellProps {
  level: LevelDef;
  setup: LevelSetup;
  sound: boolean;
  onToggleSound: () => void;
  onRestart: () => void;
  onNextLevel: () => void;
  onExitMap: () => void;
  onLevelFinished: (report: ReportData) => void;
  tutorialDone: boolean;
  onTutorialDone: () => void;
}

function formatRemaining(totalSeconds: number): string {
  const remaining = Math.max(0, totalSeconds);
  const minutes = Math.floor(remaining / 60);
  const seconds = remaining % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export default function GameShell({
  level,
  setup,
  sound,
  onToggleSound,
  onRestart,
  onNextLevel,
  onExitMap,
  onLevelFinished,
  tutorialDone,
  onTutorialDone,
}: GameShellProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef<ClinicSession | null>(null);
  const pausedRef = useRef(false);
  const floaterSeq = useRef(0);
  const toastTimeout = useRef<number | undefined>(undefined);
  const [paused, setPaused] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [ended, setEnded] = useState<ReportData | null>(null);
  const [tutorialInfo, setTutorialInfo] = useState<TutorialInfo | null>(null);
  const [pendingEvent, setPendingEvent] = useState<LevelEventDef | null>(null);

  const setPausedBoth = (value: boolean) => {
    pausedRef.current = value;
    setPaused(value);
  };

  useEffect(() => {
    setSoundEnabled(sound);
  }, [sound]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    let session: ClinicSession | null = null;
    const view = createClinicView(
      container,
      {
        openSection: setup.openSection,
        bedCount: setup.beds,
        secondSectionOpen: setup.hireGender !== undefined,
        secondBedCount: setup.hireGender ? 1 : 0,
      },
      {
        onPick: (pickId) => session?.handlePick(pickId),
        onFrame: (dt) => {
          if (!pausedRef.current) {
            session?.update(dt);
          }
        },
      },
    );

    session = new ClinicSession(view.root, view.layout, level, setup, {
      onHud: (snapshot) => setHud(snapshot),
      onToast: (message) => {
        setToast(message);
        window.clearTimeout(toastTimeout.current);
        toastTimeout.current = window.setTimeout(() => setToast(null), 2500);
      },
      onFloating: (text) => {
        floaterSeq.current += 1;
        const id = floaterSeq.current;
        setFloaters((current) => [...current.slice(-3), { id, text }]);
        window.setTimeout(() => {
          setFloaters((current) => current.filter((floater) => floater.id !== id));
        }, 1400);
      },
      onEnded: (report) => {
        setEnded(report);
        onLevelFinished(report);
      },
      onSound: (kind) => playSound(kind),
      onTutorial: (info) => setTutorialInfo(info),
      onTutorialDone: () => onTutorialDone(),
      onPendingEvent: (event) => {
        setPendingEvent(event);
        if (event) {
          setPausedBoth(true);
        }
      },
    }, !tutorialDone);
    sessionRef.current = session;
    if (import.meta.env.DEV) {
      (window as unknown as { __clinicSession?: ClinicSession }).__clinicSession = session;
    }

    return () => {
      window.clearTimeout(toastTimeout.current);
      sessionRef.current = null;
      if (import.meta.env.DEV) {
        delete (window as unknown as { __clinicSession?: ClinicSession }).__clinicSession;
      }
      session?.dispose();
      view.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setup.openSection, setup.beds, setup.rentCost, setup.spawnIntervalSeconds, level]);

  const remaining = level.timeLimit - (hud?.elapsedSeconds ?? 0);

  let tutorialText: string | null = null;
  if (tutorialInfo) {
    switch (tutorialInfo.step) {
      case 'register':
        tutorialText = 'انقر مكتب الاستقبال لتسجيل أول مريض';
        break;
      case 'assign':
        tutorialText = tutorialInfo.highlightId.startsWith('bed-')
          ? 'اخترت المريض! هلق انقر السرير لتبدأ العلاج'
          : 'انقر المريض المسجل ثم انقر سريره';
        break;
      case 'collect':
        tutorialText = 'المريض خلّص الجلسة ورايح عالمحاسبة — انقر عليه عند المكتب ليدفع';
        break;
      case 'clean':
        tutorialText = 'انقر السرير المتسخ لتنظيفه';
        break;
    }
  }

  return (
    <main className="scene-page">
      <div className="scene-canvas" ref={containerRef} />
      {hud && (
        <Hud
          cash={hud.cash}
          timeLabel={formatRemaining(remaining)}
          served={hud.servedCount}
          servedGoal={level.winRules.patientsServed}
          cashGoal={level.winRules.minCash}
          reputation={hud.reputation}
          timeLeftSeconds={remaining}
          timeTotalSeconds={level.timeLimit}
          onPause={() => setPausedBoth(true)}
        />
      )}
      <FeedbackLayer toast={toast} floaters={floaters} />

      {tutorialText && !paused && !ended && (
        <div className="tutorial-hint" role="status">
          {tutorialText}
        </div>
      )}

      {pendingEvent && !ended && (
        <div className="overlay" role="dialog" aria-label="حدث في المستوى">
          <div className="card overlay__card">
            <h2 className="section-title">{pendingEvent.description ?? 'قرار مطلوب'}</h2>
            {pendingEvent.choices?.map((option) => (
              <button
                key={option.id}
                type="button"
                className="btn btn--secondary"
                onClick={() => {
                  sessionRef.current?.applyPendingChoice(option.id);
                  setPendingEvent(null);
                  setPausedBoth(false);
                }}
              >
                {option.label}
                {option.description && <span className="choice__sub"> — {option.description}</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      {paused && !settingsOpen && !ended && !pendingEvent && (
        <div className="overlay" role="dialog" aria-label="إيقاف مؤقت">
          <div className="card overlay__card">
            <h2 className="section-title">إيقاف مؤقت</h2>
            <button type="button" className="btn btn--primary" onClick={() => setPausedBoth(false)}>
              استئناف
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setSettingsOpen(true)}
            >
              الإعدادات
            </button>
            <button type="button" className="btn btn--secondary" onClick={onRestart}>
              إعادة المستوى
            </button>
          </div>
        </div>
      )}

      {settingsOpen && (
        <Settings
          sound={sound}
          onToggleSound={onToggleSound}
          onRestart={onRestart}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {ended && !paused && !settingsOpen && (
        <Report
          report={ended}
          nextLevelId={level.id < 100 ? level.id + 1 : null}
          onNextLevel={onNextLevel}
          onReplay={onRestart}
          onMap={onExitMap}
        />
      )}
    </main>
  );
}
