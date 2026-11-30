export const DEFAULT_LLM_MODEL = 'openai/gpt-6-luna';

export function tutorLLMSettings(model = DEFAULT_LLM_MODEL) {
  model = model.trim() || DEFAULT_LLM_MODEL;
  return {
    model,
    maxTokens: 1024,
    providerRouting: { sort: 'latency', requireParameters: true },
    ...(model === DEFAULT_LLM_MODEL ? { reasoningEffort: 'none' as const, temperature: null } : {}),
  };
}

export function tutorVoices(target: string, explanation = 'en') {
  return {
    [explanation]: { voice: 'F1', langCode: explanation },
    [target]: { voice: 'F1', langCode: target },
  };
}
