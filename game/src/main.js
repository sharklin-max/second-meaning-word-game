// SECOND MEANING — game flow. One word must satisfy two definitions at once.
// Modes: six chapters of twelve pairs, a 90-second sprint, and one daily pair.

import { CHAPTERS, ALL_PAIRS } from "./pairs.js";
import {
  HINT_COSTS, WRONG_COST, REVEAL_COST, TIMED_SECONDS,
  buildTray, sharedLetterCount, solvePoints, hintText,
  dailyIndex, formatClock, shuffle,
} from "./engine.js";
import * as paint from "./render.js";

const state = {
  mode: "chapters",
  chapterIndex: 0,
  queue: [],          // pairs still to play in this run, as {pair, chapterName}
  pairIndex: 0,       // position inside the run
  runLength: 12,
  pair: null,
  tray: [],
  picked: [],         // tray ids, in the order the player placed them
  hintLevel: 0,
  locked: false,      // pair solved or revealed, waiting for Next
  finished: false,
  score: 0,
  streak: 0,
  bestStreak: 0,
  solved: 0,
  attempted: 0,
  secondsLeft: TIMED_SECONDS,
  timerId: null,
  soundOn: true,
};

const bestByChapter = JSON.parse(localStorage.getItem("second-meaning-best") ?? "{}");

// ---------- tiny sounds, made with WebAudio so nothing is fetched ----------
let audio = null;
function blip(frequencies, stepMs = 90) {
  if (!state.soundOn) return;
  audio ??= new (window.AudioContext || window.webkitAudioContext)();
  frequencies.forEach((frequency, i) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = frequency;
    osc.type = "sine";
    gain.gain.setValueAtTime(0.12, audio.currentTime + i * stepMs / 1000);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + i * stepMs / 1000 + 0.18);
    osc.connect(gain).connect(audio.destination);
    osc.start(audio.currentTime + i * stepMs / 1000);
    osc.stop(audio.currentTime + i * stepMs / 1000 + 0.2);
  });
}

// ---------- run setup ----------
function startRun(mode, chapterIndex = state.chapterIndex) {
  stopTimer();
  state.mode = mode;
  state.chapterIndex = chapterIndex;
  state.score = 0;
  state.streak = 0;
  state.bestStreak = 0;
  state.solved = 0;
  state.attempted = 0;
  state.pairIndex = 0;
  state.finished = false;
  paint.hideSummary();
  paint.paintModeTabs(mode);
  paint.paintChapterList(CHAPTERS, chapterIndex, bestByChapter, (i) => startRun("chapters", i));

  if (mode === "chapters") {
    const chapter = CHAPTERS[chapterIndex];
    state.queue = chapter.pairs.map((pair) => ({ pair, chapterName: chapter.name }));
    state.runLength = state.queue.length;
  } else if (mode === "timed") {
    state.queue = shuffle(ALL_PAIRS).map(({ pair, chapterName }) => ({ pair, chapterName }));
    state.runLength = state.queue.length;
    state.secondsLeft = TIMED_SECONDS;
    startTimer();
  } else {
    const today = new Date();
    const entry = ALL_PAIRS[dailyIndex(today, ALL_PAIRS.length)];
    state.queue = [{ pair: entry.pair, chapterName: entry.chapterName }];
    state.runLength = 1;
  }
  dealPair();
}

function dealPair() {
  const current = state.queue[state.pairIndex];
  state.pair = current.pair;
  state.tray = buildTray(state.pair[0]);
  state.picked = [];
  state.hintLevel = 0;
  state.locked = false;
  paint.paintPair(state.pair);
  paint.paintFeedback("");
  paintHeader(current.chapterName);
  refresh();
}

function paintHeader(chapterName) {
  if (state.mode === "chapters") {
    paint.paintBoardHeader(
      `Chapter ${state.chapterIndex + 1} · ${chapterName}`,
      `Pair ${state.pairIndex + 1} of ${state.runLength}`,
      state.pairIndex / state.runLength,
    );
  } else if (state.mode === "timed") {
    paint.paintBoardHeader(
      "90-Second Sprint",
      `${state.solved} solved · ${state.attempted} tried`,
      state.secondsLeft / TIMED_SECONDS,
    );
  } else {
    const today = new Date();
    paint.paintBoardHeader(
      `Daily Pair · ${today.toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`,
      "One pair, same for everyone today",
      0,
    );
  }
}

function refresh() {
  paint.paintHud(state);
  paint.paintAnswer(
    state.picked.map((id) => state.tray[id].letter),
    state.pair[0].length,
    state.locked,
    removePickAt,
  );
  paint.paintTray(state.tray, pickTile);
  paint.paintControls({
    locked: state.locked,
    hintLevel: state.hintLevel,
    hintCosts: HINT_COSTS,
    finished: state.finished,
  });
}

// ---------- playing a pair ----------
function pickTile(id) {
  if (state.locked || state.tray[id].used) return;
  if (state.picked.length >= state.pair[0].length) return;
  state.tray[id].used = true;
  state.picked.push(id);
  blip([520], 0);
  refresh();
  if (state.picked.length === state.pair[0].length) checkWord();
}

// Clicking a filled slot takes that one letter back to the tray.
function removePickAt(index) {
  if (state.locked || index >= state.picked.length) return;
  state.tray[state.picked[index]].used = false;
  state.picked.splice(index, 1);
  refresh();
}

function unpickLast() {
  if (state.locked || state.picked.length === 0) return;
  state.tray[state.picked.pop()].used = false;
  refresh();
}

function clearPicks() {
  if (state.locked) return;
  for (const id of state.picked) state.tray[id].used = false;
  state.picked = [];
  refresh();
}

function guessWord() {
  return state.picked.map((id) => state.tray[id].letter).join("");
}

function checkWord() {
  if (state.locked) return;
  const guess = guessWord();
  const word = state.pair[0];
  if (guess.length < word.length) {
    paint.paintFeedback(`Fill all ${word.length} slots first — one word, both meanings.`, "hint");
    return;
  }
  if (guess === word) {
    const points = solvePoints(state.streak);
    state.score += points;
    state.streak++;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    state.solved++;
    state.attempted++;
    state.locked = true;
    // In the sprint a solve buys time back, so a hot streak keeps the run alive.
    let timeBonus = "";
    if (state.mode === "timed") {
      state.secondsLeft = Math.min(TIMED_SECONDS, state.secondsLeft + 2);
      paint.paintClock(state.secondsLeft, formatClock(state.secondsLeft));
      timeBonus = " · +2s";
    }
    const milestone = state.streak === 5 ? " — five in a row!"
      : state.streak === 8 ? " — eight straight, unstoppable!"
      : "";
    paint.lightBothMeanings(state.pair);
    paint.paintFeedback(
      `${word} means both. +${points} points${state.streak > 1 ? ` · streak ×${state.streak}` : ""}${timeBonus}${milestone}`,
      "good",
    );
    blip([523, 659, 784]);
    refresh();
    maybeFinish();
  } else {
    state.score = Math.max(0, state.score - WRONG_COST);
    state.streak = 0;
    const shared = sharedLetterCount(guess, word);
    paint.shakeAnswer();
    paint.paintFeedback(
      `${guess} doesn't cover both meanings. ${shared} of its letters belong in the answer. −${WRONG_COST}`,
      "bad",
    );
    blip([220, 185]);
    refresh();
  }
}

function takeHint() {
  if (state.locked || state.hintLevel >= HINT_COSTS.length) return;
  const cost = HINT_COSTS[state.hintLevel];
  state.score = Math.max(0, state.score - cost);
  paint.paintFeedback(`${hintText(state.hintLevel, state.pair)} (−${cost})`, "hint");
  state.hintLevel++;
  blip([440]);
  refresh();
}

function revealWord() {
  if (state.locked) return;
  const word = state.pair[0];
  state.score = Math.max(0, state.score - REVEAL_COST);
  state.streak = 0;
  state.attempted++;
  state.locked = true;
  // Fill the slots with the answer, using tray tiles where they exist.
  state.picked = [];
  for (const tile of state.tray) tile.used = false;
  for (const letter of word) {
    const tile = state.tray.find((t) => !t.used && t.letter === letter);
    if (tile) {
      tile.used = true;
      state.picked.push(tile.id);
    }
  }
  paint.lightBothMeanings(state.pair);
  paint.paintFeedback(`It was ${word} — one word, both meanings. −${REVEAL_COST}`, "hint");
  blip([392, 330]);
  refresh();
  maybeFinish();
}

function nextPair() {
  if (state.pairIndex + 1 >= state.queue.length) return finishRun();
  state.pairIndex++;
  dealPair();
}

function maybeFinish() {
  const lastPair = state.pairIndex + 1 >= state.runLength;
  if (state.mode !== "timed" && lastPair) finishRun();
}

// ---------- endings ----------
function finishRun() {
  state.finished = true;
  stopTimer();
  refresh();
  if (state.mode === "chapters") {
    const chapter = CHAPTERS[state.chapterIndex];
    const previousBest = bestByChapter[state.chapterIndex] ?? 0;
    if (state.score > previousBest && !location.hash.startsWith("#shot-")) {
      bestByChapter[state.chapterIndex] = state.score;
      localStorage.setItem("second-meaning-best", JSON.stringify(bestByChapter));
      paint.paintChapterList(CHAPTERS, state.chapterIndex, bestByChapter, (i) => startRun("chapters", i));
    }
    const hasNext = state.chapterIndex + 1 < CHAPTERS.length;
    const stars = state.solved === state.runLength ? "★★★"
      : state.solved >= state.runLength - 2 ? "★★☆" : "★☆☆";
    paint.paintSummary({
      title: `${chapter.name} complete ${stars}`,
      line: state.solved === state.runLength
        ? "Every pair solved — both meanings, every time."
        : `You found ${state.solved} of ${state.runLength} double meanings.`,
      stats: [
        [state.score, "Score"],
        [`${state.solved}/${state.runLength}`, "Solved"],
        [`×${state.bestStreak}`, "Best streak"],
        [Math.max(previousBest, state.score), "Chapter best"],
      ],
      primaryLabel: hasNext ? `Next: ${CHAPTERS[state.chapterIndex + 1].name} →` : "Back to chapter 1 →",
    });
  } else if (state.mode === "timed") {
    paint.paintSummary({
      title: "Time! Sprint over",
      line: `You solved ${state.solved} double meanings in 90 seconds.`,
      stats: [
        [state.score, "Score"],
        [state.solved, "Solved"],
        [`×${state.bestStreak}`, "Best streak"],
        [state.attempted, "Pairs tried"],
      ],
      primaryLabel: "Sprint again →",
    });
  } else {
    paint.paintSummary({
      title: "Daily pair done",
      line: state.solved
        ? "Solved. A new pair arrives tomorrow — same word for everyone."
        : "Revealed this time. A new pair arrives tomorrow.",
      stats: [
        [state.score, "Score"],
        [state.solved ? "Solved" : "Revealed", "Result"],
        [state.hintLevel, "Hints used"],
        ["72", "Pairs in chapters"],
      ],
      primaryLabel: "Play the chapters →",
    });
  }
  blip([523, 659, 784, 1046], 110);
}

// ---------- timed mode clock ----------
function startTimer() {
  paint.paintClock(state.secondsLeft, formatClock(state.secondsLeft));
  state.timerId = setInterval(() => {
    state.secondsLeft -= 0.25;
    paint.paintClock(state.secondsLeft, formatClock(state.secondsLeft));
    paintHeader("");
    if (state.secondsLeft <= 0) {
      state.secondsLeft = 0;
      if (!state.locked) {
        state.locked = true;
        paint.lightBothMeanings(state.pair);
        paint.paintFeedback(`Time! That one was ${state.pair[0]}.`, "hint");
      }
      finishRun();
    }
  }, 250);
}

function stopTimer() {
  if (state.timerId) clearInterval(state.timerId);
  state.timerId = null;
}

// ---------- input wiring ----------
document.querySelectorAll(".mode-tab").forEach((tab) => {
  tab.addEventListener("click", () => startRun(tab.dataset.mode));
});
document.getElementById("check-button").addEventListener("click", checkWord);
document.getElementById("clear-button").addEventListener("click", clearPicks);
document.getElementById("hint-button").addEventListener("click", takeHint);
document.getElementById("reveal-button").addEventListener("click", revealWord);
document.getElementById("next-button").addEventListener("click", nextPair);
document.getElementById("sound-toggle").addEventListener("click", (event) => {
  state.soundOn = !state.soundOn;
  event.currentTarget.classList.toggle("off", !state.soundOn);
});
document.getElementById("summary-again").addEventListener("click", () => startRun(state.mode));
document.getElementById("summary-primary").addEventListener("click", () => {
  if (state.mode === "chapters") {
    startRun("chapters", (state.chapterIndex + 1) % CHAPTERS.length);
  } else if (state.mode === "timed") {
    startRun("timed");
  } else {
    startRun("chapters", 0);
  }
});

document.addEventListener("keydown", (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key === "Backspace") {
    event.preventDefault();
    unpickLast();
  } else if (event.key === "Enter") {
    if (state.locked && !state.finished) nextPair();
    else checkWord();
  } else if (event.key === "?" || event.key === "h" || event.key === "H") {
    // H asks for a hint — unless H itself is a tray letter the player wants.
    const hTile = state.tray.find((t) => !t.used && t.letter === "H");
    if (event.key === "?" || !hTile) takeHint();
    else pickTile(hTile.id);
  } else if (/^[a-zA-Z]$/.test(event.key)) {
    const letter = event.key.toUpperCase();
    const tile = state.tray.find((t) => !t.used && t.letter === letter);
    if (tile) pickTile(tile.id);
    else paint.paintFeedback(`No ${letter} left in the tray.`, "hint");
  }
});

// ---------- screenshot presets: real states of the real game, via the URL hash ----------
function applyShotPreset(name) {
  const typeLetters = (letters) => {
    for (const letter of letters) {
      const tile = state.tray.find((t) => !t.used && t.letter === letter);
      if (tile) pickTile(tile.id);
    }
  };
  if (name === "shot-cover") {
    startRun("chapters", 0);
    state.pairIndex = 3; // WATCH, after three solves
    dealPair();
    state.score = 340; state.streak = 3; state.bestStreak = 3; state.solved = 3;
    typeLetters("WA");
    paint.paintFeedback("Two meanings, one word — keep going.", "hint");
    refresh();
  } else if (name === "shot-solved") {
    startRun("chapters", 1);
    state.pairIndex = 3; // CRANE
    dealPair();
    state.score = 520; state.streak = 4; state.bestStreak = 4; state.solved = 4;
    typeLetters("CRANE");
  } else if (name === "shot-sprint") {
    startRun("timed");
    stopTimer();
    state.secondsLeft = 47;
    paint.paintClock(47, formatClock(47));
    state.score = 620; state.streak = 2; state.solved = 5; state.attempted = 6;
    paintHeader("");
    // A real wrong guess: the answer with its last letter swapped for a decoy,
    // so the feedback line is the game's own, word for word.
    const decoy = state.tray.find((tile) => !state.pair[0].includes(tile.letter));
    typeLetters(state.pair[0].slice(0, -1) + decoy.letter);
    refresh();
  } else if (name === "shot-end") {
    startRun("chapters", 0);
    state.pairIndex = 11;
    dealPair();
    state.score = 1180; state.streak = 6; state.bestStreak = 8; state.solved = 11;
    typeLetters(state.pair[0]);
  }
}

const preset = location.hash.replace("#", "");
if (preset.startsWith("shot-")) applyShotPreset(preset);
else startRun("chapters", 0);
