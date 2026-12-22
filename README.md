# Lumi Cam

Give any photo a vintage film look in one tap. It runs entirely in the browser, so photos never leave the device.

- A live camera that shows the film look while you shoot
- Five films: LM1 Natural, LM2 Golden, LM3 Disposable, LM4 Cine, LM5 Mono
- Grain, fade, glow, vignette and light leaks, each with five steps
- An orange date stamp, and instant or thin print borders that never crop
- Saves a full-size JPEG that matches the preview, without location data
- Installs to the Home Screen and works offline

Phones and tablets get the app. Computers get a home page with a QR code (`src/ui/Landing.tsx`).

Built with React, TypeScript, Vite and WebGL2.

## Run it

```bash
npm install
npm run dev
```

`npm test` runs the unit tests and `npm run build` makes the site in `dist`.

To check the whole flow in a real browser, put your own photos in `test-photos` (`dev/flow.mjs` lists the names), then:

```bash
npm run build
npx vite preview --port 4173
node dev/flow.mjs phone screenshots
```

## Add a film

Copy an entry in `src/film/films.ts`, give it a new id and change the numbers.

## Install on an iPhone

Open the site in Safari, tap Share, then Add to Home Screen.

## Credits

Home photo: "Rooftop Skateboarding" by Flo Karr, CC0, shown through LM2 Golden.
Film examples: "Woman knitwear car" by Brooke Cagle, CC0.
Fonts: Yesteryear, Silkscreen and Hanken Grotesk, from Google Fonts under open licenses.
