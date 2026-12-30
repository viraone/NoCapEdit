"use client";
import ProblemLogButton from "@/components/errors/ProblemLogButton";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { OpenRouterPicker } from "@/components/chat/OpenRouterPicker";
import { listModels, testKey } from "@/lib/ai/keyCalls";
import { pickModel, suggestedModel } from "@/lib/ai/keyReplies";
import { loadKey } from "@/lib/ai/userKey";
import { saveSharedKey, removeSharedKey } from "@/lib/ai/sharedKey";
import { COMPANIES, companyById, cleanKey, type CompanyId } from "@/lib/ai/keyProviders";
import { useKeyUi } from "@/lib/ai/keyUiStore";

const INPUT_CLASS = "h-9 w-full rounded-lg border border-sys-gray4 bg-sys-gray5 px-3 text-sm text-white placeholder:text-label-3 focus:border-sys-blue focus:outline-none focus:ring-1 focus:ring-sys-blue/50";
const LABEL_CLASS = "text-[13px] text-label-2";

export function AiKeyDialog({ onSaved }: { onSaved?: () => void }) {
  const open = useKeyUi((s) => s.windowOpen);
  const closeWindow = useKeyUi((s) => s.closeWindow);
  if (!open) return null;
  return (
    <Modal open={open} onClose={closeWindow} title="Your AI key" width="max-w-lg">
      <KeyForm onSaved={onSaved} onClose={closeWindow} />
    </Modal>
  );
}

function KeyForm({ onSaved, onClose }: { onSaved?: () => void; onClose: () => void }) {
  const saved = loadKey();
  const forgetNo = useKeyUi((s) => s.forgetNo);
  const gated = useKeyUi((s) => s.startAfterKey !== null);
  const [company, setCompany] = useState<CompanyId>(saved?.company ?? "openrouter");
  const [typedKey, setTypedKey] = useState("");
  const [model, setModel] = useState(saved && saved.company === company ? saved.model : suggestedModel(company));
  const [models, setModels] = useState<string[]>([]);
  const [pictures, setPictures] = useState(saved && saved.company === company ? saved.pictures : false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<null | { kind: "works" } | { kind: "unchecked" } | { kind: "failed"; why: string }>(null);
  const [orKey, setOrKey] = useState("");
  const reqRef = useRef(0);

  useEffect(() => () => { reqRef.current += 1; }, []);

  const companyInfo = companyById(company);
  const name = companyInfo?.name ?? company;
  const savedForCompany = saved && saved.company === company ? saved : null;
  const keyInUse = typedKey.trim() !== "" ? typedKey : savedForCompany?.key ?? "";
  const clean = cleanKey(keyInUse);
  const last4 = savedForCompany ? savedForCompany.key.slice(-4) : "";
  const anySaved = saved !== null;
  const modelTrimmed = model.trim();

  function bump() {
    reqRef.current += 1;
    setBusy(false);
    setOutcome(null);
  }

  function changeCompany(next: CompanyId) {
    bump();
    setCompany(next);
    setTypedKey("");
    setModels([]);
    setStatus("");
    setOrKey("");
    const s = loadKey();
    const sFor = s && s.company === next ? s : null;
    setModel(sFor ? sFor.model : suggestedModel(next));
    setPictures(sFor ? sFor.pictures : false);
  }

  function changeKey(value: string) {
    bump();
    setTypedKey(value);
    setOrKey("");
  }

  async function loadModels(): Promise<string[]> {
    if (clean === null) return [];
    const id = reqRef.current;
    setBusy(true);
    const res = await listModels(company, clean);
    if (reqRef.current !== id) return [];
    setBusy(false);
    if (res.ok) {
      setModels(res.models);
      const current = model.trim();
      if (current === "" || !res.models.includes(current)) {
        setModel(pickModel(company, res.models));
      }
      setStatus(`${res.models.length} models found. Pick one in the Model box.`);
      if (company === "openrouter") {
        setOrKey(clean);
      } else {
        setOrKey("");
      }
      return res.models;
    }
    setStatus(res.why);
    setOrKey("");
    return [];
  }

  async function onLoadModels() {
    setOutcome(null);
    await loadModels();
  }

  async function onTest() {
    setOutcome(null);
    if (clean === null) return;
    let useModel = model.trim();
    if (useModel === "") {
      const list = await loadModels();
      if (list.length === 0) return;
      useModel = model.trim();
      if (useModel === "") useModel = pickModel(company, list);
    }
    const id = reqRef.current;
    setBusy(true);
    const res = await testKey({ company, key: clean, model: useModel });
    if (reqRef.current !== id) return;
    setBusy(false);
    setStatus(res.ok ? "It works." : res.why);
  }

  function onRemove() {
    bump();
    removeSharedKey();
    setTypedKey("");
    setPictures(false);
    setStatus("Key removed from this browser.");
  }

  function store(): boolean {
    if (clean === null) return false;
    const ok = saveSharedKey({ company, key: clean, model: modelTrimmed, pictures });
    if (!ok) {
      setStatus("Could not save. Check the key and the model name (a private window may block saving).");
      return false;
    }
    forgetNo();
    onSaved?.();
    return true;
  }

  async function onSubmit() {
    if (outcome === null) {
      if (clean === null || modelTrimmed === "" || busy) return;
      const id = reqRef.current;
      setBusy(true);
      const res = await testKey({ company, key: clean, model: modelTrimmed });
      if (reqRef.current !== id) return;
      setBusy(false);
      if (res.ok) {
        if (store()) {
          setOutcome({ kind: "works" });
        }
      } else {
        setOutcome({ kind: "failed", why: res.why });
      }
    } else if (outcome.kind === "failed") {
      if (store()) {
        setOutcome({ kind: "unchecked" });
      }
    } else {
      onClose();
    }
  }

  const disabledReq = busy || clean === null;

  return (
    <form
      className="space-y-3 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void onSubmit();
      }}
      data-ai-key-dialog
    >
      {gated && (
        <p className="text-sm font-medium text-white">Add your own AI key to start. It stays in this browser.</p>
      )}
      <p className="text-sm text-label-2">This one key is saved in this browser and used by Reels, the Highlight reel, Instagram coach and the documentary maker.</p>
      <div className="space-y-1">
        <label htmlFor="ai-company" className={LABEL_CLASS}>Company</label>
        <select id="ai-company" value={company} onChange={(e) => changeCompany(e.target.value as CompanyId)} className={INPUT_CLASS} data-ai-company>
          {COMPANIES.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        {companyInfo && (
          <a href={companyInfo.keyPage} target="_blank" rel="noopener noreferrer" className="block text-xs text-sys-blue hover:underline">
            Get a key from {name}
          </a>
        )}
        {companyInfo?.note && (
          <p className="text-xs text-label-3" data-ai-company-note>{companyInfo.note}</p>
        )}
      </div>
      <div className="space-y-1">
        <label htmlFor="ai-key" className={LABEL_CLASS}>API key</label>
        <input
          id="ai-key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={typedKey}
          onChange={(e) => changeKey(e.target.value)}
          className={INPUT_CLASS}
          data-ai-key
        />
        {savedForCompany && (
          <p className="text-xs text-label-3">A key is saved (ends {last4}). Leave this empty to keep it.</p>
        )}
      </div>
      <div className="space-y-1">
        <label htmlFor="ai-model" className={LABEL_CLASS}>Model</label>
        <input id="ai-model" value={model} onChange={(e) => { bump(); setModel(e.target.value); }} list="ai-model-list" className={INPUT_CLASS} data-ai-model />
        <datalist id="ai-model-list">
          {models.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        <div className="flex gap-2">
          <Button type="button" size="md" disabled={disabledReq} onClick={onLoadModels} data-ai-load>Load models</Button>
          <Button type="button" size="md" disabled={disabledReq} onClick={onTest} data-ai-test>Test</Button>
        </div>
      </div>
      {company === "openrouter" && orKey !== "" && (
        <OpenRouterPicker apiKey={orKey} value={model} onPick={(m) => { bump(); setModel(m.id); }} />
      )}
      {companyInfo?.pictures ? (
        <label className="flex items-start gap-2 text-[13px] text-label-2">
          <input type="checkbox" checked={pictures} onChange={(e) => { bump(); setPictures(e.target.checked); }} className="mt-0.5" data-ai-pictures />
          <span>Let the coach send pictures to {name} without asking again (stills from your video, and Insights screenshots you pick)</span>
        </label>
      ) : (
        <p className="text-[13px] text-label-3">{name} reads words only, so the picture checks will not run.</p>
      )}
      <p className="text-xs text-label-3">
        The key is kept in this browser and sent only to {name}. It is not saved in projects or exports. When you use them, Reels sends the transcript and the Highlight reel sends the words of your moments to {name}. The documentary maker sends the transcript text when you create a documentary, and its chat sends your questions with that text to {name}. {name} bills you for what the AI uses, so use a key with a spending limit. On a shared computer, press Remove when you finish.
      </p>
      <p role="status" data-ai-status className="text-xs text-label-2">{status}</p>
      <ProblemLogButton />
      {outcome !== null && (
        <div
          role={outcome.kind === "failed" ? "alert" : "status"}
          className={`rounded-lg px-3 py-2 text-xs ${
            outcome.kind === "works"
              ? "bg-green-900/40 text-green-300"
              : "bg-amber-900/40 text-amber-300"
          }`}
        >
          {outcome.kind === "works" && `Your ${name} key works and is saved in this browser.`}
          {outcome.kind === "unchecked" && "Saved without checking. It may not work yet."}
          {outcome.kind === "failed" && (
            <>
              <span className="block">{outcome.why}</span>
              <span className="block">Nothing was saved yet.</span>
            </>
          )}
        </div>
      )}
      <div className="flex items-center justify-between gap-3">
        {anySaved ? (
          <Button type="button" size="md" onClick={onRemove} data-ai-remove>Remove key</Button>
        ) : (
          <span />
        )}
        <Button type="submit" variant="primary" size="md" disabled={disabledReq || modelTrimmed === ""} data-ai-save>
          {busy ? "Checking…" : outcome === null ? "Save" : outcome.kind === "failed" ? "Save anyway" : "Done"}
        </Button>
      </div>
    </form>
  );
}
