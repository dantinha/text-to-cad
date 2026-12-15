import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearGithubSearchCache,
  CURATED_GITHUB_CAD_REPOS,
  isValidGithubRepoUrl,
  MAX_GITHUB_CACHE_ENTRIES,
  searchGithubCadRepos,
} from '@/app/githubLibrary';

describe('githubLibrary.ts (Biblioteca Open-Source GitHub — 0 tokens IA)', () => {
  afterEach(() => {
    clearGithubSearchCache();
    vi.restoreAllMocks();
  });

  it('expõe 5 repositórios curados reais com URLs https://github.com válidas', () => {
    expect(CURATED_GITHUB_CAD_REPOS).toHaveLength(5);
    const names = CURATED_GITHUB_CAD_REPOS.map((repo) => repo.fullName);
    expect(names).toEqual([
      'BelfrySCAD/BOSL2',
      'openscad/MCAD',
      'VoronDesign/Voron-2',
      'nophead/NopSCADlib',
      'revarbat/BOSL',
    ]);
    for (const repo of CURATED_GITHUB_CAD_REPOS) {
      expect(isValidGithubRepoUrl(repo.url)).toBe(true);
    }
  });

  it('valida estritamente URLs apenas para https://github.com/owner/repo sem porta nem credenciais', () => {
    expect(isValidGithubRepoUrl('https://github.com/BelfrySCAD/BOSL2')).toBe(true);
    expect(isValidGithubRepoUrl('https://github.com/BelfrySCAD/BOSL2/tree/master')).toBe(true);
    expect(isValidGithubRepoUrl('https://github.com/only-owner')).toBe(false);
    expect(isValidGithubRepoUrl('https://github.com:8443/BelfrySCAD/BOSL2')).toBe(false);
    expect(isValidGithubRepoUrl('http://github.com/BelfrySCAD/BOSL2')).toBe(false);
    expect(isValidGithubRepoUrl('https://evil.example.com/BelfrySCAD/BOSL2')).toBe(false);
    expect(isValidGithubRepoUrl('javascript:alert(1)')).toBe(false);
    expect(isValidGithubRepoUrl('https://github.com/')).toBe(false);
    expect(isValidGithubRepoUrl('https://user:pass@github.com/foo/bar')).toBe(false);
    expect(isValidGithubRepoUrl('')).toBe(false);
    expect(isValidGithubRepoUrl(null)).toBe(false);
  });

  it('retorna lista curada sem chamar rede quando query está vazia', async () => {
    const mockFetch = vi.fn();
    const res = await searchGithubCadRepos('   ', mockFetch as unknown as typeof fetch);

    expect(mockFetch).not.toHaveBeenCalled();
    expect(res.fromFallback).toBe(false);
    expect(res.repos).toEqual(CURATED_GITHUB_CAD_REPOS);
  });

  it('consulta API pública do GitHub, filtra URLs inseguras e usa cache em memória', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        items: [
          {
            id: 101,
            full_name: 'maker/parametric-gears',
            description: 'Engrenagens paramétricas em OpenSCAD',
            html_url: 'https://github.com/maker/parametric-gears',
            stargazers_count: 420,
            license: { spdx_id: 'MIT' },
            topics: ['openscad', 'gears'],
          },
          {
            id: 102,
            full_name: 'evil/xss-repo',
            description: 'URL inválida deve ser descartada',
            html_url: 'javascript:alert(1)',
            stargazers_count: 9999,
            license: { spdx_id: 'MIT' },
            topics: ['openscad'],
          },
          {
            id: 103,
            full_name: 'maker/no-license-repo',
            description: null,
            html_url: 'https://github.com/maker/no-license-repo',
            stargazers_count: 15,
            license: { spdx_id: 'NOASSERTION', name: 'Other Open License' },
            topics: null,
          },
        ],
      }),
    });

    const first = await searchGithubCadRepos('gears', mockFetch as unknown as typeof fetch);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledWith(
      'https://api.github.com/search/repositories?q=gears+openscad&sort=stars&per_page=6',
      expect.objectContaining({
        method: 'GET',
        headers: { Accept: 'application/vnd.github+json' },
        signal: expect.any(AbortSignal),
      }),
    );
    expect(first.fromFallback).toBe(false);
    expect(first.repos).toHaveLength(2);
    expect(first.repos[0]?.fullName).toBe('maker/parametric-gears');
    expect(first.repos[0]?.license).toBe('MIT');
    expect(first.repos[1]?.license).toBe('Other Open License');

    // Segunda chamada com mesma query (case-insensitive) usa cache sem nova requisição
    const second = await searchGithubCadRepos('  GEARS ', mockFetch as unknown as typeof fetch);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(second.repos).toEqual(first.repos);

    // Após clearGithubSearchCache, chama fetch novamente
    clearGithubSearchCache();
    await searchGithubCadRepos('gears', mockFetch as unknown as typeof fetch);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('aciona fallback curado filtrado em HTTP 403/429, erro de rede ou JSON inválido', async () => {
    const rateLimitedFetch = vi.fn().mockResolvedValue({ ok: false, status: 403 });
    const res403 = await searchGithubCadRepos('bosl2', rateLimitedFetch as unknown as typeof fetch);
    expect(res403.fromFallback).toBe(true);
    expect(res403.repos.some((r) => r.fullName === 'BelfrySCAD/BOSL2')).toBe(true);

    const networkErrorFetch = vi.fn().mockRejectedValue(new Error('Offline'));
    const resOffline = await searchGithubCadRepos(
      'termo-inexistente-xyz',
      networkErrorFetch as unknown as typeof fetch,
    );
    expect(resOffline.fromFallback).toBe(true);
    expect(resOffline.repos).toEqual(CURATED_GITHUB_CAD_REPOS);

    const badJsonFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ unexpected: true }),
    });
    const resBadJson = await searchGithubCadRepos('mcad', badJsonFetch as unknown as typeof fetch);
    expect(resBadJson.fromFallback).toBe(true);
    expect(resBadJson.repos.some((r) => r.fullName === 'openscad/MCAD')).toBe(true);

    const emptyValidItemsFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [{ id: 1, full_name: 'x', html_url: 'http://insecure.com/x' }] }),
    });
    const resEmpty = await searchGithubCadRepos(
      'voron',
      emptyValidItemsFetch as unknown as typeof fetch,
    );
    expect(resEmpty.fromFallback).toBe(true);
    expect(resEmpty.repos.some((r) => r.fullName === 'VoronDesign/Voron-2')).toBe(true);
  });

  it('suporta AbortSignal externo (pré-abortado e durante o fetch), trunca campos e limita cache em 50 chaves', async () => {
    // 1. Sinal já abortado não chama fetch
    const preAborted = new AbortController();
    preAborted.abort();
    const neverFetch = vi.fn();
    const resPreAborted = await searchGithubCadRepos(
      'bosl2',
      neverFetch as unknown as typeof fetch,
      preAborted.signal,
    );
    expect(neverFetch).not.toHaveBeenCalled();
    expect(resPreAborted.fromFallback).toBe(true);

    // 2. Sinal abortado durante requisição propaga abort para o fetch interno
    const externalController = new AbortController();
    let capturedInternalSignal: AbortSignal | undefined;
    const inflightFetch = vi.fn((_url: string, init?: RequestInit) => {
      capturedInternalSignal = init?.signal ?? undefined;
      return new Promise<Response>((_resolve, reject) => {
        capturedInternalSignal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    });

    const pendingPromise = searchGithubCadRepos(
      'pulleys',
      inflightFetch as unknown as typeof fetch,
      externalController.signal,
    );
    expect(capturedInternalSignal?.aborted).toBe(false);
    externalController.abort();
    expect(capturedInternalSignal?.aborted).toBe(true);
    const resAborted = await pendingPromise;
    expect(resAborted.fromFallback).toBe(true);

    // 3. Teto do cache (MAX_GITHUB_CACHE_ENTRIES = 50) + truncagem de fullName (140) e description (320)
    const longName = `org/${'a'.repeat(200)}`;
    const longDesc = 'd'.repeat(500);
    const makeOkFetch = vi.fn().mockImplementation(async (url: string) => ({
      ok: true,
      json: async () => ({
        items: [
          {
            id: url,
            full_name: longName,
            description: longDesc,
            html_url: 'https://github.com/org/repo',
            stargazers_count: 10,
            license: { spdx_id: 'MIT' },
            topics: ['openscad'],
          },
        ],
      }),
    }));

    const first = await searchGithubCadRepos('query-0', makeOkFetch as unknown as typeof fetch);
    expect(first.repos[0]?.fullName).toHaveLength(140);
    expect(first.repos[0]?.description).toHaveLength(320);

    for (let i = 1; i <= MAX_GITHUB_CACHE_ENTRIES; i += 1) {
      await searchGithubCadRepos(`query-${i}`, makeOkFetch as unknown as typeof fetch);
    }
    expect(makeOkFetch).toHaveBeenCalledTimes(MAX_GITHUB_CACHE_ENTRIES + 1);

    // query-0 deve ter sido despejada pelo teto de 50 entradas -> requer nova chamada
    await searchGithubCadRepos('query-0', makeOkFetch as unknown as typeof fetch);
    expect(makeOkFetch).toHaveBeenCalledTimes(MAX_GITHUB_CACHE_ENTRIES + 2);
  });
});
