type Forms = [one: string, few: string, many: string];

const RULES = new Intl.PluralRules("ru");

const WORDS = {
  author: ["автор", "автора", "авторов"],
  building: ["дом", "дома", "домов"],
  commit: ["коммит", "коммита", "коммитов"],
  day: ["день", "дня", "дней"],
  definition: ["функция", "функции", "функций"],
  heading: ["заголовок", "заголовка", "заголовков"],
  line: ["строка", "строки", "строк"],
} satisfies Record<string, Forms>;

export type Word = keyof typeof WORDS;

export const number = (value: number) => value.toLocaleString("ru");

export function wordFor(count: number, word: Word): string {
  const [one, few, many] = WORDS[word];
  const rule = RULES.select(count);
  return rule === "one" ? one : rule === "few" ? few : many;
}

export const plural = (count: number, word: Word) => `${number(count)} ${wordFor(count, word)}`;

export const date = (time: number) =>
  new Date(time * 1000).toLocaleDateString("ru", { day: "numeric", month: "long", year: "numeric" });
