"use client";
/**
 * Provider and model picker for the transcript-reading AI, shared by the Reels
 * and Subtitles panels. Ollama on this computer is the default and keeps
 * everything local; an OpenAI-compatible API is opt-in for people who bring
 * their own key, and is told plainly that the transcript leaves the device.
 */
import { useEffect, useRef, useState } from "react";
import { withBase } from "@/lib/basePath";
import { Check, RefreshCw, ShieldCheck } from "lucide-react";
import { DEFAULT_AI_SETTINGS, listAnthropicModels, listDeepseekModels, listGeminiModels, listOllamaModels, listOpenAiModels, listXaiModels, type AiProvider, type AiSettings } from "@/lib/edit/aiHighlights";
import { Field, Input } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { SharedKeyField } from "@/components/ai/SharedKeyField";
import { useSharedKey } from "@/components/ai/useSharedKey";
import { companyOfChoice } from "@/lib/ai/sharedKey";

export interface AiModelFieldsProps {
  settings: AiSettings;
  onChange: (patch: Partial<AiSettings>) => void;
  disabled?: boolean;
  /** Extra advice appended to Ollama errors on a public site (Chrome's local-network permission). */
  permissionHint?: string;
  /** Models found by the parent's own refresh (Ollama), if it keeps one. */
  models?: string[] | null;
  modelsError?: string | null;
  modelsPending?: boolean;
  onRefresh?: () => void;
}

/** Reusable fetch of a cloud provider's model list, with the same shape as the Ollama one. */
export function useCloudModels() {
  const [models, setModels] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  /** The provider and key that last checked out. The "verified" status holds for as long as the key in the box is this one. */
  const [verified, setVerified] = useState<{ provider: string; key: string } | null>(null);
  /** True for a moment right after a check succeeds: plays the check's pop and the model box's glow once. */
  const [justVerified, setJustVerified] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (flashTimer.current && clearTimeout(flashTimer.current)), []);
  const refresh = async (load: () => Promise<string[]>, apiKey: string, provider: string) => {
    setError(null);
    setJustVerified(false);
    if (!apiKey) {
      setModels(null);
      setVerified(null);
      setError("Add your API key first.");
      return;
    }
    setPending(true);
    try {
      setModels(await load());
      setVerified({ provider, key: apiKey });
      setJustVerified(true);
      if (flashTimer.current) clearTimeout(flashTimer.current);
      flashTimer.current = setTimeout(() => setJustVerified(false), FLASH_MS);
    } catch (e) {
      setModels(null);
      setVerified(null);
      setError(e instanceof Error ? e.message : "Couldn't list models.");
    } finally {
      setPending(false);
    }
  };
  return { models, error, pending, verified, justVerified, refresh };
}

/** How long the one-time pop and glow play after a key checks out. The "verified" status itself stays. */
export const FLASH_MS = 2000;

/**
 * What sits under the key box (and beside the Model label for Ollama). The key
 * and model are stored as they are typed, so there is nothing to "save": this
 * only CHECKS the key and loads the models it can use.
 *  - not checked yet: a "Check key" action (or "refresh" with no key, for Ollama)
 *  - checking: "Checking…" with a spinner
 *  - checked: a steady green "Key verified · N models" that stays, plus a small
 *    refresh icon for reloading the list. It clears the moment the key changes.
 */
function KeyStatus({ title, onClick, apiKey, pending, verified, justVerified, count, disabled }: { title: string; onClick: () => void; apiKey?: string; pending?: boolean; verified?: boolean; justVerified?: boolean; count?: number; disabled?: boolean }) {
  if (verified) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-flex items-center gap-1 font-semibold text-sys-green" role="status" data-ai-verified>
          <Check size={12} strokeWidth={3} className={justVerified ? "rf-saved-check" : undefined} /> Key verified{count ? ` · ${count} model${count === 1 ? "" : "s"}` : ""}
        </span>
        <button type="button" className="rounded p-0.5 text-label-3 hover:text-white disabled:opacity-60" onClick={onClick} title="Reload the list of models" aria-label="Reload the list of models" disabled={disabled || pending}>
          <RefreshCw size={11} className={pending ? "animate-spin" : undefined} />
        </button>
      </span>
    );
  }
  const check = !!apiKey?.trim();
  return (
    <button type="button" className="inline-flex items-center gap-1 text-sys-blue hover:underline disabled:opacity-60" onClick={onClick} title={title} disabled={disabled || pending} aria-busy={pending || undefined}>
      {pending ? <RefreshCw size={11} className="animate-spin" /> : check ? <Check size={11} /> : <RefreshCw size={11} />}
      {pending ? "Checking…" : check ? "Check key" : "refresh"}
    </button>
  );
}

function ModelPicker({ value, models, onChange, placeholder, disabled }: { value: string; models: string[] | null | undefined; onChange: (m: string) => void; placeholder: string; disabled?: boolean }) {
  return models && models.length ? (
    <Select value={value} onChange={(e) => onChange(e.target.value)} aria-label="Model" disabled={disabled}>
      {(models.includes(value) ? models : [value, ...models]).map((m) => (
        <option key={m} value={m}>
          {m}
        </option>
      ))}
    </Select>
  ) : (
    <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} spellCheck={false} disabled={disabled} aria-label="Model" />
  );
}

export function AiModelFields({ settings, onChange, disabled, permissionHint = "", models, modelsError, modelsPending, onRefresh }: AiModelFieldsProps) {
  const cloud = useCloudModels();
  const { website, saved } = useSharedKey();
  const useShared = website && companyOfChoice(settings) !== null;
  const openai = settings.provider === "openai";
  const anthropic = settings.provider === "anthropic";
  const gemini = settings.provider === "gemini";
  const xai = settings.provider === "xai";
  const deepseek = settings.provider === "deepseek";
  const pickProvider = (v: string): AiProvider => (v === "openai" || v === "anthropic" || v === "gemini" || v === "xai" || v === "deepseek" ? v : "ollama");
  /** The model list belongs to the provider it was loaded for; a key edited since then no longer counts as verified. */
  const cloudModels = cloud.verified?.provider === settings.provider ? cloud.models : null;
  const verifiedFor = (key: string) => cloud.verified?.provider === settings.provider && cloud.verified.key === key;
  const refreshLabel = (title: string, onClick: () => void, apiKey?: string) => (
    <KeyStatus title={title} onClick={onClick} apiKey={apiKey} pending={cloud.pending} verified={!!apiKey && verifiedFor(apiKey)} justVerified={cloud.justVerified} count={cloudModels?.length} disabled={disabled} />
  );
  /** Under the key box: the check, and what came of it. */
  const keyCheck = (title: string, onClick: () => void, apiKey?: string) => (
    <div className="mt-1.5 text-[11px] tabular-nums text-label-2">
      {refreshLabel(title, onClick, apiKey)}
      {cloud.pending && <p className="rf-read-note mt-1">Listing models…</p>}
      {cloud.error && !cloud.pending && <p className="mt-1 text-[11px] text-sys-orange">{cloud.error}</p>}
    </div>
  );
  /** The model box glows green once when the list has just loaded. */
  const glow = cloud.justVerified && cloudModels ? "rf-saved-glow rounded-lg" : undefined;
  return (
    <div className="space-y-2">
      <Field label="Provider">
        <Select value={settings.provider} onChange={(e) => onChange({ provider: pickProvider(e.target.value) })} aria-label="AI provider" disabled={disabled}>
          <option value="ollama">Ollama on this computer</option>
          <option value="anthropic">Anthropic (Claude)</option>
          <option value="gemini">Google (Gemini)</option>
          <option value="xai">xAI (Grok)</option>
          <option value="deepseek">DeepSeek</option>
          <option value="openai">OpenAI-compatible API</option>
        </Select>
      </Field>
      {deepseek ? (
        <>
          <Field label="Model">
            <div className={glow}>
              <ModelPicker value={settings.deepseekModel} models={cloudModels} onChange={(m) => onChange({ deepseekModel: m })} placeholder={DEFAULT_AI_SETTINGS.deepseekModel} disabled={disabled} />
            </div>
          </Field>
          <Field label="DeepSeek API key" hint={useShared ? undefined : "Stored in this browser as you type. Check key only tests it."}>
            {useShared ? <SharedKeyField settings={settings} saved={saved} /> : <Input type="password" value={settings.deepseekKey} onChange={(e) => onChange({ deepseekKey: e.target.value })} placeholder="sk-…" spellCheck={false} autoComplete="off" disabled={disabled} aria-label="API key" />}
            {keyCheck("List the DeepSeek models this key can use", () => void cloud.refresh(() => listDeepseekModels(settings.deepseekKey, AbortSignal.timeout(20000)), settings.deepseekKey, "deepseek"), settings.deepseekKey)}
          </Field>
          <p className="rf-read-note" data-ai-disclaimer>
            Sends the transcript (not the video) to DeepSeek under its terms and is billed to your key, which stays in this browser and is only sent to api.deepseek.com. Get a key at platform.deepseek.com. The Ollama option keeps everything on this computer.
          </p>
        </>
      ) : xai ? (
        <>
          <Field label="Model">
            <div className={glow}>
              <ModelPicker value={settings.xaiModel} models={cloudModels} onChange={(m) => onChange({ xaiModel: m })} placeholder={DEFAULT_AI_SETTINGS.xaiModel} disabled={disabled} />
            </div>
          </Field>
          <Field label="xAI API key" hint="Stored in this browser as you type. Check key only tests it.">
            <Input type="password" value={settings.xaiKey} onChange={(e) => onChange({ xaiKey: e.target.value })} placeholder="xai-…" spellCheck={false} autoComplete="off" disabled={disabled} aria-label="API key" />
            {keyCheck("List the Grok models this key can use", () => void cloud.refresh(() => listXaiModels(settings.xaiKey, AbortSignal.timeout(20000)), settings.xaiKey, "xai"), settings.xaiKey)}
          </Field>
          <p className="rf-read-note" data-ai-disclaimer>
            Sends the transcript (not the video) to xAI under its terms and is billed to your key, which stays in this browser and is only sent to api.x.ai. Get a key at console.x.ai. The Ollama option keeps everything on this computer.
          </p>
        </>
      ) : gemini ? (
        <>
          <Field label="Model">
            <div className={glow}>
              <ModelPicker value={settings.geminiModel} models={cloudModels} onChange={(m) => onChange({ geminiModel: m })} placeholder={DEFAULT_AI_SETTINGS.geminiModel} disabled={disabled} />
            </div>
          </Field>
          <Field label="Google AI Studio API key" hint={useShared ? undefined : "Stored in this browser as you type. Check key only tests it."}>
            {useShared ? <SharedKeyField settings={settings} saved={saved} /> : <Input type="password" value={settings.geminiKey} onChange={(e) => onChange({ geminiKey: e.target.value })} placeholder="AIza…" spellCheck={false} autoComplete="off" disabled={disabled} aria-label="API key" />}
            {keyCheck("List the Gemini models this key can use", () => void cloud.refresh(() => listGeminiModels(settings.geminiKey, AbortSignal.timeout(20000)), settings.geminiKey, "gemini"), settings.geminiKey)}
          </Field>
          <p className="rf-read-note" data-ai-disclaimer>
            Sends the transcript (not the video) to Google under its terms and is billed to your key, which stays in this browser and is only sent to generativelanguage.googleapis.com. Get a free key at aistudio.google.com (<a href={withBase("/docs/#api-key")} target="_blank" rel="noreferrer" className="text-sys-blue hover:underline">step-by-step guide</a>). The Ollama option keeps everything on this computer.
          </p>
        </>
      ) : anthropic ? (
        <>
          <Field label="Model">
            <div className={glow}>
              <ModelPicker value={settings.anthropicModel} models={cloudModels} onChange={(m) => onChange({ anthropicModel: m })} placeholder={DEFAULT_AI_SETTINGS.anthropicModel} disabled={disabled} />
            </div>
          </Field>
          <Field label="Anthropic API key" hint={useShared ? undefined : "Stored in this browser as you type. Check key only tests it."}>
            {useShared ? <SharedKeyField settings={settings} saved={saved} /> : <Input type="password" value={settings.anthropicKey} onChange={(e) => onChange({ anthropicKey: e.target.value })} placeholder="sk-ant-…" spellCheck={false} autoComplete="off" disabled={disabled} aria-label="API key" />}
            {keyCheck("List the Claude models this key can use", () => void cloud.refresh(() => listAnthropicModels(settings.anthropicKey, AbortSignal.timeout(20000)), settings.anthropicKey, "anthropic"), settings.anthropicKey)}
          </Field>
          <p className="rf-read-note" data-ai-disclaimer>
            Sends the transcript (not the video) to Anthropic under its terms and is billed to your key, which stays in this browser and is only sent to api.anthropic.com. Get a key at console.anthropic.com. The Ollama option keeps everything on this computer.
          </p>
        </>
      ) : openai ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Model">
              <div className={glow}>
              <ModelPicker value={settings.apiModel} models={cloudModels} onChange={(m) => onChange({ apiModel: m })} placeholder={DEFAULT_AI_SETTINGS.apiModel} disabled={disabled} />
            </div>
            </Field>
            <Field label="Base URL">
              <Input value={settings.apiBase} onChange={(e) => onChange({ apiBase: e.target.value })} placeholder={DEFAULT_AI_SETTINGS.apiBase} spellCheck={false} disabled={disabled} aria-label="API base URL" />
            </Field>
          </div>
          <Field label="API key">
            {useShared ? <SharedKeyField settings={settings} saved={saved} /> : <Input type="password" value={settings.apiKey} onChange={(e) => onChange({ apiKey: e.target.value })} placeholder="sk-…" spellCheck={false} autoComplete="off" disabled={disabled} aria-label="API key" />}
            {keyCheck("List the models this key can use", () => void cloud.refresh(() => listOpenAiModels(settings.apiBase, settings.apiKey, AbortSignal.timeout(20000)), settings.apiKey, "openai"), settings.apiKey)}
          </Field>
          <p className="rf-read-note" data-ai-disclaimer>
            Sends the transcript (not the video) to this provider under its terms; your key stays in this browser and is only sent to the base URL above. Works with OpenAI, Groq, OpenRouter, LM Studio and Ollama&apos;s /v1 endpoint. The Ollama option keeps everything on this computer.
          </p>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Model" right={onRefresh ? <KeyStatus title="Refresh local models" onClick={onRefresh} pending={modelsPending} disabled={disabled} /> : undefined}>
              <ModelPicker value={settings.model} models={models} onChange={(m) => onChange({ model: m })} placeholder={DEFAULT_AI_SETTINGS.model} disabled={disabled} />
              {modelsPending && !models && <p className="rf-read-note mt-1">Listing the models on this computer…{permissionHint}</p>}
              {modelsError && <p className="mt-1 text-[11px] text-sys-orange">{modelsError}</p>}
            </Field>
            <Field label="Ollama server">
              <Input value={settings.endpoint} onChange={(e) => onChange({ endpoint: e.target.value })} placeholder={DEFAULT_AI_SETTINGS.endpoint} spellCheck={false} disabled={disabled} aria-label="Ollama server" />
            </Field>
          </div>
          <p className="rf-read-note flex items-start gap-2" data-ai-disclaimer>
            <ShieldCheck size={14} className="mt-[2px] shrink-0 text-sys-green" />
            <span>
              Runs on this computer. <b>Nothing leaves it.</b>
            </span>
          </p>
        </>
      )}
    </div>
  );
}

/** Re-exported so callers keep one import for the Ollama list. */
export { listOllamaModels };
