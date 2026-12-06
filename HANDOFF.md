# Sara Closet — session handoff

Notes to continue this work in a new session or tool. `README.md` is the full project overview (features, architecture, engine, AI, costs); this file covers where things stand, how to ship, the rules agreed with the owner, and what to do next.

Last updated: 2026-12-04 · branch `claude/optimistic-wozniak-uo5r3z` (earlier work: `claude/beautiful-thompson-rzg3m9`)

---

## 1. Working rules (from the owner)

- **Branch:** commit and push only to the session's branch (now `claude/optimistic-wozniak-uo5r3z`). Do **not** open pull requests unless asked.
- **README.md:** do not edit it unless the owner asks.
- **Arabic:** skip Arabic strings for now (testing in English). Missing Arabic keys fall back to English automatically.
- **Checks before saying "done":** run them chained with `&&` and never claim a check passed without running it:
  ```bash
  npx tsc --noEmit && npx expo lint && npx jest && (cd backend && npx jest)
  ```
- **Honesty:** never present mock or guessed results as real. Say clearly what was live-tested and what was only unit-tested.
- **Privacy:** photos stay on the phone unless the user opts in to AI photos; send only what each action needs. Keep export and delete-all.
- **Secrets:** never put API keys in the app or repo. The Gemini key exists only as the Vercel env var `GEMINI_API_KEY`. Never ask the owner to paste keys into chat; keys go into the environment's Network secrets.
- **Third-party uploads:** do not send person photos to outside services (for example, public Hugging Face demos) without the owner's explicit OK.
- **Brand sites:** do not scrape Inditex (Zara, Stradivarius…) pages without the owner explicitly accepting the risk. **2026-12-06: the owner accepted the risk for reading the one product page a tag's QR code opens, from the phone, when the user scans it.** Nothing broader (no crawling, no server-side scraping, no internal Zara APIs).
- **Cost:** keep AI cheap. `TESTING_UNLIMITED = true` in `src/core/billing.ts` (unlimited credits while testing).
- **Expo:** SDK 58. Read versioned docs before touching Expo APIs (see `AGENTS.md`). Install packages with `npx expo install`.

## 2. How to ship

**App (over-the-air to the owner's iPhone):**
```bash
EXPO_TOKEN=${EXPO_TOKEN:-dummy} npx -y eas-cli@latest update --branch preview --environment preview --message "..." --non-interactive
```
It sometimes fails with "GraphQL request failed", so retry up to 4 times. The owner closes and reopens the app twice to load it. The Expo token is a network secret on the cloud environment (host `api.expo.dev`).

**Server:** Vercel deploys `backend/` from the branch `claude/beautiful-thompson-rzg3m9` (its production branch) to `https://sara-closet-backend-eight.vercel.app`. The owner allowed pushing there (2026-12-06): push the session branch to it as a fast-forward (`git push origin HEAD:claude/beautiful-thompson-rzg3m9`); merge first if it has commits you don't, never force.

**App version / OTA:** the app is **1.1.0** (adds react-native-webview). runtimeVersion follows the app version, so OTA updates now reach only 1.1.0 installs; the owner must install the 1.1.0 IPA (EAS build 791c55b6, profile `ios-unsigned`, sideloaded). Any new native module → bump `version` in app.json and build again. All `/v1/*` routes need the `x-sara-access` header (access code).

## 3. What was done in this conversation (newest first)

| Commit | Change |
|---|---|
| (latest) | **In-app browser for shop pages + server live.** `react-native-webview` 14.0.1; `src/ui/shopPageReader.tsx` opens the QR's product page in a small visible WebView (incognito, top-level navigation limited to shop sites) when the plain fetch gets a bot check, injects a script that waits for JSON-LD/meta or h1 + large images + price, and `productFromBrowser` (`core/productPage.ts`) turns it into the candidate. Not tried on a phone yet (needs the 1.1.0 build). Merged the production branch's separate commit a003914 (an `/outfit-board` duplicate of `/board`): kept `/board`, took its `pixels.ts` temp-file cleanup. **Gemini search finding:** with this key no Gemini model runs Google Search (no groundingMetadata on gemini-3.1-flash-lite, 3.5-flash, 3-flash-preview, 3.5-flash-lite; 2.5-flash retired), so web search returns nothing; the made-up links are correctly dropped. `/v1/lookup` returns `searchInfo` counts for diagnosis. Likely needs grounding enabled on the Google AI key's plan, or Google CSE keys. |
| earlier | **Fabric rules + hairstyles.** `material.ts`: new fabrics fur, shearling, down, sweat, crochet, raffia, mesh; `season` (summer-only / winter-only); `hardFabricClash` (summer-only with winter-only = never, e.g. linen + fur; plus a NEVER list like satin + fleece, fur + puffer); `materialFor` reads the fabric from material → name → type (jeans = denim, puffer = down). `materialOf` treats "faux fur/leather" as the look. Engine: `hardClash` filters cores, shoes, layers, accessories and swaps; `evaluateOutfit` warns `fabricClash`. AI stylist prompt: fabrics first (weight, season, register), returns `clash` (vetoed looks hidden if others remain) and `hair` per look. `src/core/hair.ts` `pickHair`: neckline → hat/hood → occasion → weather → mood; short-hair versions; hijab mode with colour from the look. Settings → Your body → "Hair with each look". Gemini try-on sends `hair` (server `hairRule`); FASHN and Update don't use it yet. Server parts (stylist veto/hair, try-on hair) need the backend deploy. |
| earlier | **Zara tag QR → product page.** The scanner reads QR codes too (`'qr'` in barcodeTypes). A QR link on an Inditex site (`shopLink`, `src/core/productPage.ts`) is fetched from the phone (`src/services/productPage.ts`, Safari UA, 15 s) and parsed from schema.org Product JSON-LD, else Open Graph / product meta tags: name, first photo, price, colour, fabric. Article from the link (`-p07844577.html` → 7844/577); "exact" when it matches the tag barcode's article, else "possible". Size always from the tag barcode. Camera stays open until both codes are read. Blocked page / no data → banner with "Open the page". Parser tested on synthetic pages only; Real test 2026-12-06: the tag QR is `http://www.zara.com/qr/<13 digits>` → 301 to `…/stand-up-collar-bomber-jacket-p07843577.html?v1=…`, which answers with an **Akamai bot-check page** (no product data) to a plain request. So `productFromUrl` now fills name + article from the link (`kind: 'partial'`, no photo/price). Getting the photo needs a real browser engine (react-native-webview → new EAS build); do not try to solve the challenge in code. |
| earlier | **Style-code web search without Google CSE keys.** `backend/src/providers/geminiSearch.js`: Gemini (`gemini-3.1-flash-lite`, override `GEMINI_SEARCH_MODEL`) with the `google_search` grounding tool, using the existing `GEMINI_API_KEY`. Used only when `GOOGLE_CSE_KEY`/`GOOGLE_CSE_ID` are not set (`pickSearch` in config.js); `SEARCH_WITH_GEMINI=off` turns it off. Sends only brand + style code (+ colour). Searches an Inditex article number (`NNNN/NNN/NNN`) even without a brand. A link is kept only if its site is among Google's grounding sources (drops made-up links). Never an exact match. App lookup timeout raised 12 s → 25 s. Unit-tested only; not live until the backend deploy reaches production. |
| earlier | **Try-on AI switch: Gemini or FASHN** (Settings → AI photos → Try-on AI). FASHN (`tryon-max`, `backend/src/providers/fashn.js`) dresses the photo one piece per call: `POST /v1/tryon/fashn` {person, product, slot, label, over, under}; the app loops with progress (`dressingSteps` in `src/core/wear.ts`). "On me" starts from the user's full-body photo; "On a model" from a plain base model made once by Gemini (`POST /v1/tryon/base`) and cached in `settings.fashnBase`. Update uses FASHN for added/replaced pieces, Gemini for removals. Any FASHN failure falls back to Gemini with a note. **Needs `FASHN_API_KEY` on Vercel** (optional `FASHN_MODEL`). Not live-tested: api.fashn.ai is blocked from the cloud sandbox and there's no key yet; request shape from FASHN docs (model_name/inputs, model_image, product_image, prompt, return_base64, /v1/status/{id}). |
| `0196627` | **Occasion first, weather fit, and real local weather.** Style screen asks "What's the occasion?" and "What's the weather?" up front (filters keep coverage, heels, temperature). Every look (Style, Today, saved look) shows "Suits cool, mild weather · Good for work, date" (`src/core/fit.ts`, `FitLine`), and flags looks that don't match what was asked. **Local weather:** Settings → Local weather, pick a city (Open-Meteo geocoding; no key, no GPS, opt-in). Today shows the forecast line and builds looks for today's band (falls back to any weather if nothing fits); Style starts from today's weather. `src/services/weather.ts`, `src/state/weather.ts`. Open-Meteo is blocked from the cloud sandbox, so only parsers are unit-tested. **Daily notification not done:** needs `expo-notifications` (native) → a new EAS build, not OTA. |
| `b8d3d25` | **Wardrobe insights** (Closet → Insights, `src/app/insights.tsx`, logic in `src/core/insights.ts`): closet value, cost per wear (best and worst value; prices parsed from text like "199.00 AED", "1.299,00 €"; main currency only), pieces not worn in 90 days, colour mix bar, category mix, and a "Could go" list (long unworn and a near-copy of a worn piece, or hard to style). Wears only count when "Worn today" is tapped. |
| `b10f4ce` | **"Should I buy this?"** Today → "Should I buy this?" opens the add flow in check mode (photo, library or tag scan). After review, "See what it goes with" (`src/app/consider.tsx`) shows a verdict, how many different outfits it makes, how many owned pieces it goes with, near-duplicates you own (% alike), and the top 3 outfits. "I bought it" saves it; "Not buying" deletes the draft. Logic in `src/core/consider.ts` (`similarity`, `considerPiece`), on the phone only. |
| `d53c9bb` | **Outfit board and Story share** (`src/app/board.tsx`, layout in `src/core/board.ts`). From a saved look or a suggestion, "Share as a board" lays out the real photos on a 9:16 canvas (caption, date, piece names, 5 backgrounds; light tiles on black), exports a 1080×1920 PNG with react-native-svg `toDataURL` and opens the share sheet. No new native module, so it ships over the air. |
| `8ccc770` | **Layered tops on try-on.** A **+** on the outermost top adds another top (up to 3). The order is picked by type (tank/sports → tee → shirt/blouse/polo → sweater/hoodie), so a shirt goes under a sweater. Each layer can be changed in place or removed; saved looks store `layers`. The prompts list tops from the body outwards, and edits say UNDER/OVER which piece. |
| `bedb408` | **Measurements guide pop-ups** (`src/ui/measureGuide.tsx`, an SVG figure with the tape drawn plus one short line) and a **Your body** section (#4) in Settings with saved values and Edit. |
| `9e0b110` | **Instant photo adds** (a thumbnail with a spinner while saving; iOS picker `preferredAssetRepresentationMode: Current`; imports decode once using the picker's size). **Readable try-on loading** (a solid card on a dark scrim). **Side-view face close-up:** the head is turned to the same angle instead of inventing a front view. |
| `9c307db` | **Outfit editor on try-on:** an "In this photo" list with Change and remove, "Add or swap a piece" (belts, bags, caps… up to 4 accessories), and **Update**, which edits the existing photo via `POST /v1/tryon/edit` (same person, pose and background). **Measurements screen** (`src/app/measurements.tsx`, offered once on first launch): height, weight, chest, waist, hips, shoulders, inseam, body type, cm/in. They're sent as one line (`describeBody`) with try-on so the body isn't idealised. Always used for "On me"; used for the Woman/Man model unless switched off. |
| earlier | AI stylist pass (`/v1/stylist`), fabric detection and fabric-aware matching, 24 look formulas, studio-shot fidelity, barcode lookup everywhere, try-on layering fixes, README. |

Key files added for these: `src/core/wear.ts` (worn pieces, layers, diffs), `src/core/body.ts` (measurements), `src/app/measurements.tsx`, `src/ui/measureGuide.tsx`. On the backend: `editTryOnPrompt`, `bodyRule`, the multi-top `layeringRules` in `backend/src/prompts.js`, and the `/v1/tryon/edit` route in `backend/src/server.js`.

Test counts: **200 app tests** and **43 server tests**, all passing. Typecheck and lint are clean.

**Not live-tested against Gemini yet** (unit tests only): `/v1/tryon/edit`, the measurements line, side-view head angle, and layered tops. The owner is testing on the phone.

## 4. Open problem: image quality

The owner finds AI faces and some clothes and accessories poor ("I need something to attract people, not just Gemini generating AI images"). Agreed direction:

1. **Real-photo try-on.** Use the user's real full-body photo as the base and replace only the clothes with a dedicated try-on model, so the face and body stay exactly as photographed. Candidates: **FASHN.ai API**, **Google Vertex AI Virtual Try-On** (could use the owner's $10/month Google Cloud credit from Google AI Pro), and open models (**Leffa**, **IDM-VTON**, CatVTON) via fal.ai or Replicate.
2. **"On a model" mode:** use a fixed set of real, licensed model photos (about 6–10 body types, matched to the measurements) as bases, instead of a new AI person each time.
3. **Accessories:** composite the real cut-out (bag, watch, belt, jewellery) onto the photo at true size instead of letting AI redraw it.
4. **Product shots:** use the on-device background removal plus a clean shadow and centring (or Photoroom's API) so the item is never redrawn. Keep the Gemini studio shot only for very bad photos.

### Comparison status (task 1, done 2026-12-05)

- Ran with FASHN-made model and products (hard items: text tee, sheer over sequins, 4 layers). Sheets in `docs/comparisons/`. FASHN slightly more faithful (layering, keeps the photo exactly), Gemini ~4× faster and close. Real-photo test (owner's own photo) still to do.

### Earlier notes

- The goal is a side-by-side on the same inputs: Gemini vs FASHN vs Vertex vs open models.
- **Inputs used before for Gemini "On me":** `person.jpg`, plus the studio shirt and trousers. Gemini's result was `me-out3.jpg`. These were in a scratchpad that won't carry over, so recreate the inputs.
- **FASHN:** a FASHN connector is now attached to Claude sessions, but the organization's balance is **0 credits** (checked 2026-12-04), so nothing can be generated until credits are bought. Earlier: the owner has an account, but "Create new API Key" is greyed out. It most likely needs API credits bought or email verification. Check this on a computer browser.
- **Hugging Face demos:** hosts were added to the environment network (`huggingface.co`, `yisol-idm-vton.hf.space`, `franciszzj-leffa.hf.space`, …). Leffa (`/leffa_predict_vt`, garment type upper_body/lower_body) and IDM-VTON (`/tryon`) were up; CatVTON was broken and Kolors has no API. The run was blocked pending the owner's OK to upload a person photo to those public demos.
- **Next step:** get the owner's OK for the Hugging Face upload, or have them add a FASHN / fal.ai / Vertex key under the environment's **Network secrets**. Then run the comparison and show a side-by-side image.

## 5. Feature backlog the owner approved ("do all of them")

1. ~~**Outfit board and Story share.**~~ Done (see §3). Not yet checked on a real phone: image export of file photos via `toDataURL`. A Polyvore-style board of the real cut-outs, exported as a 9:16 image and shared. Most likely to drive sharing and growth.
2. ~~**"Should I buy this?"**~~ Done (see §3); not yet tried on a phone. Scan or snap an item in a shop to see how many outfits it makes with the closet and which near-duplicates are already owned. Reuse `src/core/engine.ts` and the barcode lookup.
3. ~~**Wardrobe insights:**~~ Done (see §3); not yet tried on a phone. cost per wear, pieces unworn for 90 days, colour mix, a declutter list.
4. **"What's missing":** the 1–2 pieces that unlock the most new outfits, with shop links (possible affiliate income).
5. **Trip packing list** (fewest pieces, most outfits for N days and occasions) and an **outfit calendar**.
6. **Daily outfit notification** using real local weather. Weather part done (city in Settings). The notification needs `expo-notifications` and a new native build (not possible over the air).
7. **Exact product photos and accessory compositing** (see §4).
8. **Share and vote with friends.** Needs server accounts first.

Still open from the earlier production assessment: server-side accounts and wallet, a shared rate limiter (the current one is in-memory per instance), an AI consent screen, a preconfigured server URL, release settings, and branding.

## 6. Useful facts

- **Gemini models:**
  - `gemini-3.1-flash-image` for all try-ons, about 7¢ each.
  - `gemini-3.1-flash-lite-image` for studio shots, about 3.4¢.
  - `gemini-3.1-flash-lite` for text (analyze, stylist), about 0.1¢.
- **Server limits:** image rate limit 8 per minute per IP (analyze ×4); `MAX_IMAGE_BODY` 4 MB.
- **Billing:** AI Studio shows a prepaid balance plus $10 of Google Cloud credit that renews monthly with Google AI Pro.
- **Settings shape** (`src/services/db.ts`): `modelPerson`, `meFace`, `mePhotos`, `body` (a `BodyProfile`), `bodyAsked`, `wallet`.
- **Saved looks** (`SavedOutfit`): `items`, `extras` (more accessories), `layers` (outer tops), `modelPhoto`.
