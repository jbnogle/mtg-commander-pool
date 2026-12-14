# Commander Pool

A phone-friendly Magic: The Gathering Commander deck builder that tracks what you own.

- Your **collection** is everything you own.
- Each **deck** (up to 100) is built from the collection, and has its own uncapped **wishlist**.
- Fill open spots with similar cards you already own.
- A card sitting in another deck is flagged, and can be moved.
- A buy list with Scryfall prices.
- Finish a deck the cheapest way or with the best fit, with other cards worth considering.
- Export a deck as text, optionally topped up to 100.
- Import from an Archidekt text export. Cards tagged `Have` are marked owned.

Data is saved in the browser. Use Settings → Export backup to keep a copy.

## Develop

    npm install
    npm run dev
    npm test

## Deploy

Settings → Pages → Source: **GitHub Actions**. Every push to `main` then publishes the site.

Card data and images from [Scryfall](https://scryfall.com). Unofficial fan project, not affiliated with or endorsed by Wizards of the Coast.
