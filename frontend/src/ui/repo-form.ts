import { parseRepo } from "../api";
import { byId } from "./dom";

/** Ссылку можно ввести в поле или просто вставить в любом месте страницы. */
export function setupRepoForm(onRepo: (repo: string) => void): void {
  const form = byId<HTMLFormElement>("open");
  const input = byId<HTMLInputElement>("repo");

  const submit = (text: string): boolean => {
    const repo = parseRepo(text);
    input.setCustomValidity(repo ? "" : "Нужна ссылка вида github.com/владелец/репозиторий");
    if (!repo) return false;
    input.value = repo;
    input.blur();
    onRepo(repo);
    return true;
  };

  input.oninput = () => input.setCustomValidity("");
  form.onsubmit = (event) => {
    event.preventDefault();
    if (!submit(input.value)) input.reportValidity();
  };
  document.addEventListener("paste", (event) => {
    const text = event.clipboardData?.getData("text") ?? "";
    const inOtherField = event.target instanceof HTMLInputElement && event.target !== input;
    if (inOtherField || !/github\.com/i.test(text) || !submit(text)) return;
    event.preventDefault();
  });
}
