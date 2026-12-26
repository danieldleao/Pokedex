# SuperPokedex // Field Deck v1.0

A fast, zero-dependency **Pokédex web app** built with vanilla HTML, CSS, and ES modules powered by [PokéAPI](https://pokeapi.co/). Explore all **1,025 Pokémon** across Generations I–IX in a dark, near-black neutral interface with multi-select filtering, complete single-card profiles, interactive evolution chains, type matchups, and dedicated full-page dossiers packed with lore and trivia.

Access to check:
https://danieldleao.github.io/Pokedex/

![No Build Step](https://img.shields.io/badge/build-none%20(vanilla%20HTML%2FCSS%2FJS)-ffd60a?style=flat-square&labelColor=151515)
![Data Source](https://img.shields.io/badge/data-Pok%C3%A9API%20v2-3b82f6?style=flat-square&labelColor=151515)
![Pokémon Count](https://img.shields.io/badge/Pok%C3%A9dex-0001%E2%80%931025-22c55e?style=flat-square&labelColor=151515)

---

## Features

### Fast Progressive Loading
- **Cards appear right away** as soon as the first batch of 24 Pokémon finishes loading — no blank screen waiting for the whole index.
- Remaining Pokémon continue caching silently in the background with parallel `/pokemon/{id}` and `/pokemon-species/{id}` requests and in-memory `Map` caching.
- Heavy detail payloads (flavor-text entries, evolution chains, ability descriptions, type matchups, characteristics, and moves) are fetched **lazily on demand** to keep startup memory light.

### Multi-Select Filters, Search & Sorting
Combine every filter together seamlessly:
- **Types** *(AND)* — select multiple types to find dual-type combinations (e.g., *Fire + Flying*).
- **Generations** *(OR)* — toggle any combination of **Generation I–IX**.
- **Rarity** *(OR)* — **Common**, **Uncommon**, **Rare**, **Baby**, **Legendary**, and **Mythical** (derived directly from PokéAPI `is_mythical`, `is_legendary`, `is_baby`, and `capture_rate`).
- **Stats** — filter by **Base Stat Total** range, minimum sliders (`0–255`) for all 6 base stats (*Hit Points*, *Attack*, *Defense*, *Special Attack*, *Special Defense*, *Speed*), and collapsible **Height (meters)** / **Weight (kilograms)** ranges.
- **Instant Search & Random Picker** — search by name, National ID, type, or rarity (`Ctrl+K` / `Cmd+K`), remove individual active filter chips, or open a random Pokémon.
- **Sorting** — sort by National ID, Name, Base Stat Total, or any individual base stat (High → Low). When sorting by a stat, result cards highlight that stat alongside the total.

### Complete Single-Card Modal
Clicking any Pokémon card opens all essential details inside one unified card:
- **Shiny sprite toggle** and **Pokémon cry audio** player (`raw.cries.latest`).
- **Status & quirk badges** — Rarity, **Retro Drift** (flags Pokémon whose types, abilities, or stats changed across generations), **Gender Differences**, and **Multiple Forms**.
- **Field Note box** — cleaned Pokédex entry (line breaks & soft hyphens stripped) with a **Random Entry** button.
- **Did-You-Know trivia strip** — highest base stat, egg-hatch step estimate `(hatch_counter + 1) × 255`, PokéAPI characteristic quirk, and Retro Drift note.
- **Base Stats & Effort Value Yields** — full unabbreviated labels with proportional bars, total BST, and EV yield pills.
- **Profile, Breeding & Abilities** — Title Case metadata (*Height*, *Weight*, *Base Experience*, *Habitat*, *Capture Rate*, *Growth Rate*, *Color / Shape*, *Base Happiness*, *Egg Groups*, *Hatch Cycles*), visual **Gender Ratio** bar, and ability descriptions.
- **Clickable Type Matchups** — calculated weaknesses (`4×`, `2×`), resistances (`½×`, `¼×`), and immunities (`0×`); clicking any type closes the modal and filters the Pokédex by that type.
- **Interactive Evolution Chain** — clickable stages with evolution triggers and a compact grid layout for branching evolutions (like Eevee).
- **Previous / Next navigation** — steps through your currently filtered results (or the full National ID list if opened outside a filter), with `ArrowLeft` / `ArrowRight` keyboard support.

### Dedicated Full Dossier Page (`pokemon.html`)
Clicking **More Info ↗** opens a full-page dossier in a new tab with:
- Previous / Next National ID navigation, Shiny toggle, and cry playback.
- **Did You Know? & Field Trivia** cards + full **Retro Drift** generation history (`past_types`, `past_abilities`, `past_stats`).
- **Game-by-Game Pokédex Entries** — all deduplicated English entries tagged with game versions + **Random Entry** switcher.
- **Forms & Varieties** (for alternate and regional forms).
- **Full Ability Descriptions** and clickable **Type Matchups** (linking back to `./?type=<type>`).
- **Searchable Moves Table** — filterable by learn method (*All*, *Level-Up*, *TM / HM*, *Egg*, *Tutor*).

### Design & Accessibility
- Deep neutral dark theme (`#070707`–`#222222`, no blue background tint) with selective `#ffd60a` accents.
- **Fontdiner Swanky** display branding paired with **Montserrat** UI typography.
- **WCAG AA (`≥ 4.5:1`)** contrast across all 18 Pokémon type badges.
- Responsive layout across desktop, tablet, and mobile viewports.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl + K` / `Cmd + K` | Focus the search bar |
| `Esc` | Close the modal (preserves active filters), or reset filters when no modal is open |
| `←` / `→` | Switch to Previous / Next Pokémon while the modal is open |
| `Enter` / `Space` | Open a focused Pokémon card |

---

## Project Structure

```text
Pokedex Web/
├── index.html              # Main Pokédex grid, multi-select sidebar filters, modal shell
├── pokemon.html            # Dedicated full-page Pokémon dossier & fun-facts tab
├── Architecture Overview.txt
├── css/
│   ├── tokens.css          # Neutral dark palette, typography, type & rarity tokens (WCAG AA)
│   ├── layout.css          # Header, wider sidebar, responsive grid, modal & [hidden] rules
│   └── components.css      # Brand lockup, cards, filters, modal panels, evolution grid, dossier
└── js/
    ├── api.js              # PokéAPI v2 client with in-flight request deduplication
    ├── data.js             # Progressive indexing, rarity classification, caching & lazy loaders
    ├── filters.js          # Multi-select AND/OR filter state, stat ranges & sorting
    ├── render.js           # Lean card rendering & IntersectionObserver infinite scroll
    ├── modal.js            # Complete single-card modal, focus trap, nav & interactive matchups
    ├── detail-page.js      # Controller for pokemon.html (trivia, entries, varieties, moves)
    └── main.js             # App init, URL query handling (?type=...), events & coordination
```

---

## Running Locally

Because the app uses ES modules (`<script type="module">`), serve the folder over a local HTTP server rather than opening `index.html` via `file://`:

```bash
# Using Python 3 (zero setup)
python3 -m http.server 8000
```

Then open [http://localhost:8000](http://localhost:8000) in your browser (Firefox, Brave, Chrome, Edge, or Safari).

> **Tip:** To host on **GitHub Pages**, push this folder to a repository and enable Pages from the root branch — all asset and page links use relative `./` paths, so it works out of the box with no build step.

---

## Tech Stack & Credits

- **Core**: Vanilla HTML5, CSS3 (Grid, Custom Properties, `color-mix()`), JavaScript (ES Modules)
- **Fonts**: [Fontdiner Swanky](https://fonts.google.com/specimen/Fontdiner+Swanky) & [Montserrat](https://fonts.google.com/specimen/Montserrat) via Google Fonts
- **Data & Artwork**: [PokéAPI v2](https://pokeapi.co/) & official artwork sprites

## Disclaimer

This is an unofficial fan-made project for educational and personal use. Pokémon and Pokémon character names are trademarks of Nintendo, Game Freak, and The Pokémon Company.
