import {
  formatPokedexNumber,
  getRarityLabel,
  getPokemonStat,
  STAT_LABELS,
} from "./data.js";
import { filterState, getActiveSortStat } from "./filters.js";

const BATCH_SIZE = 24;

let currentResults = [];
let renderedCount = 0;
const renderedIds = new Set();
let observer = null;

function createCardElement(pokemon) {
  const card = document.createElement("article");
  card.className = "pokemon-card";
  card.dataset.pokemonId = String(pokemon.id);
  card.tabIndex = 0;
  card.setAttribute("role", "button");
  card.setAttribute(
    "aria-label",
    `Open details for ${pokemon.name}, ${formatPokedexNumber(pokemon.id)}`
  );

  const typesMarkup = pokemon.types
    .map((type) => {
      const isActive = filterState.types.has(type);
      return `
        <button
          type="button"
          class="type-badge ${isActive ? "is-active" : ""}"
          data-type-filter="${type}"
          aria-pressed="${isActive}"
          style="--badge-color: var(--type-${type}); --badge-text: var(--type-text-${type}, #0a0a0a);"
        >
          ${type}
        </button>
      `;
    })
    .join("");

  const rarityKey = pokemon.rarity || "unknown";
  const rarityLabel = getRarityLabel(pokemon.rarity);
  const sortStat = getActiveSortStat();
  const sortStatMarkup = sortStat
    ? `<span class="card-stat-highlight">${STAT_LABELS[sortStat] || sortStat} ${getPokemonStat(pokemon, sortStat)}</span>`
    : "";

  card.innerHTML = `
    <div class="card-top">
      <span class="card-id">${formatPokedexNumber(pokemon.id)}</span>
      <span class="card-rarity rarity-${rarityKey}">${rarityLabel}</span>
    </div>
    <div class="card-sprite-wrap">
      <img
        class="card-sprite"
        src="${pokemon.sprite}"
        alt="${pokemon.name}"
        loading="lazy"
        width="112"
        height="112"
      />
    </div>
    <h3 class="card-name">${pokemon.name}</h3>
    <p class="card-category">Generation ${pokemon.generation ?? "—"}</p>
    <div class="card-types">${typesMarkup}</div>
    <div class="card-power">
      <span>Total Power</span>
      <span class="card-power-values">
        ${sortStatMarkup}
        <strong>${pokemon.bst} BST</strong>
      </span>
    </div>
  `;

  return card;
}

export function clearGrid(gridEl) {
  gridEl.innerHTML = "";
  renderedCount = 0;
  renderedIds.clear();
}

export function renderNextBatch(gridEl, loaderEl) {
  if (renderedCount >= currentResults.length) {
    loaderEl.hidden = true;
    return;
  }

  loaderEl.hidden = false;
  const fragment = document.createDocumentFragment();
  const nextSlice = currentResults.slice(renderedCount, renderedCount + BATCH_SIZE);

  for (const pokemon of nextSlice) {
    if (renderedIds.has(pokemon.id)) continue;
    renderedIds.add(pokemon.id);
    fragment.appendChild(createCardElement(pokemon));
  }

  gridEl.appendChild(fragment);
  renderedCount += nextSlice.length;
  loaderEl.hidden = renderedCount >= currentResults.length;
}

export function updateResultsList(results, gridEl, loaderEl) {
  currentResults = results;
  loaderEl.hidden = renderedCount >= currentResults.length;
}

export function renderResults(results, gridEl, loaderEl) {
  currentResults = results;
  clearGrid(gridEl);
  renderNextBatch(gridEl, loaderEl);
}

export function setupInfiniteScroll(sentinelEl, gridEl, loaderEl) {
  if (observer) observer.disconnect();

  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        renderNextBatch(gridEl, loaderEl);
      }
    },
    { rootMargin: "320px 0px" }
  );

  observer.observe(sentinelEl);
}