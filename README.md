# CHECKPOINT — Barcode & Card Number Validator Lab

**Live site:** https://johithkrishn.github.io/Barcode-and-Card-Number-Validator-Lab/

Compute check digits, then attack valid numbers with simulated typing mistakes to see which get caught and which slip through.

- **Algorithms:** Luhn (cards/IMEI), EAN-13, UPC-A, ISBN-10 (mod 11), ISBN-13, Verhoeff, Damm
- **Mistakes simulated:** single-digit typo, adjacent swap, jump swap, twin error, phonetic error (13↔30), two random typos
- **Tabs:** Compute (step-by-step working) · Simulate (scoreboard, slipped-through list, typo sandbox) · Range Report (all algorithms compared over random numbers) · Briefing

## Run
- **Website:** double-click `index.html` (it is one self-contained file — works offline, no server needed).
- **Command line:** `node cli.js demo`, or `node cli.js test luhn 4539148803436467`, `node cli.js report`. Run `node cli.js` for all commands.

## Develop
Edit `src/template.html`, `css/style.css`, `js/checkdigit.js` (the maths) or `js/app.js` (the page), then `npm run build` to regenerate `index.html`.
`npm test` rebuilds and runs all tests (Node 18+, no dependencies).
