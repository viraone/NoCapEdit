export function withoutFakeDone(text: string): string {
  const lines = text.split("\n");
  const kept: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (isResultHeading(trimmed)) {
      i++;
      continue;
    }

    if (isSectionHeading(trimmed)) {
      i++;
      // Skip blank lines between heading and first list line
      while (i < lines.length && lines[i].trim() === "") {
        i++;
      }
      // Remove all following list lines
      while (i < lines.length && isListLine(lines[i].trim())) {
        i++;
      }
      continue;
    }

    if (trimmed === "Press Undo to take it all back.") {
      i++;
      continue;
    }

    kept.push(line);
    i++;
  }

  let result = kept.join("\n");
  result = result.replace(/\n{3,}/g, "\n\n");
  result = result.trim();

  if (result === "" && text.trim() !== "") {
    return "Here is the plan.";
  }

  return result;
}

function isResultHeading(trimmed: string): boolean {
  if (!trimmed.startsWith("Done (") && !trimmed.startsWith("Stopped (")) {
    return false;
  }
  let end = trimmed;
  if (end.endsWith(".")) {
    end = end.slice(0, -1);
  }
  return (
    end.endsWith("steps)") ||
    end.endsWith("step)") ||
    end.endsWith("steps done)") ||
    end.endsWith("step done)")
  );
}

function isSectionHeading(trimmed: string): boolean {
  return (
    trimmed === "Done:" ||
    trimmed === "Not done:" ||
    trimmed === "Nothing to do:"
  );
}

function isListLine(trimmed: string): boolean {
  return (
    trimmed.startsWith("-") ||
    trimmed.startsWith("–") ||
    trimmed.startsWith("•") ||
    trimmed.startsWith("*")
  );
}
