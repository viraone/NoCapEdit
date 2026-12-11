export interface TitleStyle {
  id: string;
  name: string;
  fontFamily: "montserrat" | "bangers" | "bebas";
  color: string;
  background: string | null;
  fontSize: number;
  animation: "none" | "pop" | "slide" | "bounce";
  wordStyle?: string;
  uppercase?: boolean;
}

export const TITLE_STYLES: TitleStyle[] = [
  { id: "bold", name: "Bold", fontFamily: "montserrat", color: "#ffffff", background: null, fontSize: 0.05, animation: "none", wordStyle: "shadow-hard-white", uppercase: true },
  { id: "marquee", name: "Marquee", fontFamily: "bangers", color: "#111111", background: "#ffde00", fontSize: 0.062, animation: "bounce" },
  { id: "neon", name: "Hot pink", fontFamily: "montserrat", color: "#ffffff", background: "#d6246e", fontSize: 0.048, animation: "pop" },
  { id: "headline", name: "Headline", fontFamily: "bebas", color: "#ffffff", background: "#dc2626", fontSize: 0.064, animation: "slide" },
  { id: "plain", name: "Plain", fontFamily: "montserrat", color: "#ffffff", background: "#000000", fontSize: 0.048, animation: "none" },
];

export function titleStyle(id: string): TitleStyle {
  return TITLE_STYLES.find((s) => s.id === id) ?? TITLE_STYLES[0];
}
