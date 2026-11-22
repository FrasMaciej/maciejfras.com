import type { Language } from "./content";

export const origins: Record<Language, string> = {
  en: "https://maciejfras.com",
  pl: "https://maciejfras.pl",
};

export function isLocal(url: URL): boolean {
  return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}

export function languageForUrl(url: URL): Language {
  if (isLocal(url)) return url.searchParams.get("lang") === "pl" ? "pl" : "en";
  return url.hostname === "maciejfras.pl" ||
    url.hostname === "www.maciejfras.pl"
    ? "pl"
    : "en";
}

export function pagePath(page = "home"): string {
  return page === "home" ? "/" : `/${page}/`;
}

export function localizedUrl(lang: Language, page = "home"): string {
  return `${origins[lang]}${pagePath(page)}`;
}
