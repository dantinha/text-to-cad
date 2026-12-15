import { ChevronDown, ChevronRight, Cpu, KeyRound, Loader2, Send, X } from 'lucide-react';
import { type FormEvent, type KeyboardEvent, useId, useState } from 'react';
import { clearByokKey, getByokKey, MAX_PROMPT_LENGTH, setByokKey } from '@/ai';
import { Badge, Button, Input } from '@/components/ui';
import { PT_BR } from '@/i18n/pt-BR';

export interface AiPromptFeedback {
  readonly status: 'idle' | 'loading' | 'success' | 'error';
  readonly message: string;
}

export interface AiPromptPanelProps {
  readonly generating: boolean;
  readonly feedback: AiPromptFeedback;
  readonly onGenerate: (prompt: string) => void;
  readonly onCancel: () => void;
}

const PROMPT_SUGGESTIONS: readonly string[] = ['Cubo 40 mm com furo Ø16', 'Flange Ø110 mm 6 furos'];

/**
 * Painel compacto de geração de modelos 3D via IA (Gemini) com suporte BYOK em sessionStorage.
 */
export function AiPromptPanel({ generating, feedback, onGenerate, onCancel }: AiPromptPanelProps) {
  const [prompt, setPrompt] = useState<string>('');
  const [byokOpen, setByokOpen] = useState<boolean>(false);
  const [byokValue, setByokValue] = useState<string>(() => getByokKey());

  const promptId = useId();
  const byokRegionId = useId();
  const byokInputId = useId();

  const canSubmit = prompt.trim().length > 0 && !generating;

  const submitPrompt = () => {
    const trimmed = prompt.trim();
    if (!trimmed || generating) return;
    onGenerate(trimmed);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submitPrompt();
  };

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      submitPrompt();
    }
  };

  const handleByokChange = (nextKey: string) => {
    setByokValue(nextKey);
    setByokKey(nextKey);
  };

  const handleClearByok = () => {
    setByokValue('');
    clearByokKey();
  };

  const isError = feedback.status === 'error';

  return (
    <section
      aria-label="Geração de modelo por IA"
      className="shrink-0 border-b border-[#2A2E37] bg-[#14161A] p-3.5"
    >
      <form onSubmit={handleSubmit} className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={promptId}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#F3F4F6]"
          >
            <Cpu className="h-3.5 w-3.5 text-[#F97316]" aria-hidden="true" />
            <span>{PT_BR.ai.sectionTitle}</span>
          </label>
          <span className="font-mono text-[10px] tabular-nums text-[#9CA3AF]">
            {PT_BR.ai.shortcutHint} · {prompt.length}/{MAX_PROMPT_LENGTH}
          </span>
        </div>

        <textarea
          id={promptId}
          data-testid="ai-prompt-input"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={handleTextareaKeyDown}
          maxLength={MAX_PROMPT_LENGTH}
          rows={2}
          aria-keyshortcuts="Control+Enter Meta+Enter"
          placeholder={PT_BR.ai.placeholder}
          className="w-full resize-none rounded-md border border-[#2A2E37] bg-[#0B0C0E] px-2.5 py-2 text-xs leading-relaxed text-[#F3F4F6] placeholder:text-[#9CA3AF] transition-colors focus:border-[#F97316] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#F97316]"
        />

        {/* Chips curtos de sugestão */}
        <div className="flex flex-wrap items-center gap-1.5">
          {PROMPT_SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              disabled={generating}
              aria-label={`Usar sugestão: ${suggestion}`}
              onClick={() => setPrompt(suggestion)}
              className="cursor-pointer rounded border border-[#2A2E37] bg-[#1C1F26] px-2 py-0.5 text-[11px] text-[#D1D5DB] transition-colors hover:border-[#F97316]/50 hover:text-[#F3F4F6] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#F97316] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {suggestion}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="submit"
            variant="primary"
            size="md"
            data-testid="ai-generate-btn"
            disabled={!canSubmit}
            className="flex-1"
          >
            {generating ? (
              <Loader2
                className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : (
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{generating ? 'Gerando...' : PT_BR.ai.generate}</span>
          </Button>

          {generating ? (
            <Button
              type="button"
              variant="secondary"
              size="md"
              data-testid="ai-cancel-btn"
              onClick={onCancel}
              aria-label="Cancelar geração em andamento"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{PT_BR.ai.cancel}</span>
            </Button>
          ) : null}
        </div>
      </form>

      {/* Seção colapsável BYOK */}
      <div className="mt-3 border-t border-[#2A2E37] pt-2.5">
        <button
          type="button"
          data-testid="ai-byok-toggle"
          aria-expanded={byokOpen}
          aria-controls={byokRegionId}
          onClick={() => setByokOpen((prev) => !prev)}
          className="flex w-full cursor-pointer items-center justify-between gap-2 rounded py-0.5 text-left text-[11px] font-medium text-[#D1D5DB] transition-colors hover:text-[#F3F4F6] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#F97316]"
        >
          <span className="inline-flex items-center gap-1.5">
            <KeyRound className="h-3 w-3 text-[#9CA3AF]" aria-hidden="true" />
            <span>{PT_BR.ai.byokToggle}</span>
            {byokValue.trim().length > 0 ? (
              <Badge variant="accent">{PT_BR.ai.byokActive}</Badge>
            ) : null}
          </span>
          {byokOpen ? (
            <ChevronDown className="h-3.5 w-3.5 text-[#9CA3AF]" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-[#9CA3AF]" aria-hidden="true" />
          )}
        </button>

        {byokOpen ? (
          <div id={byokRegionId} className="mt-2 space-y-1.5">
            <label htmlFor={byokInputId} className="block text-[11px] text-[#9CA3AF]">
              {PT_BR.ai.byokLabel}
            </label>
            <div className="flex items-center gap-1.5">
              <Input
                id={byokInputId}
                type="password"
                data-testid="ai-byok-input"
                autoComplete="off"
                value={byokValue}
                onChange={(e) => handleByokChange(e.target.value)}
                placeholder="AIza..."
                className="min-w-0 flex-1 font-mono"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                data-testid="ai-byok-clear"
                aria-label={PT_BR.ai.byokClearAria}
                disabled={byokValue.length === 0}
                onClick={handleClearByok}
              >
                {PT_BR.ai.byokClear}
              </Button>
            </div>
            <p className="text-[10px] leading-snug text-[#9CA3AF]">{PT_BR.ai.byokPrivacyNote}</p>
          </div>
        ) : null}
      </div>

      {/* Área de feedback sempre montada com aria-live */}
      <div
        data-testid="ai-feedback"
        role={isError ? 'alert' : 'status'}
        aria-live={isError ? 'assertive' : 'polite'}
        aria-atomic="true"
        className={`mt-2 min-h-[1rem] text-[11px] leading-snug ${
          isError
            ? 'rounded border border-red-900/60 bg-red-950/30 px-2 py-1.5 text-red-300'
            : feedback.status === 'success'
              ? 'text-emerald-400'
              : feedback.status === 'loading'
                ? 'text-[#FDBA74]'
                : 'text-[#9CA3AF]'
        }`}
      >
        {feedback.status === 'loading'
          ? PT_BR.ai.loadingMessage
          : feedback.status === 'success'
            ? PT_BR.ai.successMessage
            : isError
              ? `${feedback.message} ${PT_BR.ai.errorTip}`
              : feedback.message}
      </div>
    </section>
  );
}
