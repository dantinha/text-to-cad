import {
  BookOpen,
  ExternalLink,
  GitFork,
  Loader2,
  Maximize2,
  Search,
  SlidersHorizontal,
  Star,
} from 'lucide-react';
import { type FormEvent, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Badge, Button, Card, CardContent, CardHeader, Input } from '@/components/ui';
import { PT_BR } from '@/i18n/pt-BR';
import {
  LIBRARY_MODELS,
  PRESET_CATEGORY_LABELS,
  type PresetCategory,
  type PresetDefinition,
} from '@/presets';
import {
  CURATED_GITHUB_CAD_REPOS,
  type GithubCadRepo,
  searchGithubCadRepos,
} from './githubLibrary';

export interface LibraryPageProps {
  readonly activePresetId: string;
  readonly isAiActive: boolean;
  readonly onOpenInModelar: (presetId: string) => void;
  readonly onOpenInStudio: (presetId: string) => void;
}

const CATEGORIES: readonly PresetCategory[] = [
  'suportes',
  'transmissao',
  'organizacao',
  'conexoes',
];

const STAR_FORMATTER = new Intl.NumberFormat('pt-BR');

/** Ícone técnico SVG geométrico por categoria CAD (sem emojis). */
function CategoryIcon({ category }: { readonly category: PresetCategory }) {
  switch (category) {
    case 'suportes':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4 text-[#F97316]"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          aria-hidden="true"
        >
          <path d="M5 4v15h14v-4H9V4H5Z" />
          <circle cx="15" cy="17" r="1" fill="currentColor" />
          <circle cx="7" cy="8" r="1" fill="currentColor" />
        </svg>
      );
    case 'transmissao':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4 text-[#F97316]"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="2" />
          <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
        </svg>
      );
    case 'organizacao':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4 text-[#F97316]"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          aria-hidden="true"
        >
          <rect x="3" y="5" width="18" height="14" rx="1.5" />
          <path d="M9 5v14M15 5v14M3 12h18" />
        </svg>
      );
    case 'conexoes':
      return (
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4 text-[#F97316]"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="3.5" />
          <circle cx="12" cy="6.2" r="0.8" fill="currentColor" />
          <circle cx="12" cy="17.8" r="0.8" fill="currentColor" />
          <circle cx="6.2" cy="12" r="0.8" fill="currentColor" />
          <circle cx="17.8" cy="12" r="0.8" fill="currentColor" />
        </svg>
      );
  }
}

function matchesFilter(model: PresetDefinition, query: string): boolean {
  if (!query) return true;
  const haystack =
    `${model.name} ${model.description} ${model.sourceRepo} ${model.tags.join(' ')} ${PRESET_CATEGORY_LABELS[model.category]}`.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((token) => haystack.includes(token));
}

/**
 * Tela 2 — Biblioteca Open-Source (0 tokens IA):
 * Catálogo local de 12 modelos paramétricos + busca ao vivo em repositórios OpenSCAD no GitHub.
 */
export function LibraryPage({
  activePresetId,
  isAiActive,
  onOpenInModelar,
  onOpenInStudio,
}: LibraryPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | PresetCategory>('all');

  const [githubQuery, setGithubQuery] = useState('');
  const [githubRepos, setGithubRepos] =
    useState<readonly GithubCadRepo[]>(CURATED_GITHUB_CAD_REPOS);
  const [githubLoading, setGithubLoading] = useState(false);
  const [githubFallback, setGithubFallback] = useState(false);

  const searchInputId = useId();
  const githubInputId = useId();
  const abortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const filteredModels = useMemo(() => {
    const trimmed = searchQuery.trim();
    return LIBRARY_MODELS.filter((model) => {
      if (selectedCategory !== 'all' && model.category !== selectedCategory) {
        return false;
      }
      return matchesFilter(model, trimmed);
    });
  }, [searchQuery, selectedCategory]);

  const handleGithubSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const reqSeq = ++requestSeqRef.current;

    setGithubLoading(true);
    try {
      const result = await searchGithubCadRepos(githubQuery, fetch, controller.signal);
      if (controller.signal.aborted || reqSeq !== requestSeqRef.current) {
        return;
      }
      setGithubRepos(result.repos);
      setGithubFallback(result.fromFallback);
    } finally {
      if (!controller.signal.aborted && reqSeq === requestSeqRef.current) {
        setGithubLoading(false);
      }
    }
  };

  return (
    <main
      id="editor-main"
      tabIndex={-1}
      data-testid="library-page"
      className="min-h-0 flex-1 overflow-y-auto bg-[#0B0C0E] text-[#F3F4F6] focus:outline-none"
    >
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-4 md:p-6">
        {/* Banner principal */}
        <section
          aria-labelledby="library-heading"
          className="rounded-lg border border-[#2A2E37] bg-[#14161A] p-4 md:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <BookOpen className="h-4 w-4 text-[#F97316]" aria-hidden="true" />
                <h2 id="library-heading" className="text-base font-semibold tracking-tight">
                  {PT_BR.library.title}
                </h2>
                <Badge variant="success">{PT_BR.library.zeroTokensBadge}</Badge>
                <Badge variant="muted">{LIBRARY_MODELS.length} modelos paramétricos</Badge>
              </div>
              <p className="max-w-3xl text-xs leading-relaxed text-[#9CA3AF]">
                {PT_BR.library.subtitle}
              </p>
            </div>
          </div>

          {/* Busca + filtros por categoria */}
          <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 lg:max-w-md">
              <label htmlFor={searchInputId} className="sr-only">
                {PT_BR.library.searchLabel}
              </label>
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]"
                aria-hidden="true"
              />
              <Input
                id={searchInputId}
                type="search"
                data-testid="library-search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={PT_BR.library.searchPlaceholder}
                className="pl-8"
              />
            </div>

            <div
              role="group"
              aria-label="Filtrar peças por categoria"
              className="flex flex-wrap items-center gap-1.5"
            >
              <Button
                type="button"
                size="sm"
                variant={selectedCategory === 'all' ? 'active' : 'outline'}
                data-testid="library-cat-all"
                aria-pressed={selectedCategory === 'all'}
                onClick={() => setSelectedCategory('all')}
              >
                {PT_BR.library.allCategories} ({LIBRARY_MODELS.length})
              </Button>
              {CATEGORIES.map((category) => {
                const isSelected = selectedCategory === category;
                return (
                  <Button
                    key={category}
                    type="button"
                    size="sm"
                    variant={isSelected ? 'active' : 'outline'}
                    data-testid={`library-cat-${category}`}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedCategory(category)}
                  >
                    {PRESET_CATEGORY_LABELS[category]}
                  </Button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Grade dos 12 modelos open-source */}
        <section aria-label="Catálogo de modelos paramétricos">
          {filteredModels.length === 0 ? (
            <Card data-testid="library-empty" className="p-6 text-center">
              <p className="text-xs text-[#9CA3AF]">{PT_BR.library.emptySearch}</p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('all');
                }}
                className="mt-3"
              >
                Limpar filtros
              </Button>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
              {filteredModels.map((model) => {
                const isCurrent = !isAiActive && activePresetId === model.id;
                return (
                  <Card
                    key={model.id}
                    data-testid={`library-card-${model.id}`}
                    className={`flex flex-col justify-between transition-colors ${
                      isCurrent ? 'border-[#F97316]/70' : 'hover:border-[#3A404D]'
                    }`}
                  >
                    <div>
                      <CardHeader className="px-3.5 py-2.5">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[#2A2E37] bg-[#1C1F26]">
                            <CategoryIcon category={model.category} />
                          </span>
                          <div className="min-w-0">
                            <h3 className="truncate text-xs font-semibold text-[#F3F4F6]">
                              {model.name}
                            </h3>
                            <p className="truncate font-mono text-[10px] text-[#9CA3AF]">
                              {PRESET_CATEGORY_LABELS[model.category]}
                            </p>
                          </div>
                        </div>
                        <Badge variant="success" className="shrink-0">
                          0 tokens
                        </Badge>
                      </CardHeader>

                      <CardContent className="space-y-3 p-3.5">
                        <p className="text-xs leading-relaxed text-[#D1D5DB]">
                          {model.description}
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[#9CA3AF]">
                          <Badge variant="muted">{model.sourceRepo}</Badge>
                          <Badge variant="default">{model.license}</Badge>
                          <Badge variant="muted" className="tabular-nums">
                            {model.parameters.length} parâmetros
                          </Badge>
                        </div>
                      </CardContent>
                    </div>

                    <div className="flex items-center gap-2 border-t border-[#2A2E37] bg-[#1C1F26]/40 px-3.5 py-2.5">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        data-testid={`library-open-${model.id}`}
                        onClick={() => onOpenInModelar(model.id)}
                        className="flex-1"
                      >
                        <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                        <span>{PT_BR.library.openAndCustomize}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        data-testid={`library-studio-${model.id}`}
                        onClick={() => onOpenInStudio(model.id)}
                      >
                        <Maximize2 className="h-3 w-3" aria-hidden="true" />
                        <span>{PT_BR.library.openInStudio}</span>
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        {/* Seção inferior: Repositórios Open-Source no GitHub */}
        <section
          aria-labelledby="github-section-heading"
          className="rounded-lg border border-[#2A2E37] bg-[#14161A] p-4 md:p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <GitFork className="h-4 w-4 text-[#F97316]" aria-hidden="true" />
                <h3 id="github-section-heading" className="text-sm font-semibold tracking-tight">
                  {PT_BR.library.githubSectionTitle}
                </h3>
                <Badge variant="success">{PT_BR.library.zeroTokensBadge}</Badge>
              </div>
              <p className="max-w-3xl text-xs leading-relaxed text-[#9CA3AF]">
                {PT_BR.library.githubSectionSubtitle}
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => void handleGithubSearch(e)}
            className="mt-4 flex flex-col gap-2 sm:flex-row"
          >
            <label htmlFor={githubInputId} className="sr-only">
              {PT_BR.library.githubSearchPlaceholder}
            </label>
            <Input
              id={githubInputId}
              type="search"
              data-testid="github-search-input"
              maxLength={120}
              value={githubQuery}
              onChange={(e) => setGithubQuery(e.target.value)}
              placeholder={PT_BR.library.githubSearchPlaceholder}
              className="flex-1"
            />
            <Button
              type="submit"
              variant="primary"
              size="md"
              data-testid="github-search-btn"
              disabled={githubLoading}
            >
              {githubLoading ? (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
              ) : (
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{PT_BR.library.githubSearchBtn}</span>
            </Button>
          </form>

          <div role="status" aria-live="polite" aria-atomic="true" className="mt-3 empty:mt-0">
            {githubLoading ? (
              <p className="text-xs text-[#FDBA74]">{PT_BR.library.githubLoading}</p>
            ) : githubFallback ? (
              <p
                data-testid="github-fallback-notice"
                className="rounded-md border border-[#F97316]/40 bg-[#F97316]/10 px-3 py-2 text-xs text-[#FDBA74]"
              >
                {PT_BR.library.githubOfflineFallback}
              </p>
            ) : null}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {githubRepos.map((repo) => (
              <Card
                key={repo.id}
                data-testid="github-repo-card"
                className="flex flex-col justify-between bg-[#0B0C0E]/70"
              >
                <div className="space-y-2 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="truncate font-mono text-xs font-semibold text-[#F3F4F6]">
                      {repo.fullName}
                    </h4>
                    <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] tabular-nums text-[#FDBA74]">
                      <Star className="h-3 w-3 fill-[#F97316] text-[#F97316]" aria-hidden="true" />
                      {STAR_FORMATTER.format(repo.stars)}
                    </span>
                  </div>
                  <p className="line-clamp-3 text-xs leading-relaxed text-[#9CA3AF]">
                    {repo.description}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="default">{repo.license}</Badge>
                    {repo.topics.slice(0, 3).map((topic) => (
                      <Badge key={topic} variant="muted">
                        {topic}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div className="border-t border-[#2A2E37] px-3.5 py-2">
                  <a
                    href={repo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Abrir repositório ${repo.fullName} no GitHub (nova aba)`}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#F97316] transition-colors hover:text-[#FB923C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F97316]"
                  >
                    <span>{PT_BR.library.openRepo}</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </Card>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
