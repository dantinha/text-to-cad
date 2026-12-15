import { History, Trash2 } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { PT_BR } from '@/i18n/pt-BR';
import { MAX_HISTORY_ITEMS, type ModelSnapshot } from './history';

export interface HistoryPanelProps {
  readonly items: readonly ModelSnapshot[];
  readonly onRestore: (item: ModelSnapshot) => void;
  readonly onClear: () => void;
}

const TIME_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
});

function formatShortTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return '--:--';
  }
  return TIME_FORMATTER.format(date);
}

/**
 * Painel de histórico local (até 20 modelos) com restauração rápida e limpeza.
 */
export function HistoryPanel({ items, onRestore, onClear }: HistoryPanelProps) {
  return (
    <section
      aria-label={PT_BR.history.title}
      className="shrink-0 border-t border-[#2A2E37] bg-[#14161A]/70 p-3.5"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
          <History className="h-3.5 w-3.5 text-[#F97316]" aria-hidden="true" />
          <span>
            {PT_BR.history.title} ({items.length}/{MAX_HISTORY_ITEMS})
          </span>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          data-testid="history-clear"
          aria-label={PT_BR.history.clearAria}
          disabled={items.length === 0}
          onClick={onClear}
          className="h-6 px-2 text-[11px]"
        >
          <Trash2 className="h-3 w-3" aria-hidden="true" />
          <span>{PT_BR.history.clear}</span>
        </Button>
      </div>

      {items.length === 0 ? (
        <p
          data-testid="history-empty"
          className="rounded-md border border-[#2A2E37] bg-[#0B0C0E]/60 px-2.5 py-2 text-[11px] leading-relaxed text-[#9CA3AF]"
        >
          {PT_BR.history.empty}
        </p>
      ) : (
        <ul className="max-h-48 space-y-1 overflow-y-auto pr-0.5">
          {items.map((item, index) => (
            <li key={item.id}>
              <button
                type="button"
                data-testid={`history-item-${index}`}
                aria-label={`${PT_BR.history.restorePrefix}: ${item.label}`}
                onClick={() => onRestore(item)}
                className="w-full cursor-pointer rounded-md border border-[#2A2E37] bg-[#1C1F26] px-2.5 py-1.5 text-left transition-colors hover:border-[#F97316]/50 hover:bg-[#242832] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#F97316]"
              >
                <span
                  data-testid="history-item"
                  className="flex w-full items-center justify-between gap-2"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Badge variant={item.source === 'ai' ? 'accent' : 'default'}>
                      {item.source === 'ai' ? PT_BR.history.badgeAi : PT_BR.history.badgePreset}
                    </Badge>
                    <span className="truncate text-xs text-[#F3F4F6]">{item.label}</span>
                  </span>
                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#9CA3AF]">
                    {formatShortTime(item.createdAt)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
