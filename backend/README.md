# GetYourOutfit reconstruction backend

Control plane locale per la digitalizzazione reale dei capi. Riceve il media,
instrada il video a KIRI e fronte+retro a Tripo, conserva il risultato e separa due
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
$env:TRIPO_API_KEY='...'
npm start
```

`GET /health` funziona anche senza chiave e dichiara esplicitamente
lo stato separato dei provider `video` e `dualView`. Se manca la chiave richiesta
per quella capture, la scansione restituisce `503`, non un modello finto e non
passa silenziosamente a un algoritmo incompatibile.

Per un iPhone fisico `127.0.0.1` indica il telefono, non questo computer:
impostare `PUBLIC_BASE_URL` e `EXPO_PUBLIC_API_BASE_URL` a un endpoint HTTPS o
all'IP LAN raggiungibile. La pipeline Expo userà in seguito il server pubblico.

## Capture e routing

- video orbitale MP4/MOV: inviato a KIRI Featureless Object Scan per default;
- foto fronte + retro: inviate a Tripo `multiview_to_model`; lati facoltativi.

`KIRI_SCAN_MODE=photo` riabilita esplicitamente Photo Scan per capture adatte.
Fronte+retro è una ricostruzione generativa: il provider inferisce lo spessore e
le parti invisibili, quindi non viene descritta come fotogrammetria metrica.

Prima della review ogni GLB attraversa un quality gate che rifiuta placeholder,
mesh troppo semplici, frammentazione della stanza, geometria degenerata, UV o
texture baseColor mancanti. Un fallimento resta esplicito e richiede una nuova
acquisizione; non viene costruito alcun cubo sostitutivo.

Il prototipo locale persiste job e media in `backend-data/`, ignorata da Git.
Prima della produzione vanno sostituiti con database, object storage/CDN,
autenticazione utente e queue durevole.
