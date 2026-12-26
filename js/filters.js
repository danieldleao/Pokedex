import { getPokemonStat } from "./data.js";

const STAT_KEYS = [
  "hp",
  "attack",
  "defense",
  "special-attack",
  "special-defense",
  "speed",
];

function createEmptyMinStats() {
  return Object.fromEntries(STAT_KEYS.map((key) => [key, 0]));
}

export const filterState = {
  search: "",
  types: new Set(),
  rarities: new Set(),
  generations: new Set(),
  bstMin: null,
  bstMax: null,
  minStats: createEmptyMinStats(),
  heightMin: null,
  heightMax: null,
  weightMin: null,
  weightMax: null,
  browseAll: false,
  sortBy: "id-asc",
};

export function hasActiveStatFilter() {
  if (filterState.bstMin !== null || filterState.bstMax !== null) return true;
  if (filterState.heightMin !== null || filterState.heightMax !== null) return true;
  if (filterState.weightMin !== null || filterState.weightMax !== null) return true;
  return STAT_KEYS.some((key) => filterState.minStats[key] > 0);
}

export function hasActiveFilter() {
  return (
    filterState.browseAll ||
    filterState.search.trim().length > 0 ||
    filterState.types.size > 0 ||
    filterState.rarities.size > 0 ||
    filterState.generations.size > 0 ||
    hasActiveStatFilter()
  );
}

export function getActiveSortStat() {
  if (!filterState.sortBy.endsWith("-desc")) return null;
  const key = filterState.sortBy.slice(0, -5);
  return STAT_KEYS.includes(key) ? key : null;
}

export function toggleTypeFilter(type) {
  const key = String(type).toLowerCase();
  if (filterState.types.has(key)) {
    filterState.types.delete(key);
  } else {
    filterState.types.add(key);
  }
  filterState.browseAll = false;
}

export function toggleRarityFilter(rarityId) {
  const key = String(rarityId).toLowerCase();
  if (filterState.rarities.has(key)) {
    filterState.rarities.delete(key);
  } else {
    filterState.rarities.add(key);
  }
  filterState.browseAll = false;
}

export function toggleGenerationFilter(genId) {
  const id = Number(genId);
  if (filterState.generations.has(id)) {
    filterState.generations.delete(id);
  } else {
    filterState.generations.add(id);
  }
  filterState.browseAll = false;
}

export function setMinStatFilter(statKey, value) {
  if (!STAT_KEYS.includes(statKey)) return;
  const parsed = Number(value);
  filterState.minStats[statKey] = Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  filterState.browseAll = false;
}

export function resetAllFilters() {
  filterState.search = "";
  filterState.types.clear();
  filterState.rarities.clear();
  filterState.generations.clear();
  filterState.bstMin = null;
  filterState.bstMax = null;
  filterState.minStats = createEmptyMinStats();
  filterState.heightMin = null;
  filterState.heightMax = null;
  filterState.weightMin = null;
  filterState.weightMax = null;
  filterState.browseAll = false;
}

export function applyFilters(list) {
  const query = filterState.search.trim().toLowerCase().replace(/^#/, "");

  const filtered = list.filter((p) => {
    if (filterState.types.size > 0) {
      for (const requiredType of filterState.types) {
        if (!p.types.includes(requiredType)) return false;
      }
    }

    if (filterState.rarities.size > 0) {
      if (!p.rarity || !filterState.rarities.has(p.rarity)) return false;
    }

    if (filterState.generations.size > 0) {
      if (!filterState.generations.has(p.generation)) return false;
    }

    if (filterState.bstMin !== null && p.bst < filterState.bstMin) {
      return false;
    }
    if (filterState.bstMax !== null && p.bst > filterState.bstMax) {
      return false;
    }

    for (const statKey of STAT_KEYS) {
      const minValue = filterState.minStats[statKey];
      if (minValue > 0 && getPokemonStat(p, statKey) < minValue) {
        return false;
      }
    }

    const heightMeters = p.height / 10;
    if (filterState.heightMin !== null && heightMeters < filterState.heightMin) {
      return false;
    }
    if (filterState.heightMax !== null && heightMeters > filterState.heightMax) {
      return false;
    }

    const weightKg = p.weight / 10;
    if (filterState.weightMin !== null && weightKg < filterState.weightMin) {
      return false;
    }
    if (filterState.weightMax !== null && weightKg > filterState.weightMax) {
      return false;
    }

    if (query) {
      const exactId = String(p.id) === query;
      if (!exactId && !p.searchKey.includes(query)) return false;
    }

    return true;
  });

  const sortStat = getActiveSortStat();

  return filtered.sort((a, b) => {
    if (sortStat) {
      return getPokemonStat(b, sortStat) - getPokemonStat(a, sortStat) || b.bst - a.bst || a.id - b.id;
    }

    switch (filterState.sortBy) {
      case "id-desc":
        return b.id - a.id;
      case "name-asc":
        return a.name.localeCompare(b.name);
      case "bst-desc":
        return b.bst - a.bst || a.id - b.id;
      case "bst-asc":
        return a.bst - b.bst || a.id - b.id;
      case "id-asc":
      default:
        return a.id - b.id;
    }
  });
}