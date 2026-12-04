import { reloadAppAsync } from 'expo';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import type { Garment } from '../core/types';
import { applyDirection, resolveLang, setLang, type Lang } from '../i18n';
import { SAMPLE_GARMENTS } from '../sample/wardrobe';
import { deleteAllData } from '../services/dataio';
import * as db from '../services/db';
import { deleteFile, deleteItemFiles, ensureDirs, removeOrphans } from '../services/photos';
import { palettes, type Palette } from '../ui/theme';
import { keepWalletAfterWipe, initWallet } from './billing';
import { activeDraftId } from './draft';

export type WardrobeSource = 'mine' | 'sample';

interface AppState {
  ready: boolean;
  loadError: string | null;
  garments: Garment[];
  outfits: db.SavedOutfit[];
  settings: db.Settings;
  scheme: 'light' | 'dark';
  colors: Palette;
  lang: Lang;
  restartNeeded: boolean;
  closetFor(source: WardrobeSource): Garment[];
  findGarment(id: string): Garment | undefined;
  saveGarment(g: Garment): Promise<void>;
  removeGarment(id: string): Promise<void>;
  markWorn(ids: string[]): Promise<void>;
  saveOutfit(o: db.SavedOutfit): Promise<void>;
  removeOutfit(id: string): Promise<void>;
  updateSetting<K extends keyof db.Settings>(key: K, value: db.Settings[K]): Promise<void>;
  deleteEverything(): Promise<void>;
  restart(): void;
  retryLoad(): void;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [garments, setGarments] = useState<Garment[]>([]);
  const [outfits, setOutfits] = useState<db.SavedOutfit[]>([]);
  const [settings, setSettings] = useState<db.Settings>(db.DEFAULT_SETTINGS);
  const [restartNeeded, setRestartNeeded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const garmentsRef = useRef(garments);
  useEffect(() => {
    garmentsRef.current = garments;
  }, [garments]);
  const outfitsRef = useRef(outfits);
  useEffect(() => {
    outfitsRef.current = outfits;
  }, [outfits]);

  const lang = resolveLang(settings.language);
  setLang(lang);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        ensureDirs();
        const [g, o, s] = await Promise.all([db.listGarments(), db.listOutfits(), db.loadSettings()]);
        if (cancelled) return;
        setGarments(g);
        setOutfits(o);
        setSettings(s);
        initWallet(s.wallet);
        const l = resolveLang(s.language);
        setLang(l);
        if (applyDirection(l)) setRestartNeeded(true);
        try {
          removeOrphans(new Set(g.map((x) => x.id)), activeDraftId());
        } catch {
          /* best-effort */
        }
        setLoadError(null);
      } catch (e) {
        if (!cancelled) setLoadError((e as Error).message || 'unknown error');
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const scheme: 'light' | 'dark' = settings.theme === 'system' ? (system === 'dark' ? 'dark' : 'light') : settings.theme;

  const saveGarment = useCallback(async (g: Garment) => {
    await db.upsertGarment(g);
    setGarments((prev) => {
      const rest = prev.filter((x) => x.id !== g.id);
      return [g, ...rest].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    });
  }, []);

  const removeGarment = useCallback(async (id: string) => {
    await db.deleteGarment(id);
    deleteItemFiles(id);
    setGarments((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const markWorn = useCallback(async (ids: string[]) => {
    const now = new Date().toISOString();
    const updated: Garment[] = [];
    for (const g of garmentsRef.current) {
      if (ids.includes(g.id)) {
        const n = { ...g, timesWorn: g.timesWorn + 1, lastWornAt: now, updatedAt: now };
        await db.upsertGarment(n);
        updated.push(n);
      }
    }
    setGarments((prev) => prev.map((g) => updated.find((u) => u.id === g.id) ?? g));
  }, []);

  const saveOutfit = useCallback(async (o: db.SavedOutfit) => {
    await db.upsertOutfit(o);
    setOutfits((prev) => [o, ...prev.filter((x) => x.id !== o.id)].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  }, []);

  const removeOutfit = useCallback(async (id: string) => {
    await db.deleteOutfit(id);
    deleteFile(outfitsRef.current.find((x) => x.id === id)?.modelPhoto);
    setOutfits((prev) => prev.filter((x) => x.id !== id));
  }, []);

  const updateSetting = useCallback(async <K extends keyof db.Settings>(key: K, value: db.Settings[K]) => {
    await db.saveSetting(key, value);
    setSettings((prev) => ({ ...prev, [key]: value }));
    if (key === 'language') {
      const l = resolveLang(value as db.Settings['language']);
      setLang(l);
      if (applyDirection(l)) setRestartNeeded(true);
    }
  }, []);

  const deleteEverything = useCallback(async () => {
    await deleteAllData();
    await keepWalletAfterWipe(); // purchases and credits are not wardrobe data
    setGarments([]);
    setOutfits([]);
    setSettings(db.DEFAULT_SETTINGS);
    const l = resolveLang(db.DEFAULT_SETTINGS.language);
    setLang(l);
    if (applyDirection(l)) setRestartNeeded(true);
  }, []);

  const value = useMemo<AppState>(
    () => ({
      ready,
      loadError,
      garments,
      outfits,
      settings,
      scheme,
      colors: palettes[scheme],
      lang,
      restartNeeded,
      closetFor: (source) => (source === 'sample' ? SAMPLE_GARMENTS : garments),
      findGarment: (id) => garments.find((g) => g.id === id) ?? SAMPLE_GARMENTS.find((g) => g.id === id),
      saveGarment,
      removeGarment,
      markWorn,
      saveOutfit,
      removeOutfit,
      updateSetting,
      deleteEverything,
      restart: () => {
        reloadAppAsync('Language direction changed').catch(() => undefined);
      },
      retryLoad: () => setAttempt((a) => a + 1),
    }),
    [ready, loadError, garments, outfits, settings, scheme, lang, restartNeeded, saveGarment, removeGarment, markWorn, saveOutfit, removeOutfit, updateSetting, deleteEverything],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppProvider');
  return v;
}

export function useColors(): Palette {
  return useApp().colors;
}
