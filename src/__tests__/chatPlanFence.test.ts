import { describe, expect, it } from "vitest";
import { properFence } from "@/lib/chat/planFence";
import { splitReply } from "@/lib/chat/splitReply";

const fence = "`".repeat(3);

describe("properFence", () => {
  it("fixes single backtick fence", () => {
    const input = `I'd fit the whole picture.

\`changes\`
[
{"type":"format","shape":"tiktok"},
{"type":"frame_fit","mode":"whole"}
]
\`
`;
    const result = properFence(input);
    expect(result).toContain(`${fence}changes`);
    expect(result).toContain(`${fence}`);
    expect(result).not.toContain("`changes`");
  });

  it("keeps text after closing backtick", () => {
    const input = `
\`changes\`
[
{"type":"format","shape":"tiktok"}
]
\`
Some text after.
`;
    const result = properFence(input);
    expect(result).toContain(`${fence}changes`);
    expect(result).toContain("Some text after.");
  });

  it("handles double backticks", () => {
    const input = `
\`\`changes\`\`
[
{"type":"format","shape":"tiktok"}
]
\`\`
`;
    const result = properFence(input);
    expect(result).toContain(`${fence}changes`);
  });

  it("handles no closing backtick line", () => {
    const input = `
\`changes\`
[
{"type":"format","shape":"tiktok"}
]
`;
    const result = properFence(input);
    expect(result).toContain(`${fence}changes`);
    expect(result).toContain(`${fence}`);
  });

  it("returns unchanged if already proper", () => {
    const input = `${fence}changes
[
{"type":"format","shape":"tiktok"}
]
${fence}`;
    const result = properFence(input);
    expect(result).toBe(input);
  });

  it("returns unchanged if marker is in sentence", () => {
    const input = "I made these `changes` to the plan.";
    const result = properFence(input);
    expect(result).toBe(input);
  });

  it("returns unchanged if followed by prose", () => {
    const input = `
\`changes\`
This is not JSON.
`;
    const result = properFence(input);
    expect(result).toBe(input);
  });

  it("returns unchanged if invalid JSON", () => {
    const input = `
\`changes\`
[
{"type":"format","shape":"tiktok"
]
`;
    const result = properFence(input);
    expect(result).toBe(input);
  });
});

describe("splitReply with properFence", () => {
  it("extracts raw and text from fixed fence", () => {
    const input = `I'd fit the whole picture.

\`changes\`
[
{"type":"format","shape":"tiktok"},
{"type":"frame_fit","mode":"whole"}
]
\`
`;
    const result = splitReply(input);
    expect(result.raw).toHaveLength(2);
    expect(result.text).not.toContain("[");
    expect(result.text).not.toContain("`");
  });
});
