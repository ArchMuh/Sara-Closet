/**
 * Today's weather for the city the user chose, shared by every screen. Nothing is fetched without a city.
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { todayWeather, type TodayWeather, type WeatherPlace } from '../services/weather';
import { useApp } from './app';

interface State {
  key: string | null;
  data: TodayWeather | null;
  loading: boolean;
  error: string | null;
}

let state: State = { key: null, data: null, loading: false, error: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const get = () => state;

async function load(place: WeatherPlace, force: boolean) {
  const key = `${place.latitude},${place.longitude}`;
  if (state.loading && state.key === key) return;
  set({ key, loading: true, error: null, ...(state.key !== key ? { data: null } : {}) });
  try {
    const data = await todayWeather(place, force);
    if (state.key === key) set({ data, loading: false });
  } catch (e) {
    if (state.key === key) set({ loading: false, error: (e as Error).message || 'weather unavailable' });
  }
}

export function useTodayWeather(): State & { place: WeatherPlace | null; refresh: () => void } {
  const { settings } = useApp();
  const place = settings.weatherPlace;
  const s = useSyncExternalStore(subscribe, get, get);
  useEffect(() => {
    if (place) load(place, false);
    else set({ key: null, data: null, loading: false, error: null });
  }, [place]);
  const refresh = useCallback(() => {
    if (place) load(place, true);
  }, [place]);
  const current = place && s.key === `${place.latitude},${place.longitude}` ? s : { key: null, data: null, loading: false, error: null };
  return { ...current, place, refresh };
}
