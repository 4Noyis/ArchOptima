/** Sıradaki adımın düğmesi: "Dalgayı başlat", öğreticide "Anladım", koşu bitince "Sıradaki" ya da "Yeniden oyna". Birkaçı ekrandaysa sayfada en sonda duran geçerlidir. */
export const NEXT_STEP = "[data-next]";
export const INSPECTOR = '[data-tour="inspector"] header button';
export const partButton = (id: string) => `[data-node="${id}"]`;

/**
 * Basılan düğme ekrandan kalkınca (kart seçildi, parça satıldı, anlatım kapandı) tarayıcı odağı sayfanın başına atar; klavyeyle oynayan yerini kaybeder.
 * Odağı ekranda olan ilk seçiciye verir. Bir sonraki turda çalışır: ekran çizilmiş, `inert` kalkmış olur.
 */
export function focusSoon(...selectors: string[]) {
  setTimeout(() => {
    const found = selectors.map((s) => [...document.querySelectorAll<HTMLElement>(s)].at(-1)).find(Boolean);
    found?.focus({ preventScroll: true });
  });
}
