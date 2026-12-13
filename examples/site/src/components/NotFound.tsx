import { Link } from "react-router-dom";
import { useContent } from "../content/store.ts";
import { usePageMeta } from "./DocumentPage.tsx";

/** Unknown routes. Its title comes from the `seo` document; the rest is not editable. */
export function NotFound() {
  useContent();
  usePageMeta(null);
  return (
    <section className="section">
      <div className="container">
        <h1>No encontramos esta página</h1>
        <p>
          <Link to="/">Volver al inicio</Link>
        </p>
      </div>
    </section>
  );
}
