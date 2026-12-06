import {
  Anton,
  Archivo_Black,
  League_Spartan,
  Luckiest_Guy,
  Oswald,
  Poppins,
} from "next/font/google";
import { registerCoverFontFamilies } from "@/lib/coach/coverArt";

// Downloaded at build time by next/font and self-hosted with the static export,
// so neither the website nor the desktop app asks Google for them at run time.
// Preload is off: only the cover tool fetches these, when it first draws them.
const anton = Anton({ subsets: ["latin"], weight: "400", display: "swap", preload: false });
const oswald = Oswald({ subsets: ["latin"], weight: "700", display: "swap", preload: false });
const archivo = Archivo_Black({ subsets: ["latin"], weight: "400", display: "swap", preload: false });
const spartan = League_Spartan({ subsets: ["latin"], weight: "900", display: "swap", preload: false });
const poppins = Poppins({ subsets: ["latin"], weight: "900", display: "swap", preload: false });
const luckiest = Luckiest_Guy({ subsets: ["latin"], weight: "400", display: "swap", preload: false });

registerCoverFontFamilies({
  anton: anton.style.fontFamily,
  oswald: oswald.style.fontFamily,
  archivo: archivo.style.fontFamily,
  spartan: spartan.style.fontFamily,
  poppins: poppins.style.fontFamily,
  luckiest: luckiest.style.fontFamily,
});
