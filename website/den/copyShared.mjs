/** copies the images the den shares with the main site into den/public, which git ignores them in. */
import { cpSync } from "node:fs";

const SHARED = ["images/8bit/crlf_8bit.png", "video/disco/dancers"];

for (const item of SHARED) {
  cpSync(new URL(`../public/${item}`, import.meta.url), new URL(`./public/${item}`, import.meta.url), { recursive: true });
}
