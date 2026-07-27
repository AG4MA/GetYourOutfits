# GetYourOutfit

App mobile (Expo / React Native) per digitalizzare il proprio armadio e comporre
outfit su un avatar 3D personalizzato, da salvare, condividere o
pianificare per un giorno/evento.

La preview mobile è allineata a **Expo Go / SDK 54**.

Flusso: **fotografi o filmi un capo → l'app lo digitalizza (media → 3D, lato backend) →
lo aggiungi all'armadio → vesti l'avatar → salvi / condividi / metti in agenda.**

## Avvio

```bash
npm install
npx expo install --fix   # allinea le versioni native alla SDK installata
npx expo start           # poi 'i' (iOS), 'a' (Android) o QR con Expo Go
```

Per il browser è disponibile anche `npm run web`. Prima di una release:

```bash
npm run typecheck
npm run lint
npm test -- --runInBand
npx expo-doctor
```

L'app parte con il **backend reale** (`EXPO_PUBLIC_USE_MOCK_BACKEND=false`) e
con un armadio vuoto. Il mock richiede un opt-in esplicito ed è riservato ai
test locali: i suoi URI non sono pubblicabili e non vengono mostrati come 3D.

Il control plane locale KIRI-first è in [`backend/`](backend/README.md). Parte
anche senza credenziali per esporre health/diagnostica, ma rifiuta le scansioni
con `503` finché `KIRI_API_KEY` non è configurata: non genera mai cubi o asset
placeholder.

## I cinque fronti del prodotto

1. **Foto/video → capo digitale** — fotocamera o galleria, quality gate,
   classificazione automatica remota, pipeline asincrona e reveal GLB ruotabile.
2. **Dressing room** — una stanza mobile-first in cui comporre il look e vedere
   subito lo stato degli slot.
3. **Avatar** — editor manuale, modello full-body GLB locale, idle, rotazione
   360°, zoom e proporzioni personalizzabili; nessun flusso selfie.
4. **Swap** — un capo per slot: toccarne un altro della stessa categoria lo
   sostituisce, ritoccarlo lo rimuove.
5. **Salvataggio** — armadio, avatar, look corrente, outfit completi e agenda
   persistono tra una sessione e l'altra.

## Architettura

Separazione a layer: la UI non conosce mai storage né rete, solo il dominio.

```
app/                     Route (expo-router, file-based)
  _layout.tsx            Provider globali (tema, safe-area, gesture, store)
  (tabs)/                Studio · Armadio · Avatar · Look · Agenda
src/
  domain/                Tipi e label — la "lingua" condivisa, zero dipendenze
  theme/                 Design tokens + ThemeProvider (light/dark)
  components/            Primitive UI riutilizzabili (Button, Chip, …)
  features/
    avatar/              Scena Three.js, avatar GLB, stanza, specchio e capi
    capture/             Sessione foto/video multi-view + quality gate e reveal GLB
    wardrobe/            Scan capo, griglia, card
    outfits/             Card outfit, form salva/pianifica
  services/
    garment/             Contratto backend foto→3D (mock + remote)
    http.ts              Client HTTP tipizzato
    storage.ts           Adapter persistenza (AsyncStorage)
  store/                 Stato globale Zustand, a slice, persistente
  config/env.ts          Config centralizzata (URL, feature flag)
```

### Il punto critico: foto → 3D

Tutta la computazione pesante (ricostruzione 3D del capo, try-on) sta **sul
backend GPU**, mai sul telefono. L'app carica la foto e fa polling.

Questo è isolato dietro un'unica interfaccia — [`GarmentService`](src/services/garment/GarmentService.ts):

- `scan(foto)` → registra il capo come `processing` (UI ottimistica)
- `poll(id)` → finché il backend non risponde `ready` con l'asset 3D

Due implementazioni intercambiabili, scelte da `env.useMockBackend`:

| | File | Uso |
|---|---|---|
| **Mock** | [`MockGarmentService`](src/services/garment/MockGarmentService.ts) | Simula il contratto asincrono nei test; non produce asset pubblicabili. |
| **Remote** | [`RemoteGarmentService`](src/services/garment/RemoteGarmentService.ts) | Upload multipart e polling dell'API reale. |

La UI dipende **solo** dall'interfaccia: sostituire il mock con la GPU vera non
richiede di toccare nessuna schermata.

**Endpoint backend attesi** (il client è già collegato; il servizio GPU va distribuito separatamente):
```
POST /v1/garments/scan   multipart(photo,sourceVideo?,photo_back,...) -> { garment }
GET  /v1/garments/:id                                  -> { garment }
```

Durante `processing`, il backend può restituire un
`reconstructionArtifact` con il GLB reale grezzo
(`kind: 'reconstruction-review'`, hash/byte length verificabili, `nativeSafe: true`,
`wearable: false`). L'app lo rende ruotabile nella review, ma non lo promuove
mai ad Armadio/Avatar senza il manifest definitivo completo.

`name` e `slot` sono hint facoltativi: il servizio remoto deve riconoscere il
tipo di capo e restituire nome, categoria, tag, texture e manifest 3D validato.

## Stato del prodotto

- ✅ Prodotto mobile completo e navigabile: Studio 3D, armadio, avatar, composizione, salvataggio,
  condivisione testuale, pianificazione e agenda.
- ✅ Foto ridimensionate senza violare il quality gate, video orbitali inviati
  in originale e foto conservate nello storage persistente dell'app;
  scansioni sospese riprese alla riapertura e ritentabili in caso di errore.
- ✅ Mock isolato ai test, client remoto multipart pronto, tema chiaro/scuro,
  dominio tipizzato, lint e test automatici.
- ✅ Renderer OpenGL/Three.js compatibile con Expo Go 54: avatar full-body GLB
  locale, idle, rotazione, zoom, luci, ombre, armadio 3D e specchio sincronizzato.
- ✅ Build Expo Go e web, senza dipendenze native esterne a Expo Go.

L'avatar primario è un GLB locale e non viene sostituito da un corpo procedurale.
La ricostruzione fedele dei capi fotografati richiede il backend GPU indicato
sopra; il mock di test non produce, mostra o pubblica geometria sostitutiva.
La condivisione invia oggi la descrizione del look, non un'immagine renderizzata.

## Prototipo

In [`prototype/index.html`](prototype/index.html) c'è il mockup HTML iniziale del
flusso, usato per validare la UX prima di scrivere l'app. Non fa parte del build.
