import { loadFont as loadAnton } from "@remotion/google-fonts/Anton";
import { loadFont as loadBeVietnamPro } from "@remotion/google-fonts/BeVietnamPro";
import { loadFont as loadNotoSerif } from "@remotion/google-fonts/NotoSerif";
import { loadFont as loadOswald } from "@remotion/google-fonts/Oswald";

let initialized = false;

export interface LoadedFontFamilies {
  display: string;
  displayNarrow: string;
  body: string;
  serif: string;
  jp: string;
}

const JP_CJK_SANS =
  '"Noto Sans JP", "Yu Gothic", "Meiryo", "Microsoft YaHei", "PingFang TC", sans-serif';

const JP_CJK_SERIF =
  '"Noto Serif JP", "Yu Mincho", "PMingLiU", "Microsoft JhengHei", serif';

let cachedFamilies: LoadedFontFamilies = {
  display: `"Anton", "Impact", ${JP_CJK_SANS}`,
  displayNarrow: `"Oswald", "Anton", ${JP_CJK_SANS}`,
  body: `"Be Vietnam Pro", "Segoe UI", ${JP_CJK_SANS}`,
  serif: `"Noto Serif", ${JP_CJK_SERIF}`,
  jp: JP_CJK_SANS,
};

export function ensureFontsLoaded(): LoadedFontFamilies {
  if (initialized) {
    return cachedFamilies;
  }
  initialized = true;

  try {
    const anton = loadAnton("normal", {
      weights: ["400"],
      subsets: ["vietnamese", "latin"],
    });
    const oswald = loadOswald("normal", {
      weights: ["500", "700"],
      subsets: ["vietnamese", "latin"],
    });
    const beVietnam = loadBeVietnamPro("normal", {
      weights: ["500", "700", "900"],
      subsets: ["vietnamese", "latin"],
    });
    const notoSerif = loadNotoSerif("normal", {
      weights: ["400", "700"],
      subsets: ["vietnamese", "latin"],
    });

    cachedFamilies = {
      display: `"${anton.fontFamily}", "Impact", ${JP_CJK_SANS}`,
      displayNarrow: `"${oswald.fontFamily}", "${anton.fontFamily}", ${JP_CJK_SANS}`,
      body: `"${beVietnam.fontFamily}", "Segoe UI", ${JP_CJK_SANS}`,
      serif: `"${notoSerif.fontFamily}", ${JP_CJK_SERIF}`,
      jp: JP_CJK_SANS,
    };
  } catch {
    // Keep clean fallback stack if font loading runs in a restricted environment.
  }

  return cachedFamilies;
}
