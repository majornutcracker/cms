/** A page without sections, in the canvas: a notice with «Agregar sección», in the site's style. */
export function Empty({ onAdd }: { docId: string; onAdd: () => void }) {
  return (
    <section className="section">
      <div className="container narrow">
        <h2>Esta página todavía no tiene secciones</h2>
        <p>Agrega la primera desde el catálogo.</p>
        <button type="button" className="button" onClick={onAdd}>
          Agregar sección
        </button>
      </div>
    </section>
  );
}
