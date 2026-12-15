'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import type { LetterEntry, NumberEntry } from '@/lib/types';

type KeyType = 'letter' | 'number' | 'special' | null;

interface KeyDisplayProps {
  pressedKey: string | null;
  entry: LetterEntry | NumberEntry | null;
  keyType: KeyType;
  pressSequence: number;
  /** When true, the card fades out after a brief moment to redirect focus to the quest target */
  fadeOut?: boolean;
}

function bgClassToColor(bgClass: string): string {
  const match = bgClass.match(/^bg-(.+)$/);
  if (!match) return 'var(--color-sky-400)';
  return `var(--color-${match[1]})`;
}

// Sunny yellows and other very light backgrounds don't have enough contrast with white text.
const LIGHT_BG_CLASSES = new Set([
  'bg-sunny-50', 'bg-sunny-100', 'bg-sunny-200', 'bg-sunny-300', 'bg-sunny-400', 'bg-sunny-500',
  'bg-sky-50', 'bg-sky-100', 'bg-sky-200',
  'bg-coral-50', 'bg-coral-100',
  'bg-grass-50', 'bg-grass-100', 'bg-grass-200',
  'bg-orange-50', 'bg-orange-100', 'bg-orange-200', 'bg-orange-300',
]);

function textColorClass(bgClass: string): string {
  return LIGHT_BG_CLASSES.has(bgClass) ? 'text-gray-800' : 'text-white';
}

const SPECIAL_KEY_LABELS: Record<string, { label: string; emoji: string }> = {
  ' ': { label: 'Space', emoji: '⎵' },
  Enter: { label: 'Enter', emoji: '↵' },
  Backspace: { label: 'Delete', emoji: '⌫' },
  Shift: { label: 'Shift', emoji: '⇧' },
  CapsLock: { label: 'Caps Lock', emoji: '⇪' },
  Tab: { label: 'Tab', emoji: '⇥' },
  Escape: { label: 'Esc', emoji: '⎋' },
  ArrowUp: { label: 'Up', emoji: '↑' },
  ArrowDown: { label: 'Down', emoji: '↓' },
  ArrowLeft: { label: 'Left', emoji: '←' },
  ArrowRight: { label: 'Right', emoji: '→' },
  Control: { label: 'Ctrl', emoji: '⌃' },
  Alt: { label: 'Alt', emoji: '⌥' },
  Meta: { label: 'Cmd', emoji: '⌘' },
};

function buildAnnouncement(pressedKey: string | null, entry: LetterEntry | NumberEntry | null, keyType: KeyType): string {
  if (!pressedKey) return '';
  if (keyType === 'letter' && entry && 'word' in entry) {
    return `Letter ${pressedKey.toUpperCase()}, ${(entry as LetterEntry).word}`;
  }
  if (keyType === 'number' && entry && 'word' in entry) {
    return `Number ${pressedKey}, ${(entry as NumberEntry).word}`;
  }
  const specialInfo = SPECIAL_KEY_LABELS[pressedKey];
  return specialInfo ? specialInfo.label : pressedKey;
}

export default function KeyDisplay({ pressedKey, entry, keyType, pressSequence, fadeOut = false }: KeyDisplayProps) {
  const entryColor = entry && 'color' in entry ? entry.color : null;
  const color = entryColor ? bgClassToColor(entryColor) : 'var(--color-sky-400)';
  const textCls = entryColor ? textColorClass(entryColor) : 'text-white';

  const specialInfo = pressedKey ? SPECIAL_KEY_LABELS[pressedKey] : null;
  const announcement = buildAnnouncement(pressedKey, entry, keyType);

  // Which press has faded; a new press (new pressSequence) starts unfaded
  const [fadedSequence, setFadedSequence] = useState<number | null>(null);
  const faded = fadeOut && !!pressedKey && fadedSequence === pressSequence;

  // Schedule the fade whenever a new key is pressed
  useEffect(() => {
    if (!pressedKey || !fadeOut) return;
    const t = setTimeout(() => setFadedSequence(pressSequence), 800);
    return () => clearTimeout(t);
  }, [pressedKey, pressSequence, fadeOut]);

  return (
    <div className="relative flex items-center justify-center">
      {/* Screen reader announcement — assertive so it interrupts immediately */}
      <div
        aria-live="assertive"
        aria-atomic="true"
        className="sr-only"
      >
        {announcement}
      </div>

      <AnimatePresence mode="wait">
        {pressedKey ? (
          <motion.div
            key={`${pressedKey}-${pressSequence}`}
            aria-hidden="true"
            initial={{ y: -80, scale: 0.5, opacity: 0, rotate: -10 }}
            animate={{ y: 0, scale: faded ? 0.85 : 1, opacity: faded ? 0.15 : 1, rotate: 0 }}
            exit={{ y: 40, scale: 0.8, opacity: 0 }}
            transition={{
              type: 'spring',
              stiffness: 400,
              damping: 20,
              opacity: faded ? { duration: 0.6 } : { duration: 0.15 },
              scale: faded ? { duration: 0.6 } : undefined,
            }}
            className="flex flex-col items-center justify-center rounded-[2rem] shadow-2xl"
            style={{
              backgroundColor: color,
              minWidth: 'calc(var(--letter-size) * 1.05)',
              padding: 'calc(var(--letter-size) * 0.1) calc(var(--letter-size) * 0.18)',
            }}
          >
            {keyType === 'letter' && entry && 'word' in entry && (
              <>
                <span
                  className={`font-heading font-bold ${textCls} leading-none drop-shadow-lg select-none`}
                  style={{ fontSize: 'var(--letter-size)' }}
                >
                  {pressedKey.toUpperCase()}
                </span>
                <span className={`font-heading font-semibold ${textCls} opacity-90 mt-1 select-none`} style={{ fontSize: 'var(--word-size)' }}>
                  {(entry as LetterEntry).word}
                </span>
              </>
            )}

            {keyType === 'number' && entry && 'objects' in entry && (
              <>
                <span
                  className={`font-heading font-bold ${textCls} leading-none drop-shadow-lg select-none`}
                  style={{ fontSize: 'var(--letter-size)' }}
                >
                  {pressedKey}
                </span>
                <span className={`font-heading font-semibold ${textCls} opacity-90 mt-1 select-none`} style={{ fontSize: 'var(--word-size)' }}>
                  {(entry as NumberEntry).word}
                </span>
              </>
            )}

            {keyType === 'special' && (
              <motion.div
                className="flex flex-col items-center"
                animate={{ rotate: [0, -5, 5, -3, 3, 0] }}
                transition={{ duration: 0.5 }}
              >
                <span className="mb-2 select-none leading-none" style={{ fontSize: 'calc(var(--letter-size) * 0.6)' }}>
                  {specialInfo?.emoji ?? pressedKey}
                </span>
                <span className={`font-heading font-bold ${textCls} select-none`} style={{ fontSize: 'var(--word-size)' }}>
                  {specialInfo?.label ?? pressedKey}
                </span>
              </motion.div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="placeholder"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center justify-center rounded-[2rem] border-4 border-dashed border-sky-200"
            style={{
              minWidth: 'calc(var(--letter-size) * 1.05)',
              padding: 'calc(var(--letter-size) * 0.2) calc(var(--letter-size) * 0.25)',
            }}
          >
            <span className="mb-3 select-none leading-none" style={{ fontSize: 'calc(var(--letter-size) * 0.5)' }}>⌨️</span>
            <span className="font-heading text-sky-400 font-semibold text-center select-none" style={{ fontSize: 'var(--word-size)' }}>
              <span className="hidden tap:inline">Tap a letter!</span>
              <span className="hidden keys:inline">Press any key!</span>
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
