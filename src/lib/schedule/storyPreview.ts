export function previewSpots(o: {
  linkUrl: string;
  linkLabel: string;
  linkAt: "top" | "middle" | "bottom";
  overlay: string;
  overlayAt: "top" | "middle" | "bottom";
  linkPos?: { x: number; y: number } | null;
}): { kind: "link" | "text"; text: string; x: number; y: number }[] {
  const spots: { kind: "link" | "text"; text: string; x: number; y: number }[] = [];

  const linkUrlTrimmed = o.linkUrl.trim();
  const overlayTrimmed = o.overlay.trim();

  if (linkUrlTrimmed !== "") {
    let text = o.linkLabel.trim();
    if (text === "") {
      let addr = linkUrlTrimmed;
      if (addr.startsWith("https://")) addr = addr.slice(8);
      else if (addr.startsWith("http://")) addr = addr.slice(7);
      if (addr.startsWith("www.")) addr = addr.slice(4);
      const slashIdx = addr.indexOf("/");
      if (slashIdx !== -1) addr = addr.slice(0, slashIdx);
      text = addr.toUpperCase();
    }

    if (o.linkPos) {
      spots.push({ kind: "link", text, x: o.linkPos.x, y: o.linkPos.y });
    } else {
      const baseY =
        o.linkAt === "top" ? 0.184 : o.linkAt === "middle" ? 0.506 : 0.790;
      const lowerY =
        o.linkAt === "top" ? 0.278 : o.linkAt === "middle" ? 0.601 : 0.884;

      const y = overlayTrimmed !== "" && o.overlayAt === o.linkAt ? lowerY : baseY;
      spots.push({ kind: "link", text, x: 0.5, y });
    }
  }

  if (overlayTrimmed !== "") {
    const y =
      o.overlayAt === "top" ? 0.184 : o.overlayAt === "middle" ? 0.506 : 0.790;
    spots.push({ kind: "text", text: overlayTrimmed, x: 0.5, y });
  }

  return spots;
}
