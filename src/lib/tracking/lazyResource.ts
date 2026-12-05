export class LoadFailedError extends Error {
  constructor(message?: string) {
    super(message);
    this.name = "LoadFailedError";
  }
}

export interface LazyResource<T> {
  get(signal?: AbortSignal): Promise<T>;
  close(): void;
}

export function lazyResource<T>(
  load: () => Promise<T>,
  options: { limitMs: number; tries: number; dispose: (value: T) => void }
): LazyResource<T> {
  let loadedValue: T | undefined;
  let hasLoaded = false;
  let failureError: LoadFailedError | null = null;
  let isClosed = false;
  let currentPromise: Promise<T> | null = null;

  const safeDispose = (value: T) => {
    try {
      options.dispose(value);
    } catch {
      // Swallow errors from dispose
    }
  };

  const get = (signal?: AbortSignal): Promise<T> => {
    if (isClosed) {
      return Promise.reject(new LoadFailedError("Resource is closed"));
    }

    if (signal?.aborted) {
      return Promise.reject(new DOMException("Aborted", "AbortError"));
    }

    if (hasLoaded) {
      return Promise.resolve(loadedValue as T);
    }

    if (failureError) {
      return Promise.reject(failureError);
    }

    if (currentPromise) {
      return currentPromise;
    }

    currentPromise = new Promise<T>((resolve, reject) => {
      let aborted = false;
      let settled = false;
      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      let abortListener: (() => void) | undefined;

      const cleanup = () => {
        if (timeoutId !== undefined) {
          clearTimeout(timeoutId);
          timeoutId = undefined;
        }
        if (signal && abortListener) {
          signal.removeEventListener("abort", abortListener);
          abortListener = undefined;
        }
      };

      const onAbort = () => {
        if (settled) return;
        aborted = true;
        settled = true;
        cleanup();
        currentPromise = null; // a stopped load is not kept: the next get() starts again
        reject(new DOMException("Aborted", "AbortError"));
      };

      if (signal) {
        abortListener = onAbort;
        signal.addEventListener("abort", abortListener);
      }

      const attemptLoad = async (): Promise<T> => {
        let lastError: Error | null = null;

        for (let i = 0; i < options.tries; i++) {
          if (aborted || isClosed) {
            throw new DOMException("Aborted", "AbortError");
          }

          const loadPromise = load();
          const timeoutPromise = new Promise<never>((_, reject) => {
            timeoutId = setTimeout(() => {
              reject(new Error("timed out"));
            }, options.limitMs);
          });

          try {
            const value = await Promise.race([loadPromise, timeoutPromise]);
            
            // If we succeeded, clear the timeout immediately
            if (timeoutId !== undefined) {
              clearTimeout(timeoutId);
              timeoutId = undefined;
            }

            if (aborted || isClosed) {
              safeDispose(value);
              throw new DOMException("Aborted", "AbortError");
            }

            return value;
          } catch (err) {
            // Clear timeout if it wasn't cleared by success
            if (timeoutId !== undefined) {
              clearTimeout(timeoutId);
              timeoutId = undefined;
            }

            if (aborted || isClosed) {
              throw new DOMException("Aborted", "AbortError");
            }

            lastError = err instanceof Error ? err : new Error(String(err));

            // If the load promise resolves later after timeout, dispose it
            loadPromise.then(
              (lateValue) => {
                safeDispose(lateValue);
              },
              () => {
                // Ignore late rejection
              }
            );
          }
        }

        throw lastError || new Error("timed out");
      };

      attemptLoad().then(
        (value) => {
          if (settled) return;
          settled = true;
          cleanup();
          
          if (isClosed) {
            safeDispose(value);
            reject(new LoadFailedError("Resource is closed"));
            return;
          }

          loadedValue = value;
          hasLoaded = true;
          currentPromise = null;
          resolve(value);
        },
        (err) => {
          if (settled) return;
          settled = true;
          cleanup();

          if (err instanceof DOMException && err.name === "AbortError") {
            currentPromise = null;
            reject(err);
            return;
          }

          const message = err instanceof Error ? err.message : "timed out";
          const loadFailedError = new LoadFailedError(message);
          failureError = loadFailedError;
          currentPromise = null;
          reject(loadFailedError);
        }
      );
    });

    return currentPromise;
  };

  const close = () => {
    isClosed = true;
    if (hasLoaded && loadedValue !== undefined) {
      safeDispose(loadedValue);
      loadedValue = undefined;
      hasLoaded = false;
    }
    // If a load is running, it will be disposed when it resolves (handled in get logic via isClosed check)
    // We don't cancel the current promise explicitly here to keep it simple, 
    // but subsequent gets will fail.
  };

  return { get, close };
}
