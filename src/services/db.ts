/**
 * Local SQLite storage (expo-sqlite). Rows store JSON documents; closets are small, so filtering
 * happens in memory. Nothing here talks to the network.
 */
import { DEFAULT_HAIR, type HairPrefs } from '../core/hair';
import { EMPTY_BODY, type BodyProfile } from '@/core/body';
import type { WeatherPlace } from './weather';
import { EMPTY_WALLET, type Wallet } from '../core/billing';
import * as SQLite from 'expo-sqlite';

import type { Garment, Occasion, Slot, WeatherBand } from '../core/types';

export interface SavedOutfit {
  id: string;
  source: 'mine' | 'sample';
  items: Partial<Record<Slot, string>>;
  occasion: Occasion | null;
  weather: WeatherBand | null;
  createdAt: string;
  wornDates: string[];
  /** "See it on a model" photo (relative path), if one was made and kept. */
  modelPhoto?: string | null;
  /** More accessories worn in the model photo beyond `items.accessory` (a belt, a cap…). */
  extras?: string[];
  /** More tops layered over `items.top` in the model photo, innermost first (a shirt, then a sweater). */
  layers?: string[];
}

export interface Settings {
  theme: 'system' | 'light' | 'dark';
  language: 'system' | 'en' | 'ar';
  lookupEnabled: boolean;
  /** The user's own Sara server (lookup extras and AI photos). */
  lookupUrl: string;
  /** Opt-in: send piece photos to the Sara server for AI studio shots and try-on. */
  aiPhotos: boolean;
  /** Passphrase the Sara server may require for AI photos (SARA_ACCESS_CODE). */
  accessCode: string;
  /** Who wears the looks in "See it on a model". */
  modelPerson: 'woman' | 'man' | 'neutral' | 'me';
  /** "On me" try-on: a close-up of the user's face, and up to 2 full-body photos (relative paths). */
  meFace: string | null;
  mePhotos: string[];
  /** The user's measurements (core/body), used to build a realistic try-on body. */
  body: BodyProfile;
  /** The measurements screen was offered once (first launch). */
  bodyAsked: boolean;
  /** Which AI dresses the try-on photos: Gemini (one image, fast) or FASHN (piece by piece, most faithful). */
  tryOnEngine: 'gemini' | 'fashn';
  /** FASHN "On a model": the plain base model photo, kept and reused so every look shows the same model. */
  fashnBase: { key: string; path: string } | null;
  /** Opt-in: the city used for today's weather (Open-Meteo). null = no weather is fetched. */
  weatherPlace: WeatherPlace | null;
  /** Hairstyle suggestions for each look: hair (with length), hijab styles, or none. */
  hair: HairPrefs;
  /** AI credits and plan (see core/billing). Owned by state/billing; stored here so it survives restarts. */
  wallet: Wallet;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  language: 'system',
  lookupEnabled: true, // free barcode database; only the barcode number is sent, and only when the user taps Look up
  // The owner's Sara server, built in so a reinstall can't lose it. Not a secret: its AI routes still need
  // the access code, and nothing is sent until the user turns AI photos on. Override with EXPO_PUBLIC_LOOKUP_URL.
  lookupUrl: process.env.EXPO_PUBLIC_LOOKUP_URL ?? 'https://sara-closet-backend-eight.vercel.app',
  aiPhotos: false,
  accessCode: '',
  modelPerson: 'woman',
  meFace: null,
  mePhotos: [],
  body: EMPTY_BODY,
  bodyAsked: false,
  weatherPlace: null,
  hair: DEFAULT_HAIR,
  tryOnEngine: 'gemini',
  fashnBase: null,
  wallet: EMPTY_WALLET,
};

const SCHEMA_VERSION = 1;
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('sara.db');
      await db.execAsync('PRAGMA journal_mode = WAL;');
      const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
      if ((row?.user_version ?? 0) < 1) {
        await db.execAsync(`
          CREATE TABLE IF NOT EXISTS garments (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL);
          CREATE TABLE IF NOT EXISTS outfits (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL);
          CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
          PRAGMA user_version = ${SCHEMA_VERSION};
        `);
      }
      return db;
    })().catch((e) => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}

function parse<T>(rows: { data: string }[]): T[] {
  const out: T[] = [];
  for (const r of rows) {
    try {
      out.push(JSON.parse(r.data) as T);
    } catch {
      // A corrupt row must never take the whole closet down.
    }
  }
  return out;
}

export async function listGarments(): Promise<Garment[]> {
  const db = await getDb();
  return parse<Garment>(await db.getAllAsync<{ data: string }>('SELECT data FROM garments ORDER BY created_at DESC'));
}

export async function upsertGarment(g: Garment): Promise<void> {
  if (g.isSample) throw new Error('Sample items are never stored in the closet.');
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO garments (id, data, created_at) VALUES (?, ?, ?)', [g.id, JSON.stringify(g), g.createdAt]);
}

export async function deleteGarment(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM garments WHERE id = ?', [id]);
}

export async function listOutfits(): Promise<SavedOutfit[]> {
  const db = await getDb();
  return parse<SavedOutfit>(await db.getAllAsync<{ data: string }>('SELECT data FROM outfits ORDER BY created_at DESC'));
}

export async function upsertOutfit(o: SavedOutfit): Promise<void> {
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO outfits (id, data, created_at) VALUES (?, ?, ?)', [o.id, JSON.stringify(o), o.createdAt]);
}

export async function deleteOutfit(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM outfits WHERE id = ?', [id]);
}

export async function loadSettings(): Promise<Settings> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM settings');
  const s: Settings = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    try {
      (s as unknown as Record<string, unknown>)[r.key] = JSON.parse(r.value);
    } catch {
      /* ignore malformed */
    }
  }
  s.body = { ...EMPTY_BODY, ...(s.body && typeof s.body === 'object' ? s.body : {}) };
  return s;
}

export async function saveSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, JSON.stringify(value)]);
}

export async function wipeAll(): Promise<void> {
  const db = await getDb();
  await db.execAsync('DELETE FROM garments; DELETE FROM outfits; DELETE FROM settings;');
}
