"use strict";

const SHOTS = 5;
const GOAL = 3;
const TARGET_Y = 21;
const RUNWAY_Y = 80;
const FLIGHT_MS = 470;
const FEEDBACK_MS = 950;

const ids = [
  "mission", "intro", "start", "flight", "attempt", "playfield", "target",
  "sightline", "ship", "burst", "feedback", "launch", "result", "result-icon",
  "cloud-play", "cloud-sky", "cloud-landing",
  "result-record", "result-title", "result-description", "replay", "score",
  "remaining", "pips", "best", "goal-stars", "hit-count", "help", "instructions", "sound",
];
const ui = Object.fromEntries(ids.map((id) => [id, document.getElementById(id)]));

function readSetting(key) {
  try {
    return localStorage.getItem(`rabbit-rocket-${key}`);
  } catch {
    return null;
  }
}

function saveSetting(key, value) {
  try {
    localStorage.setItem(`rabbit-rocket-${key}`, value);
  } catch {
    // Keep playing with the current settings when browser storage is unavailable.
  }
}

let soundOn = readSetting("sound") !== "off";
let highScore = Math.max(0, Number(readSetting("best")) || 0);
let audioContext;
let phase = "intro";
let elapsed = 0;
let previousFrame = 0;
let frameId = 0;
let game;
let cloudGrab;

function playSound(notes) {
  const AudioEngine = window.AudioContext || window.webkitAudioContext;
  if (!soundOn || !AudioEngine) return;

  audioContext ||= new AudioEngine();
  if (audioContext.state === "suspended") audioContext.resume().catch(() => {});

  const start = audioContext.currentTime;
  notes.forEach((frequency, index) => {
    const when = start + index * 0.093;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(frequency, when);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(0.09, when + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.16);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start(when);
    oscillator.stop(when + 0.17);
  });
}

function updateSound() {
  ui.sound.setAttribute("aria-pressed", String(soundOn));
  ui.sound.querySelector(".sound-label").textContent = soundOn ? "サウンド ON" : "サウンド OFF";
}

function updateInstruments() {
  ui.score.textContent = game?.score ?? 0;
  ui.remaining.textContent = SHOTS - (game?.spent ?? 0);
  ui.best.textContent = highScore;
  ui["hit-count"].textContent = `${Math.min(game?.hits ?? 0, GOAL)} / ${GOAL}`;
  Array.from(ui.pips.children).forEach((pip, index) => {
    pip.classList.toggle("spent", index >= SHOTS - (game?.spent ?? 0));
  });
  Array.from(ui["goal-stars"].children).forEach((star, index) => {
    star.classList.toggle("lit", index < (game?.hits ?? 0));
  });
}

function beginGame() {
  if (phase !== "intro" && phase !== "result") return;

  game = { spent: 0, hits: 0, score: 0, startingBest: highScore, target: null, ship: 32 };
  ui.mission.dataset.scene = "flight";
  ui.intro.hidden = true;
  ui.result.hidden = true;
  ui.flight.hidden = false;
  updateInstruments();
  prepareShot();
  playSound([392, 523, 659]);
  ui.launch.focus({ preventScroll: true });
  previousFrame = 0;
  frameId = requestAnimationFrame(tick);
}

function prepareShot() {
  phase = "aim";
  elapsed = 0;
  const targets = [22, 39, 52, 66, 81].filter((position) => position !== game.targetBase);
  game.targetBase = targets[Math.floor(Math.random() * targets.length)];
  game.target = game.targetBase + Math.random() * 6 - 3;

  ui.attempt.textContent = `${game.spent + 1} / ${SHOTS}`;
  ui.target.style.left = `${game.target}%`;
  ui.burst.style.left = `${game.target}%`;
  ui.target.classList.remove("collected");
  ui.burst.classList.remove("pop");
  ui.playfield.classList.remove("firing");
  ui.feedback.classList.remove("hit");
  ui.feedback.textContent = "";
  ui.ship.style.opacity = "1";
  ui.sightline.hidden = false;
  ui.launch.removeAttribute("aria-disabled");
  updateAim();
}

function distanceFromStar() {
  return Math.abs(game.ship - game.target) * ui.playfield.clientWidth / 100;
}

function hitRadius() {
  return Math.max(20, Math.min(42, ui.playfield.clientWidth * 0.043));
}

function updateAim() {
  const speed = 0.31 + game.spent * 0.046;
  const cycle = (0.28 + elapsed / 1000 * speed) % 2;
  game.ship = 9 + 82 * (1 - Math.abs(1 - cycle));
  ui.ship.style.left = `${game.ship}%`;
  ui.ship.style.top = `${RUNWAY_Y}%`;
  ui.sightline.style.left = `${game.ship}%`;
  const aligned = distanceFromStar() <= hitRadius();
  ui.target.classList.toggle("aligned", aligned);
  ui.sightline.classList.toggle("aligned", aligned);
}

function fire() {
  if (phase !== "aim" || ui.instructions.open) return;

  const distance = distanceFromStar();
  const radius = hitRadius();
  game.points = distance <= radius * 0.42 ? 200 : distance <= radius ? 100 : 0;
  game.spent += 1;
  phase = "fire";
  elapsed = 0;
  ui.sightline.hidden = true;
  ui.launch.setAttribute("aria-disabled", "true");
  ui.playfield.classList.add("firing");
  updateInstruments();
  playSound([196, 330]);
}

function judgeShot() {
  phase = "feedback";
  elapsed = 0;
  ui.ship.style.opacity = "0";
  ui.playfield.classList.remove("firing");

  if (game.points) {
    game.hits += 1;
    game.score += game.points;
    ui.target.classList.add("collected");
    ui.burst.classList.add("pop");
    ui.feedback.classList.add("hit");
    ui.feedback.textContent = game.points === 200 ? "ど真ん中！ +200点" : "当たり！ +100点";
    playSound(game.points === 200 ? [659, 880, 1047] : [523, 784]);
    if (game.score > highScore) {
      highScore = game.score;
      saveSetting("best", highScore);
    }
  } else {
    ui.feedback.textContent = "おしい！ もう少し";
    playSound([262, 196]);
  }
  updateInstruments();
}

function finishGame() {
  phase = "result";
  const cleared = game.hits >= GOAL;
  const focusWasInGame = ui.flight.contains(document.activeElement);
  ui.mission.dataset.scene = cleared ? "landing" : "result";
  ui.flight.hidden = true;
  ui.result.hidden = false;
  ui["cloud-play"].hidden = !cleared;
  ui["cloud-landing"].style.removeProperty("--cloud-x");
  ui["cloud-landing"].style.removeProperty("--cloud-y");
  ui["result-icon"].hidden = cleared;
  ui["result-title"].textContent = cleared ? "くもについたよ！" : "つぎはきっと！";
  ui["result-record"].hidden = game.score <= game.startingBest;
  ui["result-description"].textContent = cleared
    ? `おほしさまを ${game.hits}こ あつめたよ！`
    : `5回中${game.hits}回ヒット・${game.score}点`;
  if (cleared) playSound([523, 659, 784, 1047]);
  if (focusWasInGame || document.activeElement === document.body) {
    const nextControl = cleared ? ui["cloud-sky"] : ui.replay;
    nextControl.focus({ preventScroll: true });
  }
}

const cloud = ui["cloud-landing"];
const cloudSky = ui["cloud-sky"];

function moveCloud(left, top) {
  const bounds = cloudSky.getBoundingClientRect();
  const travelX = Math.max(1, bounds.width - cloud.offsetWidth);
  const travelY = Math.max(1, bounds.height - cloud.offsetHeight);
  // Store positions as a percentage of free space so the cloud stays in view when the phone turns.
  const x = Math.min(1, Math.max(0, (left - bounds.left) / travelX));
  const y = Math.min(1, Math.max(0, (top - bounds.top) / travelY));
  cloud.style.setProperty("--cloud-x", `${x * 100}%`);
  cloud.style.setProperty("--cloud-y", `${y * 100}%`);
}

cloud.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || cloudGrab) return;

  const bounds = cloud.getBoundingClientRect();
  cloudGrab = {
    pointerId: event.pointerId,
    x: event.clientX - bounds.left,
    y: event.clientY - bounds.top,
  };
  cloud.setPointerCapture(event.pointerId);
  cloud.classList.add("is-held");
});
cloud.addEventListener("pointermove", (event) => {
  if (cloudGrab?.pointerId !== event.pointerId) return;
  moveCloud(event.clientX - cloudGrab.x, event.clientY - cloudGrab.y);
});
cloud.addEventListener("lostpointercapture", (event) => {
  if (cloudGrab?.pointerId !== event.pointerId) return;
  cloudGrab = null;
  cloud.classList.remove("is-held");
});
cloudSky.addEventListener("click", (event) => {
  if (event.target !== cloudSky) return;
  moveCloud(event.clientX - cloud.offsetWidth / 2, event.clientY - cloud.offsetHeight / 2);
});
cloudSky.addEventListener("keydown", (event) => {
  const offsets = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] };
  const offset = offsets[event.key];
  if (!offset) return;

  event.preventDefault();
  const bounds = cloud.getBoundingClientRect();
  moveCloud(bounds.left + offset[0], bounds.top + offset[1]);
});

function tick(now) {
  const delta = previousFrame ? Math.min(now - previousFrame, 50) : 0;
  previousFrame = now;
  if (!ui.instructions.open && !document.hidden) {
    elapsed += delta;
    if (phase === "aim") {
      updateAim();
    } else if (phase === "fire") {
      const progress = Math.min(elapsed / FLIGHT_MS, 1);
      const noseOffset = 69 * ui.ship.offsetHeight / ui.playfield.clientHeight;
      const destination = game.points ? TARGET_Y + noseOffset : 4;
      ui.ship.style.top = `${RUNWAY_Y + (destination - RUNWAY_Y) * Math.pow(progress, 1.45)}%`;
      if (progress === 1) judgeShot();
    } else if (phase === "feedback" && elapsed >= FEEDBACK_MS) {
      if (game.spent === SHOTS) finishGame();
      else prepareShot();
    }
  }
  frameId = phase === "result" ? 0 : requestAnimationFrame(tick);
}

ui.start.addEventListener("click", beginGame);
ui.replay.addEventListener("click", beginGame);
ui.launch.addEventListener("click", fire);
ui.playfield.addEventListener("click", fire);
ui.help.addEventListener("click", () => ui.instructions.showModal());
ui.sound.addEventListener("click", () => {
  soundOn = !soundOn;
  saveSetting("sound", soundOn ? "on" : "off");
  updateSound();
  if (soundOn) playSound([523, 659]);
});
document.addEventListener("keydown", (event) => {
  if (event.code !== "Space" || event.altKey || event.ctrlKey || event.metaKey || ui.instructions.open) return;
  if (event.target === cloudSky) return;
  if (event.target.closest("button") && ![ui.start, ui.launch, ui.replay].includes(event.target)) return;

  event.preventDefault();
  if (event.repeat) return;
  if (phase === "intro" || phase === "result") beginGame();
  else fire();
});
document.addEventListener("visibilitychange", () => {
  if (frameId) previousFrame = 0;
});

updateSound();
updateInstruments();

if (window.isSecureContext && "serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("./sw.js").catch((error) => {
    console.warn("Could not enable offline play", error);
  });
}
