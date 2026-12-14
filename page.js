import { getWeather } from "./api.js";
import { describeNow, describeWet, readPlace, showTemp } from "./weather.js";

const WEAR = { shirt: "T-shirt", jumper: "Jumper", coat: "Warm coat", raincoat: "Raincoat" };
const DAYS = 8;
const HOUR = 3600000;
const PROBLEMS = {
  busy: "The weather service has had too many requests today. Try again tomorrow.",
  down: "The weather service isn’t working right now. Try again in a few minutes.",
  slow: "This is taking too long. Check your connection, then try again.",
  odd: "The weather service sent something this page can’t read. Try again in a few minutes.",
  offline: "The weather couldn’t be reached. Check your connection, then try again.",
};

const byId = (id) => document.getElementById(id);
const form = document.querySelector("form");
const input = form.elements.place;

let unit = recall("unit") === "F" ? "F" : "C";
let weather = null;
let lastPlace = "";
let lastTime = 0;
let search = null;

// Remembering is a nicety, so the page carries on when storage is blocked.
function recall(name) {
  try {
    return localStorage.getItem(`weather-${name}`);
  } catch {
    return null;
  }
}

function remember(name, value) {
  try {
    localStorage.setItem(`weather-${name}`, value);
  } catch {
    // nothing to do
  }
}

function make(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function drawing(name, className, label) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  svg.setAttribute("class", className);
  svg.setAttribute("viewBox", "0 0 100 124");
  use.setAttribute("href", `#${name}`);
  if (label) {
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", label);
  } else {
    svg.setAttribute("aria-hidden", "true");
  }
  svg.append(use);
  return svg;
}

function makeDay({ name, high, low, wet, wind, wear }) {
  const day = make("li");
  day.dataset.wind = wind;
  const range = make("p", "", "range");
  range.append(make("b", showTemp(high, unit)), ` ${showTemp(low, unit)}`);
  day.append(drawing(wear, "wear", WEAR[wear]), make("h3", name), range);
  if (wet.chance !== "none") day.append(make("p", describeWet(wet)));
  return day;
}

// While the weather is on its way, the line holds dotted outlines.
function hangOutlines() {
  byId("days").replaceChildren(
    ...Array.from({ length: DAYS }, () => {
      const day = make("li");
      day.append(drawing("waiting", "wear"));
      return day;
    }),
  );
}

function drawWeather() {
  const { place, time, temp, sky, days } = weather;
  byId("place").textContent = time ? `${place}, ${time}` : place;
  byId("degrees").textContent = showTemp(temp, unit);
  byId("summary").textContent = describeNow(weather, unit);
  byId("sky").setAttribute("href", `#${sky}`);
  byId("unit").textContent = `Show °${unit === "C" ? "F" : "C"}`;
  byId("days").replaceChildren(...days.map(makeDay));
}

// The page is always in exactly one of these: first, waiting, ready, unknown, failed.
function show(state, message) {
  const ready = state === "ready";
  const bare = state === "first" || state === "unknown";
  document.body.dataset.sky = ready ? weather.sky : "";
  byId("now").hidden = !ready;
  byId("week-top").hidden = !ready;
  byId("hint").hidden = !ready;
  byId("snapped").hidden = state !== "failed";
  byId("again").hidden = state !== "failed";
  byId("days").hidden = bare || state === "failed";
  byId("welcome").hidden = state !== "first";
  byId("scene").hidden = !bare;
  byId("scene").dataset.state = state;
  byId("status").textContent = message;
  byId("status").classList.toggle("read-only-aloud", ready);
  if (ready) drawWeather();
  else if (state === "waiting") hangOutlines();
}

function showError(error) {
  byId("place-error").textContent = error;
  byId("place-error").hidden = !error;
  if (error) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
}

async function find(place) {
  search?.abort();
  const mine = new AbortController();
  search = mine;
  lastPlace = place;
  showError("");
  show("waiting", `Getting the weather for ${place}…`);
  try {
    weather = await getWeather(place, { stop: mine.signal });
    lastTime = Date.now();
    remember("place", place);
    show("ready", `Showing the weather for ${weather.place}.`);
  } catch ({ kind }) {
    if (kind === "stopped") return;
    weather = null;
    if (kind === "unknown") {
      show("unknown", "");
      showError(`No place called ${place} was found. Check the spelling, or add the country.`);
      input.focus();
    } else {
      show("failed", PROBLEMS[kind] ?? PROBLEMS.odd);
    }
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const { place, error } = readPlace(input.value);
  if (error) {
    showError(error);
    input.focus();
    return;
  }
  find(place);
});

// Typing answers the message, so it goes away.
input.addEventListener("input", () => showError(""));

byId("again").addEventListener("click", () => find(lastPlace));

byId("unit").addEventListener("click", () => {
  unit = unit === "C" ? "F" : "C";
  remember("unit", unit);
  drawWeather();
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && weather && Date.now() - lastTime > HOUR) find(lastPlace);
});

const remembered = readPlace(recall("place") ?? "");
if (remembered.error) {
  show("first", "");
} else {
  input.value = remembered.place;
  find(remembered.place);
}
