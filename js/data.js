import {
  fetchPokemonList,
  fetchPokemonByIdOrName,
  fetchPokemonSpecies,
  fetchByUrl,
  fetchTypeData,
  fetchAbilityData,
  fetchCharacteristic,
} from "./api.js";

export const POKEMON_TYPES = [
  "normal", "fire", "water", "electric", "grass", "ice",
  "fighting", "poison", "ground", "flying", "psychic", "bug",
  "rock", "ghost", "dragon", "dark", "steel", "fairy",
];

export const GENERATIONS = [
  { id: 1, label: "Generation I", min: 1, max: 151 },
  { id: 2, label: "Generation II", min: 152, max: 251 },
  { id: 3, label: "Generation III", min: 252, max: 386 },
  { id: 4, label: "Generation IV", min: 387, max: 493 },
  { id: 5, label: "Generation V", min: 494, max: 649 },
  { id: 6, label: "Generation VI", min: 650, max: 721 },
  { id: 7, label: "Generation VII", min: 722, max: 809 },
  { id: 8, label: "Generation VIII", min: 810, max: 905 },
  { id: 9, label: "Generation IX", min: 906, max: 1025 },
];

export const RARITIES = [
  { id: "common", label: "Common" },
  { id: "uncommon", label: "Uncommon" },
  { id: "rare", label: "Rare" },
  { id: "baby", label: "Baby" },
  { id: "legendary", label: "Legendary" },
  { id: "mythical", label: "Mythical" },
];

export const STAT_LABELS = {
  hp: "HP",
  attack: "ATK",
  defense: "DEF",
  "special-attack": "SP. ATK",
  "special-defense": "SP. DEF",
  speed: "SPD",
};

export const STAT_FULL_LABELS = {
  hp: "Hit Points",
  attack: "Attack",
  defense: "Defense",
  "special-attack": "Special Attack",
  "special-defense": "Special Defense",
  speed: "Speed",
};

export const BASE_STATS = [
  { key: "hp", label: "Hit Points" },
  { key: "attack", label: "Attack" },
  { key: "defense", label: "Defense" },
  { key: "special-attack", label: "Special Attack" },
  { key: "special-defense", label: "Special Defense" },
  { key: "speed", label: "Speed" },
];

export function toTitleCase(text) {
  return String(text || "")
    .replace(/-/g, " ")
    .replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

const pokemonMap = new Map();
const speciesCache = new Map();
const typeCache = new Map();
const abilityCache = new Map();
const evolutionCache = new Map();
const fullDetailCache = new Map();
const characteristicCache = new Map();
let indexPromise = null;
let isIndexReady = false;

export function formatPokedexNumber(id) {
  return `#${String(id).padStart(4, "0")}`;
}

export function getGenerationById(id) {
  const gen = GENERATIONS.find((g) => id >= g.min && id <= g.max);
  return gen ? gen.id : null;
}

export function getRarityLabel(rarityId) {
  const found = RARITIES.find((r) => r.id === rarityId);
  return found ? found.label : "Unknown";
}

export function classifyRarity(species) {
  if (!species) return null;
  if (species.isMythical) return "mythical";
  if (species.isLegendary) return "legendary";
  if (species.isBaby) return "baby";
  const rate = species.captureRate;
  if (typeof rate !== "number" || !Number.isFinite(rate)) return null;
  if (rate >= 120) return "common";
  if (rate >= 60) return "uncommon";
  return "rare";
}

export function getPokemonStat(pokemon, statKey) {
  return pokemon?.statMap?.[statKey] ?? 0;
}

export function buildDetailPageUrl(pokemon) {
  return `./pokemon.html?id=${encodeURIComponent(pokemon.id)}`;
}

export function cleanFlavorText(text) {
  return String(text || "")
    .replace(/[\n\f\r]+/g, " ")
    .replace(/\u00ad/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function getOfficialArtworkUrl(id) {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;
}

export function getShinyArtworkUrl(id) {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/shiny/${id}.png`;
}

export function formatGenderRatio(genderRate) {
  if (genderRate === null || genderRate === undefined || genderRate < 0) {
    return { isGenderless: true, malePct: 0, femalePct: 0, label: "Genderless" };
  }
  const femalePct = Number(((genderRate / 8) * 100).toFixed(1));
  const malePct = Number((100 - femalePct).toFixed(1));
  return {
    isGenderless: false,
    malePct,
    femalePct,
    label: `${malePct}% ♂ / ${femalePct}% ♀`,
  };
}

export function formatEggCycles(hatchCounter) {
  if (typeof hatchCounter !== "number" || !Number.isFinite(hatchCounter)) {
    return null;
  }
  const steps = (hatchCounter + 1) * 255;
  return { cycles: hatchCounter, steps };
}

function formatName(slug) {
  return String(slug || "")
    .replace(/-/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function parseSpeciesDetails(rawSpecies) {
  const englishGenus =
    rawSpecies.genera?.find((g) => g.language.name === "en")?.genus || "Pokémon";
  const englishFlavor =
    cleanFlavorText(
      rawSpecies.flavor_text_entries?.find((e) => e.language.name === "en")?.flavor_text
    ) || "No Pokédex field note available.";

  return {
    genus: englishGenus,
    flavorText: englishFlavor,
    habitat: toTitleCase(rawSpecies.habitat?.name || "Unknown"),
    captureRate:
      typeof rawSpecies.capture_rate === "number" ? rawSpecies.capture_rate : null,
    baseHappiness: rawSpecies.base_happiness ?? "—",
    growthRate: rawSpecies.growth_rate?.name ? toTitleCase(rawSpecies.growth_rate.name) : "—",
    color: rawSpecies.color?.name ? toTitleCase(rawSpecies.color.name) : "—",
    shape: rawSpecies.shape?.name ? toTitleCase(rawSpecies.shape.name) : "—",
    eggGroups: (rawSpecies.egg_groups || []).map((g) => toTitleCase(g.name)),
    hatchCounter:
      typeof rawSpecies.hatch_counter === "number" ? rawSpecies.hatch_counter : null,
    genderRate:
      typeof rawSpecies.gender_rate === "number" ? rawSpecies.gender_rate : null,
    hasGenderDifferences: Boolean(rawSpecies.has_gender_differences),
    formsSwitchable: Boolean(rawSpecies.forms_switchable),
    evolutionChainUrl: rawSpecies.evolution_chain?.url || null,
    isBaby: Boolean(rawSpecies.is_baby),
    isLegendary: Boolean(rawSpecies.is_legendary),
    isMythical: Boolean(rawSpecies.is_mythical),
  };
}

function extractFlavorEntries(rawSpecies) {
  const byText = new Map();
  for (const entry of rawSpecies.flavor_text_entries || []) {
    if (entry.language?.name !== "en") continue;
    const text = cleanFlavorText(entry.flavor_text);
    if (!text) continue;
    const version = formatName(entry.version?.name || "Unknown");
    const key = text.toLowerCase();
    if (!byText.has(key)) {
      byText.set(key, { text, versions: [version] });
    } else if (!byText.get(key).versions.includes(version)) {
      byText.get(key).versions.push(version);
    }
  }
  return Array.from(byText.values());
}

function formatEvolutionTrigger(details) {
  if (!details || !details.length) return "";
  const d = details[0];
  const parts = [];
  if (d.min_level) parts.push(`Level ${d.min_level}`);
  if (d.item?.name) parts.push(formatName(d.item.name));
  if (d.held_item?.name) parts.push(`Hold ${formatName(d.held_item.name)}`);
  if (d.min_happiness) parts.push(`Happiness ${d.min_happiness}+`);
  if (d.min_affection) parts.push(`Affection ${d.min_affection}+`);
  if (d.min_beauty) parts.push(`Beauty ${d.min_beauty}+`);
  if (d.known_move?.name) parts.push(`Know ${formatName(d.known_move.name)}`);
  if (d.known_move_type?.name) parts.push(`${formatName(d.known_move_type.name)} move`);
  if (d.location?.name) parts.push(formatName(d.location.name));
  if (d.time_of_day) parts.push(formatName(d.time_of_day));
  if (d.trigger?.name === "trade" && !parts.length) parts.push("Trade");
  else if (d.trigger?.name === "trade") parts.unshift("Trade");
  if (!parts.length && d.trigger?.name) parts.push(formatName(d.trigger.name));
  return parts.join(" · ");
}

function flattenEvolutionTree(node, stages = [], depth = 0, parentTrigger = "") {
  if (!node) return stages;
  const id = extractIdFromUrl(node.species?.url);
  if (!stages[depth]) stages[depth] = [];
  stages[depth].push({
    id,
    name: node.species?.name || "unknown",
    sprite: id ? getOfficialArtworkUrl(id) : "",
    trigger: parentTrigger,
  });

  for (const next of node.evolves_to || []) {
    flattenEvolutionTree(
      next,
      stages,
      depth + 1,
      formatEvolutionTrigger(next.evolution_details)
    );
  }
  return stages;
}

export async function getTypeMatchups(types) {
  const multipliers = new Map();
  const typeList = await Promise.all(
    types.map(async (t) => {
      if (!typeCache.has(t)) {
        typeCache.set(t, await fetchTypeData(t));
      }
      return typeCache.get(t);
    })
  );

  for (const data of typeList) {
    const rel = data.damage_relations;
    if (!rel) continue;
    for (const x of rel.double_damage_from || []) {
      multipliers.set(x.name, (multipliers.get(x.name) ?? 1) * 2);
    }
    for (const x of rel.half_damage_from || []) {
      multipliers.set(x.name, (multipliers.get(x.name) ?? 1) * 0.5);
    }
    for (const x of rel.no_damage_from || []) {
      multipliers.set(x.name, 0);
    }
  }

  const weak = [];
  const resist = [];
  const immune = [];

  for (const [type, mult] of multipliers.entries()) {
    if (mult === 0) immune.push({ type, mult });
    else if (mult > 1) weak.push({ type, mult });
    else if (mult < 1) resist.push({ type, mult });
  }

  const sortByMult = (a, b) => b.mult - a.mult || a.type.localeCompare(b.type);
  weak.sort(sortByMult);
  resist.sort((a, b) => a.mult - b.mult || a.type.localeCompare(b.type));
  immune.sort((a, b) => a.type.localeCompare(b.type));

  return { weak, resist, immune };
}

export async function getAbilityDetails(abilityRef) {
  const key = abilityRef.name || abilityRef.url;
  if (abilityCache.has(key)) return abilityCache.get(key);
  const raw = await fetchAbilityData(abilityRef.url || abilityRef.name);
  const enEffect = raw.effect_entries?.find((e) => e.language?.name === "en");
  const enFlavor = raw.flavor_text_entries?.find((e) => e.language?.name === "en");
  const parsed = {
    name: formatName(raw.name),
    shortEffect: cleanFlavorText(enEffect?.short_effect || enFlavor?.flavor_text || ""),
    effect: cleanFlavorText(enEffect?.effect || enFlavor?.flavor_text || "No description available."),
  };
  abilityCache.set(key, parsed);
  return parsed;
}

export async function getEvolutionStages(evolutionChainUrl) {
  if (!evolutionChainUrl) return [];
  if (evolutionCache.has(evolutionChainUrl)) {
    return evolutionCache.get(evolutionChainUrl);
  }
  const rawChain = await fetchByUrl(evolutionChainUrl);
  const stages = flattenEvolutionTree(rawChain.chain);
  evolutionCache.set(evolutionChainUrl, stages);
  return stages;
}

function buildCharacteristicHint(highestStatKey, highestStatValue) {
  const statOrder = {
    hp: 1,
    attack: 2,
    defense: 3,
    speed: 4,
    "special-attack": 5,
    "special-defense": 6,
  };
  const offset = statOrder[highestStatKey] || 1;
  // PokéAPI characteristic IDs cycle by stat (1..6), IV mod 5 = 0..4
  const remainder = highestStatValue % 5;
  return offset + remainder * 6;
}

export async function getPokemonFullDetails(idOrName) {
  const cacheKey = String(idOrName).toLowerCase();
  if (fullDetailCache.has(cacheKey)) {
    return fullDetailCache.get(cacheKey);
  }

  const raw = await fetchPokemonByIdOrName(idOrName);
  const rawSpecies = await fetchPokemonSpecies(raw.species?.url || raw.id);
  const species = parseSpeciesDetails(rawSpecies);
  speciesCache.set(raw.id, species);

  const normalized = normalizePokemon(raw, species);
  pokemonMap.set(normalized.id, normalized);

  const flavorEntries = extractFlavorEntries(rawSpecies);
  const evYields = raw.stats
    .filter((s) => s.effort > 0)
    .map((s) => ({
      key: s.stat.name,
      label: STAT_FULL_LABELS[s.stat.name] || toTitleCase(s.stat.name),
      value: s.effort,
    }));

  const pastTypes = (raw.past_types || []).map((entry) => ({
    generation: formatName(entry.generation?.name || "earlier generation"),
    types: (entry.types || []).map((t) => t.type.name),
  }));
  const pastAbilities = (raw.past_abilities || []).map((entry) => ({
    generation: formatName(entry.generation?.name || "earlier generation"),
    abilities: (entry.abilities || [])
      .filter((a) => a.ability)
      .map((a) => ({ name: formatName(a.ability.name), isHidden: Boolean(a.is_hidden) })),
  }));
  const pastStats = Array.isArray(raw.past_stats) ? raw.past_stats : [];
  const hasRetroDrift =
    pastTypes.length > 0 || pastAbilities.length > 0 || pastStats.length > 0;

  const highestStat = normalized.stats.reduce(
    (best, cur) => (cur.value > best.value ? cur : best),
    normalized.stats[0]
  );

  const charId = buildCharacteristicHint(highestStat.key, highestStat.value);
  const [matchups, evolutionStages, abilitiesDetailed, characteristic] =
    await Promise.all([
      getTypeMatchups(normalized.types).catch(() => ({ weak: [], resist: [], immune: [] })),
      getEvolutionStages(species.evolutionChainUrl).catch(() => []),
      Promise.all(
        raw.abilities.map(async (a) => {
          try {
            const info = await getAbilityDetails({ name: a.ability.name, url: a.ability.url });
            return { ...info, isHidden: Boolean(a.is_hidden) };
          } catch {
            return {
              name: formatName(a.ability.name),
              isHidden: Boolean(a.is_hidden),
              shortEffect: "",
              effect: "Description unavailable right now.",
            };
          }
        })
      ),
      (characteristicCache.has(charId)
        ? Promise.resolve(characteristicCache.get(charId))
        : fetchCharacteristic(charId)
            .then((c) => {
              const line =
                c.descriptions?.find((d) => d.language?.name === "en")?.description || "";
              characteristicCache.set(charId, line);
              return line;
            })
            .catch(() => "")),
    ]);

  const varieties = (rawSpecies.varieties || []).map((v) => {
    const vId = extractIdFromUrl(v.pokemon?.url);
    return {
      id: vId,
      name: formatName(v.pokemon?.name || ""),
      slug: v.pokemon?.name || "",
      isDefault: Boolean(v.is_default),
      sprite: vId ? getOfficialArtworkUrl(vId) : "",
    };
  });

  const moves = (raw.moves || [])
    .map((m) => {
      const latest = m.version_group_details?.[m.version_group_details.length - 1];
      return {
        name: formatName(m.move?.name || ""),
        method: formatName(latest?.move_learn_method?.name || "other"),
        methodKey: latest?.move_learn_method?.name || "other",
        level: latest?.level_learned_at ?? 0,
      };
    })
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));

  const shinySprite =
    raw.sprites?.other?.["official-artwork"]?.front_shiny ||
    raw.sprites?.front_shiny ||
    getShinyArtworkUrl(raw.id);

  const cryUrl = raw.cries?.latest || raw.cries?.legacy || null;

  const details = {
    pokemon: normalized,
    species,
    flavorEntries,
    evYields,
    matchups,
    evolutionStages,
    abilitiesDetailed,
    pastTypes,
    pastAbilities,
    pastStats,
    hasRetroDrift,
    highestStat: {
      ...highestStat,
      label: STAT_FULL_LABELS[highestStat.key] || toTitleCase(highestStat.key),
    },
    characteristic,
    varieties,
    moves,
    shinySprite,
    cryUrl,
    gender: formatGenderRatio(species.genderRate),
    eggInfo: formatEggCycles(species.hatchCounter),
  };

  fullDetailCache.set(String(raw.id), details);
  fullDetailCache.set(String(raw.name).toLowerCase(), details);
  return details;
}

function normalizePokemon(raw, species = null) {
  const stats = raw.stats.map((s) => ({
    key: s.stat.name,
    value: s.base_stat,
  }));
  const statMap = Object.fromEntries(stats.map((s) => [s.key, s.value]));
  const bst = stats.reduce((sum, s) => sum + s.value, 0);
  const types = raw.types
    .sort((a, b) => a.slot - b.slot)
    .map((t) => t.type.name);
  const rarity = classifyRarity(species);
  const rarityLabel = rarity ? getRarityLabel(rarity) : "";

  return {
    id: raw.id,
    name: raw.name,
    types,
    generation: getGenerationById(raw.id),
    rarity,
    captureRate: species?.captureRate ?? null,
    isBaby: Boolean(species?.isBaby),
    isLegendary: Boolean(species?.isLegendary),
    isMythical: Boolean(species?.isMythical),
    bst,
    stats,
    statMap,
    height: raw.height,
    weight: raw.weight,
    baseExperience: raw.base_experience ?? "—",
    abilities: raw.abilities.map((a) => ({
      name: toTitleCase(a.ability.name),
      isHidden: Boolean(a.is_hidden),
    })),
    speciesUrl: raw.species?.url || null,
    sprite:
      raw.sprites?.other?.["official-artwork"]?.front_default ||
      raw.sprites?.front_default ||
      "",
    searchKey: `${raw.id} ${formatPokedexNumber(raw.id)} ${raw.name} ${types.join(" ")} ${rarityLabel}`.toLowerCase(),
  };
}

export function getPokemonById(id) {
  return pokemonMap.get(Number(id)) || null;
}

export function getAllIndexedPokemon() {
  return Array.from(pokemonMap.values());
}

export function getIndexStatus() {
  return { ready: isIndexReady, count: pokemonMap.size };
}

function extractIdFromUrl(url) {
  const match = String(url || "").match(/\/(\d+)\/?$/);
  return match ? Number(match[1]) : null;
}

export async function preloadPokemonIndex(onProgress, onBatch) {
  if (indexPromise) return indexPromise;

  indexPromise = (async () => {
    const listData = await fetchPokemonList(1025);
    const entries = listData.results || [];
    const total = entries.length;
    const batchSize = 24;
    let completed = 0;

    for (let i = 0; i < total; i += batchSize) {
      const batch = entries.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (entry) => {
          const id = extractIdFromUrl(entry.url);
          try {
            const rawPromise = fetchPokemonByIdOrName(id ?? entry.name);
            const speciesPromise =
              id !== null
                ? speciesCache.has(id)
                  ? Promise.resolve(speciesCache.get(id))
                  : fetchPokemonSpecies(id)
                      .then((rawSpecies) => {
                        const parsed = parseSpeciesDetails(rawSpecies);
                        speciesCache.set(id, parsed);
                        return parsed;
                      })
                      .catch(() => null)
                : Promise.resolve(null);

            const [raw, speciesFromId] = await Promise.all([rawPromise, speciesPromise]);
            let species = speciesFromId || speciesCache.get(raw.id) || null;
            if (!species) {
              try {
                const rawSpecies = await fetchPokemonSpecies(raw.species?.url || raw.id);
                species = parseSpeciesDetails(rawSpecies);
                speciesCache.set(raw.id, species);
              } catch {
                species = null;
              }
            }
            const normalized = normalizePokemon(raw, species);
            pokemonMap.set(normalized.id, normalized);
          } catch {
            // Skip individual transient failures gracefully
          } finally {
            completed += 1;
            if (typeof onProgress === "function") {
              onProgress(completed, total);
            }
          }
        })
      );

      if (typeof onBatch === "function") {
        onBatch(completed, total, i === 0);
      }
    }

    isIndexReady = true;
    return getAllIndexedPokemon();
  })().catch((err) => {
    indexPromise = null;
    throw err;
  });

  return indexPromise;
}

export async function getPokemonSpeciesDetails(pokemon) {
  if (!pokemon) return null;
  if (speciesCache.has(pokemon.id)) {
    return speciesCache.get(pokemon.id);
  }

  const rawSpecies = await fetchPokemonSpecies(pokemon.speciesUrl || pokemon.id);
  const details = parseSpeciesDetails(rawSpecies);
  speciesCache.set(pokemon.id, details);

  if (pokemonMap.has(pokemon.id) && !pokemon.rarity) {
    const existing = pokemonMap.get(pokemon.id);
    const rarity = classifyRarity(details);
    existing.rarity = rarity;
    existing.captureRate = details.captureRate;
    existing.isBaby = details.isBaby;
    existing.isLegendary = details.isLegendary;
    existing.isMythical = details.isMythical;
    if (rarity) {
      existing.searchKey = `${existing.searchKey} ${getRarityLabel(rarity).toLowerCase()}`;
    }
  }

  return details;
}