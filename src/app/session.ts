import * as THREE from 'three';
import type { LevelDef, LevelEventDef } from '../game/types';
import { collectPayment } from '../logic/economy';
import { assignPatientToBed, sectionCanServe, therapistCanTreat } from '../logic/rules';
import {
  CLEAN_SECONDS,
  SESSION_SECONDS,
  applyEventChoice,
  createGame,
  startCleaning,
  startRegistration,
  tick,
  type ActionError,
  type GameState,
  type LevelSetup,
  type PatientState,
} from '../logic/state';
import { buildReport, type ReportData } from '../logic/report';
import type { ClinicLayout } from '../render/clinic';
import { buildFigure } from '../render/figures';
import type { SoundKind } from '../audio/sound';
import { formatMoney } from '../ui/format';

export interface HudSnapshot {
  cash: number;
  elapsedSeconds: number;
  servedCount: number;
  lostCount: number;
  reputation: number;
  status: GameState['status'];
}

export type TutorialStep = 'register' | 'assign' | 'collect' | 'clean';

export interface TutorialInfo {
  step: TutorialStep;
  highlightId: string;
}

export interface SessionCallbacks {
  onHud: (snapshot: HudSnapshot) => void;
  onToast: (message: string) => void;
  onFloating: (text: string) => void;
  onEnded: (report: ReportData) => void;
  onSound?: (kind: SoundKind) => void;
  onTutorial?: (info: TutorialInfo | null) => void;
  onTutorialDone?: () => void;
  onPendingEvent?: (event: LevelEventDef | null) => void;
}

interface FigureEntry {
  group: THREE.Group;
  hipPivots: THREE.Group[];
  kneePivots: THREE.Group[];
  timerSprite: THREE.Sprite | null;
  timerCanvas: HTMLCanvasElement | null;
  statusSprite: THREE.Sprite | null;
  statusCanvas: HTMLCanvasElement | null;
  statusText: string;
  conditionSprite: THREE.Sprite | null;
  conditionCanvas: HTMLCanvasElement | null;
  conditionText: string;
  lastTimerSeconds: number;
  lastTimerFraction: number;
  target: THREE.Vector3;
  bar: THREE.Group;
  barFill: THREE.Mesh;
  barFillMaterial: THREE.MeshBasicMaterial;
}

interface BedIndicator {
  mesh: THREE.Mesh;
  lump: THREE.Mesh;
  progressBar: THREE.Group;
  progressFill: THREE.Mesh;
  prevStatus: string;
}

/** Standing spots in front of the reception desk (first spot is its center). */
const RECEPTION_SPOTS: [number, number][] = [
  [4.05, 3.4],
  [3.3, 3.6],
  [4.8, 3.6],
  [2.6, 3.6],
  [5.15, 3.35],
];

/** Spots in front of the reception desk where patients stand to pay. */
const CASHIER_SPOTS: [number, number][] = [
  [4.55, 3.55],
  [3.55, 3.55],
  [5.05, 3.35],
];

/** Reception accepts up to this many registering/awaiting-bed patients at once. */
const MAX_REGISTERED_WAITING = 3;

function drawTreatmentTimer(
  canvas: HTMLCanvasElement,
  seconds: number,
  fraction: number,
  color: string,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }
  const center = canvas.width / 2;
  const radius = canvas.width / 2 - 10;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.beginPath();
  ctx.arc(center, center, radius, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#d9c8c2';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(center, center, radius - 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fraction);
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.stroke();

  ctx.fillStyle = '#4a2b36';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 54px system-ui, Arial, sans-serif';
  ctx.fillText(`${seconds}`, center, center - 12);
  ctx.fillStyle = '#8a6a72';
  ctx.font = '600 26px system-ui, Arial, sans-serif';
  ctx.fillText('ث', center, center + 32);
}

function drawStatusLabel(
  canvas: HTMLCanvasElement,
  text: string,
  borderColor: string,
  textColor: string,
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(4, 10, canvas.width - 8, canvas.height - 20, 28);
  } else {
    ctx.rect(4, 10, canvas.width - 8, canvas.height - 20);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = borderColor;
  ctx.stroke();
  ctx.fillStyle = textColor;
  ctx.font = '700 40px system-ui, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);
}

/** English case name shown above each patient (medical terminology practice). */
export const CONDITION_LABELS_EN: Record<string, string> = {
  'آلام أسفل الظهر': 'Low Back Pain',
  'التهاب مفصل الركبة': 'Knee Arthritis',
  'آلام الرقبة': 'Neck Pain',
  'إصابة رياضية': 'Sports Injury',
  'تقوس الرجلين': 'Bow Legs',
  'تأخر المشي': 'Delayed Walking',
  'ضعف التوازن': 'Balance Problems',
};

export function conditionLabelEn(condition: string): string {
  return CONDITION_LABELS_EN[condition] ?? condition;
}

function drawConditionLabel(canvas: HTMLCanvasElement, text: string): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(4, 6, canvas.width - 8, canvas.height - 12, 24);
  } else {
    ctx.rect(4, 6, canvas.width - 8, canvas.height - 12);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#0f766e';
  ctx.stroke();
  ctx.fillStyle = '#1f1a1c';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 34px Arial, sans-serif';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 1);
}

function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let delta = target - current;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return current + delta * (1 - Math.exp(-lambda * dt));
}

function moveGroup(group: THREE.Group, target: THREE.Vector3, dt: number, lambda = 5): void {
  group.position.x = THREE.MathUtils.damp(group.position.x, target.x, lambda, dt);
  group.position.y = THREE.MathUtils.damp(group.position.y, target.y, lambda, dt);
  group.position.z = THREE.MathUtils.damp(group.position.z, target.z, lambda, dt);
}

function errorText(error: ActionError): string {
  switch (error) {
    case 'gender-section-mismatch':
      return 'هاد المريض مو من هاد القسم';
    case 'gender-therapist-mismatch':
      return 'المعالج مو مناسب لهاد المريض';
    case 'wrong-bed-status':
      return 'السرير مشغول أو مو نظيف';
    case 'wrong-patient-status':
      return 'ما بصير تعمل هاد الشي هلق';
    case 'level-ended':
      return 'خلص المستوى';
    default:
      return 'صار خطأ، جرّب مرة ثانية';
  }
}

/**
 * Live gameplay session: owns the pure logic state, mirrors it onto figures
 * and bed indicators every frame, and routes clicks to logic actions.
 * Figures never own timers; they only follow logic state.
 */
export class ClinicSession {
  private readonly state: GameState;
  private readonly root: THREE.Group;
  private readonly layout: ClinicLayout;
  private readonly callbacks: SessionCallbacks;
  private readonly figures = new Map<string, FigureEntry>();
  private readonly bedIndicators = new Map<string, BedIndicator>();
  private readonly bedLayoutById = new Map<string, ClinicLayout['beds'][number]>();
  private readonly therapistSpotByBed = new Map<string, THREE.Vector3>();
  private readonly bedRouteById = new Map<string, { in: THREE.Vector3; out: THREE.Vector3 }>();
  private readonly entranceVec: THREE.Vector3;
  private readonly exitVec: THREE.Vector3;
  private readonly receptionFrontVec: THREE.Vector3;
  private readonly deskVec: THREE.Vector3;
  private readonly secondStandbyVec: THREE.Vector3;
  private readonly selectionRing: THREE.Mesh;
  private readonly highlightRing: THREE.Mesh;
  private readonly tutorialEnabled: boolean;
  private tutorialStep: TutorialStep | null = null;
  private tutorialPatientId: string | null = null;
  private tutorialBedId: string | null = null;
  private lastTutorialKey = '';
  private selectedId: string | null = null;
  private lastHudKey = '';
  private endedNotified = false;
  private lastFiredEventCount = 0;
  private lastPendingEventId: string | null = null;
  private autoPlay = false;
  private autoAccumulator = 0;
  private timeScale = 1;

  constructor(
    root: THREE.Group,
    layout: ClinicLayout,
    level: LevelDef,
    setup: LevelSetup,
    callbacks: SessionCallbacks,
    tutorialEnabled = false,
  ) {
    this.root = root;
    this.layout = layout;
    this.callbacks = callbacks;
    this.state = createGame(level, setup);
    this.tutorialEnabled = tutorialEnabled;
    this.tutorialStep = tutorialEnabled ? 'register' : null;

    this.entranceVec = new THREE.Vector3(...layout.entranceInsidePosition);
    this.exitVec = new THREE.Vector3(...layout.exitPosition);
    this.receptionFrontVec = new THREE.Vector3(...layout.receptionFrontPosition);
    this.deskVec = new THREE.Vector3(...layout.playerDeskPosition);
    this.secondStandbyVec = new THREE.Vector3(...layout.secondTherapistStandbyPosition);

    for (const bed of layout.beds) {
      this.bedLayoutById.set(bed.id, bed);
      this.therapistSpotByBed.set(bed.id, new THREE.Vector3(...bed.therapistPosition));
      this.bedRouteById.set(bed.id, {
        in: new THREE.Vector3(bed.doorwayPosition[0], 0.16, 0.75),
        out: new THREE.Vector3(bed.doorwayPosition[0], 0.16, 1.55),
      });
      const indicator = new THREE.Mesh(
        new THREE.BoxGeometry(2.0, 0.07, 0.85),
        new THREE.MeshStandardMaterial({
          color: 0x8a6a4a,
          transparent: true,
          opacity: 0.45,
          roughness: 1,
        }),
      );
      indicator.position.set(bed.center[0], bed.center[1] + 0.7, bed.center[2]);
      indicator.visible = false;
      indicator.userData['pickId'] = bed.id;
      this.root.add(indicator);

      const lump = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xa88a68, roughness: 1 }),
      );
      lump.scale.set(1.6, 0.45, 1);
      lump.rotation.y = 0.4;
      lump.position.set(bed.center[0] - 0.3, bed.center[1] + 0.78, bed.center[2] + 0.1);
      lump.castShadow = true;
      lump.visible = false;
      lump.userData['pickId'] = bed.id;
      this.root.add(lump);

      const progressBar = new THREE.Group();
      progressBar.position.set(bed.center[0], bed.center[1] + 1.45, bed.center[2]);
      progressBar.visible = false;
      const progressBackground = new THREE.Mesh(
        new THREE.BoxGeometry(0.84, 0.11, 0.03),
        new THREE.MeshBasicMaterial({ color: 0x333333, transparent: true, opacity: 0.35 }),
      );
      progressBackground.userData['pickId'] = bed.id;
      const progressFill = new THREE.Mesh(
        new THREE.BoxGeometry(0.78, 0.07, 0.04),
        new THREE.MeshBasicMaterial({ color: 0x4caf50 }),
      );
      progressFill.position.z = 0.005;
      progressFill.userData['pickId'] = bed.id;
      progressBar.add(progressBackground, progressFill);
      this.root.add(progressBar);

      this.bedIndicators.set(bed.id, {
        mesh: indicator,
        lump,
        progressBar,
        progressFill,
        prevStatus: 'free',
      });
    }

    this.selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(0.34, 0.43, 32),
      new THREE.MeshBasicMaterial({
        color: 0x1f1a1c,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      }),
    );
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.visible = false;
    this.root.add(this.selectionRing);

    this.highlightRing = new THREE.Mesh(
      new THREE.RingGeometry(0.34, 0.44, 32),
      new THREE.MeshBasicMaterial({
        color: 0x0f766e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
      }),
    );
    this.highlightRing.rotation.x = -Math.PI / 2;
    this.highlightRing.visible = false;
    this.root.add(this.highlightRing);

    this.emitHud(true);
  }

  private sound(kind: SoundKind): void {
    this.callbacks.onSound?.(kind);
  }

  private toastError(message: string): void {
    this.callbacks.onToast(message);
    this.sound('error');
  }

  dispose(): void {
    this.figures.clear();
    this.bedIndicators.clear();
    this.selectedId = null;
  }

  /** Dev-only: scripted perfect-click player used for automated demo recordings. */
  enableAutoPlay(): void {
    this.autoPlay = true;
  }

  /** Dev-only: speeds up or slows down the whole simulation for testing. */
  setTimeScale(scale: number): void {
    this.timeScale = Math.min(20, Math.max(0.1, scale));
  }

  private autoStep(): void {
    if (this.state.status !== 'playing') {
      return;
    }
    const awaitingPayment = this.state.patients.filter(
      (p) => p.status === 'awaitingPayment',
    );
    for (const patient of awaitingPayment) {
      const entry = this.figures.get(patient.info.id);
      const spot =
        CASHIER_SPOTS[awaitingPayment.indexOf(patient) % CASHIER_SPOTS.length];
      if (
        entry &&
        spot &&
        Math.hypot(entry.group.position.x - spot[0], entry.group.position.z - spot[1]) <=
          0.85
      ) {
        this.collectFor(patient);
      }
    }
    for (const bed of this.state.beds) {
      if (bed.status === 'dirty') {
        this.handleBedPick(bed.id);
      }
    }
    if (this.state.patients.some((p) => p.status === 'awaitingBed')) {
      for (const bed of this.state.beds) {
        if (bed.status === 'free') {
          this.handleBedPick(bed.id);
        }
      }
    }
    if (this.state.patients.some((p) => p.status === 'arrived')) {
      this.handleReceptionPick();
    }
  }

  update(dt: number): void {
    const stepDt = dt * this.timeScale;
    if (this.state.status === 'playing') {
      tick(this.state, stepDt);
    }
    this.notifyFiredEvents();
    this.notifyPendingEvent();
    this.syncFigures(stepDt);
    this.syncPlayer(stepDt);
    this.syncSecondTherapist(stepDt);
    this.syncBeds();
    this.syncSelection();
    this.syncTutorial();
    if (this.autoPlay && this.state.status === 'playing') {
      this.autoAccumulator += stepDt;
      if (this.autoAccumulator >= 0.2) {
        this.autoAccumulator = 0;
        this.autoStep();
      }
    }
    this.emitHud(false);
    this.checkEnded();
  }

  handlePick(pickId: string): void {
    if (this.state.status !== 'playing') {
      return;
    }
    const patient = this.state.patients.find((p) => p.info.id === pickId);
    if (patient) {
      this.handlePatientPick(patient);
      return;
    }
    if (pickId === 'reception') {
      this.handleReceptionPick();
      return;
    }
    if (this.bedLayoutById.has(pickId)) {
      this.handleBedPick(pickId);
    }
  }

  private notifyFiredEvents(): void {
    while (this.lastFiredEventCount < this.state.firedEventIds.length) {
      const eventId = this.state.firedEventIds[this.lastFiredEventCount];
      this.lastFiredEventCount += 1;
      const event = this.state.level.events.find((e) => e.id === eventId);
      if (event?.description) {
        this.callbacks.onToast(event.description);
      }
      const delta = this.state.lastEventDelta;
      if (delta !== 0) {
        this.callbacks.onFloating(
          delta > 0 ? `+${formatMoney(delta)}` : `−${formatMoney(-delta)}`,
        );
      }
    }
  }

  private notifyPendingEvent(): void {
    const id = this.state.pendingEvent?.id ?? null;
    if (id !== this.lastPendingEventId) {
      this.lastPendingEventId = id;
      this.callbacks.onPendingEvent?.(this.state.pendingEvent);
    }
  }

  applyPendingChoice(optionId: string): boolean {
    const result = applyEventChoice(this.state, optionId);
    if (!result.ok) {
      this.toastError(errorText(result.error));
      return false;
    }
    this.sound('click');
    this.lastPendingEventId = null;
    this.callbacks.onPendingEvent?.(null);
    this.emitHud(true);
    return true;
  }

  private selectedPatient(): PatientState | undefined {
    if (!this.selectedId) {
      return undefined;
    }
    return this.state.patients.find((p) => p.info.id === this.selectedId);
  }

  private handlePatientPick(patient: PatientState): void {
    switch (patient.status) {
      case 'arrived':
      case 'registering':
      case 'awaitingBed':
        this.selectedId = patient.info.id;
        this.sound('click');
        break;
      case 'inSession':
        this.callbacks.onToast('المريض هلق بجلسة علاج');
        break;
      case 'awaitingPayment':
        this.collectFor(patient);
        break;
      default:
        break;
    }
  }

  private handleReceptionPick(): void {
    // One desk click registers the next arrived patient (FIFO), or the
    // selected one if you picked a specific patient first. Up to
    // MAX_REGISTERED_WAITING patients can be in registration/bed queue;
    // assigning one to a bed frees a slot for the next registration.
    // Registered patients no longer lose patience (logic: expiry only
    // applies before registration), so a queue of 3 waits calmly.
    const awaitingPayment = this.state.patients.find((p) => p.status === 'awaitingPayment');
    if (awaitingPayment) {
      this.collectFor(awaitingPayment);
      return;
    }
    const selected = this.selectedPatient();
    const candidate =
      selected?.status === 'arrived'
        ? selected
        : this.state.patients.find((p) => p.status === 'arrived');
    if (!candidate) {
      this.callbacks.onToast('ما في مرضى جداد عند المدخل');
      return;
    }
    const waitingCount = this.state.patients.filter(
      (p) => p.status === 'registering' || p.status === 'awaitingBed',
    ).length;
    if (waitingCount >= MAX_REGISTERED_WAITING) {
      this.callbacks.onToast('الاستقبال مليان (3 مرضى) — وزّع المرضى على الأسرّة أولًا');
      return;
    }
    const result = startRegistration(this.state, candidate.info.id);
    if (!result.ok) {
      this.toastError(errorText(result.error));
    } else {
      this.sound('click');
      if (this.tutorialStep === 'register' && this.tutorialPatientId === null) {
        this.tutorialPatientId = candidate.info.id;
        this.tutorialStep = 'assign';
      }
    }
  }

  private handleBedPick(bedId: string): void {
    const bed = this.state.beds.find((b) => b.id === bedId);
    if (!bed) {
      return;
    }
    const patient = this.selectedPatient();

    // A dirty bed always means "clean it" — even with a patient selected
    // for assignment, cleaning takes priority over assigning to it.
    if (bed.status === 'dirty') {
      const result = startCleaning(this.state, bedId);
      if (!result.ok) {
        this.toastError(errorText(result.error));
      } else {
        this.sound('clean');
      }
      return;
    }
    // A finished patient on this bed: collect their payment first.
    if (bed.patientId) {
      const occupant = this.state.patients.find((p) => p.info.id === bed.patientId);
      if (occupant?.status === 'awaitingPayment') {
        this.collectFor(occupant);
        return;
      }
    }
    // A registered patient on a free bed: use the explicitly selected one,
    // otherwise pull the first waiting (seated) patient who fits the bed.
    const candidate =
      patient?.status === 'awaitingBed'
        ? patient
        : this.state.patients.find(
            (p) =>
              p.status === 'awaitingBed' &&
              sectionCanServe(bed.section, p.info) &&
              this.state.therapists.some((t) => therapistCanTreat(t, p.info)),
          );
    if (candidate) {
      const therapist = [...this.state.therapists]
        .filter((t) => therapistCanTreat(t, candidate.info))
        .sort((a, b) => b.speed - a.speed)[0];
      const result = assignPatientToBed(
        this.state,
        candidate.info.id,
        bedId,
        therapist?.id ?? 'player',
      );
      if (result.ok) {
        this.sound('click');
        if (
          this.tutorialStep === 'assign' &&
          candidate.info.id === this.tutorialPatientId
        ) {
          this.tutorialBedId = bedId;
          this.tutorialStep = 'collect';
        }
        this.selectedId = null;
      } else {
        this.toastError(errorText(result.error));
      }
      return;
    }
    if (bed.status === 'free' && patient?.status !== 'arrived') {
      const seated = this.state.patients.some((p) => p.status === 'awaitingBed');
      this.callbacks.onToast(
        seated
          ? 'المريض المنتظر في القسم الثاني — افتح القسم الثاني أو استنّى مريض مناسب'
          : 'ما في مرضى ناطرين — سجّل مريض جديد عند الاستقبال',
      );
      return;
    }
    if (patient?.status === 'arrived') {
      this.callbacks.onToast('سجّل المريض عند الاستقبال أول');
      return;
    }
    if (patient?.status === 'awaitingPayment') {
      this.collectFor(patient);
      return;
    }
    if (bed.patientId) {
      this.callbacks.onToast('المريض هلق بجلسة علاج');
      return;
    }
    this.callbacks.onToast('اختار مريض أول');
  }

  private collectFor(patient: PatientState): void {
    // Payment happens at the cashier desk: the patient must have arrived there.
    const entry = this.figures.get(patient.info.id);
    if (entry) {
      const awaiting = this.state.patients.filter((p) => p.status === 'awaitingPayment');
      const spot = CASHIER_SPOTS[awaiting.indexOf(patient) % CASHIER_SPOTS.length];
      if (
        spot &&
        Math.hypot(entry.group.position.x - spot[0], entry.group.position.z - spot[1]) > 0.85
      ) {
        this.callbacks.onToast('المريض في طريقه للمحاسبة…');
        return;
      }
    }
    const result = collectPayment(this.state, patient.info.id);
    if (!result.ok) {
      this.toastError(errorText(result.error));
      return;
    }
    this.sound('coin');
    if (this.tutorialStep === 'collect' && patient.info.id === this.tutorialPatientId) {
      this.tutorialStep = 'clean';
    }
    this.callbacks.onFloating(`+${formatMoney(this.state.sessionPrice)}`);
    if (this.selectedId === patient.info.id) {
      this.selectedId = null;
    }
    this.emitHud(true);
    this.checkEnded();
  }

  private createFigureEntry(patient: PatientState): FigureEntry {
    // Outfit colours match the clinic sections: pink for women, blue for men.
    const built = buildFigure({
      body: patient.info.gender === 'female' ? 0xf29db8 : 0x7fc4e8,
      legs: patient.info.gender === 'female' ? 0xb85c7c : 0x4a7fa0,
      skin: patient.info.ageGroup === 'child' ? 0xf6cf9f : 0xe8b48c,
      hair: 0x4a3428,
    });
    const group = built.group;
    if (patient.info.ageGroup === 'child') {
      group.scale.setScalar(0.78);
    }
    group.position.copy(this.entranceVec);
    group.userData['pickId'] = patient.info.id;

    // Invisible generous tap target around the patient for easy phone picking.
    const pickProxy = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 8, 6),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    );
    pickProxy.position.y = 0.75;
    pickProxy.userData['pickId'] = patient.info.id;
    group.add(pickProxy);

    const bar = new THREE.Group();
    bar.position.set(0, 1.68, 0);
    const barBackground = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.09, 0.02),
      new THREE.MeshBasicMaterial({ color: 0x333333, transparent: true, opacity: 0.35 }),
    );
    const barFillMaterial = new THREE.MeshBasicMaterial({ color: 0x4caf50 });
    const barFill = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.055, 0.03), barFillMaterial);
    barFill.position.z = 0.005;
    bar.add(barBackground, barFill);
    group.add(bar);

    this.root.add(group);
    return {
      group,
      hipPivots: built.hipPivots,
      kneePivots: built.kneePivots,
      timerSprite: null,
      timerCanvas: null,
      statusSprite: null,
      statusCanvas: null,
      statusText: '',
      conditionSprite: null,
      conditionCanvas: null,
      conditionText: '',
      lastTimerSeconds: SESSION_SECONDS,
      lastTimerFraction: 1,
      target: this.entranceVec.clone(),
      bar,
      barFill,
      barFillMaterial,
    };
  }

  private ensureTreatmentTimer(
    entry: FigureEntry,
    color: string,
  ): { sprite: THREE.Sprite; canvas: HTMLCanvasElement } {
    if (entry.timerSprite && entry.timerCanvas) {
      return { sprite: entry.timerSprite, canvas: entry.timerCanvas };
    }
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 160;
    drawTreatmentTimer(canvas, SESSION_SECONDS, 1, color);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }),
    );
    sprite.scale.set(0.85, 0.85, 1);
    sprite.renderOrder = 10;
    sprite.visible = false;
    this.root.add(sprite);
    entry.timerSprite = sprite;
    entry.timerCanvas = canvas;
    return { sprite, canvas };
  }

  private ensureStatusLabel(
    entry: FigureEntry,
  ): { sprite: THREE.Sprite; canvas: HTMLCanvasElement } | null {
    if (entry.statusSprite && entry.statusCanvas) {
      return { sprite: entry.statusSprite, canvas: entry.statusCanvas };
    }
    if (typeof document === 'undefined') {
      return null;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }),
    );
    sprite.scale.set(1.5, 0.56, 1);
    sprite.renderOrder = 10;
    sprite.visible = false;
    this.root.add(sprite);
    entry.statusSprite = sprite;
    entry.statusCanvas = canvas;
    return { sprite, canvas };
  }

  private ensureConditionLabel(
    entry: FigureEntry,
  ): { sprite: THREE.Sprite; canvas: HTMLCanvasElement } | null {
    if (entry.conditionSprite && entry.conditionCanvas) {
      return { sprite: entry.conditionSprite, canvas: entry.conditionCanvas };
    }
    if (typeof document === 'undefined') {
      return null;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 80;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }),
    );
    sprite.scale.set(1.85, 0.46, 1);
    sprite.renderOrder = 9;
    sprite.visible = false;
    this.root.add(sprite);
    entry.conditionSprite = sprite;
    entry.conditionCanvas = canvas;
    return { sprite, canvas };
  }

  private syncFigures(dt: number): void {
    for (const patient of this.state.patients) {
      // Terminal patients already walked out and were removed; never
      // recreate them at the entrance (that looped them in/out forever).
      if (
        !this.figures.has(patient.info.id) &&
        patient.status !== 'done' &&
        patient.status !== 'left'
      ) {
        this.figures.set(patient.info.id, this.createFigureEntry(patient));
      }
    }

    const queue = this.state.patients.filter((p) => p.status === 'arrived');
    const registering = this.state.patients.filter((p) => p.status === 'registering');
    const awaitingBed = this.state.patients.filter((p) => p.status === 'awaitingBed');
    const awaitingPayment = this.state.patients.filter((p) => p.status === 'awaitingPayment');

    for (const patient of this.state.patients) {
      const entry = this.figures.get(patient.info.id);
      if (!entry) {
        continue;
      }
      const bedLayout = patient.bedId ? this.bedLayoutById.get(patient.bedId) : undefined;
      let lyingDown = false;

      switch (patient.status) {
        case 'arrived': {
          const index = queue.indexOf(patient);
          entry.target.set(2.9 - index * 0.6, 0.16, 3.5);
          break;
        }
        case 'registering': {
          const spot = RECEPTION_SPOTS[registering.indexOf(patient) % RECEPTION_SPOTS.length];
          entry.target.set(spot[0], 0.16, spot[1]);
          break;
        }
        case 'awaitingBed': {
          // Registered patients wait sitting on the waiting chairs.
          // Only the patient being treated (and the therapist) enter the room.
          const chairs = this.layout.waitingChairPositions;
          const chair = chairs[awaitingBed.indexOf(patient) % chairs.length];
          if (chair) {
            entry.target.set(chair[0], chair[1], chair[2]);
          }
          break;
        }
        case 'inSession':
          if (bedLayout) {
            entry.target.set(
              bedLayout.center[0] + 0.95,
              bedLayout.center[1] + 0.68,
              bedLayout.center[2],
            );
            const route = this.bedRouteById.get(bedLayout.id);
            const pos = entry.group.position;
            if (route && pos.z > 1.25 && pos.distanceTo(route.out) > 0.3) {
              entry.target.copy(route.out);
            } else if (route && pos.z > 0.75 && pos.distanceTo(route.in) > 0.3) {
              entry.target.copy(route.in);
            } else if (pos.distanceTo(entry.target) < 0.6) {
              lyingDown = true;
            }
          }
          break;
        case 'awaitingPayment': {
          // After treatment the patient leaves the room and stands at the
          // cashier desk (reception front) to pay.
          const route = bedLayout ? this.bedRouteById.get(bedLayout.id) : undefined;
          const pos = entry.group.position;
          if (route && pos.z < 1.0 && pos.distanceTo(route.in) > 0.35) {
            entry.target.copy(route.in);
          } else if (route && pos.z < 1.55 && pos.distanceTo(route.out) > 0.3) {
            entry.target.copy(route.out);
          } else {
            const spot =
              CASHIER_SPOTS[awaitingPayment.indexOf(patient) % CASHIER_SPOTS.length];
            if (spot) {
              entry.target.set(spot[0], 0.16, spot[1]);
            }
          }
          break;
        }
        case 'done':
        case 'left': {
          const route = bedLayout ? this.bedRouteById.get(bedLayout.id) : undefined;
          const pos = entry.group.position;
          if (route && pos.z < 1.0 && pos.distanceTo(route.in) > 0.35) {
            entry.target.copy(route.in);
          } else if (route && pos.z < 1.55 && pos.distanceTo(route.out) > 0.3) {
            entry.target.copy(route.out);
          } else if (pos.z < 3.05 && pos.distanceTo(this.receptionFrontVec) > 0.35) {
            entry.target.copy(this.receptionFrontVec);
          } else {
            entry.target.copy(this.exitVec);
          }
          break;
        }
      }

      moveGroup(entry.group, entry.target, dt);
      entry.group.rotation.z = THREE.MathUtils.damp(
        entry.group.rotation.z,
        lyingDown ? Math.PI / 2 : 0,
        6,
        dt,
      );
      const sitting =
        patient.status === 'awaitingBed' &&
        entry.group.position.distanceTo(entry.target) < 0.5;
      for (const hip of entry.hipPivots) {
        hip.rotation.x = THREE.MathUtils.damp(hip.rotation.x, sitting ? -Math.PI / 2 : 0, 6, dt);
      }
      for (const knee of entry.kneePivots) {
        knee.rotation.x = THREE.MathUtils.damp(knee.rotation.x, sitting ? Math.PI / 2 : 0, 6, dt);
      }

      if (!lyingDown) {
        if (sitting && entry.group.position.distanceTo(entry.target) < 0.4) {
          // Seated on a waiting chair: face into the clinic (north).
          entry.group.rotation.y = dampAngle(entry.group.rotation.y, Math.PI, 8, dt);
        } else {
          const dx = entry.target.x - entry.group.position.x;
          const dz = entry.target.z - entry.group.position.z;
          if (Math.hypot(dx, dz) > 0.03) {
            entry.group.rotation.y = dampAngle(entry.group.rotation.y, Math.atan2(dx, dz), 8, dt);
          }
        }
      } else {
        // Lying down: unwind the walking yaw so the head always ends up
        // at the pillow end of the bed, regardless of approach direction.
        entry.group.rotation.y = dampAngle(entry.group.rotation.y, 0, 8, dt);
      }

      entry.bar.visible = patient.status === 'arrived';
      if (patient.status === 'arrived') {
        const fraction = THREE.MathUtils.clamp(
          (patient.info.patience - patient.waitedSeconds) / patient.info.patience,
          0,
          1,
        );
        entry.barFill.scale.x = Math.max(fraction, 0.001);
        entry.barFill.position.x = -(1 - fraction) * 0.25;
        entry.barFillMaterial.color.setHSL(0.33 * fraction, 0.65, 0.45);
      }

      if (patient.status === 'inSession') {
        const timerColor = patient.info.gender === 'female' ? '#d96f96' : '#4f9dbd';
        const timer = this.ensureTreatmentTimer(entry, timerColor);
        timer.sprite.visible = true;
        timer.sprite.position.set(
          entry.group.position.x,
          entry.group.position.y + (lyingDown ? 1.25 : 1.95),
          entry.group.position.z,
        );
        const remainingSeconds = THREE.MathUtils.clamp(
          Math.ceil(SESSION_SECONDS - patient.statusElapsed),
          1,
          SESSION_SECONDS,
        );
        const fraction = THREE.MathUtils.clamp(
          1 - patient.statusElapsed / SESSION_SECONDS,
          0,
          1,
        );
        if (
          remainingSeconds !== entry.lastTimerSeconds ||
          Math.abs(fraction - entry.lastTimerFraction) > 0.01
        ) {
          drawTreatmentTimer(timer.canvas, remainingSeconds, fraction, timerColor);
          entry.lastTimerSeconds = remainingSeconds;
          entry.lastTimerFraction = fraction;
          const texture = timer.sprite.material.map;
          if (texture) {
            texture.needsUpdate = true;
          }
        }
      } else if (entry.timerSprite) {
        entry.timerSprite.visible = false;
      }

      const showCondition =
        patient.status === 'arrived' ||
        patient.status === 'registering' ||
        patient.status === 'awaitingBed';
      if (showCondition) {
        const label = this.ensureConditionLabel(entry);
        if (label) {
          const text = conditionLabelEn(patient.info.condition);
          label.sprite.visible = true;
          label.sprite.position.set(
            entry.group.position.x,
            entry.group.position.y + (patient.info.ageGroup === 'child' ? 1.68 : 2.04),
            entry.group.position.z,
          );
          if (text !== entry.conditionText) {
            drawConditionLabel(label.canvas, text);
            entry.conditionText = text;
            const texture = label.sprite.material.map;
            if (texture) {
              texture.needsUpdate = true;
            }
          }
        }
      } else if (entry.conditionSprite) {
        entry.conditionSprite.visible = false;
      }

      const showStatus = patient.status === 'awaitingPayment' || patient.status === 'done';
      if (showStatus) {
        const label = this.ensureStatusLabel(entry);
        if (label) {
          const paid = patient.status === 'done';
          const text = paid ? 'تم الدفع ✓' : 'ينتظر الدفع…';
          label.sprite.visible = true;
          label.sprite.position.set(
            entry.group.position.x,
            entry.group.position.y + 1.95,
            entry.group.position.z,
          );
          if (text !== entry.statusText) {
            drawStatusLabel(
              label.canvas,
              text,
              paid ? '#0f766e' : '#d9a441',
              paid ? '#115e59' : '#7a4a12',
            );
            entry.statusText = text;
            const texture = label.sprite.material.map;
            if (texture) {
              texture.needsUpdate = true;
            }
          }
        }
      } else if (entry.statusSprite) {
        entry.statusSprite.visible = false;
      }

      if (
        (patient.status === 'done' || patient.status === 'left') &&
        entry.group.position.distanceTo(entry.target) < 0.14
      ) {
        this.root.remove(entry.group);
        if (entry.timerSprite) {
          this.root.remove(entry.timerSprite);
          entry.timerSprite.material.map?.dispose();
          entry.timerSprite.material.dispose();
        }
        if (entry.statusSprite) {
          this.root.remove(entry.statusSprite);
          entry.statusSprite.material.map?.dispose();
          entry.statusSprite.material.dispose();
        }
        if (entry.conditionSprite) {
          this.root.remove(entry.conditionSprite);
          entry.conditionSprite.material.map?.dispose();
          entry.conditionSprite.material.dispose();
        }
        entry.group.traverse((node) => {
          if (node instanceof THREE.Mesh) {
            node.geometry.dispose();
            const materials = Array.isArray(node.material) ? node.material : [node.material];
            for (const mat of materials) {
              mat.dispose();
            }
          }
        });
        this.figures.delete(patient.info.id);
        if (this.selectedId === patient.info.id) {
          this.selectedId = null;
        }
      }
    }
  }

  private syncSecondTherapist(dt: number): void {
    const figure = this.layout.secondTherapistFigure;
    if (!figure) {
      return;
    }
    const inSession = this.state.patients.find(
      (p) => p.status === 'inSession' && p.therapistId === 'therapist-2',
    );
    const cleaningBed = this.state.beds.find(
      (b) => b.status === 'cleaning' && b.section !== this.state.openSection,
    );
    const bedId = inSession?.bedId ?? cleaningBed?.id;
    const spot = bedId ? this.therapistSpotByBed.get(bedId) : undefined;
    moveGroup(figure, spot ?? this.secondStandbyVec, dt, 4);
    figure.rotation.y = dampAngle(figure.rotation.y, Math.PI, 6, dt);
  }

  private syncPlayer(dt: number): void {
    const player = this.layout.playerFigure;
    // The player only enters their own section's room, for their own patients.
    const inSession = this.state.patients.find(
      (p) => p.status === 'inSession' && p.therapistId === 'player',
    );
    const cleaningBed = this.state.beds.find(
      (b) => b.status === 'cleaning' && b.section === this.state.openSection,
    );
    const bedId = inSession?.bedId ?? cleaningBed?.id;
    const spot = bedId ? this.therapistSpotByBed.get(bedId) : undefined;
    const route = bedId ? this.bedRouteById.get(bedId) : this.bedRouteById.values().next().value;

    let target = spot ?? this.deskVec;
    if (spot && route) {
      if (player.position.z > 1.25 && player.position.distanceTo(route.out) > 0.3) {
        target = route.out;
      } else if (player.position.z > 0.75 && player.position.distanceTo(route.in) > 0.3) {
        target = route.in;
      }
    } else if (!spot && route) {
      if (player.position.z < 1.0 && player.position.distanceTo(route.in) > 0.35) {
        target = route.in;
      } else if (player.position.z < 1.55 && player.position.distanceTo(route.out) > 0.3) {
        target = route.out;
      }
    }

    moveGroup(player, target, dt, 4);
    player.rotation.y = dampAngle(player.rotation.y, spot ? Math.PI : 0, 6, dt);
  }

  private syncBeds(): void {
    for (const bed of this.state.beds) {
      const indicator = this.bedIndicators.get(bed.id);
      if (!indicator) {
        continue;
      }
      const needsCleaning = bed.status === 'dirty' || bed.status === 'cleaning';
      indicator.mesh.visible = needsCleaning;
      indicator.lump.visible = needsCleaning;
      indicator.progressBar.visible = bed.status === 'cleaning';
      if (bed.status === 'cleaning') {
        const fraction = THREE.MathUtils.clamp(bed.statusElapsed / CLEAN_SECONDS, 0, 1);
        indicator.progressFill.scale.x = Math.max(fraction, 0.001);
        indicator.progressFill.position.x = -(1 - fraction) * 0.39;
      }
      if (indicator.prevStatus === 'cleaning' && bed.status === 'free') {
        this.callbacks.onFloating(`−${formatMoney(this.state.cleaningPrice)}`);
        this.sound('click');
        if (this.tutorialStep === 'clean' && bed.id === this.tutorialBedId) {
          this.finishTutorial();
        }
      }
      if (indicator.prevStatus !== 'dirty' && bed.status === 'dirty') {
        this.callbacks.onToast('السرير متسخ — انقر عليه لتنظيفه قبل المريض الجاي');
      }
      indicator.prevStatus = bed.status;
    }
  }

  private finishTutorial(): void {
    if (this.tutorialStep === null) {
      return;
    }
    this.tutorialStep = null;
    this.highlightRing.visible = false;
    this.callbacks.onTutorial?.(null);
    this.callbacks.onTutorialDone?.();
  }

  private syncTutorial(): void {
    if (!this.tutorialEnabled || this.tutorialStep === null) {
      this.highlightRing.visible = false;
      return;
    }

    let highlightId = '';
    switch (this.tutorialStep) {
      case 'register':
        highlightId = 'reception';
        break;
      case 'assign':
        highlightId =
          this.selectedId === this.tutorialPatientId
            ? (this.state.beds.find((b) => b.status === 'free')?.id ??
              this.tutorialPatientId ??
              '')
            : (this.tutorialPatientId ?? '');
        break;
      case 'collect':
        highlightId = this.tutorialPatientId ?? '';
        break;
      case 'clean':
        highlightId = this.tutorialBedId ?? '';
        break;
    }
    if (!highlightId) {
      this.highlightRing.visible = false;
      return;
    }

    let ringScale = 1;
    let ringY = 0.18;
    const bedLayout = this.bedLayoutById.get(highlightId);
    if (highlightId === 'reception') {
      this.highlightRing.position.set(this.receptionFrontVec.x, 0.18, this.receptionFrontVec.z);
      ringScale = 1.4;
    } else if (bedLayout) {
      this.highlightRing.position.set(bedLayout.center[0], bedLayout.center[1] + 0.02, bedLayout.center[2]);
      ringScale = 2.2;
    } else {
      const entry = this.figures.get(highlightId);
      if (!entry) {
        this.highlightRing.visible = false;
        return;
      }
      this.highlightRing.position.set(entry.group.position.x, ringY, entry.group.position.z);
    }
    this.highlightRing.scale.setScalar(ringScale);
    this.highlightRing.visible = true;

    const key = `${this.tutorialStep}|${highlightId}`;
    if (key !== this.lastTutorialKey) {
      this.lastTutorialKey = key;
      this.callbacks.onTutorial?.({ step: this.tutorialStep, highlightId });
    }
  }

  private syncSelection(): void {
    const patient = this.selectedPatient();
    const entry = patient ? this.figures.get(patient.info.id) : undefined;
    if (patient && entry) {
      this.selectionRing.visible = true;
      this.selectionRing.position.set(entry.group.position.x, 0.18, entry.group.position.z);
    } else {
      this.selectionRing.visible = false;
    }
  }

  private emitHud(force: boolean): void {
    const snapshot: HudSnapshot = {
      cash: this.state.cash,
      elapsedSeconds: Math.floor(this.state.elapsed),
      servedCount: this.state.servedCount,
      lostCount: this.state.lostCount,
      reputation: this.state.reputation,
      status: this.state.status,
    };
    const key = `${snapshot.cash}|${snapshot.elapsedSeconds}|${snapshot.servedCount}|${snapshot.lostCount}|${snapshot.reputation}|${snapshot.status}`;
    if (force || key !== this.lastHudKey) {
      this.lastHudKey = key;
      this.callbacks.onHud(snapshot);
    }
  }

  private checkEnded(): void {
    if (this.endedNotified || this.state.status === 'playing') {
      return;
    }
    this.endedNotified = true;
    this.sound(this.state.status === 'won' ? 'success' : 'error');
    if (this.tutorialStep !== null) {
      this.finishTutorial();
    }
    this.callbacks.onEnded(buildReport(this.state));
  }
}
