# GetYourOutfit reconstruction backend

Control plane locale per la digitalizzazione reale dei capi. Riceve il media
dall'app, avvia un job KIRI Photo Scan, conserva il risultato e separa due
artefatti che non vanno confusi:

- `reconstructionArtifact`: GLB realmente ricostruito e texturizzato, adatto
  alla review 3D statica;
- `wearableAsset`: LOD, retopology, rig e attachment validati per l'avatar.

Il primo non viene mai promosso automaticamente al secondo.

## Avvio locale

```powershell
cd backend
npm ci
$env:KIRI_API_KEY='...'
npm start
```

`GET /health` funziona anche senza chiave e dichiara esplicitamente
`providerConfigured: false`. In quel caso una scansione restituisce `503`, non
un modello finto.

Per un iPhone fisico `127.0.0.1` indica il telefono, non questo computer:
impostare `PUBLIC_BASE_URL` e `EXPO_PUBLIC_API_BASE_URL` a un endpoint HTTPS o
all'IP LAN raggiungibile. La pipeline Expo userà in seguito il server pubblico.

## Capture accettata

- video orbitale MP4/MOV: inviato a KIRI Photo Scan;
- photoset fotogrammetrico: minimo 20, massimo 300 immagini.

Una singola foto o quattro viste non sono presentate come ricostruzione fedele:
richiedono un provider generativo separato e possono inventare retro e geometria.

Il prototipo locale persiste job e media in `backend-data/`, ignorata da Git.
Prima della produzione vanno sostituiti con database, object storage/CDN,
autenticazione utente e queue durevole.
