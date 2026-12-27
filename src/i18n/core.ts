/**
 * Çeviri çekirdeği. Anahtar, Türkçe metnin kendisidir: kod okunur kalır, Türkçe metin değişince
 * eski çeviri eşleşmez ve tests/i18n.test.ts eksik çeviriyi bildirir.
 */
export type Lang = "tr" | "en";
export const LANGS: Lang[] = ["tr", "en"];
export type Vars = Record<string, string | number>;
export type Dict = Record<string, string>;
/**
 * `t("{n} uyarı", { n: 3 })`. İngilizce karşılıkta tekil/çoğul: `"{n} {n|warning|warnings}"`.
 * Değişken verilmeyen `{x}` yer tutucuları olduğu gibi kalır.
 * Aynı Türkçe kelime iki farklı karşılık istiyorsa sona bağlam eklenir: `t("Akış##panel")`; `##` sonrası gösterilmez.
 */
export type T = (text: string, vars?: Vars) => string;

/** Kesirli sayı Türkçe metinde virgülle yazılır: 20,3. */
const say = (value: string | number, turkish: boolean) => (turkish && typeof value === "number" ? String(value).replace(".", ",") : String(value));

/** Bir ondalıklı geri sayım: “2,0”, İngilizcede “2.0”. Tam sayıda da ondalık yazılır, yoksa yazı her saniye daralır. */
export const tenths = (value: number, lang: Lang) => (lang === "tr" ? value.toFixed(1).replace(".", ",") : value.toFixed(1));

const fill = (text: string, vars: Vars | undefined, turkish: boolean) =>
  vars
    ? text.replace(/\{(\w+)(?:\|([^|{}]*)\|([^|{}]*))?\}/g, (m, k: string, one?: string, other?: string) =>
        !(k in vars) ? m : one !== undefined ? (Number(vars[k]) === 1 ? one : other!) : say(vars[k], turkish),
      )
    : text;

export const makeT = (dict?: Dict): T => (text, vars) => fill(dict?.[text] ?? text.replace(/##.*$/, ""), vars, !dict);
/** Türkçe (kaynak dil): sözlük gerekmez. */
export const tTr: T = makeT();
/** Tanım yerinde çevrilemeyen sabitleri işaretler; gösterilirken `t(...)` ile çevrilir. */
export const m = <S extends string>(text: S): S => text;

export const localeOf = (lang: Lang) => (lang === "tr" ? "tr-TR" : "en-US");
export const upper = (s: string, lang: Lang) => s.toLocaleUpperCase(localeOf(lang));
export const lower = (s: string, lang: Lang) => s.toLocaleLowerCase(localeOf(lang));

/** Dilin adresi: Türkçe kökte, İngilizce /en altında. */
export const hrefFor = (lang: Lang, path: string) => (lang === "tr" ? path : path === "/" ? "/en" : `/en${path}`);
/** Adresin dilsiz hali: /en/game → /game */
export const barePath = (pathname: string) => pathname.replace(/^\/en(?=\/|$)/, "") || "/";
/** İçindeki tüm metinler çevrilecek bir tanım tablosunu işaretler (çalışma zamanında etkisizdir). */
export const mAll = <V>(table: V): V => table;
/** Katalogla çalışan motor fonksiyonları için: kataloğun çevirisi, yoksa Türkçe. */
export const tOf = (catalog: { t?: T }): T => catalog.t ?? tTr;
