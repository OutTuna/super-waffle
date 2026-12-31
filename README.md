# Closed

A static site whose content is encrypted. React 18, TypeScript, Vite 5.

## How it is closed

The public files contain only the door and `src/sealed.json`, an AES-256-GCM
ciphertext. The key is derived from a passphrase in the visitor's browser
(PBKDF2-SHA-256, 600,000 rounds). There is no server and no password check to
bypass: without the passphrase there is nothing to read.

- Anyone can download the ciphertext and guess offline, so the passphrase must
  be long and random. `npm run seal` refuses fewer than 16 characters.
- Everyone shares one passphrase. To revoke access, change it, seal and deploy.
- The derived key stays in the tab's `sessionStorage`. The site locks after ten
  idle minutes or when the tab closes.
- `noindex` asks search engines to stay away.

## Edit the content

`vault/` is git-ignored and holds `content.json` (caption and links),
`avatar.jpg` and `passphrase.txt`. Keep the passphrase somewhere else too; it
cannot be recovered.

```powershell
npm ci
npm run unseal
npm run seal
```

`unseal` restores `content.json` on a new machine once `passphrase.txt` exists.
`seal` encrypts the edited content. Commit `src/sealed.json` afterwards.

Text written directly in `src/` is public. Discord has no link for a username,
so `"copy": true` copies the handle and opens Discord. With a numeric user ID,
use `https://discord.com/users/<id>` as `href` and drop `copy`.

## The pictures

The asylum and the corridor are original scenes, path traced in Blender: roofs
laid slate by slate, ivy and trees grown by code, scanned physically based
materials. Each scene is stored in `src/film/layers/` as separate layers of
light: moon, lamps, car, lightning, night vision, and the light hanging in the
mist. `src/film/` brings them to life with WebGL 2:

- `shader.ts` adds the layers together in half-float HDR, then develops the
  picture: film curve, colour grading, night vision, grain
- `particles.ts` rain, exhaust and dust, moved by the graphics card in the
  scene's own space
- `bloom.ts` the glow around the lamps

`src/assets/` has still versions for devices that cannot run it or ask for less
motion.

Night vision follows the cursor. Inside, the camera's battery shows how much of
the ten idle minutes is left.

Surfaces and plants are from [Poly Haven](https://polyhaven.com) (CC0).

## Run it

```powershell
.\start-local.ps1
```

Opens on http://127.0.0.1:5173. `npm run build` writes `dist/`. Pushing to
`master` deploys to GitHub Pages.
