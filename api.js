import { readWeather, WeatherError } from "./weather.js";

const SERVICE = "https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline/";
const OPTIONS = "?unitGroup=metric&include=days,current&contentType=json";

export const addressFor = (place) => `${SERVICE}${encodeURIComponent(place)}${OPTIONS}`;

// `stop` lets a newer search cancel this one. The other settings are there for the tests.
export async function getWeather(place, { stop, get = fetch, wait = 15000 } = {}) {
  const limit = AbortSignal.timeout(wait);
  const signal = stop ? AbortSignal.any([stop, limit]) : limit;
  try {
    const response = await get(addressFor(place), { signal });
    if (response.status === 400 || response.status === 404) throw new WeatherError("unknown");
    if (response.status === 429) throw new WeatherError("busy");
    if (!response.ok) throw new WeatherError("down");
    return readWeather(await response.json(), place);
  } catch (error) {
    if (stop?.aborted) throw new WeatherError("stopped");
    if (error instanceof WeatherError) throw error;
    if (limit.aborted) throw new WeatherError("slow");
    throw new WeatherError(error instanceof SyntaxError ? "odd" : "offline");
  }
}
