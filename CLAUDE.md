# GetYourOutfit

App mobile Expo (React Native, SDK 54, expo-router) per digitalizzare l'armadio e comporre outfit. UI di riferimento: `prototype/index.html`. Lingua dell'app e dei commenti: italiano.

## Come l'utente testa l'app (IMPORTANTE)

L'utente lavora **solo da smartphone** e prova l'app dentro **Expo Go** (account Expo: `ag4ma`). Non può eseguire dev server né scansionare QR mostrati sul suo stesso telefono: **servono link toccabili**.

Pipeline di preview (già configurata, non modificarla senza motivo):

1. Ogni **pull request** fa partire la GitHub Action `expo-preview` (`.github/workflows/preview.yml`)
2. L'Action pubblica un update EAS sul branch `pr-<numero>` e **commenta la PR con QR code e link** apribile in Expo Go
3. L'update è visibile anche su https://expo.dev/accounts/ag4ma/projects/getyouroutfit/updates

**Regole per l'agente:**

- Lavora sempre su un branch e apri una PR: è la PR che genera la preview.
- Dopo aver aperto la PR, aspetta che il workflow `expo-preview` finisca e leggi il commento automatico sulla PR: contiene `projectId` e `groupId` dell'update. Costruisci e **riporta all'utente questo link** (è pubblico, si apre senza login, dentro c'è il bottone "Open in Expo Go"):
  `https://expo.dev/preview/update?projectId=<projectId>&group=<groupId>`
  Non dare il link `expo.dev/projects/...` (richiede login → 403) né solo il numero della PR.
- Link stabili da conoscere: progetto EAS https://expo.dev/accounts/ag4ma/projects/getyouroutfit · repo https://github.com/AG4MA/GetYourOutfits · PR aperte https://github.com/AG4MA/GetYourOutfits/pulls
- Se la preview fallisce in CI, leggi i log del workflow e correggi sulla stessa PR.

## Vincoli tecnici

- **Compatibilità Expo Go**: runtime `sdkVersion` (in `app.json`) — non passare a `appVersion` e non aggiungere librerie con codice nativo fuori da Expo Go, altrimenti le preview smettono di aprirsi. Se una libreria nativa è indispensabile, fermati e spiegalo all'utente.
- `.npmrc` con `legacy-peer-deps=true`: necessario, non rimuoverlo.
- `token_github.txt` è un file locale ignorato da git: non committarlo mai, non leggerlo.
- Comandi utili: `npm run typecheck` (deve passare prima di ogni push), `npx expo-doctor` per diagnosi.

## Struttura

- `app/` — route expo-router: `(tabs)` = Studio 3D (index), armadio, avatar, look, agenda
- `src/components/` — componenti UI condivisi · `src/features/` — logica per feature
- `src/features/avatar/` — renderer Three.js/React Three Fiber, stanza e avatar GLB
- `src/features/capture/` — sessione foto clothing multi-view e controlli qualità
- `src/store/` — zustand + AsyncStorage (slices: wardrobe, outfit, avatar)
- `src/services/` — `garment/` con Mock/Remote service (switch: `extra.useMockBackend` in `app.json`)
- `src/theme/` — tokens e ThemeProvider (palette dal prototipo, tema chiaro/scuro)
