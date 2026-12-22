# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
React, Vite, TypeScript, WebGL2 (chosen by the user). Static files only; no server.

## Users
People posting aesthetic photos (photo dumps, trips, parties). Mostly on an iPhone in Safari, one-handed, often straight after taking the picture; sometimes on a laptop.

## Product Purpose
Lumi Cam gives any photo a vintage film look in one tap. Success: choose a photo, tap a film, save a full-quality JPEG that matches the preview.

## Positioning
Film looks are previewed on the user's own photo, and the photo never leaves the device.

## Operating Context
Phones and tablets run the app. Computers see a home page that points to the app (download button: "Coming soon") and a QR code to open it on a phone. Taking a photo uses a live in-app camera with the film look, falling back to the phone's own camera.

Flow: choose or take a photo, tap a film, optionally use Adjust / Date / Frame, hold to compare with the original, save. iPhone saves through the share sheet ("Save Image"); laptops download.

## Capabilities and Constraints
- Five free films: LM1 Natural, LM2 Golden, LM3 Disposable, LM4 Cine, LM5 Mono. Clearly film at first tap; skin stays natural except in LM5. Settings live in one data file.
- Adjust: grain, fade, glow, vignette, light leaks. Off plus 5 tappable steps each. No sliders or dials.
- Date: orange stamp, on/off, editable, default format '26 12 21, starting from the date taken or today.
- Frame: none, white instant border (never crops, thicker bottom edge), thin print border.
- Preview and export share one renderer. Export at original resolution when the device allows; otherwise state the saved size.
- JPEG export with location data removed. HEIC, rotation, very large photos and lost WebGL context are handled.
- Installable to the Home Screen and usable offline after install.
- Out of scope: accounts, backend, payments, native app, Roll mode, extra films. No fake buttons or placeholder features.

## Brand Commitments
- Name: Lumi Cam. Script "Lumi" logo on home and opening screens only, never in the editor.
- Near-black background with a green tint, cream text, black-and-cream pixel-style buttons.
- Vintage, minimal, photo-first. No condensed fonts, yellow shutter button, gradients or bright UI colors.
- Openly licensed fonts only. Never copy another app's branding.

## Evidence on Hand
Openly licensed test photos, credited in the test photo folder. No testimonials, users or metrics exist; do not invent any.

## Product Principles
- The photo is the interface; controls stay out of its way.
- One tap must already look finished.
- What you see is what you save.
- Be plain about device limits.

## Accessibility & Inclusion
Large tap targets, readable text, iPhone safe areas respected. Film looks must treat all skin tones naturally.
