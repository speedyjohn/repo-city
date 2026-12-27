export const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Данные репозитория попадают на страницу только как текст, поэтому разметка в них безопасна. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}

export function radioGroup<T extends string>(
  host: HTMLElement,
  options: [value: T, label: string][],
  selected: T,
  onChange: (value: T) => void,
): void {
  host.append(
    ...options.map(([value, label]) =>
      el(
        "label",
        {},
        el("input", {
          type: "radio",
          name: host.id,
          value,
          checked: value === selected,
          onchange: () => onChange(value),
        }),
        el("span", {}, label),
      ),
    ),
  );
}
