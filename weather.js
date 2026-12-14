// Turns the service's answer into only what the page needs. Temperatures stay in °C here.

export class WeatherError extends Error {
  constructor(kind) {
    super(kind);
    this.kind = kind;
  }
}

const SKIES = [
  [/^snow/, "snow", "Snowing"],
  [/^(thunder|hail)/, "storm", "Thunderstorms"],
  [/^(rain|showers|sleet)/, "rain", "Raining"],
  [/^fog/, "fog", "Foggy"],
  [/^wind/, "wind", "Windy"],
  [/^partly-cloudy-night/, "partly-night", "Partly cloudy"],
  [/^partly-cloudy/, "partly", "Partly cloudy"],
  [/^clear-night/, "moon", "Clear night"],
  [/^clear/, "sun", "Clear and sunny"],
  [/^/, "cloud", "Cloudy"],
];

const isTemp = (value) => Number.isFinite(value) && value > -95 && value < 65;

export function skyFor(icon) {
  const [, sky, words] = SKIES.find(([pattern]) => pattern.test(String(icon ?? "")));
  return { sky, words };
}

// The service once sent a wind of 168 km/h with gusts of 38, so a wind far above its own gusts is not believed.
export function windFor({ windspeed, windgust }) {
  const speed = windgust > 0 && windspeed > windgust * 2 ? windgust : windspeed;
  if (!(speed >= 20)) return "calm";
  return speed < 40 ? "breezy" : "windy";
}

export function wetFor({ precipprob, icon, conditions }) {
  const kind = /snow/i.test(`${icon} ${conditions}`) ? "snow" : "rain";
  if (!(precipprob >= 20)) return { kind, chance: "none" };
  return { kind, chance: precipprob >= 50 ? "likely" : "maybe" };
}

export function wearFor(warmest, wet) {
  if (wet.kind === "rain" && wet.chance === "likely") return "raincoat";
  if (warmest >= 22) return "shirt";
  return warmest >= 14 ? "jumper" : "coat";
}

function readDay(day, index) {
  const wet = wetFor(day);
  const warmest = isTemp(day.feelslikemax) ? day.feelslikemax : day.tempmax;
  const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" });
  return {
    name: index === 0 ? "Today" : weekday.format(new Date(`${day.datetime}T00:00:00Z`)),
    high: day.tempmax,
    low: day.tempmin,
    wet,
    wind: windFor(day),
    wear: wearFor(warmest, wet),
  };
}

const isDay = (day) =>
  isTemp(day?.tempmax) && isTemp(day.tempmin) && !Number.isNaN(Date.parse(`${day.datetime}T00:00:00Z`));

export function readWeather(raw, asked) {
  const [today] = Array.isArray(raw?.days) ? raw.days : [];
  if (!isDay(today)) throw new WeatherError("odd");
  const now = raw.currentConditions ?? {};
  const temp = [now.temp, today.temp, today.tempmax].find(isTemp);
  return {
    place: typeof raw.resolvedAddress === "string" ? raw.resolvedAddress : asked,
    time: /^\d\d:\d\d/.test(now.datetime) ? now.datetime.slice(0, 5) : "",
    temp,
    feelsLike: isTemp(now.feelslike) ? now.feelslike : temp,
    ...skyFor(now.icon ?? today.icon),
    days: raw.days.filter(isDay).slice(0, 8).map(readDay),
  };
}

/* Words */
export function showTemp(celsius, unit) {
  const degrees = Math.round(unit === "F" ? celsius * 1.8 + 32 : celsius);
  return `${degrees < 0 ? "−" : ""}${Math.abs(degrees)}°`;
}

export function describeNow({ words, sky, temp, feelsLike, days }, unit) {
  const { kind, chance } = days[0].wet;
  const falling = ["rain", "storm", "snow"].includes(sky);
  const parts = [`${words}.`];
  if (Math.abs(feelsLike - temp) >= 3) parts.push(`Feels like ${showTemp(feelsLike, unit)}.`);
  if (chance === "likely") parts.push(falling ? `More ${kind} is likely today.` : `${kind === "snow" ? "Snow" : "Rain"} is likely today.`);
  else if (!falling) parts.push(chance === "maybe" ? `It might ${kind} today.` : `No ${kind} expected today.`);
  return parts.join(" ");
}

export function describeWet({ kind, chance }) {
  if (chance === "none") return "";
  return chance === "likely" ? `${kind === "snow" ? "Snow" : "Rain"} likely` : `Maybe ${kind}`;
}

export function readPlace(typed) {
  const place = typed.trim().replace(/\s+/g, " ");
  if (!place) return { place, error: "Type a town or city." };
  if (!/[\p{L}\p{N}]/u.test(place) || place.length > 100) return { place, error: "That doesn’t look like a place. Type a town or city." };
  return { place, error: "" };
}
