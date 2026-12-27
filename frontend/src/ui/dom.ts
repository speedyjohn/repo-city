export const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Repository data only reaches the page as text, so any markup in it is harmless. */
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
  options: [value: T, textKey: string][],
  selected: T,
  onChange: (value: T) => void,
): void {
  host.append(
    ...options.map(([value, textKey]) =>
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
        translated(el("span"), textKey),
      ),
    ),
  );
}

function translated(element: HTMLElement, textKey: string): HTMLElement {
  element.dataset.i18n = textKey;
  return element;
}
