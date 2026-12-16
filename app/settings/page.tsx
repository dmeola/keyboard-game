'use client';

import { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { getKeyData, getDayData, clearSession, masteryOf, dateKey } from '@/lib/sessionStore';
import type { MasteryLevel, KeyRecord, DayRecord } from '@/lib/sessionStore';
import { letterData } from '@/lib/letterData';
import type { GameMode } from '@/lib/gameContext';

const MASTERY_COLORS: Record<MasteryLevel, string> = {
  0: 'bg-gray-100 border-gray-200 text-gray-600',
  1: 'bg-sunny-200 border-sunny-300 text-sunny-800',
  2: 'bg-orange-200 border-orange-300 text-orange-800',
  3: 'bg-grass-200 border-grass-300 text-grass-800',
};

const MASTERY_LABELS: Record<MasteryLevel, string> = {
  0: 'New',
  1: 'Seen',
  2: 'Learning',
  3: 'Knows it',
};

interface KeyTileProps {
  label: string;
  record: KeyRecord | undefined;
}

function KeyTile({ label, record }: KeyTileProps) {
  const mastery = masteryOf(record);
  const pressCount = record?.pressCount ?? 0;
  const found = record?.found ?? record?.questFound ?? 0;
  return (
    <motion.div
      className={`relative flex flex-col items-center justify-center rounded-xl border-2 font-heading font-bold cursor-default select-none ${MASTERY_COLORS[mastery]}`}
      style={{ width: 48, height: 52 }}
      whileHover={{ scale: 1.15, zIndex: 10 }}
      role="img"
      aria-label={`${label}: ${MASTERY_LABELS[mastery]} — pressed ${pressCount} times, found when asked ${found} times`}
    >
      <span className="text-lg leading-none" aria-hidden="true">{label}</span>
      {pressCount > 0 && (
        <span className="text-xs mt-0.5 leading-none opacity-70" aria-hidden="true">{pressCount}</span>
      )}
    </motion.div>
  );
}

const FOCUS_KEY = 'keyjr_focus';

/** The last 7 days, oldest first, with each day's record (if any) */
function lastSevenDays(days: Record<string, DayRecord>) {
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - i));
    const key = dateKey(date);
    return {
      key,
      label: i === 6 ? 'Today' : date.toLocaleDateString(undefined, { weekday: 'short' }),
      longLabel: i === 6 ? 'Today' : date.toLocaleDateString(undefined, { weekday: 'long' }),
      record: days[key],
    };
  });
}

function Stat({ value, label, tone }: { value: number; label: string; tone: 'sky' | 'sunny' | 'grass' | 'purple' }) {
  const tones = {
    sky: 'bg-sky-50 text-sky-700',
    sunny: 'bg-sunny-50 text-sunny-700',
    grass: 'bg-grass-50 text-grass-700',
    purple: 'bg-purple-50 text-purple-700',
  };
  return (
    <div className={`flex flex-col items-center rounded-xl px-4 py-3 min-w-[80px] ${tones[tone]}`}>
      <span className="font-heading font-bold text-2xl">{value}</span>
      <span className="font-heading text-xs">{label}</span>
    </div>
  );
}

/* Everything here comes from localStorage, so render it in the browser only
   (see the export at the bottom) and read the saved values up front. */
function SettingsContent() {
  const [keyData, setKeyData] = useState<Record<string, KeyRecord>>(getKeyData);
  const [days, setDays] = useState<Record<string, DayRecord>>(getDayData);
  const [mode, setMode] = useState<GameMode>(() => (localStorage.getItem('keyjr_mode') as GameMode | null) ?? 'explorer');
  const [focusMode, setFocusMode] = useState(() => localStorage.getItem(FOCUS_KEY) === 'true');
  const [confirmClear, setConfirmClear] = useState(false);
  const [cleared, setCleared] = useState(false);
  const confirmButtonRef = useRef<HTMLButtonElement>(null);

  // Move focus to the confirm button when confirmation state opens
  useEffect(() => {
    if (confirmClear) {
      confirmButtonRef.current?.focus();
    }
  }, [confirmClear]);

  const handleModeChange = (m: GameMode) => {
    setMode(m);
    localStorage.setItem('keyjr_mode', m);
  };

  const handleFocusToggle = () => {
    const next = !focusMode;
    setFocusMode(next);
    localStorage.setItem(FOCUS_KEY, String(next));
  };

  const handleClear = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    clearSession();
    setKeyData({});
    setDays({});
    setConfirmClear(false);
    setCleared(true);
    setTimeout(() => setCleared(false), 3000);
  };

  const letterKeys = Object.keys(letterData);
  const digitKeys = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

  // Today
  const todayRecord = days[dateKey()];
  const todayLetters = (todayRecord?.keys ?? []).filter((k) => /^[A-Z]$/.test(k)).sort();
  const todayDigits = (todayRecord?.keys ?? []).filter((k) => /^[0-9]$/.test(k)).sort();

  // All time
  const seenLetters = letterKeys.filter((k) => (keyData[k]?.pressCount ?? 0) > 0);
  const seenDigits = digitKeys.filter((d) => (keyData[String(d)]?.pressCount ?? 0) > 0);
  const knownLetters = letterKeys.filter((k) => masteryOf(keyData[k]) === 3);
  const totalPresses = Object.values(keyData).reduce((sum, v) => sum + v.pressCount, 0);

  // Last 7 days, with bars scaled to the busiest day
  const week = lastSevenDays(days);
  const busiest = Math.max(1, ...week.map((d) => d.record?.presses ?? 0));

  return (
    <main id="main-content" className="min-h-screen bg-gradient-to-br from-gray-50 to-sky-50 px-4 py-8">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="font-heading font-bold text-3xl md:text-4xl text-gray-700">
              Parent Corner <span aria-hidden="true">👨‍👩‍👧</span>
            </h1>
            <p className="font-heading text-gray-600 text-sm mt-1">Track progress and adjust settings</p>
          </div>
          <Link
            href="/"
            className="font-heading text-sm text-sky-700 hover:text-sky-900 transition-colors bg-white rounded-xl px-4 py-2 shadow-sm border border-sky-100"
            aria-label="Back to home"
          >
            ← Back
          </Link>
        </div>

        {/* Summary card */}
        <motion.div
          className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 mb-6"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <h2 className="font-heading font-bold text-xl text-gray-700 mb-3">Today</h2>
          <div className="flex flex-wrap gap-4">
            <Stat value={todayLetters.length} label="Letters" tone="sky" />
            <Stat value={todayDigits.length} label="Numbers" tone="sunny" />
            <Stat value={todayRecord?.found ?? 0} label="Found when asked" tone="purple" />
            <Stat value={todayRecord?.presses ?? 0} label="Key presses" tone="grass" />
          </div>
          {todayLetters.length + todayDigits.length > 0 ? (
            <p className="font-heading text-gray-600 text-sm mt-3">
              Today you practiced:{' '}
              <span className="font-bold text-gray-700">
                {todayLetters.length > 0 ? todayLetters.join(', ') : 'no letters yet'}
              </span>
              {todayDigits.length > 0 && ` and numbers ${todayDigits.join(', ')}`}!
            </p>
          ) : (
            <p className="font-heading text-gray-500 text-sm mt-3">Nothing yet today — go play! <span aria-hidden="true">🎮</span></p>
          )}

          {/* Last 7 days */}
          <h3 className="font-heading font-bold text-base text-gray-700 mt-6 mb-2">Last 7 days</h3>
          <div className="grid grid-cols-7 gap-2" role="list" aria-label="Key presses and letters each day for the last 7 days">
            {week.map(({ key, label, longLabel, record }) => {
              const presses = record?.presses ?? 0;
              const letters = (record?.keys ?? []).filter((k) => /^[A-Z]$/.test(k)).length;
              return (
                <div
                  key={key}
                  role="listitem"
                  className="flex flex-col items-center gap-1"
                  aria-label={`${longLabel}: ${presses} key presses, ${letters} letters`}
                >
                  <div className="h-16 w-full max-w-8 flex items-end bg-gray-50 rounded-md overflow-hidden" aria-hidden="true">
                    <div
                      className="w-full bg-sky-400 rounded-md"
                      style={{ height: presses > 0 ? `${Math.max(8, (presses / busiest) * 100)}%` : 0 }}
                    />
                  </div>
                  <span className="font-heading text-xs font-bold text-gray-700" aria-hidden="true">{letters}</span>
                  <span className="font-heading text-[11px] text-gray-500" aria-hidden="true">{label}</span>
                </div>
              );
            })}
          </div>
          <p className="font-heading text-gray-500 text-xs mt-2">Bars show key presses; the number is how many different letters.</p>

          {/* All time */}
          <h3 className="font-heading font-bold text-base text-gray-700 mt-6 mb-2">All time</h3>
          <div className="flex flex-wrap gap-4">
            <Stat value={seenLetters.length} label="Letters seen" tone="sky" />
            <Stat value={seenDigits.length} label="Numbers seen" tone="sunny" />
            <Stat value={knownLetters.length} label="Letters known" tone="purple" />
            <Stat value={totalPresses} label="Key presses" tone="grass" />
          </div>
        </motion.div>

        {/* Letter mastery heatmap */}
        <motion.div
          className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 mb-6"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <h2 className="font-heading font-bold text-xl text-gray-700 mb-4">Letter Mastery</h2>
          <div className="flex flex-wrap gap-2 justify-center" role="list" aria-label="Letter mastery tiles">
            {letterKeys.map((k) => (
              <div key={k} role="listitem">
                <KeyTile label={k} record={keyData[k]} />
              </div>
            ))}
          </div>

          {/* Number heatmap */}
          <h2 className="font-heading font-bold text-xl text-gray-700 mt-6 mb-1">Number Mastery</h2>
          <p className="font-heading text-gray-500 text-xs mb-4">Quest and Spell only ask for letters, so numbers go up to Seen.</p>
          <div className="flex flex-wrap gap-2 justify-center" role="list" aria-label="Number mastery tiles">
            {digitKeys.map((d) => (
              <div key={d} role="listitem">
                <KeyTile label={String(d)} record={keyData[String(d)]} />
              </div>
            ))}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap gap-3 mt-4 justify-center" aria-label="Mastery level legend">
            {([0, 1, 2, 3] as MasteryLevel[]).map((level) => (
              <div key={level} className="flex items-center gap-1.5">
                <div className={`w-4 h-4 rounded-md border-2 ${MASTERY_COLORS[level]}`} aria-hidden="true" />
                <span className="font-heading text-xs text-gray-600">{MASTERY_LABELS[level]}</span>
              </div>
            ))}
          </div>
          <p className="font-heading text-gray-500 text-xs mt-3 text-center">
            Seen: pressed it. Learning: found it when Quest or Spell asked for it.
            Knows it: found it on the first try 3 times, including the last time it was asked.
          </p>
        </motion.div>

        {/* Mode controls */}
        <motion.div
          className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 mb-6"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
        >
          <h2 className="font-heading font-bold text-xl text-gray-700 mb-1">Default Mode</h2>
          <p className="font-heading text-gray-600 text-sm mb-4" id="mode-desc">
            Set the starting mode when the child opens the app
          </p>
          <div className="flex gap-3" role="group" aria-labelledby="mode-desc">
            <motion.button
              className={`flex-1 font-heading font-semibold rounded-xl py-3 px-4 border-2 transition-colors ${
                mode === 'explorer'
                  ? 'bg-sunny-300 border-sunny-400 text-sunny-900'
                  : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
              }`}
              whileTap={{ scale: 0.97 }}
              onClick={() => handleModeChange('explorer')}
              aria-pressed={mode === 'explorer'}
            >
              <span aria-hidden="true">🗺️</span> Explorer
              <br />
              <span className="text-xs font-normal">Ages 2–4</span>
            </motion.button>
            <motion.button
              className={`flex-1 font-heading font-semibold rounded-xl py-3 px-4 border-2 transition-colors ${
                mode === 'quest'
                  ? 'bg-sky-300 border-sky-400 text-sky-900'
                  : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
              }`}
              whileTap={{ scale: 0.97 }}
              onClick={() => handleModeChange('quest')}
              aria-pressed={mode === 'quest'}
            >
              <span aria-hidden="true">🔍</span> Quest
              <br />
              <span className="text-xs font-normal">Ages 4–6</span>
            </motion.button>
            <motion.button
              className={`flex-1 font-heading font-semibold rounded-xl py-3 px-4 border-2 transition-colors ${
                mode === 'spell'
                  ? 'bg-grass-300 border-grass-400 text-grass-900'
                  : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
              }`}
              whileTap={{ scale: 0.97 }}
              onClick={() => handleModeChange('spell')}
              aria-pressed={mode === 'spell'}
            >
              <span aria-hidden="true">✏️</span> Spell
              <br />
              <span className="text-xs font-normal">Ages 4–6+</span>
            </motion.button>
          </div>
        </motion.div>

        {/* Focus Mode */}
        <motion.div
          className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 mb-6"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
        >
          <h2 className="font-heading font-bold text-xl text-gray-700 mb-1">Focus Mode</h2>
          <p className="font-heading text-gray-600 text-sm mb-4" id="focus-desc">
            Enters fullscreen on the first key press and hides the Home link so the child can&apos;t easily navigate away. Press Escape to exit. On iPhone, which has no fullscreen, add KeyJr to the Home Screen (Share → Add to Home Screen) to hide the browser bars. The Home button always needs a press-and-hold.
          </p>
          <motion.button
            className={`w-full font-heading font-semibold rounded-xl py-3 px-4 border-2 transition-colors ${
              focusMode
                ? 'bg-sky-300 border-sky-400 text-sky-900'
                : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
            }`}
            whileTap={{ scale: 0.97 }}
            onClick={handleFocusToggle}
            aria-pressed={focusMode}
            aria-describedby="focus-desc"
          >
            <span aria-hidden="true">{focusMode ? '🔒' : '🔓'}</span> Focus Mode is {focusMode ? 'On' : 'Off'}
          </motion.button>
        </motion.div>

        {/* Clear progress */}
        <motion.div
          className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
        >
          <h2 className="font-heading font-bold text-xl text-gray-700 mb-1">Reset Progress</h2>
          <p className="font-heading text-gray-600 text-sm mb-4">
            Clears all key press history and mastery levels. This cannot be undone.
          </p>

          {/* Live region announces outcome to screen readers */}
          <div aria-live="polite" aria-atomic="true" className="sr-only">
            {cleared && 'Progress cleared successfully.'}
            {confirmClear && 'Are you sure? Press confirm to clear all progress, or cancel to go back.'}
          </div>

          {cleared ? (
            <p className="font-heading text-grass-700 font-semibold">
              <span aria-hidden="true">✅</span> Progress cleared successfully!
            </p>
          ) : (
            <div className="flex items-center gap-3">
              <motion.button
                ref={confirmButtonRef}
                className={`font-heading font-semibold rounded-xl px-6 py-2.5 border-2 transition-colors ${
                  confirmClear
                    ? 'bg-coral-500 border-coral-600 text-white'
                    : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-red-50 hover:border-red-200'
                }`}
                whileTap={{ scale: 0.97 }}
                onClick={handleClear}
                aria-label={confirmClear ? 'Confirm: clear all progress' : 'Clear all progress'}
              >
                {confirmClear ? (
                  <><span aria-hidden="true">⚠️</span> Yes, clear everything</>
                ) : (
                  <><span aria-hidden="true">🗑️</span> Clear all progress</>
                )}
              </motion.button>
              {confirmClear && (
                <button
                  className="font-heading text-sm text-gray-500 hover:text-gray-700 underline underline-offset-2"
                  onClick={() => setConfirmClear(false)}
                >
                  Cancel
                </button>
              )}
            </div>
          )}
        </motion.div>
      </div>
    </main>
  );
}

export default dynamic(() => Promise.resolve(SettingsContent), { ssr: false });
