const STORAGE_KEY = "keyjr_session";

/** How many days of daily history to keep */
const DAYS_KEPT = 90;

export type KeyRecord = {
  pressCount: number;
  lastSeenAt: number;
  /** Times the child found this letter in Quest mode (drives Quest's next target) */
  questFound?: number;
  /** Times the child pressed this letter when Quest or Spell asked for it */
  found?: number;
  /** …of those, how many were on the first try */
  firstTry?: number;
  /** Whether the most recent time it was asked for, it was found on the first try */
  lastFirstTry?: boolean;
};

export type DayRecord = {
  presses: number;
  /** Letters and numbers pressed that day */
  keys: string[];
  /** Letters found when Quest or Spell asked for them */
  found: number;
};

type SessionData = {
  keys: Record<string, KeyRecord>;
  /** Keyed by local date, "YYYY-MM-DD" */
  days?: Record<string, DayRecord>;
};

/**
 * 0 = new (never pressed)
 * 1 = seen (pressed, but not yet found when asked)
 * 2 = learning (found when Quest or Spell asked for it)
 * 3 = knows it (found on the first try 3+ times, including the last time)
 */
export type MasteryLevel = 0 | 1 | 2 | 3;

/** First-try finds needed for "knows it" */
const FIRST_TRIES_TO_KNOW = 3;

function loadSession(): SessionData {
  if (typeof window === "undefined") return { keys: {} };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { keys: {} };
    return JSON.parse(raw) as SessionData;
  } catch {
    return { keys: {} };
  }
}

function saveSession(data: SessionData): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

/** Local calendar date as "YYYY-MM-DD" */
export function dateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Today's record, created if needed; drops days older than DAYS_KEPT */
function today(data: SessionData): DayRecord {
  const days = (data.days ??= {});
  const key = dateKey();
  if (!days[key]) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - DAYS_KEPT);
    const oldest = dateKey(cutoff);
    for (const k of Object.keys(days)) if (k < oldest) delete days[k];
    days[key] = { presses: 0, keys: [], found: 0 };
  }
  return days[key];
}

export function getKeyData(): Record<string, KeyRecord> {
  return loadSession().keys;
}

/** Daily history, keyed by "YYYY-MM-DD" */
export function getDayData(): Record<string, DayRecord> {
  return loadSession().days ?? {};
}

export function recordKeyPress(key: string): void {
  const data = loadSession();
  const normalized = key.toUpperCase();
  const existing = data.keys[normalized] ?? { pressCount: 0, lastSeenAt: 0 };
  data.keys[normalized] = {
    ...existing,
    pressCount: existing.pressCount + 1,
    lastSeenAt: Date.now(),
  };
  if (/^[A-Z0-9]$/.test(normalized)) {
    const day = today(data);
    day.presses += 1;
    if (!day.keys.includes(normalized)) day.keys.push(normalized);
  }
  saveSession(data);
}

/**
 * The child pressed the letter Quest or Spell asked for.
 * `firstTry` is false when they pressed other keys before finding it.
 */
export function recordFound(key: string, { firstTry, quest }: { firstTry: boolean; quest: boolean }): void {
  const data = loadSession();
  const normalized = key.toUpperCase();
  const existing = data.keys[normalized] ?? { pressCount: 0, lastSeenAt: 0 };
  data.keys[normalized] = {
    ...existing,
    found: (existing.found ?? 0) + 1,
    firstTry: (existing.firstTry ?? 0) + (firstTry ? 1 : 0),
    lastFirstTry: firstTry,
    ...(quest ? { questFound: (existing.questFound ?? 0) + 1 } : {}),
  };
  today(data).found += 1;
  saveSession(data);
}

/** Mastery for one key's record (see MasteryLevel) */
export function masteryOf(record: KeyRecord | undefined): MasteryLevel {
  if (!record) return 0;
  if ((record.firstTry ?? 0) >= FIRST_TRIES_TO_KNOW && record.lastFirstTry) return 3;
  // questFound covers progress saved before `found` existed
  if ((record.found ?? record.questFound ?? 0) > 0) return 2;
  if (record.pressCount > 0) return 1;
  return 0;
}

export function getMasteryLevel(key: string): MasteryLevel {
  return masteryOf(loadSession().keys[key.toUpperCase()]);
}

export function clearSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}
