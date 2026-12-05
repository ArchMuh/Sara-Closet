import { conditionKey, dayTemperature, forecastUrl, parseForecast, parsePlaces } from '../weather';

describe('parsePlaces', () => {
  it('reads Open-Meteo geocoding results', () => {
    const json = {
      results: [
        { id: 292223, name: 'Dubai', latitude: 25.07725, longitude: 55.30927, country: 'United Arab Emirates', admin1: 'Dubai' },
        { name: 'Cairo', latitude: 30.06, longitude: 31.25, country: 'Egypt', admin1: 'Cairo Governorate' },
        { name: 'Broken', latitude: 'x' },
      ],
    };
    expect(parsePlaces(json)).toEqual([
      { name: 'Dubai', label: 'Dubai, United Arab Emirates', latitude: 25.07725, longitude: 55.30927 },
      { name: 'Cairo', label: 'Cairo, Cairo Governorate, Egypt', latitude: 30.06, longitude: 31.25 },
    ]);
  });
  it('is empty when nothing is found', () => {
    expect(parsePlaces({ generationtime_ms: 0.5 })).toEqual([]);
    expect(parsePlaces(null)).toEqual([]);
  });
});

describe('parseForecast', () => {
  const json = {
    current: { time: '2026-12-05T10:00', temperature_2m: 22.4, weather_code: 1 },
    daily: { time: ['2026-12-05'], temperature_2m_max: [26.1], temperature_2m_min: [17.3], precipitation_probability_max: [5], weather_code: [2] },
  };
  it('reads today and picks the band from the daytime temperature', () => {
    const w = parseForecast(json, 1000)!;
    expect(w).toMatchObject({ now: 22.4, high: 26.1, low: 17.3, rainChance: 5, code: 2, fetchedAt: 1000 });
    expect(w.dayTemp).toBe(23);
    expect(w.band).toBe('warm');
  });
  it('returns null without a daily high and low', () => {
    expect(parseForecast({ current: { temperature_2m: 10 } })).toBeNull();
  });
  it('picks cold for a winter day', () => {
    expect(parseForecast({ daily: { temperature_2m_max: [6], temperature_2m_min: [-2] } })!.band).toBe('cold');
  });
});

describe('helpers', () => {
  it('leans the day temperature towards the high', () => {
    expect(dayTemperature(30, 18)).toBe(26);
  });
  it('rounds coordinates in the request', () => {
    const url = forecastUrl({ latitude: 25.077251, longitude: 55.309271 });
    expect(url).toContain('latitude=25.08&longitude=55.31');
    expect(url).toContain('timezone=auto');
  });
  it('maps weather codes', () => {
    expect(conditionKey(0)).toBe('clear');
    expect(conditionKey(3)).toBe('cloudy');
    expect(conditionKey(61)).toBe('rain');
    expect(conditionKey(73)).toBe('snow');
    expect(conditionKey(95)).toBe('storm');
    expect(conditionKey(null)).toBeNull();
  });
});
