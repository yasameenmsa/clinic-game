import type { Gender, PlayerProfile } from '../game/types';

export interface SaveData {
  version: 1;
  profile: PlayerProfile | null;
  settings: { sound: boolean };
  progress: { stars: Record<string, number> };
  tutorialDone: boolean;
  /** Permanent shop points earned by winning levels (see withLevelResult). */
  wallet?: number;
  /** Permanent shop purchases that stay active in every level. */
  ownedItems?: string[];
  /** Last local modification time (ms epoch); used for optional cloud sync merges. */
  updatedAt?: number;
}

const SAVE_KEY = 'clinic-game-save-v1';
const AUTH_KEY = 'clinic-game-auth-v1';
const SESSION_KEY = 'clinic-game-session-v1';

export interface AuthAccount {
  username: string;
  salt: string;
  passwordHash: string;
  createdAt: number;
}

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return toHex(new Uint8Array(hash));
}

export function createSalt(): string {
  return toHex(crypto.getRandomValues(new Uint8Array(16)));
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  return sha256Hex(`${salt}:${password}`);
}

export function loadAuth(): AuthAccount | null {
  try {
    const raw = window.localStorage.getItem(AUTH_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<AuthAccount>;
    if (
      typeof parsed.username !== 'string' ||
      typeof parsed.salt !== 'string' ||
      typeof parsed.passwordHash !== 'string'
    ) {
      return null;
    }
    return {
      username: parsed.username,
      salt: parsed.salt,
      passwordHash: parsed.passwordHash,
      createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : 0,
    };
  } catch {
    return null;
  }
}

function persistAuth(account: AuthAccount): void {
  try {
    window.localStorage.setItem(AUTH_KEY, JSON.stringify(account));
  } catch {
    // Storage unavailable; account exists for this session only.
  }
}

export function persistSession(username: string): void {
  try {
    window.localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ username: username.trim(), at: Date.now() }),
    );
  } catch {
    // Storage unavailable; login will be required again next visit.
  }
}

export function loadSessionUsername(): string | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as { username?: unknown };
    return typeof parsed.username === 'string' ? parsed.username : null;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage unavailable; nothing to clear.
  }
}

/** Create the (single, on-device) account, bind it to the current save, and return that save. */
export async function createAccount(
  username: string,
  password: string,
  gender: Gender,
): Promise<SaveData> {
  const salt = createSalt();
  const passwordHash = await hashPassword(password, salt);
  persistAuth({
    username: username.trim(),
    salt,
    passwordHash,
    createdAt: Date.now(),
  });
  persistSession(username);
  const data = withGender(loadSave(), gender);
  persistSave(data);
  return data;
}

export async function verifyLogin(username: string, password: string): Promise<boolean> {
  const account = loadAuth();
  if (!account) {
    return false;
  }
  if (account.username.toLowerCase() !== username.trim().toLowerCase()) {
    return false;
  }
  return (await hashPassword(password, account.salt)) === account.passwordHash;
}

export function clearAccount(): void {
  try {
    window.localStorage.removeItem(AUTH_KEY);
    window.localStorage.removeItem(SAVE_KEY);
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage unavailable; nothing to clear.
  }
}

function defaultSave(): SaveData {
  return {
    version: 1,
    profile: null,
    settings: { sound: true },
    progress: { stars: {} },
    tutorialDone: false,
    wallet: 0,
    ownedItems: [],
    updatedAt: 0,
  };
}

function isGender(value: unknown): value is Gender {
  return value === 'female' || value === 'male';
}

export function loadSave(): SaveData {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) {
      return defaultSave();
    }
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const profile =
      parsed.profile && isGender(parsed.profile.gender)
        ? { gender: parsed.profile.gender }
        : null;
    const sound =
      typeof parsed.settings?.sound === 'boolean' ? parsed.settings.sound : true;
    const stars: Record<string, number> = {};
    const rawStars = parsed.progress?.stars;
    if (rawStars && typeof rawStars === 'object') {
      for (const [levelId, value] of Object.entries(rawStars)) {
        if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 3) {
          stars[levelId] = value;
        }
      }
    }
    const wallet =
      typeof parsed.wallet === 'number' && Number.isFinite(parsed.wallet) && parsed.wallet > 0
        ? Math.floor(parsed.wallet)
        : 0;
    const ownedItems = Array.isArray(parsed.ownedItems)
      ? [...new Set(parsed.ownedItems.filter((id): id is string => typeof id === 'string'))]
      : [];
    const updatedAt =
      typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt) && parsed.updatedAt > 0
        ? Math.floor(parsed.updatedAt)
        : 0;
    return {
      version: 1,
      profile,
      settings: { sound },
      progress: { stars },
      tutorialDone: parsed.tutorialDone === true,
      wallet,
      ownedItems,
      updatedAt,
    };
  } catch {
    return defaultSave();
  }
}

export function persistSave(data: SaveData): void {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify({ ...data, updatedAt: Date.now() }));
  } catch {
    // Storage can be unavailable (private mode); the game still runs unsaved.
  }
}

export function withGender(data: SaveData, gender: Gender): SaveData {
  return { ...data, profile: { gender } };
}

export function withSound(data: SaveData, sound: boolean): SaveData {
  return { ...data, settings: { sound } };
}

export function withTutorialDone(data: SaveData): SaveData {
  return { ...data, tutorialDone: true };
}

export function withLevelStars(data: SaveData, levelId: number, stars: number): SaveData {
  const key = String(levelId);
  const previous = data.progress.stars[key] ?? 0;
  if (stars <= previous) {
    return data;
  }
  return {
    ...data,
    progress: { stars: { ...data.progress.stars, [key]: stars } },
  };
}

/** Points awarded for a newly improved star result (first win also banks the net profit). */
export function walletAwardFor(previousStars: number, stars: number, netProfit: number): number {
  if (stars <= previousStars) {
    return 0;
  }
  const starPoints = (stars - previousStars) * 60;
  const profitPoints = previousStars === 0 ? Math.max(0, Math.floor(netProfit)) : 0;
  return starPoints + profitPoints;
}

/** Record a finished level: stars (best kept) plus permanent shop points on improvement. */
export function withLevelResult(
  data: SaveData,
  levelId: number,
  stars: number,
  netProfit: number,
): SaveData {
  const previous = data.progress.stars[String(levelId)] ?? 0;
  const award = walletAwardFor(previous, stars, netProfit);
  const withStars = withLevelStars(data, levelId, stars);
  if (award <= 0) {
    return withStars;
  }
  return { ...withStars, wallet: (data.wallet ?? 0) + award };
}

/**
 * Merge a local save with a cloud save without losing progress on either side:
 * stars take the best per level, wallet the higher balance, purchases the union;
 * profile/settings/tutorial come from the more recently modified side.
 */
export function mergeSaveData(local: SaveData, cloud: SaveData): SaveData {
  const stars: Record<string, number> = { ...cloud.progress.stars };
  for (const [levelId, value] of Object.entries(local.progress.stars)) {
    stars[levelId] = Math.max(stars[levelId] ?? 0, value);
  }
  const newer = (cloud.updatedAt ?? 0) >= (local.updatedAt ?? 0) ? cloud : local;
  return {
    version: 1,
    profile: newer.profile,
    settings: newer.settings,
    progress: { stars },
    tutorialDone: newer.tutorialDone,
    wallet: Math.max(local.wallet ?? 0, cloud.wallet ?? 0),
    ownedItems: [...new Set([...(cloud.ownedItems ?? []), ...(local.ownedItems ?? [])])],
    updatedAt: Math.max(local.updatedAt ?? 0, cloud.updatedAt ?? 0),
  };
}

/** Buy a permanent shop item; returns null when already owned or unaffordable. */
export function withPurchasedItem(
  data: SaveData,
  itemId: string,
  price: number,
): SaveData | null {
  const owned = data.ownedItems ?? [];
  const wallet = data.wallet ?? 0;
  if (owned.includes(itemId) || wallet < price) {
    return null;
  }
  return { ...data, wallet: wallet - price, ownedItems: [...owned, itemId] };
}
