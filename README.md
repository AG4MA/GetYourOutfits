# GetYourOutfit

App mobile (Expo / React Native) per digitalizzare il proprio armadio e comporre
outfit su un avatar personalizzato ("l'omino"), da salvare, condividere o
pianificare per un giorno/evento.

La preview mobile usa **Expo SDK 54**, compatibile con la versione Expo Go
utilizzata per i test del progetto.

Flusso: **fotografi un capo → l'app lo digitalizza (foto → 3D, lato backend) →
lo aggiungi all'armadio → vesti l'omino → salvi / condividi / metti in agenda.**

## Avvio

```bash
npm install
npx expo install --fix   # allinea le versioni native alla SDK installata
npx expo start           # poi 'i' (iOS), 'a' (Android) o QR con Expo Go
```

L'app parte in **modalità mock** (`EXPO_PUBLIC_USE_MOCK_BACKEND=true`): funziona
end-to-end senza backend né GPU, con un armadio di capi campione. Copia
`.env.example` in `.env.local` per cambiare configurazione.

## Architettura

Separazione a layer: la UI non conosce mai storage né rete, solo il dominio.

```
app/                     Route (expo-router, file-based)
  _layout.tsx            Provider globali (tema, safe-area, gesture, store)
  (tabs)/                Armadio · Avatar · Outfit · Agenda
src/
  domain/                Tipi e label — la "lingua" condivisa, zero dipendenze
  theme/                 Design tokens + ThemeProvider (light/dark)
  components/            Primitive UI riutilizzabili (Button, Chip, …)
  features/
    avatar/              AvatarView (SVG) + sagome dei capi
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
| **Mock** | [`MockGarmentService`](src/services/garment/MockGarmentService.ts) | Simula l'elaborazione async in-app. Sviluppo, demo, test. |
| **Remote** | [`RemoteGarmentService`](src/services/garment/RemoteGarmentService.ts) | Chiama l'API reale. Endpoint da implementare backend-side. |

La UI dipende **solo** dall'interfaccia: sostituire il mock con la GPU vera non
richiede di toccare nessuna schermata.

**Endpoint backend attesi** (da implementare):
```
POST /v1/garments/scan   multipart(photo,name,slot)  -> { garment }
GET  /v1/garments/:id                                  -> { garment }
```

## Stato

- ✅ App completa e navigabile: armadio, avatar (capelli/colore/incarnato +
  altezza/peso), vesti l'omino, salva/condividi/pianifica outfit, agenda.
- ✅ Persistenza locale, tema chiaro/scuro, dominio tipizzato e fallback sicuro
  quando lo storage non è disponibile.
- ✅ Condivisione del look come card PNG brandizzata su Android e iOS, con
  fallback testuale dove la condivisione file non è disponibile.
- ✅ Client del backend foto→3D completo: upload multipart, timeout, polling e
  gestione degli errori. In attesa che gli endpoint GPU pubblici siano online.
- ✅ Controlli automatici: test Jest, TypeScript strict, ESLint ed Expo Doctor.
- 🔜 Avatar 3D vero (oggi SVG procedurale).

## Prototipo

In [`prototype/index.html`](prototype/index.html) c'è il mockup HTML iniziale del
flusso, usato per validare la UX prima di scrivere l'app. Non fa parte del build.
