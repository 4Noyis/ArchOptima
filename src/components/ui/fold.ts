/** Arama için katlama: büyük/küçük harf ve Türkçe karakterlerden bağımsız; iki dilde de aynı. */
export const fold = (s: string) =>
  s
    .toLocaleLowerCase("tr")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i");
