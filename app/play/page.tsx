'use client';

import { useEffect, useState, useCallback, useRef, useSyncExternalStore, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import type { LetterEntry, NumberEntry } from '@/lib/types';
import { letterData } from '@/lib/letterData';
import { numberData } from '@/lib/numberData';
import {
  speakLetter,
  speakNumber,
  speakFocusModeExited,
  preloadAudio,
  speakQuestPrompt,
  speakQuestCorrect,
  speakQuestWrong,
  speakSpellPrompt,
  speakSpellLetter,
  speakSpellWrong,
  speakSpellDone,
} from '@/lib/speechUtils';
import {
  resumeAudioContext,
  playKeyPressSound,
  playCelebrationSound,
} from '@/lib/audioUtils';
import { recordKeyPress, recordFound, getKeyData, masteryOf } from '@/lib/sessionStore';
import type { MasteryLevel } from '@/lib/sessionStore';
import { useGame } from '@/lib/gameContext';
import type { GameMode, KeyType } from '@/lib/gameContext';
import KeyDisplay from '@/components/KeyDisplay/KeyDisplay';
import LetterImage from '@/components/LetterImage/LetterImage';
import NumberDisplay from '@/components/NumberDisplay/NumberDisplay';
import GuideCharacter, { getPipMessage } from '@/components/GuideCharacter/GuideCharacter';
import type { PipExpression } from '@/components/GuideCharacter/GuideCharacter';
import KeyboardVisual from '@/components/KeyboardVisual/KeyboardVisual';
import SessionTimer from '@/components/SessionTimer/SessionTimer';
import SpellDisplay from '@/components/SpellDisplay/SpellDisplay';
import { wordList } from '@/lib/wordData';
import type { WordEntry } from '@/lib/wordData';

/* ── Camera filter integration point ─────────────────────────── */
let CameraFilterComponent: React.ComponentType<{ activeLetter: string | null; isActive?: boolean }> | null = null;

/* ── Media queries as React state ─────────────────────────────── */
/** Touch screens and narrow windows get the tappable keyboard (same rule as the
    `tap` variant in globals.css) */
const TAP_QUERY = '(max-width: 767.98px), (pointer: coarse)';
const WIDE_QUERY = '(min-width: 768px)';

function useMediaQuery(query: string, serverValue: boolean): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mq = window.matchMedia(query);
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    },
    [query]
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => serverValue
  );
}

function subscribeResize(onChange: () => void) {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
}

/** Pip grows with the window on wide screens; small and beside his bubble on phones */
function usePipLayout(): { size: number; wide: boolean } {
  const wide = useMediaQuery(WIDE_QUERY, true);
  const height = useSyncExternalStore(subscribeResize, () => window.innerHeight, () => 800);
  if (!wide) return { size: 64, wide };
  const min = height < 600 ? 56 : 96; // landscape phones are short
  return { size: Math.round(Math.min(210, Math.max(min, height * 0.17))), wide };
}

const noSubscribe = () => () => {};
function useFullscreenSupported(): boolean {
  return useSyncExternalStore(noSubscribe, () => !!document.fullscreenEnabled, () => false);
}

/* ── Confetti for Quest / Spell celebrations ──────────────────── */
const CONFETTI_COLORS = ['#FF6B63', '#29B6F6', '#FDD835', '#4CAF50', '#AB47BC'];
const CONFETTI_MS = 2000;

interface Particle {
  id: string;
  x: number;
  color: string;
  size: number;
  rotate: number;
  dx: number;
  dy: number;
  duration: number;
}

/** Random values are picked once per burst (in the event handler), not on every render */
function makeConfetti(burst: number): Particle[] {
  return Array.from({ length: 30 }, (_, i) => ({
    id: `${burst}-${i}`,
    x: 30 + Math.random() * 40,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    size: 6 + Math.random() * 10,
    rotate: Math.random() * 360 + 360,
    dx: (Math.random() - 0.5) * 300,
    dy: -(200 + Math.random() * 300),
    duration: 1.5 + Math.random() * 0.5,
  }));
}

function Confetti({ particles }: { particles: Particle[] }) {
  if (!particles.length) return null;
  return (
    <div className="fixed inset-0 pointer-events-none z-40" aria-hidden="true">
      {particles.map((p) => (
        <motion.div
          key={p.id}
          className="absolute rounded-sm"
          style={{ left: `${p.x}%`, top: '50%', width: p.size, height: p.size, backgroundColor: p.color }}
          initial={{ opacity: 1, y: 0, x: 0, rotate: 0 }}
          animate={{ opacity: 0, y: p.dy, x: p.dx, rotate: p.rotate }}
          transition={{ duration: p.duration, ease: 'easeOut' }}
        />
      ))}
    </div>
  );
}

/* ── Quest target panel (tap to hear the prompt again) ────────── */
function QuestTarget({ targetKey, entry, onReplay }: { targetKey: string; entry: LetterEntry; onReplay: () => void }) {
  return (
    <motion.button
      key={targetKey}
      type="button"
      onClick={onReplay}
      onMouseUp={(e) => e.currentTarget.blur()}
      className="flex items-center gap-3 bg-white/80 backdrop-blur-sm rounded-2xl px-4 py-2 md:px-6 md:py-3 shadow-lg border-2 border-sky-300 cursor-pointer"
      initial={{ scale: 0.8, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      whileTap={{ scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 350, damping: 20 }}
      aria-label={`Find the letter ${targetKey.toUpperCase()}, ${entry.word}. Tap to hear it again.`}
    >
      <span className="font-heading text-sm md:text-lg text-sky-600 font-bold">Find:</span>
      <span className="font-heading font-bold text-sky-800 leading-none" style={{ fontSize: 'clamp(1.9rem, 6vh, 4rem)' }}>
        {targetKey.toUpperCase()}
      </span>
      <span className="leading-none" style={{ fontSize: 'clamp(1.9rem, 5vh, 3.2rem)' }} aria-hidden="true">{entry.emoji}</span>
      <span className="font-heading text-sky-600 text-sm md:text-lg">({entry.word})</span>
      <span className="text-lg md:text-2xl" aria-hidden="true">🔊</span>
    </motion.button>
  );
}

/* ── Home link that needs a press-and-hold, so little hands don't leave by accident ── */
const HOLD_MS = 800;

function HoldHomeLink() {
  const router = useRouter();
  const [holding, setHolding] = useState(false);
  const [showTip, setShowTip] = useState(false);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancel = useCallback(() => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
    setHolding(false);
  }, []);

  useEffect(() => () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (tipTimer.current) clearTimeout(tipTimer.current);
  }, []);

  return (
    <div className="relative">
      <Link
        href="/"
        className="relative block overflow-hidden font-heading text-sm md:text-base text-sky-700 bg-white rounded-xl px-3 py-2 shadow-sm border border-sky-100 select-none touch-manipulation [-webkit-touch-callout:none]"
        aria-label="Go back to home. Press and hold."
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          setHolding(true);
          holdTimer.current = setTimeout(() => router.push('/'), HOLD_MS);
        }}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          // detail 0 = activated by keyboard or a screen reader: go straight home
          if (e.detail === 0) return;
          e.preventDefault();
          setShowTip(true);
          if (tipTimer.current) clearTimeout(tipTimer.current);
          tipTimer.current = setTimeout(() => setShowTip(false), 2000);
        }}
      >
        {/* Fills left to right while held */}
        <span
          className="absolute inset-0 bg-sky-200 origin-left"
          style={{
            transform: `scaleX(${holding ? 1 : 0})`,
            transition: holding ? `transform ${HOLD_MS}ms linear` : 'transform 150ms ease-out',
          }}
          aria-hidden="true"
        />
        <span className="relative">← Home</span>
      </Link>
      <AnimatePresence>
        {showTip && (
          <motion.span
            className="absolute left-0 top-full mt-1 z-50 whitespace-nowrap font-heading text-xs text-white bg-gray-700 rounded-lg px-2 py-1 shadow"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            role="status"
          >
            Hold to go home
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── "Ready?" screen before Quest / Spell, so the first prompt can be spoken ──
   Browsers only allow sound after a tap or key press. */
function StartOverlay({ touch, prompt, emoji, onStart }: { touch: boolean; prompt: string; emoji: string; onStart: () => void }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      className="fixed inset-0 z-40 flex items-center justify-center bg-white/60 backdrop-blur-sm px-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <motion.button
        type="button"
        onClick={onStart}
        className="flex flex-col items-center gap-3 bg-white rounded-[2rem] shadow-2xl border-4 border-sky-300 px-10 py-8 cursor-pointer touch-manipulation"
        animate={reduceMotion ? undefined : { scale: [1, 1.04, 1] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
        whileTap={{ scale: 0.95 }}
        autoFocus
      >
        <span className="leading-none select-none" style={{ fontSize: 'clamp(3rem, 12vh, 6rem)' }} aria-hidden="true">{emoji}</span>
        <span className="font-heading font-bold text-sky-700 text-2xl md:text-3xl">{prompt}</span>
        <span className="flex items-center gap-2 font-heading font-bold text-white bg-grass-500 rounded-full px-6 py-3 text-xl md:text-2xl shadow-md">
          <span aria-hidden="true">▶</span> {touch ? 'Tap to start!' : 'Press any key!'}
        </span>
      </motion.button>
    </motion.div>
  );
}

/* ── Pick next quest target ───────────────────────────────────── */
function pickQuestTarget(exclude?: string): string {
  const keys = Object.keys(letterData);
  const keyData = getKeyData();
  // Letters found least often in Quest come first; ties go to the least-pressed
  const counts = keys.map((k) => ({
    k,
    found: keyData[k]?.questFound ?? 0,
    presses: keyData[k]?.pressCount ?? 0,
  }));
  counts.sort((a, b) => a.found - b.found || a.presses - b.presses);
  const candidates = counts.slice(0, 8).map((x) => x.k).filter((k) => k !== exclude);
  if (candidates.length === 0) return keys[Math.floor(Math.random() * keys.length)];
  return candidates[Math.floor(Math.random() * candidates.length)];
}

/* ── Pick next spelling word (random, avoid immediate repeat) ── */
function pickSpellWord(exclude?: string): WordEntry {
  const candidates = wordList.filter((w) => w.word !== exclude);
  const pool = candidates.length > 0 ? candidates : wordList;
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Mastery level per key, for the dots on the desktop keyboard */
function readMastery(): Record<string, MasteryLevel> {
  const levels: Record<string, MasteryLevel> = {};
  Object.entries(getKeyData()).forEach(([k, v]) => { levels[k] = masteryOf(v); });
  return levels;
}

/* ── On-screen keyboard for touch screens ─────────────────────── */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const DIGITS = '0123456789'.split('');

const TOUCH_KEY_COLORS = [
  'bg-coral-400', 'bg-sky-400', 'bg-grass-400', 'bg-sunny-400',
  'bg-purple-400', 'bg-orange-400',
];

interface TouchKeyboardProps {
  onKey: (key: string) => void;
  /** Numbers are only part of Explorer; Quest and Spell are letters only */
  showDigits: boolean;
  /** Key to pulse as a hint (Quest/Spell after a couple of wrong tries) */
  hintKey: string | null;
}

/* Keys fill the width but shrink on short screens, so the whole keyboard
   always fits under the word and the stage */
const TOUCH_KEY_STYLE = {
  fontSize: 'clamp(16px, min(5vw, 3.2dvh), 26px)',
  height: 'clamp(36px, 6dvh, 56px)',
};

function TouchKey({ label, onPress, ariaLabel, colorClass, isHint, className = '' }: {
  label: string;
  onPress: () => void;
  ariaLabel: string;
  colorClass: string;
  isHint: boolean;
  className?: string;
}) {
  return (
    <motion.button
      type="button"
      className={`${colorClass} ${className} text-white font-heading font-bold rounded-xl shadow-md active:shadow-sm select-none touch-manipulation`}
      style={{
        ...TOUCH_KEY_STYLE,
        outline: isHint ? '4px solid var(--color-sunny-500)' : undefined,
        outlineOffset: isHint ? '2px' : undefined,
      }}
      whileTap={{ scale: 0.88 }}
      animate={isHint ? { scale: [1, 1.15, 1] } : { scale: 1 }}
      transition={isHint ? { duration: 1.1, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.2 }}
      onClick={onPress}
      aria-label={ariaLabel}
    >
      {label}
    </motion.button>
  );
}

function TouchKeyboard({ onKey, showDigits, hintKey }: TouchKeyboardProps) {
  const hint = hintKey?.toUpperCase() ?? null;
  return (
    <div
      className="hidden tap:block shrink-0 w-full md:max-w-5xl md:mx-auto px-2 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      role="group"
      aria-label="On-screen keyboard"
    >
      {/* Letters — 7 across on phones (four rows), 13 across on tablets (two rows) */}
      <div className="grid grid-cols-7 md:grid-cols-13 gap-[clamp(4px,1.5vw,8px)] md:gap-2">
        {ALPHABET.map((letter, i) => (
          <TouchKey
            key={letter}
            label={letter}
            ariaLabel={`Letter ${letter}`}
            colorClass={TOUCH_KEY_COLORS[i % TOUCH_KEY_COLORS.length]}
            isHint={hint === letter}
            // Centre the last phone row (V–Z)
            className={letter === 'V' ? 'col-start-2 md:col-start-auto' : ''}
            onPress={() => onKey(letter.toLowerCase())}
          />
        ))}
      </div>
      {showDigits && (
        <div className="grid grid-cols-5 md:grid-cols-10 gap-[clamp(4px,1.5vw,8px)] md:gap-2 mt-[clamp(6px,1.5dvh,12px)]">
          {DIGITS.map((d) => (
            <TouchKey
              key={d}
              label={d}
              ariaLabel={`Number ${d}`}
              colorClass="bg-sky-500"
              isHint={false}
              onPress={() => onKey(d)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** Wrong tries before the target key starts pulsing on the keyboard */
const HINT_AFTER_WRONG = 2;
const CELEBRATION_MS = 2500;

interface PipState {
  expression: PipExpression;
  message: string;
}

/* ── Main play page inner (needs useSearchParams so wrapped in Suspense) */
function PlayPageInner() {
  const searchParams = useSearchParams();
  const urlMode = (searchParams.get('mode') as GameMode) ?? 'explorer';
  const isGame = urlMode === 'quest' || urlMode === 'spell';

  const { activeKey, activeEntry, keyType, pressCount, setMode, setActiveKey, setActiveEntry, setKeyType, setPressCount } = useGame();

  const touch = useMediaQuery(TAP_QUERY, false);
  const { size: pipSize, wide } = usePipLayout();
  const fullscreenSupported = useFullscreenSupported();

  // Pip's line; null = the opening line for this mode
  const [pip, setPip] = useState<PipState | null>(null);
  const say = useCallback((expression: PipExpression, message: string) => setPip({ expression, message }), []);
  const [masteryData, setMasteryData] = useState<Record<string, MasteryLevel>>(readMastery);
  // Right answers this visit: letters found in Quest, words spelled in Spell (they earn the stars)
  const [answers, setAnswers] = useState(0);

  // Quest mode state (this component only renders in the browser — see PlayPage)
  const [questTarget, setQuestTarget] = useState<string>(() => (urlMode === 'quest' ? pickQuestTarget() : ''));
  const questEntry: LetterEntry | null = questTarget ? letterData[questTarget] ?? null : null;

  // Spell mode state
  const [spellEntry, setSpellEntry] = useState<WordEntry | null>(() => (urlMode === 'spell' ? pickSpellWord() : null));
  const [spellIndex, setSpellIndex] = useState(0);

  // Quest/Spell wait on a "Ready?" tap so the first prompt can be spoken
  const [started, setStarted] = useState(!isGame);

  const [confetti, setConfetti] = useState<Particle[]>([]);
  const confettiBurstRef = useRef(0);

  // Camera filter state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraAvailable, setCameraAvailable] = useState(false);

  // Wrong tries on the current Quest target / Spell letter (drives the keyboard hint)
  const [wrongCount, setWrongCount] = useState(0);
  // Ignore answers while a celebration plays, so keys can't skip ahead
  const inputLockedRef = useRef(false);

  // Background tint for key press animation
  const [bgTint, setBgTint] = useState<string | null>(null);
  const tintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Focus mode (fullscreen lock for young kids)
  const [focusMode] = useState(() => localStorage.getItem('keyjr_focus') === 'true');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const fullscreenRequestedRef = useRef(false);

  // Audio has been resumed
  const audioResumedRef = useRef(false);

  /* Sync URL mode to context */
  useEffect(() => {
    setMode(urlMode);
  }, [urlMode, setMode]);

  /* Listen for fullscreen exit — announce and surface re-enter button */
  useEffect(() => {
    const handleFsChange = () => {
      const nowFullscreen = !!document.fullscreenElement;
      setIsFullscreen(nowFullscreen);
      if (!nowFullscreen && focusMode && fullscreenRequestedRef.current) {
        speakFocusModeExited();
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, [focusMode]);

  const enterFullscreen = useCallback(() => {
    if (typeof document === 'undefined' || !document.fullscreenEnabled) return;
    fullscreenRequestedRef.current = true;
    document.documentElement
      .requestFullscreen()
      .then(() => setIsFullscreen(true))
      .catch(() => {});
  }, []);

  /* Load CameraFilter dynamically — gracefully degrades if unavailable */
  useEffect(() => {
    import('@/components/CameraFilter/CameraFilter')
      .then((mod) => {
        CameraFilterComponent = mod.default as React.ComponentType<{ activeLetter: string | null }>;
        setCameraAvailable(true);
      })
      .catch(() => {
        setCameraAvailable(false);
      });
  }, []);

  /* First tap or key press: unlock sound and, in focus mode, go fullscreen */
  const onGesture = useCallback(() => {
    if (!audioResumedRef.current) {
      resumeAudioContext();
      preloadAudio();
      audioResumedRef.current = true;
    }
    if (focusMode && !fullscreenRequestedRef.current) {
      enterFullscreen();
    }
  }, [focusMode, enterFullscreen]);

  /* "Ready?" tapped: speak the first Quest letter / Spell word */
  const startGame = useCallback(() => {
    onGesture();
    setStarted(true);
    if (urlMode === 'quest' && questEntry) speakQuestPrompt(questTarget, questEntry);
    else if (urlMode === 'spell' && spellEntry) speakSpellPrompt(spellEntry.word);
  }, [onGesture, urlMode, questTarget, questEntry, spellEntry]);

  const celebrate = useCallback(() => {
    confettiBurstRef.current += 1;
    setConfetti(makeConfetti(confettiBurstRef.current));
    setTimeout(() => setConfetti([]), CONFETTI_MS);
  }, []);

  /* Shared key processing logic — used by keyboard and touch */
  const processKey = useCallback(
    (raw: string) => {
      onGesture();

      // During a Quest/Spell celebration, ignore keys until the next round starts
      if (inputLockedRef.current) return;

      const upper = raw.toUpperCase();
      let type: KeyType = 'special';
      let entry: LetterEntry | NumberEntry | null = null;

      if (/^[a-zA-Z]$/.test(raw)) {
        type = 'letter';
        entry = letterData[upper] ?? null;
      } else if (/^[0-9]$/.test(raw)) {
        type = 'number';
        entry = numberData[parseInt(raw, 10)] ?? null;
      }

      setActiveKey(raw);
      setActiveEntry(entry);
      setKeyType(type);

      // Background tint from entry color
      if (tintTimerRef.current) clearTimeout(tintTimerRef.current);
      if (entry && 'color' in entry) {
        setBgTint(`var(--color-${(entry.color as string).replace(/^bg-/, '')})`);
        tintTimerRef.current = setTimeout(() => setBgTint(null), 1200);
      } else {
        setBgTint(null);
      }

      // Audio
      playKeyPressSound(type);

      // Session store
      recordKeyPress(raw);
      setPressCount((c) => c + 1);

      // Pip messages
      const { expression, message } = getPipMessage(raw, entry, type);

      if (urlMode === 'quest' && type === 'letter' && questEntry) {
        const isCorrect = upper === questTarget.toUpperCase();
        if (isCorrect) {
          inputLockedRef.current = true;
          playCelebrationSound();
          speakQuestCorrect(upper);
          recordFound(upper, { firstTry: wrongCount === 0, quest: true });
          setAnswers((n) => n + 1);
          say('celebrate', `🎉 YES! ${upper} is right! Amazing!`);
          celebrate();
          setWrongCount(0);
          setTimeout(() => {
            const next = pickQuestTarget(upper);
            setQuestTarget(next);
            speakQuestPrompt(next, letterData[next]);
            say('curious', `Now find the letter ${next}! ${letterData[next]?.emoji}`);
            inputLockedRef.current = false;
          }, CELEBRATION_MS);
        } else {
          speakQuestWrong(upper, questTarget, questEntry);
          setWrongCount((n) => n + 1);
          say('nudge', `That's ${upper}… ${letterData[upper]?.word ?? ''}! Try again! Hint: ${questEntry.word} starts with ${questTarget}!`);
        }
      } else if (urlMode === 'spell' && spellEntry) {
        if (type === 'letter') {
          const expected = spellEntry.word[spellIndex];
          if (upper === expected) {
            recordFound(upper, { firstTry: wrongCount === 0, quest: false });
            const nextIndex = spellIndex + 1;
            const wordComplete = nextIndex >= spellEntry.word.length;
            setSpellIndex(nextIndex);
            setWrongCount(0);

            if (wordComplete) {
              inputLockedRef.current = true;
              setAnswers((n) => n + 1);
              playCelebrationSound();
              speakSpellDone(spellEntry.word);
              say('celebrate', `🎉 You spelled ${spellEntry.word}! ${spellEntry.emoji} Amazing!`);
              celebrate();
              setTimeout(() => {
                const nextWord = pickSpellWord(spellEntry.word);
                setSpellEntry(nextWord);
                setSpellIndex(0);
                speakSpellPrompt(nextWord.word);
                say('curious', `Now spell ${nextWord.word}! ${nextWord.emoji} Start with ${nextWord.word[0]}!`);
                inputLockedRef.current = false;
              }, CELEBRATION_MS);
            } else {
              speakSpellLetter(upper);
              const nextLetter = spellEntry.word[nextIndex];
              say('happy', `Yes! ${upper}! Now ${touch ? 'tap' : 'press'} ${nextLetter}!`);
            }
          } else {
            speakSpellWrong(upper, expected);
            setWrongCount((n) => n + 1);
            say('nudge', `That's ${upper}. We need ${expected} next! Try again!`);
          }
        } else if (type === 'number') {
          speakNumber(parseInt(raw, 10), entry as NumberEntry);
          say('curious', `We're spelling words! Try a letter — ${spellEntry.word[spellIndex]}!`);
        } else {
          say(expression, message);
        }
      } else {
        // Explorer, plus numbers and special keys in Quest
        if (type === 'letter' && entry) {
          speakLetter(upper, entry as LetterEntry);
        } else if (type === 'number' && entry) {
          speakNumber(parseInt(raw, 10), entry as NumberEntry);
        }
        say(expression, message);
      }

      setMasteryData(readMastery());
    },
    [urlMode, questTarget, questEntry, spellEntry, spellIndex, wrongCount, touch, onGesture, say, celebrate, setActiveKey, setActiveEntry, setKeyType, setPressCount]
  );

  /* Core keyboard handler */
  const handleKey = useCallback(
    (e: KeyboardEvent) => {
      // Leave browser shortcuts (Cmd/Ctrl/Alt combos) and function keys alone
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (['Meta', 'Control', 'Alt'].includes(e.key) || /^F\d+$/.test(e.key)) return;

      // Everything else belongs to the game: stop Tab moving focus to the Home
      // link, Space scrolling or pressing buttons, Enter following links, and
      // Firefox's quick-find on / and '.
      e.preventDefault();
      if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
        document.activeElement.blur();
      }
      if (e.repeat) return;

      // The first key press on the "Ready?" screen just starts the round
      if (!started) {
        startGame();
        return;
      }

      processKey(e.key);
    },
    [processKey, started, startGame]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [handleKey]);

  const isLetter = keyType === 'letter';
  const isNumber = keyType === 'number';

  // After a couple of wrong tries, pulse the key the child is looking for
  const hintKey =
    wrongCount < HINT_AFTER_WRONG
      ? null
      : urlMode === 'quest'
        ? questTarget
        : urlMode === 'spell' && spellEntry
          ? spellEntry.word[spellIndex] ?? null
          : null;

  // Pip's opening line for each mode, until something happens
  const pipShown: PipState = pip ?? (
    urlMode === 'quest' && questEntry
      ? { expression: 'curious', message: `Find the letter ${questTarget}! ${questEntry.emoji}` }
      : urlMode === 'spell' && spellEntry
        ? { expression: 'curious', message: `Let's spell ${spellEntry.word}! ${spellEntry.emoji} Start with ${spellEntry.word[0]}!` }
        : { expression: 'idle', message: touch ? 'Tap a letter to start! 🎉' : 'Press any key to start! 🎉' }
  );

  // Focus mode promises to hide the Home link while fullscreen
  const showHome = !(focusMode && isFullscreen);

  return (
    <motion.main
      id="main-content"
      className="relative h-dvh flex flex-col overflow-hidden"
      style={{
        background: bgTint
          ? `linear-gradient(160deg, color-mix(in srgb, ${bgTint} 14%, #fff9e6) 0%, #e8f5ff 40%, #fdf0ff 80%, #f0fff4 100%)`
          : 'linear-gradient(160deg, #fff9e6 0%, #e8f5ff 40%, #fdf0ff 80%, #f0fff4 100%)',
        transition: 'background 0.6s ease',
      }}
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
    >
      <h1 className="sr-only">
        {urlMode === 'quest'
          ? 'KeyJr — Quest Mode'
          : urlMode === 'spell'
            ? 'KeyJr — Spell Mode'
            : 'KeyJr — Explorer Mode'}
      </h1>
      {/* Confetti for quest correct or spell word completion */}
      <Confetti particles={confetti} />

      {/* "Ready?" before the first Quest / Spell round */}
      <AnimatePresence>
        {!started && (
          <StartOverlay
            touch={touch}
            prompt={
              urlMode === 'quest'
                ? `Find the letter ${questTarget}!`
                : `Let's spell ${spellEntry?.word ?? ''}!`
            }
            emoji={(urlMode === 'quest' ? questEntry?.emoji : spellEntry?.emoji) ?? '🦉'}
            onStart={startGame}
          />
        )}
      </AnimatePresence>

      {/* ── Top bar (stays above the "Ready?" screen so Home still works) ── */}
      <div className="relative z-50 shrink-0 flex items-center justify-between px-3 md:px-6 pt-2 md:pt-3 pb-1 md:pb-2 gap-x-3 gap-y-2 flex-wrap md:flex-nowrap">
        {/* Back + fullscreen + camera toggle */}
        <div className="flex items-center gap-2 md:flex-1">
          {showHome && <HoldHomeLink />}
          {focusMode && fullscreenSupported && !isFullscreen && (
            <motion.button
              className="font-heading text-sm md:text-base bg-sky-500 text-white rounded-xl px-3 py-1.5 shadow-sm hover:bg-sky-600 transition-colors"
              whileTap={{ scale: 0.95 }}
              onClick={enterFullscreen}
              onMouseUp={(e) => e.currentTarget.blur()}
              aria-label="Re-enter fullscreen focus mode"
            >
              <span aria-hidden="true">⛶</span> Go Fullscreen
            </motion.button>
          )}
          {cameraAvailable && (
            <motion.button
              className={`font-heading text-sm md:text-base rounded-xl px-3 py-1.5 transition-colors ${cameraActive ? 'bg-coral-400 text-white' : 'bg-white/60 text-gray-600 hover:bg-white/80'}`}
              whileTap={{ scale: 0.95 }}
              onClick={() => setCameraActive((v) => !v)}
              onMouseUp={(e) => e.currentTarget.blur()}
              aria-label={cameraActive ? 'Turn off camera filter' : 'Turn on camera filter'}
              aria-pressed={cameraActive}
            >
              📷 Filter
            </motion.button>
          )}
        </div>

        {/* Quest target */}
        {urlMode === 'quest' && questTarget && questEntry && (
          <QuestTarget
            targetKey={questTarget}
            entry={questEntry}
            onReplay={() => speakQuestPrompt(questTarget, questEntry)}
          />
        )}

        {/* Spell target — tap to hear the word again */}
        {urlMode === 'spell' && spellEntry && (
          <button
            type="button"
            className="cursor-pointer"
            onClick={() => speakSpellPrompt(spellEntry.word)}
            onMouseUp={(e) => e.currentTarget.blur()}
            aria-label={`Hear the word ${spellEntry.word} again`}
          >
            <SpellDisplay
              word={spellEntry.word}
              revealedCount={spellIndex}
              emoji={spellEntry.emoji}
            />
          </button>
        )}

        {/* Session progress stars */}
        <div className="flex md:flex-1 justify-end">
          {urlMode === 'quest' ? (
            <SessionTimer points={answers} perStar={1} unit="letters found" />
          ) : urlMode === 'spell' ? (
            <SessionTimer points={answers} perStar={1} unit="words spelled" />
          ) : (
            <SessionTimer points={pressCount} perStar={5} unit="presses" />
          )}
        </div>
      </div>

      {/* ── Stage: Pip, the letter card + scene, and the camera ───── */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row gap-1 md:gap-6 px-3 md:px-6">
        {/* Pip */}
        <div className="shrink-0 flex justify-center md:items-end md:pb-4">
          <AnimatePresence mode="wait">
            <GuideCharacter
              key={pipShown.message}
              expression={pipShown.expression}
              message={pipShown.message}
              size={pipSize}
              horizontal={!wide}
            />
          </AnimatePresence>
        </div>

        {/* Letter card + scene — sized from the space the stage actually has */}
        <div className="play-stage relative min-w-0 min-h-0 flex-1">
          <div className="play-stage-inner">
            <KeyDisplay
              pressedKey={activeKey}
              entry={activeEntry}
              keyType={keyType}
              pressSequence={pressCount}
              fadeOut={isGame}
            />

            <AnimatePresence mode="wait">
              {isLetter && (
                <motion.div key="letter-view" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <LetterImage entry={activeEntry as LetterEntry | null} />
                </motion.div>
              )}
              {isNumber && (
                <motion.div key="number-view" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <NumberDisplay entry={activeEntry as NumberEntry | null} />
                </motion.div>
              )}
              {!isLetter && !isNumber && (
                <motion.div
                  key="idle"
                  className="hidden keys:flex flex-col items-center gap-2"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 0.3 }}
                >
                  <span className="select-none leading-none" style={{ fontSize: 'calc(var(--emoji-size) * 0.6)' }} aria-hidden="true">🌟</span>
                  <p className="font-heading text-gray-500" style={{ fontSize: 'var(--word-size)' }}>Press a key!</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Camera filter — a real panel on desktop, a corner window on phones */}
        <AnimatePresence>
          {cameraActive && CameraFilterComponent && (
            <motion.div
              className="fixed top-16 right-3 w-40 z-30 md:static md:z-auto md:w-[36%] md:max-w-[720px] md:self-center aspect-[4/3] rounded-3xl overflow-hidden shadow-2xl bg-gray-900"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
            >
              <CameraFilterComponent
                activeLetter={keyType === 'letter' && activeKey ? activeKey.toUpperCase() : null}
                isActive={cameraActive}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Keyboard picture — mouse-and-keyboard screens */}
      <div className="hidden keys:flex shrink-0 justify-center px-6 pt-2 pb-4">
        <KeyboardVisual
          activeKey={activeKey}
          masteryData={masteryData}
          hintKey={hintKey}
          dimNumbers={isGame}
        />
      </div>

      {/* Tappable keyboard — phones, tablets and narrow windows */}
      <TouchKeyboard
        onKey={processKey}
        showDigits={!isGame}
        hintKey={hintKey}
      />
    </motion.main>
  );
}

function Loading() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-sky-50">
      <span className="font-heading text-3xl text-sky-400 animate-pulse">Loading...</span>
    </div>
  );
}

/* The game reads localStorage and picks random targets while rendering, so it
   renders in the browser only. Suspense is still needed for useSearchParams. */
const PlayPageClient = dynamic(() => Promise.resolve(PlayPageInner), { ssr: false, loading: Loading });

export default function PlayPage() {
  return (
    <Suspense fallback={<Loading />}>
      <PlayPageClient />
    </Suspense>
  );
}
