# Ready Player Me default avatar

`ready-player-me-default.glb` proviene dal repository ufficiale
[`readyplayerme/VR-Demo`](https://github.com/readyplayerme/VR-Demo) ed è
distribuito con licenza MIT.

- Avatar ID: `65d07b0571f323aef1fccfe6`
- SHA-256 sorgente: `242bc87d6f0c8270dd47dfebdeadeddd7ddd99c1bcca2b60bd3838499f194615`
- SHA-256 asset incluso: `bbbbfc1fc2fe10c25954055ff196f90e08673ceb1c6f72b143fcd31d6c859d14`
- Source commit: `ba389e48ecf6a0f65a586c5958e1ab1b518c4f6a`

L'asset locale evita che la resa primaria dell'avatar dipenda dalla rete. I
modelli creati dall'utente possono comunque essere passati al renderer tramite
`baseAvatarAsset`.

Per Expo/React Native le 17 immagini incorporate come `bufferView` sono state
convertite lossless in URI Base64 con
`node scripts/make-glb-native-safe.mjs assets/models/ready-player-me-default.glb`.
I byte JPEG/PNG sono invariati: la conversione evita soltanto il percorso
`blob:` non affidabile del texture loader nativo.
