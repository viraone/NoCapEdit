/**
 * Client-side translation. Prefers the browser's built-in Translation API
 * (Chrome) and falls back to Marian models running in the ML worker.
 */
import { mlRequest, type MlProgress } from "./mlClient";
import { resolveTranslationRoute } from "./languages";

interface NativeTranslator {
  translate(text: string): Promise<string>;
  destroy?(): void;
}
interface NativeTranslatorStatic {
  availability(opts: { sourceLanguage: string; targetLanguage: string }): Promise<string>;
  create(opts: {
    sourceLanguage: string;
    targetLanguage: string;
    monitor?: (m: EventTarget) => void;
  }): Promise<NativeTranslator>;
}

export const NATIVE_ANSWER_MS = 8000;

function nativeTranslator(): NativeTranslatorStatic | null {
  const t = (globalThis as unknown as { Translator?: NativeTranslatorStatic }).Translator;
  return t && typeof t.create === "function" ? t : null;
}

function answerWithin<T>(p: Promise<T>, ms: number, stillWaiting: () => boolean): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      if (stillWaiting()) {
        reject(new Error("The browser translator did not answer."));
      }
    }, ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

export interface TranslateOptions {
  source: string;
  target: string;
  onProgress?: (p: MlProgress) => void;
  signal?: AbortSignal;
  /** Skip the native browser API even when present. */
  forceOnDeviceModel?: boolean;
}

export interface TranslateResult {
  translations: string[];
  engine: "browser" | "marian" | "copy";
}

export function canTranslate(source: string, target: string): boolean {
  return !!nativeTranslator() || resolveTranslationRoute(source, target) !== null;
}

export async function translateTexts(texts: string[], opts: TranslateOptions): Promise<TranslateResult> {
  if (opts.source === opts.target) return { translations: [...texts], engine: "copy" };

  const native = opts.forceOnDeviceModel ? null : nativeTranslator();
  if (native) {
    try {
      const availability = await answerWithin(
        native.availability({ sourceLanguage: opts.source, targetLanguage: opts.target }),
        NATIVE_ANSWER_MS,
        () => true,
      );
      if (availability !== "unavailable") {
        opts.onProgress?.({ stage: "load", message: "Preparing browser translator", progress: null });
        let sawProgress = false;
        const translator = await answerWithin(
          native.create({
            sourceLanguage: opts.source,
            targetLanguage: opts.target,
            monitor: (m) =>
              m.addEventListener("downloadprogress", (e) => {
                sawProgress = true;
                const loaded = (e as ProgressEvent).loaded;
                opts.onProgress?.({ stage: "download", message: "Downloading language pack", progress: loaded ?? null });
              }),
          }),
          NATIVE_ANSWER_MS,
          () => !sawProgress,
        );
        const out: string[] = [];
        for (let i = 0; i < texts.length; i++) {
          if (opts.signal?.aborted) throw new DOMException("Cancelled", "AbortError");
          out.push(texts[i].trim() ? await translator.translate(texts[i]) : "");
          opts.onProgress?.({ stage: "translate", message: `Translating ${i + 1} / ${texts.length}`, progress: (i + 1) / texts.length });
        }
        translator.destroy?.();
        return { translations: out, engine: "browser" };
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") throw e;
      // Fall through to on-device models.
    }
  }

  const steps = resolveTranslationRoute(opts.source, opts.target);
  if (!steps) throw new Error(`No on-device translation model is available for ${opts.source} → ${opts.target}.`);
  const result = await mlRequest<{ translations: string[] }>(
    (id) => ({ type: "translate", id, texts, steps }),
    opts.onProgress,
    opts.signal,
  );
  return { translations: result.translations, engine: "marian" };
}
