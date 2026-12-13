/** Announcements for screen readers from the canvas («Sección movida a la posición 2 de 7»). */
export function announce(texto: string) {
  const el = document.getElementById("ed-anuncio");
  if (!el) return;
  el.textContent = "";
  // Emptying and writing again makes it read even if the text repeats
  requestAnimationFrame(() => (el.textContent = texto));
}

/** Focuses an element of the canvas after React paints it again (when moving). */
export function focusField(selector: string, respaldo?: string) {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const el =
        document.querySelector<HTMLElement>(`${selector}:not(:disabled)`) ??
        (respaldo ? document.querySelector<HTMLElement>(respaldo) : null);
      el?.focus();
    }),
  );
}
