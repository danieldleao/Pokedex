const POKE_API_BASE = "https://pokeapi.co/api/v2";
const inFlightRequests = new Map();

async function fetchJson(url) {
  if (inFlightRequests.has(url)) {
    return inFlightRequests.get(url);
  }

  const request = fetch(url)
    .then((res) => {
      if (!res.ok) {
        throw new Error(`PokéAPI request failed (${res.status}) for ${url}`);
      }
      return res.json();
    })
    .finally(() => {
      inFlightRequests.delete(url);
    });

  inFlightRequests.set(url, request);
  return request;
}

export async function fetchPokemonList(limit = 1025) {
  return fetchJson(`${POKE_API_BASE}/pokemon?limit=${limit}&offset=0`);
}

export async function fetchPokemonByIdOrName(idOrName) {
  return fetchJson(`${POKE_API_BASE}/pokemon/${encodeURIComponent(idOrName)}`);
}

export async function fetchPokemonSpecies(speciesUrlOrId) {
  const url = String(speciesUrlOrId).startsWith("http")
    ? speciesUrlOrId
    : `${POKE_API_BASE}/pokemon-species/${encodeURIComponent(speciesUrlOrId)}`;
  return fetchJson(url);
}

export async function fetchByUrl(url) {
  return fetchJson(url);
}

export async function fetchTypeData(typeName) {
  return fetchJson(`${POKE_API_BASE}/type/${encodeURIComponent(typeName)}`);
}

export async function fetchAbilityData(abilityUrlOrName) {
  const url = String(abilityUrlOrName).startsWith("http")
    ? abilityUrlOrName
    : `${POKE_API_BASE}/ability/${encodeURIComponent(abilityUrlOrName)}`;
  return fetchJson(url);
}

export async function fetchCharacteristic(id) {
  return fetchJson(`${POKE_API_BASE}/characteristic/${encodeURIComponent(id)}`);
}