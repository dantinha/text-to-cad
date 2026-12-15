export interface GithubCadRepo {
  readonly id: string;
  readonly fullName: string;
  readonly description: string;
  readonly url: string;
  readonly license: string;
  readonly stars: number;
  readonly topics: readonly string[];
}

export interface GithubSearchResult {
  readonly repos: readonly GithubCadRepo[];
  readonly fromFallback: boolean;
}

const GITHUB_TIMEOUT_MS = 8000;
const MAX_QUERY_LENGTH = 120;
export const MAX_GITHUB_CACHE_ENTRIES = 50;
const MAX_FULL_NAME_LENGTH = 140;
const MAX_DESCRIPTION_LENGTH = 320;

/**
 * Seleção curada de bibliotecas OpenSCAD open-source amplamente usadas em engenharia mecânica
 * e impressão 3D. Disponível offline e com 0 tokens da API Gemini.
 */
export const CURATED_GITHUB_CAD_REPOS: readonly GithubCadRepo[] = Object.freeze([
  {
    id: 'belfryscad-bosl2',
    fullName: 'BelfrySCAD/BOSL2',
    description:
      'Biblioteca padrão avançada para OpenSCAD com engrenagens, roscas, chanfros, arredondamentos, perfis e fixadores paramétricos.',
    url: 'https://github.com/BelfrySCAD/BOSL2',
    license: 'BSD-2-Clause',
    stars: 3400,
    topics: ['openscad', 'cad', 'gears', 'threads', 'parametric'],
  },
  {
    id: 'openscad-mcad',
    fullName: 'openscad/MCAD',
    description:
      'Biblioteca mecânica oficial do OpenSCAD contendo rolamentos, engrenagens envolventes, motores de passo, porcas e parafusos.',
    url: 'https://github.com/openscad/MCAD',
    license: 'LGPL-2.1',
    stars: 1150,
    topics: ['openscad', 'mechanical', 'bearings', 'motors', 'gears'],
  },
  {
    id: 'vorondesign-voron-2',
    fullName: 'VoronDesign/Voron-2',
    description:
      'Projeto open-source completo de impressora 3D CoreXY com centenas de suportes, polias, cantoneiras e peças mecânicas imprimíveis.',
    url: 'https://github.com/VoronDesign/Voron-2',
    license: 'GPL-3.0',
    stars: 4900,
    topics: ['3d-printing', 'corexy', 'brackets', 'pulleys', 'mechanical'],
  },
  {
    id: 'nophead-nopscadlib',
    fullName: 'nophead/NopSCADlib',
    description:
      'Coleção completa de componentes eletromecânicos, gabinetes, perfis de alumínio, conectores e geração automática de BOM.',
    url: 'https://github.com/nophead/NopSCADlib',
    license: 'GPL-3.0',
    stars: 920,
    topics: ['openscad', 'enclosure', 'extrusions', 'electronics', 'bom'],
  },
  {
    id: 'revarbat-bosl',
    fullName: 'revarbat/BOSL',
    description:
      'Belfry OpenSCAD Library v1 com módulos práticos para juntas, trilhos lineares, engrenagens métricas e máscaras booleanas.',
    url: 'https://github.com/revarbat/BOSL',
    license: 'BSD-2-Clause',
    stars: 860,
    topics: ['openscad', 'library', 'joiners', 'sliders', 'parametric'],
  },
]);

const searchCache = new Map<string, readonly GithubCadRepo[]>();

/** Limpa o cache em memória de buscas do GitHub (útil para isolamento de testes). */
export function clearGithubSearchCache(): void {
  searchCache.clear();
}

/** Valida estritamente que uma URL aponta para `https://github.com/owner/repo` sem porta nem credenciais. */
export function isValidGithubRepoUrl(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0) return false;
  try {
    const parsed = new URL(rawUrl);
    const pathSegments = parsed.pathname.split('/').filter(Boolean);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === 'github.com' &&
      parsed.port === '' &&
      pathSegments.length >= 2 &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

function sanitizeQuery(raw: string): string {
  let clean = '';
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    clean += code < 32 || code === 127 ? ' ' : raw[i];
  }
  return clean.replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY_LENGTH);
}

function filterCuratedFallback(query: string): readonly GithubCadRepo[] {
  const tokens = query
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 0);
  if (tokens.length === 0) return CURATED_GITHUB_CAD_REPOS;

  const matched = CURATED_GITHUB_CAD_REPOS.filter((repo) => {
    const haystack = `${repo.fullName} ${repo.description} ${repo.topics.join(' ')}`.toLowerCase();
    return tokens.some((token) => haystack.includes(token));
  });

  return matched.length > 0 ? matched : CURATED_GITHUB_CAD_REPOS;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseGithubRepoItem(raw: unknown): GithubCadRepo | null {
  if (!isPlainRecord(raw)) return null;

  const idValue = raw['id'];
  const fullName = raw['full_name'];
  const htmlUrl = raw['html_url'];
  const description = raw['description'];
  const stars = raw['stargazers_count'];
  const rawLicense = raw['license'];
  const rawTopics = raw['topics'];

  if (
    (typeof idValue !== 'number' && typeof idValue !== 'string') ||
    typeof fullName !== 'string' ||
    fullName.trim().length === 0 ||
    !isValidGithubRepoUrl(htmlUrl)
  ) {
    return null;
  }

  let license = 'Open-Source';
  if (isPlainRecord(rawLicense)) {
    const spdx = rawLicense['spdx_id'];
    const name = rawLicense['name'];
    if (typeof spdx === 'string' && spdx.trim().length > 0 && spdx !== 'NOASSERTION') {
      license = spdx.trim();
    } else if (typeof name === 'string' && name.trim().length > 0) {
      license = name.trim();
    }
  }

  const topics = Array.isArray(rawTopics)
    ? rawTopics.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 6)
    : [];

  const normalizedUrl = new URL(htmlUrl).href;

  return {
    id: String(idValue),
    fullName: fullName.trim().slice(0, MAX_FULL_NAME_LENGTH),
    description:
      typeof description === 'string' && description.trim().length > 0
        ? description.trim().slice(0, MAX_DESCRIPTION_LENGTH)
        : 'Repositório público OpenSCAD / CAD paramétrico no GitHub.',
    url: normalizedUrl,
    license,
    stars:
      typeof stars === 'number' && Number.isFinite(stars) && stars >= 0 ? Math.round(stars) : 0,
    topics,
  };
}

/**
 * Consulta repositórios públicos OpenSCAD na API aberta do GitHub (0 tokens IA).
 * Suporta cancelamento externo via `AbortSignal` combinado ao timeout de 8 s.
 * Em erro de rede, timeout, HTTP 403/429 ou JSON inválido, retorna a lista curada.
 */
export async function searchGithubCadRepos(
  query: string,
  fetchFn: typeof fetch = fetch,
  signal?: AbortSignal,
): Promise<GithubSearchResult> {
  const sanitized = sanitizeQuery(query);
  if (sanitized.length === 0) {
    return { repos: CURATED_GITHUB_CAD_REPOS, fromFallback: false };
  }

  const cacheKey = sanitized.toLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached) {
    return { repos: cached, fromFallback: false };
  }

  if (signal?.aborted) {
    return { repos: filterCuratedFallback(sanitized), fromFallback: true };
  }

  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  signal?.addEventListener('abort', onExternalAbort, { once: true });
  const timeoutId = setTimeout(() => controller.abort(), GITHUB_TIMEOUT_MS);

  try {
    const endpoint = `https://api.github.com/search/repositories?q=${encodeURIComponent(sanitized)}+openscad&sort=stars&per_page=6`;
    const response = await fetchFn(endpoint, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      return { repos: filterCuratedFallback(sanitized), fromFallback: true };
    }

    const payload: unknown = await response.json();
    if (!isPlainRecord(payload) || !Array.isArray(payload['items'])) {
      return { repos: filterCuratedFallback(sanitized), fromFallback: true };
    }

    const parsedRepos = payload['items']
      .map(parseGithubRepoItem)
      .filter((item): item is GithubCadRepo => item !== null);

    if (parsedRepos.length === 0) {
      return { repos: filterCuratedFallback(sanitized), fromFallback: true };
    }

    if (searchCache.size >= MAX_GITHUB_CACHE_ENTRIES && !searchCache.has(cacheKey)) {
      const oldestKey = searchCache.keys().next().value;
      if (oldestKey !== undefined) {
        searchCache.delete(oldestKey);
      }
    }
    searchCache.set(cacheKey, parsedRepos);
    return { repos: parsedRepos, fromFallback: false };
  } catch {
    return { repos: filterCuratedFallback(sanitized), fromFallback: true };
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}
