/**
 * «Encabezado y pie de página»: a page of the panel that looks like the site, with the header and the
 * footer and a placeholder where each page's content goes.
 */
import { Route, Routes } from "react-router-dom";
import { Layout } from "@site/components/Layout.tsx";

function Placeholder() {
  return (
    <section className="section">
      <div className="container">
        <p>
          Aquí va el contenido de cada página. El encabezado y el pie se ven en
          todas las páginas; las secciones se editan en cada una.
        </p>
      </div>
    </section>
  );
}

export function Frame() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="*" element={<Placeholder />} />
      </Route>
    </Routes>
  );
}
