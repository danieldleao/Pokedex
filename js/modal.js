import {
  formatPokedexNumber,
  buildDetailPageUrl,
  getPokemonSpeciesDetails,
  getPokemonFullDetails,
  getPokemonById,
  getRarityLabel,
  getOfficialArtworkUrl,
  formatGenderRatio,
  formatEggCycles,
  STAT_FULL_LABELS,
} from "./data.js";

let lastFocusedElement = null;
let backdropEl = null;
let modalEl = null;
let contentEl = null;
let closeBtnEl = null;
let activePokemonId = null;
let activeDetails = null;
let activeAudio = null;
let isShinyMode = false;
let onFilterTypeCallback = null;
let getNavigationListCallback = null;
let currentNavList = [];
let currentNavIndex = -1;
let currentNavIsFiltered = false;

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatMultiplier(mult) {
  if (mult === 0) return "0×";
  if (mult === 0.25) return "¼×";
  if (mult === 0.5) return "½×";
  return `${mult}×`;
}

function renderMatchupGroup(title, items, modClass) {
  if (!items.length) return "";
  const badges = items
    .map(
      ({ type, mult }) => `
        <button
          type="button"
          class="matchup-pill matchup-pill--interactive ${modClass}"
          data-matchup-type="${escapeHtml(type)}"
          title="Filter Pokédex by ${escapeHtml(type)} type"
          style="--badge-color: var(--type-${type});"
        >
          <span class="matchup-type">${escapeHtml(type)}</span>
          <span class="matchup-mult">${formatMultiplier(mult)}</span>
        </button>
      `
    )
    .join("");
  return `
    <div class="matchup-group">
      <span class="matchup-label">${title}</span>
      <div class="matchup-list">${badges}</div>
    </div>
  `;
}

function renderEvolutionChain(stages, currentId) {
  if (!stages || !stages.length) {
    return `<p class="muted-note">No evolution data available.</p>`;
  }

  return `
    <div class="evo-chain">
      ${stages
        .map((stage, idx) => {
          const nodes = stage
            .map((mon) => {
              const isCurrent = mon.id === currentId;
              const trigger = mon.trigger
                ? `<span class="evo-trigger">${escapeHtml(mon.trigger)}</span>`
                : "";
              return `
                <button
                  type="button"
                  class="evo-node ${isCurrent ? "is-current" : ""}"
                  data-evo-id="${mon.id ?? ""}"
                  ${isCurrent ? 'aria-current="true"' : ""}
                >
                  ${trigger}
                  <img src="${mon.sprite || getOfficialArtworkUrl(mon.id)}" alt="${escapeHtml(mon.name)}" width="54" height="54" loading="lazy" />
                  <span class="evo-name">${escapeHtml(mon.name.replace(/-/g, " "))}</span>
                  ${mon.id ? `<span class="evo-id">${formatPokedexNumber(mon.id)}</span>` : ""}
                </button>
              `;
            })
            .join("");

          const arrow = idx > 0 ? `<span class="evo-arrow" aria-hidden="true">&rarr;</span>` : "";
          const branchClass = stage.length >= 2 ? " evo-stage--branch" : "";
          return `${arrow}<div class="evo-stage${branchClass}">${nodes}</div>`;
        })
        .join("")}
    </div>
  `;
}

function renderGenderBar(gender) {
  if (!gender || gender.isGenderless) {
    return `<span class="gender-text">Genderless</span>`;
  }
  return `
    <div class="gender-bar-wrap">
      <div class="gender-bar" role="img" aria-label="${escapeHtml(gender.label)}">
        <span class="gender-male" style="width: ${gender.malePct}%;"></span>
        <span class="gender-female" style="width: ${gender.femalePct}%;"></span>
      </div>
      <span class="gender-text">${escapeHtml(gender.label)}</span>
    </div>
  `;
}

function getFocusableElements() {
  return Array.from(
    modalEl.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  );
}

function updateNavigationContext(pokemonId) {
  if (typeof getNavigationListCallback === "function") {
    const { list, isFiltered } = getNavigationListCallback(pokemonId);
    currentNavList = Array.isArray(list) ? list : [];
    currentNavIsFiltered = Boolean(isFiltered);
  } else {
    currentNavList = [];
    currentNavIsFiltered = false;
  }
  currentNavIndex = currentNavList.findIndex((p) => p.id === pokemonId);
}

function navigateRelative(delta) {
  if (!currentNavList.length || currentNavIndex < 0) return;
  const nextIndex = currentNavIndex + delta;
  if (nextIndex < 0 || nextIndex >= currentNavList.length) return;
  const nextPokemon = currentNavList[nextIndex];
  if (nextPokemon) {
    openModal(nextPokemon, lastFocusedElement);
  }
}

function handleKeydown(event) {
  if (backdropEl.hidden) return;

  if (event.key === "Escape") {
    event.preventDefault();
    event.stopImmediatePropagation();
    closeModal();
    return;
  }

  if (event.key === "ArrowLeft") {
    event.preventDefault();
    navigateRelative(-1);
    return;
  }

  if (event.key === "ArrowRight") {
    event.preventDefault();
    navigateRelative(1);
    return;
  }

  if (event.key === "Tab") {
    const focusables = getFocusableElements();
    if (!focusables.length) return;

    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
}

function handleContentClick(event) {
  const shinyBtn = event.target.closest("[data-toggle-shiny]");
  if (shinyBtn && activeDetails) {
    isShinyMode = !isShinyMode;
    const img = document.getElementById("modal-hero-art");
    if (img) {
      img.src = isShinyMode ? activeDetails.shinySprite : activeDetails.pokemon.sprite;
    }
    shinyBtn.classList.toggle("is-active", isShinyMode);
    shinyBtn.setAttribute("aria-pressed", String(isShinyMode));
    shinyBtn.textContent = isShinyMode ? "★ Shiny" : "☆ Shiny";
    return;
  }

  const cryBtn = event.target.closest("[data-play-cry]");
  if (cryBtn && activeDetails?.cryUrl) {
    if (activeAudio) {
      activeAudio.pause();
    }
    activeAudio = new Audio(activeDetails.cryUrl);
    activeAudio.volume = 0.4;
    activeAudio.play().catch(() => {});
    return;
  }

  const randomEntryBtn = event.target.closest("[data-random-entry]");
  if (randomEntryBtn && activeDetails?.flavorEntries?.length) {
    const flavorEl = document.getElementById("modal-flavor-text");
    const verEl = document.getElementById("modal-flavor-version");
    const entries = activeDetails.flavorEntries;
    const currentText = flavorEl?.textContent?.trim();
    const candidates = entries.length > 1
      ? entries.filter((e) => e.text !== currentText)
      : entries;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    if (flavorEl && pick) flavorEl.textContent = pick.text;
    if (verEl && pick) verEl.textContent = pick.versions.slice(0, 3).join(" / ");
    return;
  }

  const navBtn = event.target.closest("[data-modal-nav]");
  if (navBtn) {
    navigateRelative(navBtn.dataset.modalNav === "next" ? 1 : -1);
    return;
  }

  const matchupBtn = event.target.closest("[data-matchup-type]");
  if (matchupBtn && matchupBtn.dataset.matchupType) {
    const selectedType = matchupBtn.dataset.matchupType;
    closeModal();
    if (typeof onFilterTypeCallback === "function") {
      onFilterTypeCallback(selectedType);
    }
    return;
  }

  const evoBtn = event.target.closest("[data-evo-id]");
  if (evoBtn && evoBtn.dataset.evoId) {
    const targetId = Number(evoBtn.dataset.evoId);
    if (!targetId || targetId === activePokemonId) return;
    const indexed = getPokemonById(targetId);
    if (indexed) {
      openModal(indexed, lastFocusedElement);
    } else {
      getPokemonFullDetails(targetId)
        .then((details) => openModal(details.pokemon, lastFocusedElement))
        .catch(() => {});
    }
  }
}

export function initModal({ onFilterType, getNavigationList } = {}) {
  onFilterTypeCallback = onFilterType || null;
  getNavigationListCallback = getNavigationList || null;
  backdropEl = document.getElementById("pokemon-modal-backdrop");
  modalEl = document.getElementById("pokemon-modal");
  contentEl = document.getElementById("modal-content");
  closeBtnEl = document.getElementById("modal-close-btn");

  closeBtnEl.addEventListener("click", closeModal);
  contentEl.addEventListener("click", handleContentClick);

  backdropEl.addEventListener("click", (event) => {
    if (event.target === backdropEl) {
      closeModal();
    }
  });

  modalEl.addEventListener("click", (event) => {
    event.stopPropagation();
  });

  document.addEventListener("keydown", handleKeydown);
}

export async function openModal(pokemon, triggerElement = null) {
  if (!pokemon) return;

  lastFocusedElement = triggerElement || document.activeElement;
  activePokemonId = pokemon.id;
  activeDetails = null;
  isShinyMode = false;
  if (activeAudio) {
    activeAudio.pause();
    activeAudio = null;
  }

  updateNavigationContext(pokemon.id);

  const prevPokemon = currentNavIndex > 0 ? currentNavList[currentNavIndex - 1] : null;
  const nextPokemon =
    currentNavIndex >= 0 && currentNavIndex < currentNavList.length - 1
      ? currentNavList[currentNavIndex + 1]
      : null;

  const navStatusLabel =
    currentNavIndex >= 0
      ? `${currentNavIndex + 1} of ${currentNavList.length}${currentNavIsFiltered ? " filtered" : ""}`
      : "";

  const detailPageUrl = buildDetailPageUrl(pokemon);
  const rarityKey = pokemon.rarity || "unknown";
  const rarityLabel = getRarityLabel(pokemon.rarity);

  const typeBadges = pokemon.types
    .map(
      (type) => `
      <span class="type-badge" style="--badge-color: var(--type-${type}); --badge-text: var(--type-text-${type}, #0a0a0a); cursor: default;">
        ${escapeHtml(type)}
      </span>
    `
    )
    .join("");

  const abilitiesMarkup = pokemon.abilities
    .map(
      (ab) => `
      <div class="ability-detail-item ${ab.isHidden ? "is-hidden" : ""}">
        <span class="ability-pill ${ab.isHidden ? "is-hidden" : ""}">
          ${escapeHtml(ab.name)}${ab.isHidden ? " (Hidden)" : ""}
        </span>
      </div>
    `
    )
    .join("");

  const statsMarkup = pokemon.stats
    .map((stat) => {
      const pct = Math.min(100, Math.round((stat.value / 255) * 100));
      return `
        <div class="stat-row">
          <span>${STAT_FULL_LABELS[stat.key] || stat.key}</span>
          <strong>${stat.value}</strong>
          <div class="stat-bar-track">
            <div class="stat-bar-fill" style="width: ${pct}%;"></div>
          </div>
        </div>
      `;
    })
    .join("");

  const navBarMarkup =
    currentNavList.length > 1 && currentNavIndex >= 0
      ? `
      <div class="modal-nav-bar" aria-label="Switch Pokémon">
        <button
          type="button"
          class="btn btn-secondary btn-nav"
          data-modal-nav="prev"
          ${prevPokemon ? "" : "disabled"}
        >
          &larr; ${prevPokemon ? `${formatPokedexNumber(prevPokemon.id)} ${escapeHtml(prevPokemon.name)}` : "Previous"}
        </button>
        <span class="modal-nav-status">${escapeHtml(navStatusLabel)}</span>
        <button
          type="button"
          class="btn btn-secondary btn-nav"
          data-modal-nav="next"
          ${nextPokemon ? "" : "disabled"}
        >
          ${nextPokemon ? `${formatPokedexNumber(nextPokemon.id)} ${escapeHtml(nextPokemon.name)}` : "Next"} &rarr;
        </button>
      </div>
    `
      : "";

  contentEl.innerHTML = `
    <div class="modal-hero">
      <div class="modal-art-box">
        <img id="modal-hero-art" src="${pokemon.sprite}" alt="${escapeHtml(pokemon.name)}" />
        <div id="modal-art-controls" class="modal-art-controls">
          <button type="button" class="mini-pill-btn" data-toggle-shiny aria-pressed="false">☆ Shiny</button>
          <button id="modal-cry-btn" type="button" class="mini-pill-btn" data-play-cry hidden>♪ Cry</button>
        </div>
      </div>

      <div class="modal-header-info">
        <div class="modal-meta-top">
          <span class="card-id">${formatPokedexNumber(pokemon.id)} · Generation ${pokemon.generation ?? "—"}</span>
          <span id="modal-pokemon-rarity" class="card-rarity rarity-${rarityKey}">${rarityLabel}</span>
          <span id="modal-retro-badge" class="micro-badge micro-badge--retro" hidden>Retro Drift</span>
          <span id="modal-gender-diff-badge" class="micro-badge" hidden>Gender Differences</span>
          <span id="modal-forms-badge" class="micro-badge" hidden>Multiple Forms</span>
        </div>

        <h2 id="modal-pokemon-name">${escapeHtml(pokemon.name)}</h2>
        <p id="modal-pokemon-category" class="modal-genus">Loading species classification...</p>
        <div class="card-types">${typeBadges}</div>

        <div class="modal-flavor-box">
          <p id="modal-flavor-text" class="modal-flavor-text">Fetching Pokédex entry...</p>
          <div class="modal-flavor-footer">
            <span id="modal-flavor-version" class="flavor-version">Field Note</span>
            <button id="modal-random-entry-btn" type="button" class="btn-inline" data-random-entry hidden>
              ↻ Random Entry
            </button>
          </div>
        </div>

        <div class="modal-actions">
          <a
            href="${detailPageUrl}"
            target="_blank"
            rel="noopener"
            class="btn btn-accent"
          >
            More Info &nearr;
          </a>
        </div>
      </div>
    </div>

    <div id="modal-trivia-strip" class="trivia-strip" hidden></div>

    <div class="modal-sections">
      <section class="modal-panel" aria-label="Base Stats and Effort Value Yields">
        <h3>Base Stats &amp; Effort Value Yields</h3>
        ${statsMarkup}
        <div class="stat-total-row">
          <span>Total Base Stats</span>
          <span>${pokemon.bst}</span>
        </div>
        <div id="modal-ev-yields" class="ev-yield-row"></div>
      </section>

      <section class="modal-panel" aria-label="Profile, Ecology and Breeding">
        <h3>Profile, Breeding &amp; Abilities</h3>
        <div class="meta-grid meta-grid--compact">
          <div class="meta-item">
            <span>Height</span>
            <strong>${(pokemon.height / 10).toFixed(1)} meters</strong>
          </div>
          <div class="meta-item">
            <span>Weight</span>
            <strong>${(pokemon.weight / 10).toFixed(1)} kilograms</strong>
          </div>
          <div class="meta-item">
            <span>Base Experience</span>
            <strong>${pokemon.baseExperience}</strong>
          </div>
          <div class="meta-item">
            <span>Habitat</span>
            <strong id="modal-habitat">Loading...</strong>
          </div>
          <div class="meta-item">
            <span>Capture Rate</span>
            <strong id="modal-capture-rate">—</strong>
          </div>
          <div class="meta-item">
            <span>Growth Rate</span>
            <strong id="modal-growth-rate">—</strong>
          </div>
          <div class="meta-item">
            <span>Color / Shape</span>
            <strong id="modal-color-shape">—</strong>
          </div>
          <div class="meta-item">
            <span>Base Happiness</span>
            <strong id="modal-happiness">—</strong>
          </div>
          <div class="meta-item">
            <span>Egg Groups</span>
            <strong id="modal-egg-groups">—</strong>
          </div>
          <div class="meta-item">
            <span>Hatch Cycles</span>
            <strong id="modal-hatch">—</strong>
          </div>
          <div class="meta-item meta-item--wide">
            <span>Gender Ratio</span>
            <div id="modal-gender">—</div>
          </div>
        </div>
        <div id="modal-abilities" class="ability-detail-list">${abilitiesMarkup}</div>
      </section>
    </div>

    <div class="modal-sections">
      <section class="modal-panel" aria-label="Type Matchups">
        <h3>Type Matchups</h3>
        <div id="modal-matchups" class="matchups-wrap">
          <p class="muted-note">Calculating type effectiveness...</p>
        </div>
      </section>

      <section class="modal-panel" aria-label="Evolution Chain">
        <h3>Evolution Chain</h3>
        <div id="modal-evolution">
          <p class="muted-note">Loading evolution line...</p>
        </div>
      </section>
    </div>

    ${navBarMarkup}
  `;

  backdropEl.hidden = false;
  document.body.classList.add("modal-open");
  closeBtnEl.focus();

  // Fill cached species immediately for instant perceived speed
  getPokemonSpeciesDetails(pokemon)
    .then((species) => {
      if (activePokemonId !== pokemon.id || !species) return;
      applySpeciesSummary(species, pokemon);
    })
    .catch(() => {});

  // Fetch full rich details lazily for the complete single-card view
  try {
    const details = await getPokemonFullDetails(pokemon.id);
    if (activePokemonId !== pokemon.id || !details) return;
    activeDetails = details;

    applySpeciesSummary(details.species, details.pokemon);

    const cryBtn = document.getElementById("modal-cry-btn");
    if (cryBtn && details.cryUrl) cryBtn.hidden = false;

    const retroBadge = document.getElementById("modal-retro-badge");
    if (retroBadge) retroBadge.hidden = !details.hasRetroDrift;

    const genderDiffBadge = document.getElementById("modal-gender-diff-badge");
    if (genderDiffBadge) genderDiffBadge.hidden = !details.species.hasGenderDifferences;

    const formsBadge = document.getElementById("modal-forms-badge");
    if (formsBadge) {
      formsBadge.hidden = !(details.species.formsSwitchable || details.varieties.length > 1);
    }

    const randomBtn = document.getElementById("modal-random-entry-btn");
    const verEl = document.getElementById("modal-flavor-version");
    if (details.flavorEntries.length) {
      if (verEl) verEl.textContent = details.flavorEntries[0].versions.slice(0, 3).join(" / ");
      if (randomBtn && details.flavorEntries.length > 1) randomBtn.hidden = false;
    }

    const triviaEl = document.getElementById("modal-trivia-strip");
    if (triviaEl) {
      const facts = [];
      facts.push(`<strong>Best Stat:</strong> ${escapeHtml(details.highestStat.label)} (${details.highestStat.value})`);
      if (details.eggInfo) {
        facts.push(`<strong>Egg Hatch:</strong> ~${details.eggInfo.steps.toLocaleString()} steps`);
      }
      if (details.characteristic) {
        facts.push(`<strong>Quirk:</strong> “${escapeHtml(details.characteristic)}”`);
      }
      if (details.hasRetroDrift) {
        facts.push(`<strong>Retro Drift:</strong> Changed across generations`);
      }
      triviaEl.innerHTML = facts.map((f) => `<span class="trivia-item">${f}</span>`).join("");
      triviaEl.hidden = false;
    }

    const evEl = document.getElementById("modal-ev-yields");
    if (evEl) {
      evEl.innerHTML = details.evYields.length
        ? `<span class="ev-label">Effort Value Yield:</span> ${details.evYields
            .map((ev) => `<span class="ev-pill">+${ev.value} ${escapeHtml(ev.label)}</span>`)
            .join("")}`
        : `<span class="muted-note">No effort value yield data.</span>`;
    }

    const abilitiesEl = document.getElementById("modal-abilities");
    if (abilitiesEl) {
      abilitiesEl.innerHTML = details.abilitiesDetailed
        .map(
          (ab) => `
          <div class="ability-detail-item ${ab.isHidden ? "is-hidden" : ""}">
            <span class="ability-pill ${ab.isHidden ? "is-hidden" : ""}">
              ${escapeHtml(ab.name)}${ab.isHidden ? " (Hidden)" : ""}
            </span>
            ${ab.shortEffect ? `<span class="ability-short">${escapeHtml(ab.shortEffect)}</span>` : ""}
          </div>
        `
        )
        .join("");
    }

    const matchupsEl = document.getElementById("modal-matchups");
    if (matchupsEl) {
      const weakHtml = renderMatchupGroup("Weak To", details.matchups.weak, "is-weak");
      const resistHtml = renderMatchupGroup("Resistant To", details.matchups.resist, "is-resist");
      const immuneHtml = renderMatchupGroup("Immune To", details.matchups.immune, "is-immune");
      matchupsEl.innerHTML =
        weakHtml + resistHtml + immuneHtml || `<p class="muted-note">Neutral to all types.</p>`;
    }

    const evoEl = document.getElementById("modal-evolution");
    if (evoEl) {
      evoEl.innerHTML = renderEvolutionChain(details.evolutionStages, details.pokemon.id);
    }
  } catch {
    const flavorEl = document.getElementById("modal-flavor-text");
    if (flavorEl && flavorEl.textContent === "Fetching Pokédex entry...") {
      flavorEl.textContent = "Additional species details could not be loaded right now.";
    }
  }
}

function applySpeciesSummary(species, pokemon) {
  const genusEl = document.getElementById("modal-pokemon-category");
  const flavorEl = document.getElementById("modal-flavor-text");
  const habitatEl = document.getElementById("modal-habitat");
  const captureEl = document.getElementById("modal-capture-rate");
  const growthEl = document.getElementById("modal-growth-rate");
  const rarityEl = document.getElementById("modal-pokemon-rarity");
  const colorShapeEl = document.getElementById("modal-color-shape");
  const happinessEl = document.getElementById("modal-happiness");
  const eggGroupsEl = document.getElementById("modal-egg-groups");
  const hatchEl = document.getElementById("modal-hatch");
  const genderEl = document.getElementById("modal-gender");

  if (genusEl) genusEl.textContent = species.genus;
  if (flavorEl && flavorEl.textContent === "Fetching Pokédex entry...") {
    flavorEl.textContent = species.flavorText;
  }
  if (habitatEl) habitatEl.textContent = species.habitat;
  if (captureEl) {
    captureEl.textContent = species.captureRate !== null ? String(species.captureRate) : "—";
  }
  if (growthEl) growthEl.textContent = species.growthRate;
  if (colorShapeEl) {
    colorShapeEl.textContent = `${species.color} / ${species.shape}`;
  }
  if (happinessEl) happinessEl.textContent = String(species.baseHappiness);
  if (eggGroupsEl) {
    eggGroupsEl.textContent = species.eggGroups?.length
      ? species.eggGroups.join(", ")
      : "—";
  }
  if (hatchEl) {
    const eggInfo = formatEggCycles(species.hatchCounter);
    hatchEl.textContent = eggInfo
      ? `${eggInfo.cycles} (~${eggInfo.steps.toLocaleString()} steps)`
      : "—";
  }
  if (genderEl) {
    genderEl.innerHTML = renderGenderBar(formatGenderRatio(species.genderRate));
  }
  if (rarityEl && pokemon.rarity) {
    rarityEl.className = `card-rarity rarity-${pokemon.rarity}`;
    rarityEl.textContent = getRarityLabel(pokemon.rarity);
  }
}

export function closeModal() {
  if (backdropEl.hidden) return;
  backdropEl.hidden = true;
  document.body.classList.remove("modal-open");
  activePokemonId = null;
  activeDetails = null;
  if (activeAudio) {
    activeAudio.pause();
    activeAudio = null;
  }

  if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
    lastFocusedElement.focus();
  }
}
