import { Caveat_Brush, Patrick_Hand } from "next/font/google";

/** Defter görünümünün el yazısı fontları (SIL OFL); yalnız oyun sayfasında yüklenir. */
const display = Caveat_Brush({ weight: "400", subsets: ["latin", "latin-ext"], variable: "--font-sketch-display" });
const hand = Patrick_Hand({ weight: "400", subsets: ["latin", "latin-ext"], variable: "--font-sketch-hand" });
export const sketchFonts = `${display.variable} ${hand.variable}`;
