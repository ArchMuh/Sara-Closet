/**
 * Today's local weather from Open-Meteo (free, no key, no account). Opt-in: nothing is fetched until the
 * user sets their city in Settings, and only the city name (once) and its coordinates leave the phone.
 */
import { bandForTemperature } from '../core/rules';
import type { WeatherBand } from '../core/types';

export interface WeatherPlace {
  name: string;
  /** "Dubai, United Arab Emirates" style label for the list and Settings. */
  label: string;
  latitude: number;
  longitude: number;
}

export interface TodayWeather {
  /** °C now, and today's high and low. */
  now: number;
  high: number;
  low: number;
  /** Chance of rain today, 0..100, when known. */
  rainChance: number | null;
  /** WMO weather code for today. */
  code: number | null;
  /** The band outfits are chosen for: the daytime temperature, leaning towards the high. */
  band: WeatherBand;
  /** The temperature the band came from, rounded. */
  dayTemp: number;
  fetchedAt: number;
}

const GEO = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST = 'https://api.open-meteo.com/v1/forecast';

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function parsePlaces(json: unknown): WeatherPlace[] {
  const results = (json as { results?: unknown })?.results;
  if (!Array.isArray(results)) return [];
  const out: WeatherPlace[] = [];
  for (const r of results) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const lat = num(o.latitude);
    const lon = num(o.longitude);
    const name = typeof o.name === 'string' ? o.name.slice(0, 80) : '';
    if (lat == null || lon == null || !name) continue;
    const parts = [name, typeof o.admin1 === 'string' && o.admin1 !== name ? o.admin1 : '', typeof o.country === 'string' ? o.country : ''].filter(Boolean);
    out.push({ name, label: parts.join(', ').slice(0, 120), latitude: lat, longitude: lon });
  }
  return out;
}

/** Daytime temperature used to choose clothes: two thirds of the way from the low to the high. */
export function dayTemperature(high: number, low: number): number {
  return low + (high - low) * (2 / 3);
}

export function parseForecast(json: unknown, now = Date.now()): TodayWeather | null {
  const o = json as { current?: Record<string, unknown>; daily?: Record<string, unknown> } | null;
  const first = (k: string) => {
    const arr = o?.daily?.[k];
    return Array.isArray(arr) ? num(arr[0]) : null;
  };
  const current = num(o?.current?.temperature_2m);
  const high = first('temperature_2m_max');
  const low = first('temperature_2m_min');
  if (high == null || low == null) return null;
  const day = dayTemperature(high, low);
  return {
    now: current ?? day,
    high,
    low,
    rainChance: first('precipitation_probability_max'),
    code: first('weather_code') ?? num(o?.current?.weather_code),
    band: bandForTemperature(day),
    dayTemp: Math.round(day),
    fetchedAt: now,
  };
}

async function getJson(url: string): Promise<unknown> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) throw new Error(`weather service answered ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function findPlaces(query: string, language = 'en'): Promise<WeatherPlace[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  return parsePlaces(await getJson(`${GEO}?name=${encodeURIComponent(q.slice(0, 80))}&count=6&language=${language}&format=json`));
}

/** Coordinates are rounded to ~1 km: enough for a forecast, no more precise than needed. */
export function forecastUrl(p: Pick<WeatherPlace, 'latitude' | 'longitude'>): string {
  const lat = p.latitude.toFixed(2);
  const lon = p.longitude.toFixed(2);
  return `${FORECAST}?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=1`;
}

let cache: { key: string; data: TodayWeather } | null = null;
const FRESH = 30 * 60 * 1000;

export async function todayWeather(p: WeatherPlace, force = false): Promise<TodayWeather> {
  const key = `${p.latitude.toFixed(2)},${p.longitude.toFixed(2)}`;
  if (!force && cache && cache.key === key && Date.now() - cache.data.fetchedAt < FRESH) return cache.data;
  const data = parseForecast(await getJson(forecastUrl(p)));
  if (!data) throw new Error('no forecast for this place');
  cache = { key, data };
  return data;
}

/** Short words for WMO weather codes (https://open-meteo.com/en/docs). */
export function conditionKey(code: number | null): 'clear' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm' | null {
  if (code == null) return null;
  if (code <= 1) return 'clear';
  if (code <= 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  if (code >= 51) return 'rain';
  return null;
}
