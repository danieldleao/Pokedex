import {
  POKEMON_TYPES,
  GENERATIONS,
  RARITIES,
  BASE_STATS,
  STAT_FULL_LABELS,
  getRarityLabel,
  preloadPokemonIndex,
  getAllIndexedPokemon,
  getPokemonById,
  getIndexStatus,
} from "./data.js";
import {
  filterState,
  hasActiveFilter,
  toggleTypeFilter,
  toggleRarityFilter,
  toggleGenerationFilter,
  setMinStatFilter,
  resetAllFilters,
  applyFilters,
} from "./filters.js";
import {
  renderResults,
  updateResultsList,
  clearGrid,
  setupInfiniteScroll,
} from "./render.js";
import { initModal, openModal } from "./modal.js";

const els = {
  syncStatus: document.getElementById("sync-status"),
  syncStatusText: document.getElementById("sync-status-text"),
  progressBar: document.getElementById("progress-bar"),
  searchInput: document.getElementById("search-input"),
  randomBtn: document.getElementById("random-btn"),
  resetBtn: document.getElementById("reset-filters-btn"),
  sortSelect: document.getElementById("sort-select"),
  typeFilters: document.getElementById("type-filters"),
  genFilters: document.getElementById("generation-filters"),
  rarityFilters: document.getElementById("rarity-filters"),
  bstMin: document.getElementById("stat-bst-min"),
  bstMax: document.getElementById("stat-bst-max"),
  baseStatSliders: document.getElementById("base-stat-sliders"),
  heightMin: document.getElementById("height-min"),
  heightMax: document.getElementById("height-max"),
  weightMin: document.getElementById("weight-min"),
  weightMax: document.getElementById("weight-max"),
  emptyState: document.getElementById("empty-state"),
  emptyTitle: document.getElementById("empty-title"),
  emptyCopy: document.getElementById("empty-copy"),
  progressTrack: document.getElementById("progress-track"),
  toolbar: document.getElementById("results-toolbar"),
  resultsCount: document.getElementById("results-count"),
  activeChips: document.getElementById("active-filter-chips"),
  grid: document.getElementById("pokemon-grid"),
  sentinel: document.getElementById("scroll-sentinel"),
  batchLoader: document.getElementById("batch-loader"),
  errorBanner: document.getElementById("error-banner"),
  errorText: document.getElementById("error-text"),
  retryBtn: document.getElementById("retry-btn"),
  sidebar: document.getElementById("filter-sidebar"),
};

let searchDebounceTimer = null;

function parseOptionalNumber(rawValue) {
  const trimmed = String(rawValue ?? "").trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function clearStatInputs() {
  els.bstMin.value = "";
  els.bstMax.value = "";
  els.heightMin.value = "";
  els.heightMax.value = "";
  els.weightMin.value = "";
  els.weightMax.value = "";
}

function formatRangeLabel(label, min, max, unit = "") {
  const suffix = unit ? ` ${unit}` : "";
  if (min !== null && max !== null) return `${label}: ${min}–${max}${suffix}`;
  if (min !== null) return `${label}: ≥${min}${suffix}`;
  return `${label}: ≤${max}${suffix}`;
}

function buildSidebarControls() {
  els.typeFilters.innerHTML = POKEMON_TYPES.map(
    (type) => `
      <button
        type="button"
        class="type-badge"
        data-type="${type}"
        aria-pressed="false"
        style="--badge-color: var(--type-${type}); --badge-text: var(--type-text-${type}, #0a0a0a);"
      >
        ${type}
      </button>
    `
  ).join("");

  els.genFilters.innerHTML = GENERATIONS.map(
    (g) => `
      <button type="button" class="chip-btn" data-gen="${g.id}" aria-pressed="false">
        ${g.label}
      </button>
    `
  ).join("");

  els.rarityFilters.innerHTML = RARITIES.map(
    (r) => `
      <button
        type="button"
        class="chip-btn rarity-chip"
        data-rarity="${r.id}"
        aria-pressed="false"
        style="--rarity-color: var(--rarity-${r.id});"
      >
        ${r.label}
      </button>
    `
  ).join("");

  els.baseStatSliders.innerHTML = BASE_STATS.map(
    (s) => `
      <div class="stat-slider-row">
        <label for="min-stat-${s.key}" class="stat-slider-label">${s.label}</label>
        <input
          id="min-stat-${s.key}"
          class="stat-slider"
          type="range"
          min="0"
          max="255"
          step="5"
          value="0"
          data-min-stat="${s.key}"
        />
        <span class="stat-slider-value" data-stat-value="${s.key}">Any</span>
      </div>
    `
  ).join("");
}

function syncFilterUI() {
  els.typeFilters.querySelectorAll("[data-type]").forEach((btn) => {
    const active = filterState.types.has(btn.dataset.type);
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });

  els.genFilters.querySelectorAll("[data-gen]").forEach((btn) => {
    const active = filterState.generations.has(Number(btn.dataset.gen));
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });

  els.rarityFilters.querySelectorAll("[data-rarity]").forEach((btn) => {
    const active = filterState.rarities.has(btn.dataset.rarity);
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });

  const syncNumberInput = (el, value) => {
    if (document.activeElement !== el) {
      el.value = value ?? "";
    }
  };
  syncNumberInput(els.bstMin, filterState.bstMin);
  syncNumberInput(els.bstMax, filterState.bstMax);
  syncNumberInput(els.heightMin, filterState.heightMin);
  syncNumberInput(els.heightMax, filterState.heightMax);
  syncNumberInput(els.weightMin, filterState.weightMin);
  syncNumberInput(els.weightMax, filterState.weightMax);

  els.baseStatSliders.querySelectorAll("[data-min-stat]").forEach((slider) => {
    const key = slider.dataset.minStat;
    const val = filterState.minStats[key] ?? 0;
    slider.value = String(val);
    const readout = els.baseStatSliders.querySelector(`[data-stat-value="${key}"]`);
    if (readout) {
      readout.textContent = val > 0 ? `${val}+` : "Any";
      readout.classList.toggle("is-set", val > 0);
    }
  });

  const chips = [];
  filterState.types.forEach((t) =>
    chips.push(`<button type="button" class="active-chip" data-remove-type="${t}">Type: ${t} &times;</button>`)
  );
  filterState.generations.forEach((genId) =>
    chips.push(
      `<button type="button" class="active-chip" data-remove-gen="${genId}">Generation ${genId} &times;</button>`
    )
  );
  filterState.rarities.forEach((r) =>
    chips.push(
      `<button type="button" class="active-chip" data-remove-rarity="${r}">Rarity: ${getRarityLabel(r)} &times;</button>`
    )
  );
  if (filterState.bstMin !== null || filterState.bstMax !== null) {
    chips.push(
      `<button type="button" class="active-chip" data-remove-range="bst">${formatRangeLabel("Base Stat Total", filterState.bstMin, filterState.bstMax)} &times;</button>`
    );
  }
  BASE_STATS.forEach(({ key }) => {
    const val = filterState.minStats[key];
    if (val > 0) {
      chips.push(
        `<button type="button" class="active-chip" data-remove-stat="${key}">${STAT_FULL_LABELS[key]} &ge; ${val} &times;</button>`
      );
    }
  });
  if (filterState.heightMin !== null || filterState.heightMax !== null) {
    chips.push(
      `<button type="button" class="active-chip" data-remove-range="height">${formatRangeLabel("Height", filterState.heightMin, filterState.heightMax, "meters")} &times;</button>`
    );
  }
  if (filterState.weightMin !== null || filterState.weightMax !== null) {
    chips.push(
      `<button type="button" class="active-chip" data-remove-range="weight">${formatRangeLabel("Weight", filterState.weightMin, filterState.weightMax, "kilograms")} &times;</button>`
    );
  }
  if (filterState.search.trim()) {
    chips.push(
      `<button type="button" class="active-chip" data-remove-search="true">"${escapeHtml(filterState.search.trim())}" &times;</button>`
    );
  }
  els.activeChips.innerHTML = chips.join("");
}

function refreshView({ preserveScroll = false } = {}) {
  syncFilterUI();

  const indexed = getAllIndexedPokemon();
  const { ready } = getIndexStatus();

  if (indexed.length === 0) {
    els.emptyState.hidden = false;
    els.progressTrack.hidden = false;
    els.emptyTitle.textContent = "Loading Pokédex...";
    els.emptyCopy.textContent =
      "Fetching Pokémon data and rarity info from PokéAPI. Cards will appear as soon as the first batch loads.";
    els.toolbar.hidden = true;
    els.batchLoader.hidden = true;
    clearGrid(els.grid);
    return;
  }

  const matches = applyFilters(indexed);
  els.toolbar.hidden = false;
  els.resultsCount.textContent = `${matches.length} Pokémon found`;

  if (matches.length === 0) {
    els.emptyState.hidden = false;
    els.progressTrack.hidden = ready;
    els.emptyTitle.textContent = ready ? "No Pokémon Found" : "Searching as Pokédex loads...";
    els.emptyCopy.textContent = ready
      ? "Try removing a filter or widening your stat ranges to see more Pokémon."
      : "More Pokémon are still caching in the background — matching results will appear automatically.";
    els.batchLoader.hidden = true;
    clearGrid(els.grid);
    return;
  }

  els.emptyState.hidden = true;
  if (preserveScroll && els.grid.children.length >= 24) {
    updateResultsList(matches, els.grid, els.batchLoader);
  } else {
    renderResults(matches, els.grid, els.batchLoader);
  }
}

async function startBackgroundIndex() {
  try {
    els.errorBanner.hidden = true;
    els.syncStatus.classList.remove("is-error", "is-ready");
    await preloadPokemonIndex(
      (done, total) => {
        const pct = Math.round((done / total) * 100);
        els.progressBar.style.width = `${pct}%`;
        els.syncStatusText.textContent = `Indexing ${done}/${total}...`;
      },
      (_done, _total, isFirstBatch) => {
        refreshView({ preserveScroll: !isFirstBatch && els.grid.children.length >= 24 });
      }
    );

    const { count } = getIndexStatus();
    els.syncStatus.classList.add("is-ready");
    els.syncStatusText.textContent = `Ready · ${count} Pokémon cached`;
    const shouldRefreshOrder =
      window.scrollY < 200 && (filterState.sortBy !== "id-asc" || hasActiveFilter());
    refreshView({ preserveScroll: !shouldRefreshOrder });
  } catch (err) {
    els.syncStatus.classList.add("is-error");
    els.syncStatusText.textContent = "Index error";
    els.emptyTitle.textContent = "Could Not Load Pokédex";
    els.emptyCopy.textContent = "Make sure you have an internet connection and are running from a local HTTP server.";
    els.progressTrack.hidden = true;
    els.errorText.textContent = `Could not finish loading PokéAPI data: ${err.message}`;
    els.errorBanner.hidden = false;
  }
}

function bindEvents() {
  els.typeFilters.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-type]");
    if (!btn) return;
    toggleTypeFilter(btn.dataset.type);
    refreshView();
  });

  els.genFilters.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-gen]");
    if (!btn) return;
    toggleGenerationFilter(Number(btn.dataset.gen));
    refreshView();
  });

  els.rarityFilters.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-rarity]");
    if (!btn) return;
    toggleRarityFilter(btn.dataset.rarity);
    refreshView();
  });

  const bindRangeInput = (el, stateKey) => {
    el.addEventListener("input", () => {
      filterState[stateKey] = parseOptionalNumber(el.value);
      filterState.browseAll = false;
      refreshView();
    });
  };

  bindRangeInput(els.bstMin, "bstMin");
  bindRangeInput(els.bstMax, "bstMax");
  bindRangeInput(els.heightMin, "heightMin");
  bindRangeInput(els.heightMax, "heightMax");
  bindRangeInput(els.weightMin, "weightMin");
  bindRangeInput(els.weightMax, "weightMax");

  els.baseStatSliders.addEventListener("input", (e) => {
    const slider = e.target.closest("[data-min-stat]");
    if (!slider) return;
    setMinStatFilter(slider.dataset.minStat, slider.value);
    refreshView();
  });

  els.activeChips.addEventListener("click", (e) => {
    const typeBtn = e.target.closest("[data-remove-type]");
    if (typeBtn) {
      toggleTypeFilter(typeBtn.dataset.removeType);
      refreshView();
      return;
    }
    const genBtn = e.target.closest("[data-remove-gen]");
    if (genBtn) {
      toggleGenerationFilter(Number(genBtn.dataset.removeGen));
      refreshView();
      return;
    }
    const rarityBtn = e.target.closest("[data-remove-rarity]");
    if (rarityBtn) {
      toggleRarityFilter(rarityBtn.dataset.removeRarity);
      refreshView();
      return;
    }
    const statBtn = e.target.closest("[data-remove-stat]");
    if (statBtn) {
      setMinStatFilter(statBtn.dataset.removeStat, 0);
      refreshView();
      return;
    }
    const rangeBtn = e.target.closest("[data-remove-range]");
    if (rangeBtn) {
      const kind = rangeBtn.dataset.removeRange;
      filterState[`${kind}Min`] = null;
      filterState[`${kind}Max`] = null;
      refreshView();
      return;
    }
    if (e.target.closest("[data-remove-search]")) {
      filterState.search = "";
      els.searchInput.value = "";
      refreshView();
    }
  });

  els.searchInput.addEventListener("input", () => {
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      filterState.search = els.searchInput.value;
      filterState.browseAll = false;
      refreshView();
    }, 120);
  });

  els.sortSelect.addEventListener("change", () => {
    filterState.sortBy = els.sortSelect.value;
    refreshView();
  });

  els.resetBtn.addEventListener("click", () => {
    resetAllFilters();
    els.searchInput.value = "";
    clearStatInputs();
    refreshView();
  });

  els.randomBtn.addEventListener("click", () => {
    const all = getAllIndexedPokemon();
    if (!all.length) return;
    const pick = all[Math.floor(Math.random() * all.length)];
    openModal(pick, els.randomBtn);
  });

  els.retryBtn.addEventListener("click", startBackgroundIndex);

  // Event delegation on cards: type pill clicks filter without opening the modal
  els.grid.addEventListener("click", (e) => {
    const typeBtn = e.target.closest("[data-type-filter]");
    if (typeBtn) {
      e.stopPropagation();
      toggleTypeFilter(typeBtn.dataset.typeFilter);
      refreshView();
      return;
    }

    const card = e.target.closest(".pokemon-card");
    if (!card) return;
    const pokemon = getPokemonById(card.dataset.pokemonId);
    openModal(pokemon, card);
  });

  els.grid.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    if (e.target.closest("[data-type-filter]")) return;
    const card = e.target.closest(".pokemon-card");
    if (!card) return;
    e.preventDefault();
    const pokemon = getPokemonById(card.dataset.pokemonId);
    openModal(pokemon, card);
  });

  // Global keyboard shortcuts (Ctrl+K to search, Esc to reset when modal is closed)
  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented) return;
    const modalOpen = !document.getElementById("pokemon-modal-backdrop").hidden;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      els.searchInput.focus();
    } else if (e.key === "Escape" && !modalOpen && hasActiveFilter()) {
      resetAllFilters();
      els.searchInput.value = "";
      clearStatInputs();
      refreshView();
    }
  });
}

function init() {
  buildSidebarControls();

  const urlParams = new URLSearchParams(window.location.search);
  const initialType = urlParams.get("type")?.toLowerCase();
  if (initialType && POKEMON_TYPES.includes(initialType)) {
    toggleTypeFilter(initialType);
  }

  initModal({
    onFilterType: (type) => {
      resetAllFilters();
      els.searchInput.value = "";
      clearStatInputs();
      toggleTypeFilter(type);
      refreshView();
    },
    getNavigationList: (currentId) => {
      const indexed = getAllIndexedPokemon();
      const filtered = applyFilters(indexed);
      const isFiltered = hasActiveFilter();
      if (filtered.some((p) => p.id === currentId)) {
        return { list: filtered, isFiltered };
      }
      const byId = [...indexed].sort((a, b) => a.id - b.id);
      return { list: byId, isFiltered: false };
    },
  });

  setupInfiniteScroll(els.sentinel, els.grid, els.batchLoader);
  bindEvents();
  refreshView();
  startBackgroundIndex();
}

init();