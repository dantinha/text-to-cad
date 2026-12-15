import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge, Button, Card, CardHeader } from '@/components/ui';
import { validateIR, type MeshData } from '@/core';
import { exportStl, sanitizeFilename, triggerBlobDownload } from '@/export';
import { createKernelClient } from '@/kernel';
import { PRESETS } from '@/presets';
import { Viewport3D } from '@/viewer';

interface LabEntryState {
  readonly mesh: MeshData | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly durationMs: number | null;
}

const INITIAL_ENTRY: LabEntryState = {
  mesh: null,
  loading: true,
  error: null,
  durationMs: null,
};

/**
 * Rota `/lab`: avalia e exibe todos os presets paramétricos canônicos lado a lado
 * para inspeção visual e validação de desempenho no tema Braun.
 */
export function LabPage() {
  const [entries, setEntries] = useState<Readonly<Record<string, LabEntryState>>>(() =>
    Object.fromEntries(PRESETS.map((p) => [p.id, INITIAL_ENTRY])),
  );

  useEffect(() => {
    const client = createKernelClient();
    const controller = new AbortController();

    const runAll = async (): Promise<void> => {
      for (const preset of PRESETS) {
        if (controller.signal.aborted) break;
        const doc = preset.buildIR(preset.defaultParams);
        const checked = validateIR(doc);
        if (!checked.ok) {
          setEntries((prev) => ({
            ...prev,
            [preset.id]: {
              mesh: null,
              loading: false,
              error: checked.error.map((i) => `${i.path}: ${i.message}`).join(' '),
              durationMs: null,
            },
          }));
          continue;
        }

        const t0 = performance.now();
        const res = await client.evaluate(checked.value, controller.signal);
        const durationMs = Math.round(performance.now() - t0);
        if (controller.signal.aborted) break;

        setEntries((prev) => ({
          ...prev,
          [preset.id]: res.ok
            ? { mesh: res.value, loading: false, error: null, durationMs }
            : { mesh: null, loading: false, error: res.error.message, durationMs },
        }));
      }
    };

    void runAll();

    return () => {
      controller.abort();
      client.dispose();
    };
  }, []);

  return (
    <main
      id="editor-main"
      tabIndex={-1}
      data-testid="lab-page"
      className="min-h-0 flex-1 overflow-y-auto bg-[#0B0C0E] p-4 text-[#F3F4F6] focus:outline-none"
    >
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Laboratório de Presets (/lab)</h2>
          <p className="text-xs text-[#9CA3AF]">
            Inspeção lado a lado dos {PRESETS.length} presets paramétricos avaliados no kernel
            manifold-3d
          </p>
        </div>
        <Badge variant="accent">Benchmark CSG</Badge>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {PRESETS.map((preset) => {
          const state = entries[preset.id] ?? INITIAL_ENTRY;
          return (
            <Card
              key={preset.id}
              data-testid={`lab-card-${preset.id}`}
              aria-label={`Preset ${preset.name}`}
              className="flex flex-col overflow-hidden"
            >
              <CardHeader className="px-3.5 py-2.5">
                <div className="min-w-0">
                  <h3 className="truncate text-xs font-semibold text-[#F3F4F6]">{preset.name}</h3>
                  <p className="truncate text-[11px] text-[#9CA3AF]">{preset.description}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {state.durationMs !== null ? (
                    <Badge variant="muted" className="tabular-nums">
                      {state.durationMs} ms
                    </Badge>
                  ) : null}
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    data-testid={`lab-export-${preset.id}`}
                    aria-label={`Baixar modelo ${preset.name} em formato STL binário`}
                    disabled={!state.mesh || state.loading}
                    onClick={() => {
                      if (!state.mesh) return;
                      try {
                        triggerBlobDownload(
                          exportStl(state.mesh),
                          sanitizeFilename(preset.name, 'stl'),
                        );
                      } catch (err) {
                        const msg = err instanceof Error ? err.message : 'Falha ao exportar STL.';
                        setEntries((prev) => {
                          const current = prev[preset.id] ?? INITIAL_ENTRY;
                          return {
                            ...prev,
                            [preset.id]: { ...current, error: msg },
                          };
                        });
                      }
                    }}
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    <span>.STL</span>
                  </Button>
                </div>
              </CardHeader>

              <div className="h-80 w-full">
                <Viewport3D
                  mesh={state.mesh}
                  loading={state.loading}
                  error={state.error}
                  showHelpers={false}
                />
              </div>
            </Card>
          );
        })}
      </div>
    </main>
  );
}
