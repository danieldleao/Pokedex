import {
  formatPokedexNumber,
  getPokemonFullDetails,
  getRarityLabel,
  getOfficialArtworkUrl,
  STAT_FULL_LABELS,
} from "./data.js";

const els = {
  loading: document.getElementById("detail-loading"),
  error: document.getElementById("detail-error"),
  errorText: document.getElementById("detail-error-text"),
  content: document.getElementById("detail-content"),
  navPrev: document.getElementById("nav-prev"),
  navNext: document.getElementById("nav-next"),
};

let activeAudio = null;
let isShiny = false;
let currentMoveFilter = "all";
let currentMoveSearch = "";
let loadedDetails = null;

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
  return `
    <div class="matchup-group">
      <span class="matchup-label">${title}</span>
      <div class="matchup-list">
        ${items
          .map(
            ({ type, mult }) => `
            <a
              href="./?type=${encodeURIComponent(type)}"
              class="matchup-pill matchup-pill--interactive ${modClass}"
              title="Browse ${escapeHtml(type)} type Pokémon"
              style="--badge-color: var(--type-${type});"
            >
              <span class="matchup-type">${escapeHtml(type)}</span>
              <span class="matchup-mult">${formatMultiplier(mult)}</span>
            </a>
          `
          )
          .join("")}
      </div>
    </div>
  `;
}

function renderEvolutionChain(stages, currentId) {
  if (!stages?.length) return `<p class="muted-note">No evolution data available.</p>`;
  return `
    <div class="evo-chain evo-chain--page">
      ${stages
        .map((stage, idx) => {
          const arrow = idx > 0 ? `<span class="evo-arrow" aria-hidden="true">&rarr;</span>` : "";
          const nodes = stage
            .map((mon) => {
              const isCurrent = mon.id === currentId;
              return `
                <a
                  href="./pokemon.html?id=${encodeURIComponent(mon.id)}"
                  class="evo-node ${isCurrent ? "is-current" : ""}"
                  ${isCurrent ? 'aria-current="page"' : ""}
                >
                  ${mon.trigger ? `<span class="evo-trigger">${escapeHtml(mon.trigger)}</span>` : ""}
                  <img src="${mon.sprite || getOfficialArtworkUrl(mon.id)}" alt="${escapeHtml(mon.name)}" width="72" height="72" loading="lazy" />
                  <span class="evo-name">${escapeHtml(mon.name.replace(/-/g, " "))}</span>
                  ${mon.id ? `<span class="evo-id">${formatPokedexNumber(mon.id)}</span>` : ""}
                </a>
              `;
            })
            .join("");
          const branchClass = stage.length >= 2 ? " evo-stage--branch" : "";
          return `${arrow}<div class="evo-stage${branchClass}">${nodes}</div>`;
        })
        .join("")}
    </div>
  `;
}

function renderGenderBar(gender) {
  if (!gender || gender.isGenderless) return `<span class="gender-text">Genderless</span>`;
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

function renderMovesRows(moves) {
  const query = currentMoveSearch.trim().toLowerCase();
  const filtered = moves.filter((m) => {
    if (currentMoveFilter !== "all" && m.methodKey !== currentMoveFilter) return false;
    if (query && !m.name.toLowerCase().includes(query)) return false;
    return true;
  });

  if (!filtered.length) {
    return `<tr><td colspan="3" class="muted-note">No moves match this filter.</td></tr>`;
  }

  const MOVE_LIMIT = 160;
  const visibleMoves = filtered.slice(0, MOVE_LIMIT);
  const rows = visibleMoves
    .map(
      (m) => `
      <tr>
        <td class="move-name">${escapeHtml(m.name)}</td>
        <td><span class="micro-badge">${escapeHtml(m.method)}</span></td>
        <td class="move-level">${m.level > 0 ? `Level ${m.level}` : "—"}</td>
      </tr>
    `
    )
    .join("");

  if (filtered.length > MOVE_LIMIT) {
    return `${rows}<tr><td colspan="3" class="muted-note">Showing first ${MOVE_LIMIT} of ${filtered.length} matching moves — use search or method tabs to narrow down.</td></tr>`;
  }
  return rows;
}

function buildRetroDriftMarkup(details) {
  if (!details.hasRetroDrift) return "";
  const items = [];
  for (const pt of details.pastTypes) {
    items.push(
      `<li><strong>Before ${escapeHtml(pt.generation)}:</strong> Typed as <em>${pt.types.map(escapeHtml).join(" / ")}</em>.</li>`
    );
  }
  for (const pa of details.pastAbilities) {
    const names = pa.abilities
      .map((a) => `${escapeHtml(a.name)}${a.isHidden ? " (Hidden)" : ""}`)
      .join(", ");
    if (names) {
      items.push(
        `<li><strong>Before ${escapeHtml(pa.generation)}:</strong> Had ability <em>${names}</em>.</li>`
      );
    }
  }
  if (details.pastStats.length) {
    items.push(`<li><strong>Base Stats:</strong> Adjusted in an earlier generation balance patch.</li>`);
  }
  return `
    <div class="retro-drift-box">
      <div class="retro-drift-head">
        <span class="micro-badge micro-badge--retro">Retro Drift</span>
        <span>Mechanics changed across generations</span>
      </div>
      <ul>${items.join("")}</ul>
    </div>
  `;
}

function renderDossier(details) {
  const { pokemon, species } = details;
  const displayName = pokemon.name.replace(/-/g, " ");
  const rarityKey = pokemon.rarity || "unknown";
  const rarityLabel = getRarityLabel(pokemon.rarity);

  document.title = `${formatPokedexNumber(pokemon.id)} ${displayName.replace(/\b\w/g, (c) => c.toUpperCase())} // SuperPokedex`;

  if (pokemon.id > 1 && pokemon.id <= 1025) {
    els.navPrev.href = `./pokemon.html?id=${pokemon.id - 1}`;
    els.navPrev.textContent = `← ${formatPokedexNumber(pokemon.id - 1)}`;
    els.navPrev.hidden = false;
  }
  if (pokemon.id >= 1 && pokemon.id < 1025) {
    els.navNext.href = `./pokemon.html?id=${pokemon.id + 1}`;
    els.navNext.textContent = `${formatPokedexNumber(pokemon.id + 1)} →`;
    els.navNext.hidden = false;
  }

  const featuredEntry = details.flavorEntries[0] || {
    text: species.flavorText,
    versions: ["Field Note"],
  };

  const facts = [
    {
      label: "Highest Base Stat",
      value: `${details.highestStat.label} (${details.highestStat.value})`,
      note: "Signature battle strength in base form.",
    },
    {
      label: "Egg Hatch Estimate",
      value: details.eggInfo
        ? `${details.eggInfo.cycles} cycles (~${details.eggInfo.steps.toLocaleString()} steps)`
        : "Unknown",
      note: "Standard PokéAPI step math: (hatch_counter + 1) × 255.",
    },
    {
      label: "Characteristic Quirk",
      value: details.characteristic || "Unassigned",
      note: `Tied to highest stat (${details.highestStat.label}) remainder.`,
    },
    {
      label: "Species & Forms",
      value: species.formsSwitchable
        ? "Switchable Forms"
        : species.hasGenderDifferences
          ? "Visible Gender Differences"
          : details.varieties.length > 1
            ? `${details.varieties.length} Varieties`
            : "Single Standard Form",
      note: `Color: ${species.color} · Body shape: ${species.shape}.`,
    },
  ];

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

  const typeBadges = pokemon.types
    .map(
      (type) => `
      <span class="type-badge" style="--badge-color: var(--type-${type}); --badge-text: var(--type-text-${type}, #0a0a0a); cursor: default;">
        ${escapeHtml(type)}
      </span>
    `
    )
    .join("");

  const varietiesMarkup =
    details.varieties.length > 1
      ? `
      <section class="detail-panel">
        <h3>Forms &amp; Varieties</h3>
        <div class="varieties-grid">
          ${details.varieties
            .map(
              (v) => `
              <a
                href="./pokemon.html?id=${encodeURIComponent(v.slug || v.id)}"
                class="variety-card ${v.id === pokemon.id ? "is-current" : ""}"
              >
                <img src="${v.sprite}" alt="${escapeHtml(v.name)}" width="64" height="64" loading="lazy" />
                <span>${escapeHtml(v.name)}</span>
                ${v.isDefault ? `<span class="micro-badge">Default</span>` : ""}
              </a>
            `
            )
            .join("")}
        </div>
      </section>
    `
      : "";

  const entriesMarkup = details.flavorEntries.length
    ? details.flavorEntries
        .map(
          (entry) => `
          <div class="entry-card">
            <p class="entry-text">${escapeHtml(entry.text)}</p>
            <div class="entry-versions">
              ${entry.versions.map((v) => `<span class="micro-badge">${escapeHtml(v)}</span>`).join("")}
            </div>
          </div>
        `
        )
        .join("")
    : `<p class="muted-note">No English Pokédex entries available.</p>`;

  const methodOptions = [
    ["all", "All Methods"],
    ["level-up", "Level-Up"],
    ["machine", "TM / HM"],
    ["egg", "Egg"],
    ["tutor", "Tutor"],
  ];

  els.content.innerHTML = `
    <section class="detail-hero">
      <div class="modal-art-box detail-art-box">
        <img id="detail-hero-art" src="${pokemon.sprite}" alt="${escapeHtml(displayName)}" />
        <div class="modal-art-controls">
          <button type="button" class="mini-pill-btn" data-toggle-shiny aria-pressed="false">☆ Shiny</button>
          ${details.cryUrl ? `<button type="button" class="mini-pill-btn" data-play-cry>♪ Play Cry</button>` : ""}
        </div>
      </div>

      <div class="detail-hero-info">
        <div class="modal-meta-top">
          <span class="card-id">${formatPokedexNumber(pokemon.id)} · Generation ${pokemon.generation ?? "—"}</span>
          <span class="card-rarity rarity-${rarityKey}">${rarityLabel}</span>
          ${details.hasRetroDrift ? `<span class="micro-badge micro-badge--retro">Retro Drift</span>` : ""}
          ${species.hasGenderDifferences ? `<span class="micro-badge">Gender Differences</span>` : ""}
          ${species.formsSwitchable ? `<span class="micro-badge">Forms Switchable</span>` : ""}
        </div>

        <h1 class="detail-title">${escapeHtml(displayName)}</h1>
        <p class="modal-genus">${escapeHtml(species.genus)}</p>
        <div class="card-types">${typeBadges}</div>

        <div class="modal-flavor-box detail-flavor-box">
          <p id="detail-random-text" class="modal-flavor-text">${escapeHtml(featuredEntry.text)}</p>
          <div class="modal-flavor-footer">
            <span id="detail-random-version" class="flavor-version">${escapeHtml(featuredEntry.versions.slice(0, 3).join(" / "))}</span>
            ${
              details.flavorEntries.length > 1
                ? `<button type="button" class="btn-inline" data-random-entry>↻ Random Entry</button>`
                : ""
            }
          </div>
        </div>

        <div class="modal-actions">
          <a href="./" class="btn btn-accent">&larr; Back to Pokédex</a>
        </div>
      </div>
    </section>

    <section class="detail-panel">
      <h3>Did You Know? &amp; Field Trivia</h3>
      <div class="facts-grid">
        ${facts
          .map(
            (f) => `
            <div class="fact-card">
              <span class="fact-label">${escapeHtml(f.label)}</span>
              <strong class="fact-value">${escapeHtml(f.value)}</strong>
              <span class="fact-note">${escapeHtml(f.note)}</span>
            </div>
          `
          )
          .join("")}
      </div>
      ${buildRetroDriftMarkup(details)}
    </section>

    <div class="detail-two-col">
      <section class="detail-panel">
        <h3>Base Stats &amp; Effort Value Yields</h3>
        ${statsMarkup}
        <div class="stat-total-row">
          <span>Total Base Stats</span>
          <span>${pokemon.bst}</span>
        </div>
        <div class="ev-yield-row">
          ${
            details.evYields.length
              ? `<span class="ev-label">Effort Value Yield:</span> ${details.evYields
                  .map((ev) => `<span class="ev-pill">+${ev.value} ${escapeHtml(ev.label)}</span>`)
                  .join("")}`
              : `<span class="muted-note">No effort value yield data.</span>`
          }
        </div>
      </section>

      <section class="detail-panel">
        <h3>Ecology, Breeding &amp; Growth</h3>
        <div class="meta-grid meta-grid--compact">
          <div class="meta-item"><span>Height</span><strong>${(pokemon.height / 10).toFixed(1)} meters</strong></div>
          <div class="meta-item"><span>Weight</span><strong>${(pokemon.weight / 10).toFixed(1)} kilograms</strong></div>
          <div class="meta-item"><span>Base Experience</span><strong>${pokemon.baseExperience}</strong></div>
          <div class="meta-item"><span>Habitat</span><strong>${escapeHtml(species.habitat)}</strong></div>
          <div class="meta-item"><span>Color</span><strong>${escapeHtml(species.color)}</strong></div>
          <div class="meta-item"><span>Shape</span><strong>${escapeHtml(species.shape)}</strong></div>
          <div class="meta-item"><span>Capture Rate</span><strong>${species.captureRate !== null ? species.captureRate : "—"}</strong></div>
          <div class="meta-item"><span>Base Happiness</span><strong>${species.baseHappiness}</strong></div>
          <div class="meta-item"><span>Growth Rate</span><strong>${escapeHtml(species.growthRate)}</strong></div>
          <div class="meta-item"><span>Egg Groups</span><strong>${escapeHtml(species.eggGroups.join(", ") || "—")}</strong></div>
          <div class="meta-item">
            <span>Hatch Cycles</span>
            <strong>${details.eggInfo ? `${details.eggInfo.cycles} (~${details.eggInfo.steps.toLocaleString()} steps)` : "—"}</strong>
          </div>
          <div class="meta-item">
            <span>Gender Ratio</span>
            <div>${renderGenderBar(details.gender)}</div>
          </div>
        </div>
      </section>
    </div>

    <div class="detail-two-col">
      <section class="detail-panel">
        <h3>Type Matchups</h3>
        <div class="matchups-wrap">
          ${renderMatchupGroup("Weak To", details.matchups.weak, "is-weak")}
          ${renderMatchupGroup("Resistant To", details.matchups.resist, "is-resist")}
          ${renderMatchupGroup("Immune To", details.matchups.immune, "is-immune")}
        </div>
      </section>

      <section class="detail-panel">
        <h3>Abilities</h3>
        <div class="ability-detail-list ability-detail-list--page">
          ${details.abilitiesDetailed
            .map(
              (ab) => `
              <div class="ability-full-card ${ab.isHidden ? "is-hidden" : ""}">
                <span class="ability-pill ${ab.isHidden ? "is-hidden" : ""}">
                  ${escapeHtml(ab.name)}${ab.isHidden ? " (Hidden)" : ""}
                </span>
                <p>${escapeHtml(ab.effect)}</p>
              </div>
            `
            )
            .join("")}
        </div>
      </section>
    </div>

    <section class="detail-panel">
      <h3>Evolution Chain</h3>
      ${renderEvolutionChain(details.evolutionStages, pokemon.id)}
    </section>

    ${varietiesMarkup}

    <section class="detail-panel">
      <h3>Game-by-Game Pokédex Entries (${details.flavorEntries.length})</h3>
      <div class="entries-grid">${entriesMarkup}</div>
    </section>

    <section class="detail-panel">
      <div class="moves-header">
        <h3>Moves (${details.moves.length})</h3>
        <div class="moves-controls">
          <input id="move-search-input" class="number-input moves-search" type="search" placeholder="Search move..." />
          <div class="moves-tabs" role="group" aria-label="Filter moves by learn method">
            ${methodOptions
              .map(
                ([key, label]) => `
                <button
                  type="button"
                  class="chip-btn ${key === currentMoveFilter ? "is-active" : ""}"
                  data-move-filter="${key}"
                >${label}</button>
              `
              )
              .join("")}
          </div>
        </div>
      </div>
      <div class="moves-table-wrap">
        <table class="moves-table">
          <thead>
            <tr>
              <th>Move</th>
              <th>Method</th>
              <th>Level</th>
            </tr>
          </thead>
          <tbody id="moves-tbody">${renderMovesRows(details.moves)}</tbody>
        </table>
      </div>
    </section>
  `;

  els.loading.hidden = true;
  els.error.hidden = true;
  els.content.hidden = false;
}

function bindEvents() {
  els.content.addEventListener("click", (e) => {
    if (!loadedDetails) return;

    const shinyBtn = e.target.closest("[data-toggle-shiny]");
    if (shinyBtn) {
      isShiny = !isShiny;
      const art = document.getElementById("detail-hero-art");
      if (art) art.src = isShiny ? loadedDetails.shinySprite : loadedDetails.pokemon.sprite;
      shinyBtn.classList.toggle("is-active", isShiny);
      shinyBtn.setAttribute("aria-pressed", String(isShiny));
      shinyBtn.textContent = isShiny ? "★ Shiny" : "☆ Shiny";
      return;
    }

    if (e.target.closest("[data-play-cry]") && loadedDetails.cryUrl) {
      if (activeAudio) activeAudio.pause();
      activeAudio = new Audio(loadedDetails.cryUrl);
      activeAudio.volume = 0.4;
      activeAudio.play().catch(() => {});
      return;
    }

    if (e.target.closest("[data-random-entry]") && loadedDetails.flavorEntries.length) {
      const textEl = document.getElementById("detail-random-text");
      const verEl = document.getElementById("detail-random-version");
      const entries = loadedDetails.flavorEntries;
      const current = textEl?.textContent?.trim();
      const pool = entries.length > 1 ? entries.filter((item) => item.text !== current) : entries;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (textEl && pick) textEl.textContent = pick.text;
      if (verEl && pick) verEl.textContent = pick.versions.slice(0, 3).join(" / ");
      return;
    }

    const moveTab = e.target.closest("[data-move-filter]");
    if (moveTab) {
      currentMoveFilter = moveTab.dataset.moveFilter;
      els.content.querySelectorAll("[data-move-filter]").forEach((btn) => {
        btn.classList.toggle("is-active", btn === moveTab);
      });
      const tbody = document.getElementById("moves-tbody");
      if (tbody) tbody.innerHTML = renderMovesRows(loadedDetails.moves);
    }
  });

  els.content.addEventListener("input", (e) => {
    if (e.target.id === "move-search-input" && loadedDetails) {
      currentMoveSearch = e.target.value;
      const tbody = document.getElementById("moves-tbody");
      if (tbody) tbody.innerHTML = renderMovesRows(loadedDetails.moves);
    }
  });
}

async function init() {
  bindEvents();
  const params = new URLSearchParams(window.location.search);
  const idOrName = params.get("id") || params.get("pokemon") || "1";

  try {
    loadedDetails = await getPokemonFullDetails(idOrName);
    renderDossier(loadedDetails);
  } catch (err) {
    els.loading.hidden = true;
    els.errorText.textContent = `Could not load Pokémon "${idOrName}": ${err.message}`;
    els.error.hidden = false;
  }
}

init();
