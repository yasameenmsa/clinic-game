import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ClinicSession } from '../src/app/session';
import type { LevelDef } from '../src/game/types';
import type { GameState, PatientState } from '../src/logic/state';
import type { ClinicLayout } from '../src/render/clinic';
import level01Json from '../src/data/levels/level-01.json';

const LEVEL = level01Json as unknown as LevelDef;

interface SessionInternals {
  state: GameState;
  figures: Map<string, { group: THREE.Group }>;
}

function makeSession(
  beds: ClinicLayout['beds'] = [],
): { session: ClinicSession; internals: SessionInternals } {
  const layout: ClinicLayout = {
    beds,
    playerFigure: new THREE.Group(),
    playerDeskPosition: [4.05, 0.12, 1.85],
    entranceInsidePosition: [3.85, 0.16, 4.1],
    exitPosition: [4.55, 0.16, 4.95],
    receptionFrontPosition: [4.05, 0.16, 3.4],
    waitingChairPositions: [[-4.6, 0.12, 3.3]],
    secondTherapistStandbyPosition: [3.2, 0.16, -1.55],
  };
  const session = new ClinicSession(
    new THREE.Group(),
    layout,
    LEVEL,
    { rentCost: 300, spawnIntervalSeconds: 14, openSection: 'female', beds: 1 },
    {
      onHud: () => {},
      onToast: () => {},
      onFloating: () => {},
      onEnded: () => {},
    },
  );
  return { session, internals: session as unknown as SessionInternals };
}

describe('entrance figure lifecycle', () => {
  for (const terminalStatus of ['done', 'left'] as const) {
    it(`does not respawn a ${terminalStatus} patient at the entrance`, () => {
      const { session, internals } = makeSession();
      session.update(0);
      const patient: PatientState | undefined = internals.state.patients[0];
      if (!patient) {
        throw new Error('expected a spawned patient');
      }
      expect(internals.figures.has(patient.info.id)).toBe(true);

      const entry = internals.figures.get(patient.info.id);
      if (!entry) {
        throw new Error('expected a figure entry');
      }
      patient.status = terminalStatus;
      entry.group.position.set(4.55, 0.16, 4.95);

      session.update(0.016);
      expect(internals.figures.has(patient.info.id)).toBe(false);

      // Regression: later frames must not recreate the finished patient.
      session.update(0.016);
      session.update(0.016);
      expect(internals.figures.has(patient.info.id)).toBe(false);
    });
  }
});

describe('bed click auto-assignment', () => {
  it('pulls the first waiting patient to a free bed without selecting them first', () => {
    const beds: ClinicLayout['beds'] = [
      {
        id: 'bed-1',
        group: new THREE.Group(),
        center: [-3, 0.16, -2.5],
        therapistPosition: [-2.8, 0.16, -1.55],
        doorwayPosition: [-1.4, 0.16, 1.0],
      },
    ];
    const { session, internals } = makeSession(beds);
    session.update(0);
    const patient = internals.state.patients[0];
    if (!patient) {
      throw new Error('expected a spawned patient');
    }
    patient.status = 'awaitingBed';

    session.handlePick('bed-1');

    expect(patient.status).toBe('inSession');
    expect(patient.bedId).toBe('bed-1');
    expect(internals.state.beds[0].status).toBe('occupied');
  });
});

describe('cashier routing', () => {
  it('walks a treated patient from the bed to the cashier desk', () => {
    const beds: ClinicLayout['beds'] = [
      {
        id: 'bed-1',
        group: new THREE.Group(),
        center: [-3, 0.16, -2.5],
        therapistPosition: [-2.8, 0.16, -1.55],
        doorwayPosition: [-1.4, 0.16, 1.0],
      },
    ];
    const { session, internals } = makeSession(beds);
    session.update(0);
    const patient = internals.state.patients[0];
    if (!patient) {
      throw new Error('expected a spawned patient');
    }
    const entry = internals.figures.get(patient.info.id);
    if (!entry) {
      throw new Error('expected a figure entry');
    }

    patient.status = 'awaitingPayment';
    patient.bedId = 'bed-1';
    patient.therapistId = 'player';
    patient.section = 'female';
    entry.group.position.set(-2.05, 0.84, -2.5);

    for (let i = 0; i < 600; i += 1) {
      session.update(0.1);
    }

    const dx = entry.group.position.x - 4.55;
    const dz = entry.group.position.z - 3.55;
    expect(Math.hypot(dx, dz)).toBeLessThan(0.85);
  });
});
