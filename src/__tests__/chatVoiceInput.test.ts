import { describe, expect, it, vi } from "vitest";
import { resampleMono, cleanSpokenText, transcribeVoiceSamples, createVoiceController, type VoiceSource, type VoiceStatus } from "@/lib/chat/voiceInput";

describe("resampleMono", () => {
  it("resamples 48000 Hz samples to 16000 Hz (1/3 length)", () => {
    const input = new Float32Array(48000);
    const output = resampleMono(input, 48000, 16000);
    expect(output.length).toBe(16000);
  });

  it("returns a copy when rates match", () => {
    const input = new Float32Array([1, 2, 3]);
    const output = resampleMono(input, 16000, 16000);
    expect(output).not.toBe(input);
    expect(output).toEqual(input);
  });

  it("returns empty for empty input", () => {
    const input = new Float32Array(0);
    const output = resampleMono(input, 48000, 16000);
    expect(output.length).toBe(0);
  });
});

describe("cleanSpokenText", () => {
  it("strips noise markers and extra spaces", () => {
    const raw = "[BLANK_AUDIO]   (music)   make   this   red";
    expect(cleanSpokenText(raw)).toBe("make this red");
  });

  it("leaves normal speech clean", () => {
    expect(cleanSpokenText("make this red")).toBe("make this red");
  });
});

describe("transcribeVoiceSamples", () => {
  it("feeds a 1-second 48 kHz sample into transcribe and returns cleaned text", async () => {
    const mockTranscribe = vi.fn().mockResolvedValue({ text: "[BLANK_AUDIO] make this red" });
    const samples = new Float32Array(48000);
    const result = await transcribeVoiceSamples(samples, {
      sampleRate: 48000,
      transcribe: mockTranscribe,
    });

    expect(mockTranscribe).toHaveBeenCalledTimes(1);
    const args = mockTranscribe.mock.calls[0];
    const receivedSamples = args[0] as Float32Array;
    const options = args[1] as { language: string };

    expect(receivedSamples).toBeInstanceOf(Float32Array);
    expect(receivedSamples.length).toBe(16000);
    expect(options.language).toBe("en");
    expect(result).toBe("make this red");
  });

  it("returns empty string without calling transcribe when audio is too short", async () => {
    const mockTranscribe = vi.fn();
    const samples = new Float32Array(1000); // < 0.2s at 16kHz
    const result = await transcribeVoiceSamples(samples, {
      sampleRate: 16000,
      transcribe: mockTranscribe,
    });

    expect(result).toBe("");
    expect(mockTranscribe).not.toHaveBeenCalled();
  });
});

describe("createVoiceController", () => {
  it("happy path: idle -> listening -> transcribing -> idle", async () => {
    const states: VoiceStatus[] = [];
    const onState = vi.fn((status: VoiceStatus) => {
      states.push(status);
    });

    const mockSource: VoiceSource = {
      start: vi.fn().mockResolvedValue(undefined),
      stop: vi.fn().mockResolvedValue(new Float32Array(16000)),
      cancel: vi.fn(),
    };

    const mockTranscribe = vi.fn().mockResolvedValue({ text: "make this bigger" });

    const controller = createVoiceController({
      source: mockSource,
      transcribe: mockTranscribe,
      onState,
    });

    expect(controller.getStatus()).toBe("idle");

    const started = await controller.start();
    expect(started).toBe(true);
    expect(controller.getStatus()).toBe("listening");

    const text = await controller.stopAndTranscribe();
    expect(text).toBe("make this bigger");
    expect(controller.getStatus()).toBe("idle");

    expect(states).toEqual(["listening", "transcribing", "idle"]);
  });

  it("permission denied: start returns false, status becomes error", async () => {
    const onState = vi.fn();
    const error = new Error("Permission denied");
    error.name = "NotAllowedError";

    const mockSource: VoiceSource = {
      start: vi.fn().mockRejectedValue(error),
      stop: vi.fn(),
      cancel: vi.fn(),
    };

    const controller = createVoiceController({
      source: mockSource,
      onState,
    });

    const started = await controller.start();
    expect(started).toBe(false);
    expect(controller.getStatus()).toBe("error");
    expect(controller.getError()).toContain("Microphone permission was denied");
  });

  it("empty recognition: status becomes error, returns null", async () => {
    const onState = vi.fn();
    const mockSource: VoiceSource = {
      start: vi.fn().mockResolvedValue(undefined),
      stop: vi.fn().mockResolvedValue(new Float32Array(16000)),
      cancel: vi.fn(),
    };

    const mockTranscribe = vi.fn().mockResolvedValue({ text: "[BLANK_AUDIO]" });

    const controller = createVoiceController({
      source: mockSource,
      transcribe: mockTranscribe,
      onState,
    });

    await controller.start();
    const result = await controller.stopAndTranscribe();

    expect(result).toBeNull();
    expect(controller.getStatus()).toBe("error");
    expect(controller.getError()).toContain("did not catch");
  });

  it("cancel mid-listening: calls source.cancel, returns to idle", async () => {
    const onState = vi.fn();
    const mockSource: VoiceSource = {
      start: vi.fn().mockResolvedValue(undefined),
      stop: vi.fn(),
      cancel: vi.fn(),
    };

    const controller = createVoiceController({
      source: mockSource,
      onState,
    });

    await controller.start();
    expect(controller.getStatus()).toBe("listening");

    controller.cancel();
    expect(mockSource.cancel).toHaveBeenCalled();
    expect(controller.getStatus()).toBe("idle");
  });
});
