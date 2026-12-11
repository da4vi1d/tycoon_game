# tycoon_game

Browser-Idle-Tycoon im Gefängnis-Setting – persönliches Projekt.

**Spielen:** https://da4vi1d.github.io/tycoon_game/

- [Konzept](docs/konzept.md)
- [Projektplan](docs/plan.md)
- [Styleguide](docs/styleguide.md)

## Entwicklung

```bash
npm install
npm run dev      # lokal starten
npm test         # Tests (Simulation + Pixelwelt)
npm run build    # Build nach dist/
```

Figuren-Musterblatt: `npm run dev` und dann `/figuren.html` aufrufen.

Balancing-Werte: `src/game/balance.ts` · Design-Tokens: oben in `src/style.css`

Push auf `main` baut und veröffentlicht automatisch auf GitHub Pages.
