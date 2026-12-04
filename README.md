# Sara Closet

A photo-first AI wardrobe stylist for iOS and Android. You photograph your clothes; Sara catalogues them, turns them into clean studio product shots, and builds outfits from them. It explains each outfit and can show it on a model or on you.

- **App:** Expo SDK 58 · React Native 0.88 · TypeScript · Expo Router · SQLite · EAS Build and EAS Update. Built as a development build (with a custom native module), not for Expo Go.
- **Server:** a small Node server with zero dependencies, deployed on Vercel. It holds every secret key and calls Google Gemini and the barcode providers.
- **Principles:**
  - Photos stay on the device unless the user turns AI photos on.
  - The app sends only the minimum data needed.
  - No secret key ever ships in the app.
  - The app works offline.
  - Nothing mocked or guessed is presented as a real result.

---

## Contents

1. [Feature overview](#1-feature-overview)
2. [Architecture](#2-architecture)
3. [The outfit engine](#3-the-outfit-engine)
4. [AI features (server + Gemini)](#4-ai-features-server--gemini)
5. [Barcode and price-tag lookup](#5-barcode-and-price-tag-lookup)
6. [Subscriptions and credits (StoreKit)](#6-subscriptions-and-credits-storekit)
7. [Privacy and security](#7-privacy-and-security)
8. [Project layout](#8-project-layout)
9. [Running, testing and building](#9-running-testing-and-building)
10. [Server deployment](#10-server-deployment)
11. [Costs](#11-costs)
12. [Verification status](#12-verification-status)
13. [Known limitations and open items](#13-known-limitations-and-open-items)

---

## 1. Feature overview

| Area | What it does |
|---|---|
| **Add pieces** | Take or choose a photo. With AI on, the photo is first scanned for pieces. If there's one, its details are filled in automatically. If there are several (an outfit photo or a flat-lay), boxes appear on the photo: tap one, **Add all**, or keep the whole photo. You can crop with drag handles, remove the background on-device, and the original photo is always kept. |
| **Automatic tagging** | The AI scan (`/v1/analyze`) returns a shop-style name, type, main and accent colours, pattern, styles, seasons, **fabric** (linen, silk, cotton, wool, denim, leather… 22 fabrics) and a short **cut note**, e.g. "hip-length front, longer curved back hem". Without AI, on-device recognition (Apple Vision / ML Kit, via `modules/sara-vision`) suggests the type, and colours and pattern are computed in JS. Everything stays editable. |
| **AI studio photo** | Turns a phone photo into a white-background e-commerce product shot (ghost mannequin for clothes, a three-quarter view for shoes and bags). The prompt puts the **silhouette first**: exact length, hem shape (longer back, high-low, asymmetric) and proportions. It also carries a strict **"same physical item"** rule: no invented or removed straps, hardware, logos or pockets. The cut note and fabric are passed in. If the AI shot fails, the app falls back to an on-device cut-out, then to the cropped original. **New studio photo** redoes a shot later from the kept original. |
| **Outfit suggestions** | A local, deterministic engine (no network, no cost). You can filter by occasion, weather (band or typed °C), coverage and *no heels*. It shows up to **50** genuinely different outfits, 10 at a time with **Show more**. Each comes with a one-sentence reason. You can lock a piece, swap one piece, save a look or mark it worn. When a look can't be completed, it shows the best partial outfit and what's missing. See [§3](#3-the-outfit-engine). |
| **Proven look formulas** | 24 well-known outfit formulas, such as the Parisian stripes with jeans, the off-duty leather jacket, quiet-luxury knits, silk with denim, summer linen, and trench with denim. Outfits that follow one score higher and name it. |
| **Fabric matching** | Fabric changes warmth, formality and pairing. Clashes (linen with wool, satin with fleece, denim on denim) are penalised hard, and classic mixes (silk with denim, cashmere with leather) are rewarded. Linen is never paired with wool, not even under a coat. |
| **AI stylist pass** | **Ask the AI stylist** sends the top 20 outfits as text tags only (no photos, no closet IDs) to `/v1/stylist`. Gemini re-ranks them like a stylist would (colour, fabric compatibility, silhouette balance, formality, proven formulas) and adds a one-line note to each, in English or Arabic, e.g. "Mixing linen with wool is a fabric mismatch; swap the linen shirt for a crisp cotton poplin." The app accepts only the IDs it sent, and can only reorder looks the engine built. ≈ $0.001, no image credits. |
| **Inspiration** | **Similar looks on Pinterest** opens a Pinterest search for the outfit's combination (e.g. "white linen shirt beige trousers loafers outfit"). Only those words leave the phone. |
| **See it on a model** | Generates one full-length photo of a model (woman or man) wearing every piece of the outfit, including the bag, shoes and accessories. The prompt has rules for layering (top under, jacket outermost, worn open), keeping pieces separate (never merged), **true real-world sizes** (product photos are cropped, so size is judged from details) and the exact-copy rule. |
| **See it on me** | The same, on the user. It requires one face close-up plus up to two full-body photos, so the face, body shape, weight and skin tone are kept. Consent is shown before the photos are sent. It uses the higher-fidelity image model. |
| **Change the outfit on the photo** | Under the try-on photo, **In this photo** lists every piece. **Change** swaps one for another piece from the wardrobe (e.g. other trousers or shoes), × takes off a shoe, layer or accessory, and **Add or swap a piece** adds a belt, bag, cap, hat or jewellery (up to 4 accessories). **Update** edits the existing photo through `/v1/tryon/edit`: same person, pose and background, and only the listed pieces change. **Make a new photo instead** regenerates the whole photo. Saved looks keep the extra accessories. |
| **Your measurements** | Offered once on first launch, and always available in Settings and on the try-on screen. Height, weight, chest, waist, hips, shoulder width and inseam (cm/kg or in/lb, including 5'10 for height) plus a body type. Each field has a **?** with how to measure it. They're turned into one line, e.g. "178 cm tall, 84 kg, waist 92 cm; athletic build; a moderately defined waist", which is sent with a try-on so the model or the user is built to those proportions and not idealised. Always used for "On me"; used for the Woman/Man model unless switched off. Stored only on the phone. |
| **Barcode and price tags** | Scan a UPC/EAN/ITF-14 barcode or read the tag text, then the product card shows the image and price. **Add to wardrobe** is one tap. Zara/Stradivarius/Bershka/Pull&Bear/Massimo Dutti/Oysho in-store **ITF-14** codes are decoded into the article reference (e.g. `6704/441/010`) and size. **Find on {brand}** then searches the brand's own site. See [§5](#5-barcode-and-price-tag-lookup). |
| **Plans** | A StoreKit subscription (Plus monthly/yearly) and credit packs for AI images. The Plans screen shows usage and estimated cost. **Currently unlimited for testing** (`TESTING_UNLIMITED = true`). |
| **Design and languages** | Minimal black/white editorial UI with a SARA wordmark. Tabs: Today / Closet / Outfits / Settings. English and Arabic (RTL), dark mode, screen-reader labels and 48 pt targets. |
| **Data control** | **Export all data** (one JSON file with the photos embedded) and **Delete all data**. A sample wardrobe is available for trying the app and is kept separate from the real closet. |

---

## 2. Architecture

```
┌──────────────────────────── Phone (Expo app) ────────────────────────────┐
│  src/app (screens)  →  src/state (closet, draft, wallet)                 │
│        │                    │                                            │
│        ▼                    ▼                                            │
│  src/core  — pure TS, unit-tested: engine, rules, looks, material,       │
│              taxonomy, colour, tag/barcode parsing, detect, billing      │
│        │                                                                 │
│  src/services — SQLite, photo files, on-device vision, lookup client,    │
│                 AI client, StoreKit (expo-iap), export/delete            │
└──────────┬───────────────────────────────────────────────────────────────┘
           │ HTTPS, only when the user turns a feature on
           ▼                                   header x-sara-access: <access code>
┌──────────── Sara server (backend/, Node, Vercel) ─────────────┐
│ GET  /v1/health   status + which providers are configured     │
│ POST /v1/lookup   barcode DB → retailer feed → search         │
│ POST /v1/analyze  find + tag pieces in a photo (Gemini text)  │
│ POST /v1/studio   product shot (Gemini image)                 │
│ POST /v1/tryon    outfit on a model / on the user             │
│ POST /v1/tryon/edit change pieces on a try-on photo           │
│ POST /v1/stylist  re-rank outfits + notes (text only)         │
│ Rate limits per IP, input validation, keys only in env vars   │
└──────────┬────────────────────────────────────────────────────┘
           ▼
   Google Gemini API · UPCitemdb · (optional) retailer feed / Google CSE
```

- **Storage:**
  - SQLite (`expo-sqlite`) holds the `garments`, `outfits` and `settings` tables as JSON rows.
  - Photos are files under the app's documents folder: original, crop, cut-out, AI shot and display image per piece.
- **Updates:** `expo-updates` checks on launch. The `runtimeVersion` policy is `appVersion`, so a JS-only change ships with EAS Update and reaches every build with the same app version.
- **Native code:**
  - `modules/sara-vision`: a local Expo module for labeling, OCR and background removal (Apple Vision on iOS, ML Kit on Android).
  - `expo-iap` for StoreKit and Play Billing.
  - `plugins/`: config plugins for ML Kit dependencies and localized permission strings.

---

## 3. The outfit engine

`src/core/engine.ts`, tuned in `src/core/rules.ts`. It is deterministic, offline and free.

1. **Hard constraints:** occasion formality range, weather (warmth caps, excluded types), coverage, no heels, exclusions. Locked pieces are always kept, with a warning if they break a constraint.
2. **Cores:** top + bottom pairs, or a dress, which replaces both. The top 80 cores go on to completion.
3. **Completion:** shoes, a layer (required in the cold, optional in mild weather) and an optional accessory.
4. **Scoring:**
   - **Pair score** = a weighted mix of colour harmony (3), pattern (2), formality distance (2), style overlap (1) and **fabric compatibility (2)**. Fabric counts only when both fabrics are known.
   - **Outfit score** = 0.6 × pairs + 0.2 × occasion fit + 0.2 × weather fit + bonuses − penalties.
   - **Penalties:** extra colours, extra patterns, recently worn, an off-season fabric (−0.12 each), a **fabric clash** (−0.15 per clashing pair).
   - **Bonuses:** a layer in cool weather, following a **look formula** (+0.05).
5. **Diversity:** up to 50 outfits that genuinely differ from each other.
6. **Validation:** every returned item ID is checked against the closet.
7. **Reasons** (`Reason` codes rendered in `src/ui/outfit.tsx`): `lookFormula`, `neutralBase`, `tonal`, `complementary`, `analogous`, `allNeutral`, `singlePattern`, `layered`, `weatherFit`, `occasionFit`, `fabricPair`, `fabricWeather`, `styleMatch`, `dressLed`. The two strongest form the sentence.

**Fabrics** (`src/core/material.ts`):
- Each fabric has a warmth shift, a formality shift, a texture, a weight (light/mid/heavy) and a register (luxe/everyday/casual).
- `materialOf()` reads free text, including compositions ("55% linen 45% cotton": the largest share wins), French/Spanish tag words and Arabic.

**Look formulas** (`src/core/looks.ts`):
- Each is a set of slot rules (subcategory, fabric, colour, pattern, neutral/colour).
- They are written as style archetypes and deliberately don't use real people's names or photos.

**AI stylist pass** (`src/core/stylist.ts`, `/v1/stylist`): on request, the engine's top 20 outfits are described as tags and re-ranked by Gemini with a note per outfit. The guarded hook in `src/core/rerank.ts` applies it: it can only reorder outfits the engine produced, unknown or duplicate IDs are ignored, and every item ID is validated against the closet. Swapping a piece keeps the look in its ranked place and drops the now-outdated note.

---

## 4. AI features (server + Gemini)

AI is **off by default**. The user turns on *AI photos* in Settings and enters the server URL and access code.

| Feature | Route | Model (default) | Sent from the phone | Approx. cost |
|---|---|---|---|---|
| AI stylist pass | `/v1/stylist` | `gemini-3.1-flash-lite` | tags of ≤ 20 outfits (text only) | ≈ $0.001 |
| Find and tag pieces | `/v1/analyze` | `gemini-3.1-flash-lite` | one photo (resized) + the app's tag vocabulary | ≈ $0.001 |
| Studio product shot | `/v1/studio` | `gemini-3.1-flash-lite-image` | one photo, name, cut note, fabric | ≈ $0.034 |
| Outfit on a model | `/v1/tryon` | `gemini-3.1-flash-image` | each piece's photo + a short label | ≈ $0.07 |
| Change pieces on a try-on | `/v1/tryon/edit` | `gemini-3.1-flash-image` | the current photo (1280 px), face close-up for "On me", each new piece | ≈ $0.07 |
| Outfit on me | `/v1/tryon` (`person: "me"`) | `gemini-3.1-flash-image` | face close-up (1024 px), ≤ 2 body photos (1536 px), the pieces | ≈ $0.07 |

- **Model choice:** models are set by the env vars `GEMINI_IMAGE_MODEL`, `GEMINI_TEXT_MODEL` and `GEMINI_IDENTITY_MODEL`. Try-on uses the higher-fidelity model because, in side-by-side tests, the lite model dropped or invented small details such as bag hardware and handles. `gemini-3-pro-image` (≈ 13¢) is the stronger option if identity or detail still falls short.
- **Prompts:** all in `backend/src/prompts.js`, unit-tested. User-supplied labels are stripped of characters that could inject instructions.
- **Validation:** the server checks images (JPEG/PNG/WebP, base64) and limits the number of items. The app validates the detection JSON against its own vocabulary (`src/core/detect.ts`), so anything off-list is dropped.
- **Charging:** credits are charged in the app only after a successful image (`src/state/billing.ts`).

---

## 5. Barcode and price-tag lookup

- **Free and on by default:** only the barcode number is sent. Photos never are.
  - **Without a server:** the app queries the free UPCitemdb trial endpoint directly.
  - **With the Sara server:** the server tries a barcode database (UPCitemdb), then an authorised retailer feed (`RETAILER_FEED_FILE`, optional), then search (Google Programmable Search, optional).
- **Results:** the product image and price come through when the database has them.
- **Classification happens in the app**, not on the server (`src/core/match.ts`): **Exact / Possible / Not found**.
  - *Exact* needs a GTIN match with no colour, size or brand conflict, or a feed match on brand + exact style code.
  - Web results are at most *possible*.
  - Two different "exact" products are downgraded.
- **Tag reading** (`src/core/tag.ts`):
  - OCR text is parsed for brand (including from the website printed on the tag), style code, colour, size and price. Currencies are matched as standalone words only (AED, DHS, SR, LE, EGP, €, $…).
- **Inditex in-store ITF-14 codes:**
  - Format: `0 · model(4) · quality(3) · colour(3) · size(2) · check`, e.g. `06704441010027` → `6704/441/010`, size S.
  - These codes are not in any public product database. The app still checks the databases, then offers **Find on {brand}**: a `site:stradivarius.com "6704/441"` search opened in the in-app browser.
  - Automatic matching against brand websites is **not** implemented. It would mean automatically pulling data from those sites, which they don't permit; it is a product decision.

---

## 6. Subscriptions and credits (StoreKit)

`src/core/billing.ts` (pure, tested), `src/state/billing.ts`, `src/services/store.ts` (`expo-iap`, loaded lazily so older builds don't crash), `src/app/plans.tsx`.

- **Products:**
  - Subscriptions: `sara.plus.monthly`, `sara.plus.yearly`.
  - Credit packs: `sara.credits.20`, `sara.credits.60` (consumable).
- **Allowance:** 5 free trial AI images, then Plus includes 30 per month (the allowance resets monthly; unused images do not carry over). Packs add credits (no expiry in the current code).
- **Always free:** the closet, outfit engine, barcode lookup, on-device vision, export and delete.
- **`TESTING_UNLIMITED = true`:** every user currently has unlimited AI images. Set it to `false` before release.
- **Not done yet:**
  - The products must be created in App Store Connect (and Play Console).
  - StoreKit needs a new native build.
  - The server does not yet verify receipts or credits, so credit enforcement is client-side only. Add server-side verification before real charging.

---

## 7. Privacy and security

- **On the device:** photos, the closet, looks and settings. Export and delete-all are in Settings.
- **AI photos (opt-in):** sends only the photos needed for that action, plus short text labels, to the user's own Sara server, which forwards them to Google Gemini. "On me" shows a consent dialog first.
- **Lookup:** sends only the barcode or the tag fields the user confirmed.
- **Secrets:** API keys exist only as server environment variables (`GEMINI_API_KEY`, `UPCITEMDB_KEY`, `GOOGLE_CSE_KEY`). `SARA_ACCESS_CODE` gates the AI routes, so a leaked URL can't spend the quota. Rate limits: 30 requests per minute per IP by default; 8 AI images per minute per IP (analyze gets 4×).
- **Untrusted model output:** detection JSON, rerank output and lookup candidates are all validated against the app's vocabulary and closet.
- **App Store privacy answers:** if AI photos are used, declare that photos are sent to a third-party processor (Google) for the requested feature and not kept by the app's server. Check Google's API data terms for the tier used.

---

## 8. Project layout

```
src/app/                Expo Router screens
  (tabs)/               index (Today) · closet · outfits · settings
  add/                  index · camera · photo (crop, detect, studio) · review · scan (barcode/tag)
  item/[id].tsx         piece details, edit, delete, new studio photo
  look/[id].tsx         saved look
  style.tsx             outfit builder (filters, 50 looks, swap/lock, Pinterest)
  tryon.tsx             on a model / on me, change pieces on the photo
  measurements.tsx      body measurements with how-to-measure help
  plans.tsx             subscription, credits, usage
src/core/               pure TypeScript, unit-tested
  engine.ts rules.ts    outfit engine and its tunable rules
  looks.ts              proven outfit formulas
  material.ts           fabrics: reading, compatibility, weather
  taxonomy.ts color.ts  types, colours, patterns, styles
  detect.ts             AI detection → app tags (validation)
  tag.ts match.ts       barcode/GTIN/ITF-14, tag OCR parsing, match classification
  suggestions.ts        on-device label → type mapping
  stylist.ts rerank.ts  AI stylist request/response mapping; guarded rerank
  billing.ts            wallet maths
src/services/           db (SQLite) · photos (files, crop, resize) · recognition · lookup · ai · store (IAP) · dataio
src/state/              app state, add-flow draft, wallet
src/ui/                 theme, components, icons, outfit collage + reason sentences
src/i18n/               en.ts, ar.ts (Arabic falls back to English per key)
src/sample/             sample wardrobe
modules/sara-vision/    local native module (Swift + Kotlin)
plugins/                Expo config plugins
backend/
  src/server.js         routes, rate limits, validation
  src/prompts.js        every AI prompt + detection schema
  src/providers/        gemini.js · upcitemdb.js · feed.js · search.js
  src/validate.js       candidate sanitising
  api/index.js          Vercel entry · vercel.json rewrites /v1/* → api
  __tests__/            server tests (fake providers, no network)
.github/workflows/test-builds.yml   CI: unsigned iOS IPA (macOS) + Android APK
.eas/build/ios-unsigned.yml         EAS custom build for the unsigned IPA
tools/                  brand and sample image generators (Python)
```

---

## 9. Running, testing and building

Requirements: Node 20+ (the server targets Node 22), Git, and a free Expo account. Xcode and Android Studio are not needed; builds run on EAS or CI.

```bash
npm install                 # add packages only with: npx expo install <pkg>
npm test                    # app + server unit tests (Jest)
npx tsc --noEmit            # typecheck
npx expo lint               # lint
(cd backend && npx jest)    # server tests on their own
npx expo-doctor             # dependency check (needs network)
```

**Development build** (required because of the native module):

```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile development   # or -p ios after registering devices
npm start                                                   # expo start --dev-client
```

**Build profiles** (`eas.json`):

| Profile | Use |
|---|---|
| `development` / `development-simulator` | dev client |
| `preview` | internal APK / ad-hoc iOS |
| `ios-unsigned` | unsigned IPA (custom build, channel `preview`) for sideloading |
| `production` | store builds (AAB, auto-incremented versions) |

**Over-the-air updates** (JS-only changes):

```bash
npx eas-cli@latest update --branch preview --environment preview --message "what changed"
```

- Builds on the `preview` channel pick the update up on the next launch, and apply it on the launch after.
- A **new build** is needed when native code, plugins, permissions, icon or splash change. Bump `version` in `app.json` when that happens.
- `expo-iap` was added after the current IPA, so StoreKit needs a new build.

**Store release checklist:**
- Replace the placeholder `com.saracloset.app` bundle ID and package name.
- Set `TESTING_UNLIMITED = false`.
- Create the IAP products.
- Add server-side receipt verification.
- Fill in App Privacy.
- Review the wordmark for trademark look-alike risk: its overlapping-letters style resembles a well-known fashion logo.

---

## 10. Server deployment

The server is zero-dependency Node. It auto-deploys to Vercel from this repo (`backend/`). It can also run anywhere with `node backend/src/start.js` (port 8787).

| Env var | Purpose |
|---|---|
| `GEMINI_API_KEY` | Google AI Studio key. Empty = AI routes off |
| `GEMINI_IMAGE_MODEL` / `GEMINI_TEXT_MODEL` / `GEMINI_IDENTITY_MODEL` | model overrides (defaults in §4) |
| `SARA_ACCESS_CODE` | passphrase the app must send (strongly recommended) |
| `IMAGE_RATE_LIMIT_PER_MIN` / `RATE_LIMIT_PER_MIN` | per-IP limits (8 / 30) |
| `UPCITEMDB_KEY`, `UPCITEMDB_KEY_TYPE` | paid barcode DB key (empty = free trial endpoint) |
| `RETAILER_FEED_FILE` | an authorised product feed (JSON) |
| `GOOGLE_CSE_KEY`, `GOOGLE_CSE_ID` | optional style-code search |

See `backend/.env.example`. Never commit `.env`. In the app, Settings → *Sara server URL* and *Access code*, then **Test connection**.

---

## 11. Costs

- **Free on every plan:** the closet, outfit engine, look formulas, fabric matching, barcode lookup (trial endpoint) and on-device vision.
- **Per AI image:** about $0.034 (studio, lite model) or about $0.07 (try-on, higher-fidelity model). Measured: a try-on returns about 1,120 image output tokens at 848×1264, so the cost is driven by output tokens, not by how many photos are sent. Tagging a photo or a stylist pass costs about $0.001.
- **Example:** building a 300-piece closet with studio shots costs about $10. A further 100 try-on looks cost about $7.
- Exact prices depend on Google's current Gemini pricing. Check them before setting plan prices.

---

## 12. Verification status

These were run in a Linux cloud container, with no phone, emulator or simulator:

- ✅ `npm test`: **142 app tests** (engine, looks, fabrics, outfit editing, measurements, AI stylist mapping, detection mapping, barcode/ITF-14/OCR parsing, match rules, billing, lookup client).
- ✅ Server tests: **30** (routes, auth, rate limits, prompts, edit route, measurements, validation).
- ✅ `npx tsc --noEmit` and `npx expo lint`: clean.
- ✅ EAS Update publishes to the `preview` branch.
- ✅ The live server responds (auth enforced). `/v1/lookup` returns product image and price.
- ✅ Live Gemini checks done during development:
  - **Detection:** fabric read correctly on test photos (cotton shirt, wool trousers, knit sweater, fleece hoodie, denim jeans, leather sneakers, linen jacket).
  - **Studio shot:** kept a jacket's longer curved back hem.
  - **AI stylist:** ranked silk + denim first and flagged linen + wool and a heavy wool blazer in warm weather, with concrete fixes (English and Arabic, under 2.5 s).
  - **Model choice:** the higher-fidelity model kept a bag's handles and hardware where the lite model didn't.
  - **On me:** a face close-up improved identity.
- ⚠️ Not yet live-tested against Gemini: the photo edit (`/v1/tryon/edit`) and the measurements line in try-on prompts. Both are covered by unit tests only.
- ⚠️ Some live tests used AI-generated test photos, not real user photos.
- ❌ Not verified here: the app running on a physical device after the latest updates (it is tested on the owner's iPhone via OTA), StoreKit purchases, and Android Play Billing.

---

## 13. Known limitations and open items

- **Credits are unlimited** (`TESTING_UNLIMITED`). Credits aren't verified on the server.
- **Inditex in-store codes** can't be matched automatically; the user searches the brand's site. Fashion coverage in free barcode databases is partial.
- **Fabric from a photo is an estimate.** Look-alikes (viscose vs silk, polyester vs satin) can be confused, so it stays editable. A care-label composition typed in or read by OCR wins.
- **Image models can still drift** on small details. The prompts and model choice reduce it but can't guarantee it. **New studio photo** and **Make another** regenerate.
- **Old pieces** saved before the fabric and cut-note feature have no cut note until they're re-scanned.
- **Pinterest** is opened in the browser; the app doesn't pull pins. That needs Pinterest API approval and isn't allowed for this use.
- **Celebrity looks** are captured as generic formulas, not named people.
- **Release blockers:** the bundle IDs are placeholders, the IAP products don't exist yet, and the wordmark needs a trademark review.
