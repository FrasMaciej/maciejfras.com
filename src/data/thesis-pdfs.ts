import type { Language } from "./content";

const pdfs = import.meta.glob<string>("../assets/theses/*-pl.pdf", {
  eager: true,
  query: "?url",
  import: "default",
});

const originalPolishLabel = { en: "Polish original (PDF)", pl: "Polski oryginał (PDF)" };
const editedPolishLabel = { en: "Polish original (PDF)", pl: "Polski oryginał (PDF)" };

export function thesisPdfs(id: string, language: Language) {
  const href = pdfs[`../assets/theses/${id}-pl.pdf`];
  const label = id === "cloud-security" ? editedPolishLabel : originalPolishLabel;
  return href ? [{ href, locale: "pl" as const, label: label[language] }] : [];
}
