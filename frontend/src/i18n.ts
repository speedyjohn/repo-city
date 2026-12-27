export type Language = "en" | "ru";

const LANGUAGE_KEY = "repo-city-language";

const en = {
  // Static page text, looked up through data-i18n attributes.
  description:
    "Paste a link to a GitHub repository and see it as a 3D city at night: folders are districts, files are buildings.",
  repoLabel: "Link to a public repository",
  repoPlaceholder: "Paste a GitHub link",
  build: "Build",
  example: "Example: FastAPI",
  share: "Share",
  help: "How to read it",
  otherLanguage: "Русский",
  findFile: "Find a file",
  roofColor: "Roof colour",
  hottest: "Where it hurts most",
  close: "Close",
  graphics: "Graphics",
  wholeCity: "Whole city",
  timeline: "Point in history",
  heightTerm: "Height",
  heightText: "Lines. A building twice as tall has about four times as many.",
  footprintTerm: "Footprint",
  footprintText: "Functions and classes together, headings for Markdown.",
  windowsTerm: "Lit windows",
  windowsText:
    "The more recently a file was changed, the more windows are lit. After six months about a quarter remain.",
  rustTerm: "Rust",
  rustText: "The file hasn't been touched for over six months. It rusts through in two years.",
  cranesTerm: "Cranes",
  cranesText: "Up to five files with the most commits in the last 90 days.",
  carsTerm: "Cars",
  carsText: "One for every file change in the last 90 days, up to 700.",
  lotsTerm: "Empty lot",
  lotsText: "The file doesn't exist yet or has been deleted.",
  controlsTerm: "Controls",
  controlsText: "Drag to rotate, right-drag to pan, scroll to zoom. WASD flies, Q and E change height.",
  byLanguage: "Language",
  byAuthor: "Author",
  byAge: "Age",
  byHeat: "Hotspots",
  auto: "Auto",
  high: "Pretty",
  fast: "Fast",

  play: "Play history",
  pause: "Pause",
  copied: "Copied",
  copyPrompt: "Link to the city",
  scene: "3D city made of repository files",
  noFiles: "No such files on this date.",
  rootFolder: "project root",
  allTimeAuthors: "Authors of all time",
  latestCommits: "Latest commits",
  openOnGitHub: "Open the file on GitHub",
  absent: "The file is not in the project on this date.",
  changedToday: "Changed that day.",
  ages: ["just changed", "3 months ago", "a year ago", "4 years or more"],
  heats: ["small or quiet", "large and often changed", "check this first"],
  rest: "Other",
  config: "Config",

  buildFailed: "Not built",
  ok: "OK",
  cancel: "Cancel",
  starting: "Sending the crew.",
  nextInQueue: "Next in line.",
  stages: { clone: "Downloading history", read: "Reading the past of files", layout: "Laying out streets" },

  title: (repo: string) => `${repo} as a city`,
  building: (repo: string) => `Building ${repo}`,
  queue: (ahead: number) => `In the queue, ${ahead} more ahead.`,
  unchanged: (days: string) => `Unchanged for ${days}.`,
  period: (from: string, to: string) => `${from} to ${to}`,

  words: {
    author: { one: "author", other: "authors" },
    building: { one: "building", other: "buildings" },
    commit: { one: "commit", other: "commits" },
    day: { one: "day", other: "days" },
    definition: { one: "function", other: "functions" },
    heading: { one: "heading", other: "headings" },
    line: { one: "line", other: "lines" },
  } as Record<Word, WordForms>,

  errors: {
    invalid_link: "Use a link like github.com/owner/repository.",
    not_found: "The repository doesn't exist or is private.",
    clone_failed: "Couldn't download the repository. Try again a bit later.",
    clone_too_slow: "The repository takes too long to download.",
    repo_too_big: "The repository is larger than 300 MB, that's too much for now.",
    too_many_files: "The repository has more than 12,000 files, that's too much for now.",
    no_text_files: "There are no text files in the repository, nothing to build from.",
    unreadable_history: "Couldn't read the history. The repository may be empty.",
    build_timeout: "The history is too long, the city wasn't finished in time.",
    build_crashed: "The build stopped unexpectedly. Try again.",
    rate_limited: "Too many cities in a row. Wait 10 minutes and try again.",
    queue_full: "The building queue is full. Try again in a couple of minutes.",
    disconnected: "The connection was lost. Try again.",
    offline: "Can't reach the server. Check your connection and try again.",
    example_failed: "Couldn't load the city. Refresh the page.",
    no_webgl: "The browser couldn't start 3D. Check that hardware acceleration is on.",
    unknown: "Something went wrong on the server. Try again later.",
  },
};

export type Word = "author" | "building" | "commit" | "day" | "definition" | "heading" | "line";
type WordForms = { other: string } & Partial<Record<Intl.LDMLPluralRule, string>>;
type Dictionary = typeof en;
export type ErrorKey = keyof Dictionary["errors"];

const ru: Dictionary = {
  description:
    "Вставь ссылку на GitHub-репозиторий и получи ночной 3D-город: папки стали районами, файлы домами.",
  repoLabel: "Ссылка на публичный репозиторий",
  repoPlaceholder: "Вставь ссылку на GitHub",
  build: "Построить",
  example: "Пример: FastAPI",
  share: "Поделиться",
  help: "Как читать",
  otherLanguage: "English",
  findFile: "Найти файл",
  roofColor: "Цвет крыш",
  hottest: "Где чаще всего болит",
  close: "Закрыть",
  graphics: "Графика",
  wholeCity: "Весь город",
  timeline: "Момент истории",
  heightTerm: "Высота",
  heightText: "Строки. Дом вдвое выше значит примерно вчетверо больше строк.",
  footprintTerm: "Площадь",
  footprintText: "Функции и классы вместе, у Markdown заголовки.",
  windowsTerm: "Свет в окнах",
  windowsText: "Чем недавнее меняли файл, тем больше окон горит. Через полгода остаётся около четверти.",
  rustTerm: "Ржавчина",
  rustText: "Файл не трогали больше полугода, за два года он ржавеет полностью.",
  cranesTerm: "Краны",
  cranesText: "До пяти файлов с наибольшим числом коммитов за 90 дней.",
  carsTerm: "Машины",
  carsText: "Одна на каждую правку файла за 90 дней, но не больше 700.",
  lotsTerm: "Пустой участок",
  lotsText: "Файла ещё нет или его уже удалили.",
  controlsTerm: "Управление",
  controlsText:
    "Тяни, чтобы вращать, правой кнопкой сдвигай, колесом приближай. WASD летает, Q и E меняют высоту.",
  byLanguage: "Язык",
  byAuthor: "Автор",
  byAge: "Возраст",
  byHeat: "Горячее",
  auto: "Авто",
  high: "Красиво",
  fast: "Быстро",

  play: "Проиграть историю",
  pause: "Остановить",
  copied: "Скопировано",
  copyPrompt: "Ссылка на город",
  scene: "3D-город из файлов репозитория",
  noFiles: "Таких файлов на эту дату нет.",
  rootFolder: "корень проекта",
  allTimeAuthors: "Авторы за всё время",
  latestCommits: "Последние коммиты",
  openOnGitHub: "Открыть файл на GitHub",
  absent: "На эту дату файла в проекте нет.",
  changedToday: "Меняли в этот день.",
  ages: ["меняли только что", "3 месяца назад", "год назад", "4 года и больше"],
  heats: ["маленький или спокойный", "большой и часто меняется", "проверь в первую очередь"],
  rest: "Остальное",
  config: "Конфиги",

  buildFailed: "Не построили",
  ok: "Понятно",
  cancel: "Отменить",
  starting: "Отправляем бригаду.",
  nextInQueue: "Следующий в очереди.",
  stages: { clone: "Скачиваем историю", read: "Читаем прошлое файлов", layout: "Размечаем улицы" },

  title: (repo) => `${repo} как город`,
  building: (repo) => `Строим ${repo}`,
  queue: (ahead) => `В очереди, впереди ещё ${ahead}.`,
  unchanged: (days) => `Не меняли ${days}.`,
  period: (from, to) => `С ${from} по ${to}`,

  words: {
    author: { one: "автор", few: "автора", other: "авторов" },
    building: { one: "дом", few: "дома", other: "домов" },
    commit: { one: "коммит", few: "коммита", other: "коммитов" },
    day: { one: "день", few: "дня", other: "дней" },
    definition: { one: "функция", few: "функции", other: "функций" },
    heading: { one: "заголовок", few: "заголовка", other: "заголовков" },
    line: { one: "строка", few: "строки", other: "строк" },
  },

  errors: {
    invalid_link: "Нужна ссылка вида github.com/владелец/репозиторий.",
    not_found: "Репозиторий не найден или он приватный.",
    clone_failed: "Не получилось скачать репозиторий. Попробуй ещё раз чуть позже.",
    clone_too_slow: "Репозиторий скачивается слишком долго.",
    repo_too_big: "Репозиторий больше 300 МБ, такой пока не построить.",
    too_many_files: "В репозитории больше 12 000 файлов, такой пока не построить.",
    no_text_files: "В репозитории нет текстовых файлов, город строить не из чего.",
    unreadable_history: "Не получилось прочитать историю. Возможно, репозиторий пустой.",
    build_timeout: "История слишком большая, город не успел построиться.",
    build_crashed: "Сборка неожиданно прервалась. Попробуй ещё раз.",
    rate_limited: "Слишком много городов подряд. Подожди 10 минут и попробуй снова.",
    queue_full: "Очередь на строительство заполнена. Попробуй через пару минут.",
    disconnected: "Соединение оборвалось. Попробуй ещё раз.",
    offline: "Нет связи с сервером. Проверь интернет и попробуй ещё раз.",
    example_failed: "Не получилось загрузить город. Обнови страницу.",
    no_webgl: "Браузер не дал включить 3D. Проверь, что включено аппаратное ускорение.",
    unknown: "На сервере что-то пошло не так. Попробуй позже.",
  },
};

export let language: Language = readLanguage();
export let text: Dictionary = language === "ru" ? ru : en;

export function setLanguage(next: Language): void {
  language = next;
  text = next === "ru" ? ru : en;
  try {
    localStorage.setItem(LANGUAGE_KEY, next);
  } catch {
    // Storage can be blocked in private mode, the choice then lasts until reload.
  }
}

/** Fills in the static text: data-i18n sets the content, data-i18n-<attribute> sets an attribute. */
export function translatePage(): void {
  document.documentElement.lang = language;
  for (const element of document.querySelectorAll<HTMLElement>("[data-i18n]")) {
    element.textContent = lookUp(element.dataset.i18n);
  }
  for (const attribute of ["placeholder", "aria-label", "content"]) {
    for (const element of document.querySelectorAll(`[data-i18n-${attribute}]`)) {
      element.setAttribute(attribute, lookUp(element.getAttribute(`data-i18n-${attribute}`)!));
    }
  }
}

function lookUp(key = ""): string {
  const value = text[key as keyof Dictionary];
  if (typeof value !== "string") throw new Error(`No text for "${key}"`);
  return value;
}

function readLanguage(): Language {
  try {
    return localStorage.getItem(LANGUAGE_KEY) === "ru" ? "ru" : "en";
  } catch {
    return "en";
  }
}
