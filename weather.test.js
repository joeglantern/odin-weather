import test from "node:test";
import assert from "node:assert/strict";
import { addressFor, getWeather } from "./api.js";
import { describeNow, describeWet, readPlace, readWeather, showTemp, skyFor, wearFor, windFor } from "./weather.js";

const day = (more) => ({
  datetime: "2026-12-14",
  tempmax: 27,
  tempmin: 15,
  temp: 20.8,
  feelslikemax: 26.8,
  precipprob: 0,
  windspeed: 10,
  windgust: 20,
  conditions: "Partially cloudy",
  icon: "partly-cloudy-day",
  ...more,
});
const answer = (more) => ({
  resolvedAddress: "Nairobi",
  days: [day(), day({ datetime: "2026-12-15" })],
  currentConditions: { datetime: "18:15:00", temp: 25.9, feelslike: 25.9, icon: "partly-cloudy-day" },
  ...more,
});
const reply = (status, body) => async () => new Response(body, { status });
const kindOf = (promise) => promise.then(() => "ok", (error) => error.kind);

test("only the needed data is kept", () => {
  const weather = readWeather(answer());
  assert.deepEqual(Object.keys(weather), ["place", "time", "temp", "feelsLike", "sky", "words", "days"]);
  assert.deepEqual(weather.days.map(({ name }) => name), ["Today", "Tue"]);
  assert.equal(weather.time, "18:15");
});

test("missing current weather falls back to the day", () => {
  const weather = readWeather(answer({ currentConditions: null }));
  assert.deepEqual([weather.temp, weather.time, weather.sky], [20.8, "", "partly"]);
});

test("broken days are skipped, and nothing readable is an error", () => {
  const days = [day(), day({ tempmax: null }), day({ tempmin: 900 }), null, day({ datetime: "soon" })];
  assert.equal(readWeather(answer({ days })).days.length, 1);
  for (const raw of [null, {}, [], { days: [] }, { days: "x" }, { days: [null] }]) {
    assert.throws(() => readWeather(raw), { kind: "odd" });
  }
});

test("a wind far above its own gusts is not believed", () => {
  assert.equal(windFor({ windspeed: 168.3, windgust: 37.7 }), "breezy");
  assert.equal(windFor({ windspeed: 13.2, windgust: 0 }), "calm");
  assert.equal(windFor({ windspeed: 60, windgust: null }), "windy");
  assert.equal(windFor({}), "calm");
});

test("clothes follow the warmth and the rain", () => {
  const dry = { kind: "rain", chance: "none" };
  assert.deepEqual([30, 22, 21.9, 14, 13.9, -10].map((t) => wearFor(t, dry)), ["shirt", "shirt", "jumper", "jumper", "coat", "coat"]);
  assert.equal(wearFor(30, { kind: "rain", chance: "likely" }), "raincoat");
  assert.equal(wearFor(-5, { kind: "snow", chance: "likely" }), "coat");
});

test("every icon name finds a sky, even a new one", () => {
  const icons = ["snow", "snow-showers-night", "thunder-rain", "showers-day", "rain", "fog", "wind", "cloudy", "partly-cloudy-night", "clear-day", "clear-night", "dust", undefined];
  assert.deepEqual(
    icons.map((icon) => skyFor(icon).sky),
    ["snow", "snow", "storm", "rain", "rain", "fog", "wind", "cloud", "partly-night", "sun", "moon", "cloud", "cloud"],
  );
});

test("the summary never argues with itself", () => {
  const say = (current, today) => describeNow(readWeather(answer({ currentConditions: { temp: 20, feelslike: 20, ...current }, days: [day(today)] })), "C");
  assert.equal(say({ icon: "cloudy" }), "Cloudy. No rain expected today.");
  assert.equal(say({ icon: "rain" }), "Raining.");
  assert.equal(say({ icon: "rain" }, { precipprob: 90 }), "Raining. More rain is likely today.");
  assert.equal(say({ icon: "clear-day", feelslike: 14 }, { precipprob: 30, icon: "snow" }), "Clear and sunny. Feels like 14°. It might snow today.");
  assert.equal(describeWet({ kind: "snow", chance: "likely" }), "Snow likely");
});

test("temperatures convert and never read as minus zero", () => {
  assert.deepEqual([showTemp(100, "F"), showTemp(-40, "F"), showTemp(-0.4, "C"), showTemp(25.9, "C")], ["212°", "−40°", "0°", "26°"]);
});

test("a place must have letters or numbers", () => {
  assert.match(readPlace("  ").error, /Type/);
  assert.match(readPlace("..").error, /look like/);
  assert.deepEqual(readPlace("  São   Paulo "), { place: "São Paulo", error: "" });
});

test("a typed place can't change the rest of the address", () => {
  const url = new URL(addressFor("../x?key=1&a#b"));
  assert.equal(url.pathname.split("/").at(-1), "..%2Fx%3Fkey%3D1%26a%23b");
  assert.equal(url.searchParams.get("key"), null);
});

test("each failure has its own name", async () => {
  const ask = (get, more) => kindOf(getWeather("Nairobi", { get, ...more }));
  assert.equal(await ask(reply(200, JSON.stringify(answer()))), "ok");
  assert.equal(await ask(reply(400, "Bad API Request")), "unknown");
  assert.equal(await ask(reply(429, "")), "busy");
  assert.equal(await ask(reply(500, "")), "down");
  assert.equal(await ask(reply(200, "<html>")), "odd");
  assert.equal(await ask(async () => { throw new TypeError("Failed to fetch"); }), "offline");
});

test("a slow answer and a newer search both stop the old one", async () => {
  const never = (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason));
  });
  const keepAlive = setTimeout(() => {}, 1000);
  assert.equal(await kindOf(getWeather("Nairobi", { get: never, wait: 20 })), "slow");
  const stop = new AbortController();
  const asked = kindOf(getWeather("Nairobi", { get: never, stop: stop.signal }));
  stop.abort();
  assert.equal(await asked, "stopped");
  clearTimeout(keepAlive);
});
