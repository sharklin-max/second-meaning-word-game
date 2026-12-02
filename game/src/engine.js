// Pure game logic for SECOND MEANING: letter trays, scoring, hints and seeds.
// Nothing here touches the DOM, so every rule can be read on its own.

export const HINT_COSTS = [15, 25, 40];
export const WRONG_COST = 10;
export const REVEAL_COST = 40;
export const BASE_POINTS = 100;
export const TIMED_SECONDS = 90;

// Small deterministic random generator, so the daily pair is the same for everyone.
export function seededRandom(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function shuffle(items, random = Math.random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const DECOY_POOL = "AEIONRSTLMPBCDFGHKWY";

// The letter tray: the answer's letters shuffled, plus two decoys that are not in the word.
export function buildTray(word, random = Math.random) {
  const letters = word.split("");
  const decoys = shuffle(
    DECOY_POOL.split("").filter((letter) => !word.includes(letter)),
    random,
  ).slice(0, 2);
  let tray = shuffle([...letters, ...decoys], random);
  // Never deal the answer already spelled out left to right.
  if (tray.join("").startsWith(word)) tray = shuffle(tray, random);
  return tray.map((letter, id) => ({ id, letter, used: false }));
}

// How many letters of a wrong guess belong in the answer (counting repeats once each).
export function sharedLetterCount(guess, word) {
  const remaining = word.split("");
  let shared = 0;
  for (const letter of guess) {
    const at = remaining.indexOf(letter);
    if (at !== -1) {
      remaining.splice(at, 1);
      shared++;
    }
  }
  return shared;
}

// Points for a solve: base, plus a streak bonus that grows then levels off.
export function solvePoints(streakBefore) {
  return BASE_POINTS + Math.min(streakBefore, 8) * 10;
}

export function hintText(level, pair) {
  const [word, , , exampleA] = pair;
  if (level === 0) return `It starts with ${word[0]}.`;
  if (level === 1) return `It has ${word.length} letters and ends with ${word[word.length - 1]}.`;
  return `One meaning in a sentence: “${blankOut(exampleA, word)}”`;
}

// Replace the word inside its example sentence with a blank, for hints.
export function blankOut(sentence, word) {
  const pattern = new RegExp(`\\b${word.toLowerCase()}\\b`, "i");
  return sentence.replace(pattern, "_____");
}

// The daily pair: one pair chosen by the calendar date, same for every player.
export function dailyIndex(date, total) {
  const key = date.getFullYear() * 372 + (date.getMonth() + 1) * 31 + date.getDate();
  const random = seededRandom(key * 2654435761);
  return Math.floor(random() * total);
}

export function formatClock(seconds) {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
