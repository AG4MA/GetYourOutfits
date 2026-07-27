# Ready Player Me default avatar

`ready-player-me-default.glb` proviene dal repository ufficiale
[`readyplayerme/VR-Demo`](https://github.com/readyplayerme/VR-Demo) ed è
distribuito con licenza MIT.

- Avatar ID: `65d07b0571f323aef1fccfe6`
- SHA-256 sorgente: `242bc87d6f0c8270dd47dfebdeadeddd7ddd99c1bcca2b60bd3838499f194615`
- SHA-256 asset incluso: `156ba5d19bb61a597993670f8afb983cfce21a0b25f5612ffb85e777bb8a5bcf`
- Source commit: `ba389e48ecf6a0f65a586c5958e1ab1b518c4f6a`

L'asset locale evita che la resa primaria dell'avatar dipenda dalla rete. I
modelli creati dall'utente possono comunque essere passati al renderer tramite
`baseAvatarAsset`.

Per Expo/React Native le 17 immagini incorporate come `bufferView` sono state
estratte lossless in asset JPEG/PNG dichiarati staticamente a Metro con
`node scripts/make-glb-native-safe.mjs assets/models/ready-player-me-default.glb`.
I byte JPEG/PNG sono invariati. I 17 `bufferView` immagini, ormai non
referenziati, sono stati rimossi e il BIN è stato ricompattato conservando
byte-per-byte i 28 `bufferView` di geometria e rig. L'asset passa così da
1.490.772 a 1.180.436 byte. Il loader nativo risolve ciascun modulo tramite
`expo-asset`, evitando sia il percorso `blob:` sia URI Base64 molto grandi su
iOS. `npm run smoke:3d` controlla inoltre che GLB e tutte le 17 texture siano
presenti e byte-corrette nell'asset map dell'export Expo per iOS.
