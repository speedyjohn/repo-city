import { parseRepo } from "../api";
import { text } from "../i18n";
import { byId } from "./dom";

/** A link can be typed into the field or pasted anywhere on the page. */
export function setupRepoForm(onRepo: (repo: string) => void): void {
  const form = byId<HTMLFormElement>("open");
  const input = byId<HTMLInputElement>("repo");

  const submit = (link: string): boolean => {
    const repo = parseRepo(link);
    input.setCustomValidity(repo ? "" : text.errors.invalid_link);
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
    const pasted = event.clipboardData?.getData("text") ?? "";
    const inOtherField = event.target instanceof HTMLInputElement && event.target !== input;
    if (inOtherField || !/github\.com/i.test(pasted) || !submit(pasted)) return;
    event.preventDefault();
  });
}
