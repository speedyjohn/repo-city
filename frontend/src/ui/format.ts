import { language, text, type Word } from "../i18n";

export const number = (value: number) => value.toLocaleString(language);

export function wordFor(count: number, word: Word): string {
  const forms = text.words[word];
  return forms[new Intl.PluralRules(language).select(count)] ?? forms.other;
}

export const plural = (count: number, word: Word) => `${number(count)} ${wordFor(count, word)}`;

export const date = (time: number) =>
  new Date(time * 1000).toLocaleDateString(language, { day: "numeric", month: "long", year: "numeric" });
