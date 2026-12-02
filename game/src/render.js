// Everything the player sees: this module only paints state into the page.
// It never decides rules — main.js owns the game and calls these painters.

const el = (id) => document.getElementById(id);

export function paintHud(state) {
  el("hud-score").textContent = state.score;
  el("hud-streak").textContent = `×${state.streak}`;
  el("hud-clock-cell").hidden = state.mode !== "timed";
}

export function paintClock(secondsLeft, text) {
  el("hud-clock").textContent = text;
  el("hud-clock-cell").classList.toggle("urgent", secondsLeft <= 15);
}

export function paintBoardHeader(context, progress, fraction) {
  el("board-context").textContent = context;
  el("board-progress").textContent = progress;
  el("progress-fill").style.width = `${Math.round(fraction * 100)}%`;
}

// A fresh pair: both definitions plain, examples hidden, nothing lit.
export function paintPair(pair) {
  el("def-a").textContent = pair[1];
  el("def-b").textContent = pair[2];
  for (const side of ["a", "b"]) {
    el(`meaning-${side}`).className = `meaning meaning-${side}`;
    el(`example-${side}`).hidden = true;
  }
}

// Solved or revealed: both meanings light up and each shows its example sentence.
export function lightBothMeanings(pair) {
  el("meaning-a").classList.add("lit-a");
  el("meaning-b").classList.add("lit-b");
  el("example-a").textContent = `“${pair[3]}”`;
  el("example-b").textContent = `“${pair[4]}”`;
  el("example-a").hidden = false;
  el("example-b").hidden = false;
}

export function paintAnswer(letters, wordLength, solved, onSlot) {
  const row = el("answer-row");
  row.innerHTML = "";
  for (let i = 0; i < wordLength; i++) {
    const slot = document.createElement("button");
    slot.type = "button";
    slot.className = "slot" + (letters[i] ? " filled" : " empty") + (solved ? " solved" : "");
    slot.textContent = letters[i] ?? "·";
    slot.disabled = !letters[i] || solved;
    slot.title = letters[i] && !solved ? "Click to take this letter back" : "";
    slot.addEventListener("click", () => onSlot(i));
    row.appendChild(slot);
  }
}

export function paintTray(tray, onTile) {
  const trayEl = el("tray");
  trayEl.innerHTML = "";
  for (const tile of tray) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tile";
    button.textContent = tile.letter;
    button.disabled = tile.used;
    button.setAttribute("aria-label", `Use letter ${tile.letter}`);
    button.addEventListener("click", () => onTile(tile.id));
    trayEl.appendChild(button);
  }
}

export function paintFeedback(text, kind = "") {
  const feedback = el("feedback");
  feedback.textContent = text;
  feedback.className = `feedback ${kind}`;
}

export function shakeAnswer() {
  const row = el("answer-row");
  row.classList.remove("shake");
  void row.offsetWidth; // restart the animation
  row.classList.add("shake");
}

export function paintControls({ locked, hintLevel, hintCosts, finished }) {
  el("check-button").hidden = locked;
  el("clear-button").hidden = locked;
  el("reveal-button").hidden = locked;
  el("next-button").hidden = !locked || finished;
  const hintButton = el("hint-button");
  hintButton.hidden = locked;
  if (hintLevel < hintCosts.length) {
    hintButton.textContent = `Hint −${hintCosts[hintLevel]}`;
    hintButton.disabled = false;
  } else {
    hintButton.textContent = "No hints left";
    hintButton.disabled = true;
  }
}

export function paintModeTabs(mode) {
  document.querySelectorAll(".mode-tab").forEach((tab) => {
    tab.classList.toggle("is-active", tab.dataset.mode === mode);
  });
  el("chapter-panel").hidden = mode !== "chapters";
}

export function paintChapterList(chapters, activeIndex, bestByChapter, onPick) {
  const list = el("chapter-list");
  list.innerHTML = "";
  chapters.forEach((chapter, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chapter-button" + (index === activeIndex ? " is-active" : "");
    const best = bestByChapter[index];
    button.innerHTML = `<span>${index + 1}. ${chapter.name}</span>` +
      `<span class="chapter-best">${best ? `best ${best}` : "12 pairs"}</span>`;
    button.addEventListener("click", () => onPick(index));
    list.appendChild(button);
  });
}

export function paintSummary({ title, line, stats, primaryLabel }) {
  el("summary-panel").hidden = false;
  el("summary-title").textContent = title;
  el("summary-line").textContent = line;
  el("summary-primary").textContent = primaryLabel;
  const box = el("summary-stats");
  box.innerHTML = "";
  for (const [value, label] of stats) {
    const cell = document.createElement("div");
    cell.className = "summary-stat";
    cell.innerHTML = `<b>${value}</b><span>${label}</span>`;
    box.appendChild(cell);
  }
}

export function hideSummary() {
  el("summary-panel").hidden = true;
}
