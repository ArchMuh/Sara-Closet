# Sara Closet

A photo-first wardrobe and outfit stylist for iOS and Android. Photograph a piece, check the suggestions, save it, and style it. No account, no barcode needed, and everything works offline.

Built with **Expo SDK 58 · React Native 0.88 · TypeScript · Expo Router · EAS Build**. One codebase, using a development build (not Expo Go).

---

## What's in the app

| Area | What it does |
|---|---|
| **Add a piece** | *Take photo* (the main action) or *Choose photo*. One-piece-at-a-time guidance, a framing guide, corner-drag crop and optional background removal. The original is always kept, so you can redo the crop later. Photos are stored under the app's documents folder, never just a cache. |
| **Suggestions** | On-device suggestions for type, main/accent colours, pattern and style. Formality and season are filled in only when the model is confident. Everything is editable. Brand, size, material and product ID are **never** guessed from a photo. |
| **Recognition** | Runs on the device through the local `modules/sara-vision` Expo module: Apple Vision on iOS, Google ML Kit on Android. Colours, pattern and photo quality are computed in JS from a thumbnail. It sits behind a replaceable `RecognitionProvider` interface (`src/services/recognition.ts`). If recognition is unavailable or fails, the review screen says so and you enter details yourself. There is no mock model. |
| **Style this piece / Build an outfit** | Optional occasion, weather (or a typed °C), coverage and *no heels* filters. Shows up to 3 genuinely different looks as a collage of your own photos, each with a one-sentence reason. Lock a piece, swap one piece, save a look, mark it worn. When the closet can't complete a look, you get the best partial outfit plus what's missing. |
| **Engine** | Local scoring (`src/core/engine.ts`). Constraints are enforced first; a dress replaces top + bottom; accessories are optional. No paid key is needed. An optional AI reranker hook (`src/core/rerank.ts`) can only reorder looks the engine made, and every item ID is checked against the closet. |
| **Barcode / price tag (optional)** | A small, skippable button on the review screen. Scans UPC/EAN with the camera, or reads the tag with OCR for brand, style code/SKU, colour and size, or you type the details. You can correct everything. |
| **Product lookup (off by default)** | Calls **your** lookup server (`/backend`): barcode database first, then an authorised retailer feed, then brand + style code + colour search. Results are labelled **Exact Match / Possible Match / Not Found** with a source link. You choose which details to import, and your photo stays the main image. |
| **Design** | Minimal black/white editorial UI with a SARA wordmark start screen. Today / Closet / Outfits / Settings, plus search and filters. Supports dark mode, screen-reader labels and 48 pt touch targets, and is Arabic/RTL-ready. The sample wardrobe is kept separate from your real closet. |
| **Privacy** | Photos, the closet and saved looks stay on the device. Nothing is uploaded. Lookup sends only the barcode or the tag fields you confirmed, and the API keys live on the server. Settings includes **Export all data** (JSON, photos embedded) and **Delete all data**. |

### Reliability cases handled

- **Camera permission denied:** the app explains why, offers *Allow* or *Open settings*, and lets you choose a photo instead.
- **Recognition unavailable or failed:** you can still save and enter details manually. *Save without a type* is allowed, and the piece shows as **Needs details**.
- **Unclear photo:** you see dark, overexposed, blurry or no-garment-found warnings, and can retake.
- **Lookup off, not configured, offline, failed or found nothing:** each case gets its own message, and the piece is never affected.
- **Broken image reference:** a "Photo missing" placeholder replaces the image, the details are kept, and you can replace the photo.
- **Abandoned add flow:** files are cleaned up. Orphaned photo folders are removed on the next launch.

---

## Project layout

```
src/app/            Expo Router screens: (tabs)/ today · closet · outfits · settings; add/ camera · photo · review · scan; item/[id]; look/[id]; style
src/core/           Pure TypeScript and unit-tested: taxonomy, colour analysis, suggestions, outfit engine, barcode/OCR parsing, match classification, rerank guard
src/services/       Device services: SQLite (db.ts), persistent photos, pixel reading, recognition, lookup client, export/delete-all
src/state/          App state (closet, looks, settings, theme, language) and the add-flow draft
src/ui/             Design system: theme, hairline icons, components, collage, splash + tab bar
src/i18n/           English + Arabic strings, RTL handling
src/sample/         Sample wardrobe (illustrations, never stored in your closet)
modules/sara-vision Local Expo module: labeling, OCR, background removal (Apple Vision / ML Kit)
backend/            Optional lookup server (Node, no dependencies) that holds provider keys
tools/              Asset generators (wordmark/icons, sample illustrations)
```

---

## Setup on Windows

You need **Node.js 20 LTS or newer** (https://nodejs.org) and **Git** (https://git-scm.com). You don't need Android Studio or Xcode: builds run in the cloud on EAS.

In **PowerShell**:

```powershell
git clone https://github.com/archmuh/sara-closet.git
cd sara-closet
npm install

# checks (no device needed)
npm test               # 72 unit tests: engine, recognition mapping, barcode/OCR, match rules, lookup client + server
npm run typecheck
npx expo lint
```

> Always add packages with `npx expo install <package>` so the versions match SDK 58.

### 1. Create a development build (do this once)

Sara uses its own native module (on-device vision), so **Expo Go can't run it**. Build a development client instead:

```powershell
npx eas-cli@latest login                # free Expo account
npx eas-cli@latest init                 # links the project and writes the EAS projectId into app.json
npx eas-cli@latest build -p android --profile development
```

When the build finishes, open the link or scan the QR code on your Android phone and install the APK. Then start the dev server on your PC:

```powershell
npm start                               # = expo start --dev-client
```

Open the **Sara Closet** dev app on the phone. It finds the server on the same Wi-Fi, or you can scan the QR code from the terminal. JS changes reload instantly. Rebuild only when native code or `app.json` plugins change.

### 2. Android preview APK (share with testers)

```powershell
npx eas-cli@latest build -p android --profile preview      # installable .apk
```

### 3. Android production (Google Play)

```powershell
npx eas-cli@latest build -p android --profile production   # .aab, versionCode auto-incremented
npx eas-cli@latest submit -p android --profile production  # needs a Play Console account + service-account key
```

---

## iOS: EAS cloud builds, TestFlight and the App Store (no Mac needed)

**Prerequisites you must have (I can't create these for you):**

1. **Apple Developer Program** membership: $99/year, at https://developer.apple.com/programs. A free Apple ID can't make device or TestFlight builds.
2. A unique **bundle identifier**. `app.json` uses `com.saracloset.app` as a placeholder; change `ios.bundleIdentifier` (and `android.package`) to one you own before the first build.
3. An **App Store Connect** app record for that bundle ID (https://appstoreconnect.apple.com → My Apps → +). EAS can create it on the first submit.

**Signing:** when EAS asks *"Generate a new Apple Distribution Certificate / Provisioning Profile?"*, answer **yes** and log in with your Apple ID. EAS stores the credentials. You don't need Keychain or Xcode.

```powershell
# Internal iOS preview on registered devices (ad hoc)
npx eas-cli@latest device:create                       # register each iPhone (opens a link on the phone)
npx eas-cli@latest build -p ios --profile development  # dev client for those iPhones
npx eas-cli@latest build -p ios --profile preview      # standalone ad-hoc build for those iPhones

# TestFlight
npx eas-cli@latest build -p ios --profile production
npx eas-cli@latest submit -p ios --latest              # uploads to App Store Connect → TestFlight
```

After the upload, Apple processes the build (usually 10–30 minutes). Then, in App Store Connect → TestFlight:

- Add **internal testers**: up to 100 people in your team, with no review.
- **External testers** need a short Beta App Review.

`ITSAppUsesNonExemptEncryption` is already set to `false`, so builds don't wait on the export-compliance question.

**Before App Store review:**

- **App Privacy:** answer "Data not collected". Photos and the closet stay on the device. If you turn on lookup, the barcode or tag text goes only to **your** server; declare that if your server logs it.
- **Screenshots:** 6.7" and 6.5" iPhone sizes.
- **Description:** describe only what the build actually does.
- **Minimum iOS:** 16.4. Background removal (subject lifting) needs **iOS 17+**; on iOS 16 the button is hidden and crop still works.

---

## Over-the-air (OTA) updates: change the app without rebuilding

The app includes `expo-updates`. Builds check for an update **on every launch**, download it in the background and apply it on the next launch. Settings → *App updates* also has **Check for updates** and **Restart now**. This works for EAS builds and for the unsigned CI IPA/APK you sign yourself.

**One-time setup:**

```powershell
npx eas-cli@latest login
npx eas-cli@latest init            # writes expo.extra.eas.projectId into app.json; commit it
```

If you prefer, put the project ID in the GitHub repository variable `EAS_PROJECT_ID` instead (Settings → Secrets and variables → Actions → Variables). Then make **one new build**: builds made before the project ID existed can't receive updates.

**Ship an update (no new build):**

```powershell
npx eas-cli@latest update --channel preview --message "what changed"
```

- The CI IPA/APK and `--profile preview` builds listen on the `preview` channel; `--profile production` builds listen on `production`.
- OTA updates can change JavaScript, screens, styling, strings and images.
- They **cannot** change native code: new native packages, `app.json` plugins or permissions, icon/splash, or `modules/sara-vision`. For those, bump `version` in `app.json` and make a new build. Updates only reach builds with the same `version` (`runtimeVersion` policy `appVersion`).
- App Store rules allow OTA bug fixes and improvements, but not changes to the app's core purpose.

## Optional product lookup server

The app never contains provider keys. Run the proxy anywhere Node 20+ runs: Render, Fly.io, Railway, a VPS, or Cloud Run.

```powershell
cd backend
copy .env.example .env      # fill in keys you actually have
node src/start.js           # http://localhost:8787  (GET /v1/health, POST /v1/lookup)
```

Then, in the app, go to **Settings → Product lookup**:

1. Turn it on.
2. Enter your server's **HTTPS** URL.
3. Tap **Test connection**.

You can also bake in a default URL at build time with `EXPO_PUBLIC_LOOKUP_URL` (it isn't a secret).

The server returns raw candidates only. **The app does the Exact / Possible / Not Found classification itself** (`src/core/match.ts`), so a server can't promote a web result to "exact":

- **Exact** requires either:
  - a GTIN match from a barcode database or retailer feed with no colour/size/brand conflict, or
  - a retailer-feed match on brand **and** exact style code.
- **Web search** results are at most *possible*.
- Two different "exact" products for one code are downgraded to *possible*.

---

## External dependencies and what's not included

| Dependency | Status / what you need |
|---|---|
| **Expo account** | Free. Needed for EAS Build and Submit. |
| **Apple Developer Program** | $99/yr. Needed for any iOS device build, TestFlight and the App Store. |
| **Google Play Console** | $25 one-time. Needed for Play distribution; a service-account JSON is needed for `eas submit`. |
| **Apple Vision** (iOS) | Built in, on-device. Classification and OCR work on iOS 16.4+; background removal needs iOS 17+. |
| **Google ML Kit** (Android) | Labeling and OCR models are bundled and work offline. **Subject segmentation is a beta Play-services API**: the model downloads on first use, and it's unavailable on devices without Google Play services. When it's unavailable, the app hides background removal. |
| **UPCitemdb** | Without a key, the server uses the free *trial* endpoint, which is heavily rate-limited (test use only). Production needs a paid key. Coverage of fashion barcodes is partial. |
| **Retailer / brand feed** | You need a feed you're **authorised** to use, such as an affiliate network or brand partnership. Put it in a JSON file and set `RETAILER_FEED_FILE`. None is bundled. |
| **Search provider** | A Google Programmable Search Engine adapter is included. Check Google's current availability and terms for the Custom Search JSON API before relying on it. Other providers can be added in `backend/src/providers/`. |
| **Optional AI reranker** | Only the guarded interface is included. No model or API is called by default. |

Nothing in the app fakes a lookup result or a recognition result. If a provider isn't configured, the UI says so.

---

## Verification status (what I actually ran)

Run in the cloud dev container (Linux, no phone or emulator: the container has no KVM):

- ✅ `npm test`: 72 tests passing (outfit engine, suggestion mapping, colour analysis, GTIN/UPC-E, tag OCR parsing, match classification, rerank guard, lookup client, lookup server).
- ✅ `npx tsc --noEmit`: no errors.
- ✅ `npx expo lint`: no errors or warnings.
- ✅ `npx expo export --platform android`: the JS bundle builds.
- ⏳ Android release APK (`expo prebuild` + `gradlew assembleRelease`): see "Android APK build" below.
- ❌ **Not run:** EAS cloud builds, any iOS build, and running the app on a physical device. These need your Expo/Apple accounts and a phone. The iOS Swift module (`modules/sara-vision/ios`) has not been compiled.

---

## Brand assets

`python tools/generate-brand.py` regenerates `assets/brand/*`: the wordmark, app icon, adaptive icon and splash preview. The wordmark uses **Bodoni Moda** (SIL Open Font License); the UI uses **Inter** (OFL).

The overlapping SARA layout imitates a well-known fashion brand's logo style. Have it checked for trademark or "confusing similarity" concerns before publishing, since store review can flag look-alike branding.
