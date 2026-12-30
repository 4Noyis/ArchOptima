/** Mimar'ın duruşları; scripts/build-narrator.mjs üretir. `left` balonun solunda, `right` sağında durur. */
import type { StaticImageData } from "next/image";
import type { Pose } from "@/lib/game/story";
import presentLeft from "./assets/poses/present-left.webp";
import presentRight from "./assets/poses/present-right.webp";
import waveLeft from "./assets/poses/wave-left.webp";
import waveRight from "./assets/poses/wave-right.webp";
import pointLeft from "./assets/poses/point-left.webp";
import pointRight from "./assets/poses/point-right.webp";
import thinkLeft from "./assets/poses/think-left.webp";
import thinkRight from "./assets/poses/think-right.webp";
import ideaLeft from "./assets/poses/idea-left.webp";
import ideaRight from "./assets/poses/idea-right.webp";
import stopLeft from "./assets/poses/stop-left.webp";
import stopRight from "./assets/poses/stop-right.webp";
import worriedLeft from "./assets/poses/worried-left.webp";
import worriedRight from "./assets/poses/worried-right.webp";
import shrugLeft from "./assets/poses/shrug-left.webp";
import shrugRight from "./assets/poses/shrug-right.webp";
import cheerLeft from "./assets/poses/cheer-left.webp";
import cheerRight from "./assets/poses/cheer-right.webp";
import coffeeLeft from "./assets/poses/coffee-left.webp";
import coffeeRight from "./assets/poses/coffee-right.webp";

export type Side = "left" | "right";

export const POSES: Record<Pose, Record<Side, StaticImageData>> = {
  present: { left: presentLeft, right: presentRight },
  wave: { left: waveLeft, right: waveRight },
  point: { left: pointLeft, right: pointRight },
  think: { left: thinkLeft, right: thinkRight },
  idea: { left: ideaLeft, right: ideaRight },
  stop: { left: stopLeft, right: stopRight },
  worried: { left: worriedLeft, right: worriedRight },
  shrug: { left: shrugLeft, right: shrugRight },
  cheer: { left: cheerLeft, right: cheerRight },
  coffee: { left: coffeeLeft, right: coffeeRight },
};
