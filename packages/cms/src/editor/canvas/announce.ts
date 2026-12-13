/** Announcements for screen readers from the canvas («Sección movida a la posición 2 de 7»). */
export function announce(text: string) {
  const el = document.getElementById("ed-announcer");
  if (!el) return;
  el.textContent = "";
  // Emptying and writing again makes it read even if the text repeats
  requestAnimationFrame(() => (el.textContent = text));
}

/** Focuses an element of the canvas after React paints it again (when moving). */
export function focusField(selector: string, fallback?: string) {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const el =
        document.querySelector<HTMLElement>(`${selector}:not(:disabled)`) ??
        (fallback ? document.querySelector<HTMLElement>(fallback) : null);
      el?.focus();
    }),
  );
}
