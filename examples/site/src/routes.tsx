/**
 * The site's routes. The site mounts them in a BrowserRouter (main.tsx) and the editor's canvas in a
 * MemoryRouter, so the editor paints exactly the same pages.
 */
import { Route, Routes } from "react-router-dom";
import { DocumentPage } from "./components/DocumentPage.tsx";
import { Layout } from "./components/Layout.tsx";
import { NotFound } from "./components/NotFound.tsx";

export function SiteRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<DocumentPage id="home" route="/" />} />
        <Route
          path="nosotros"
          element={<DocumentPage id="about" route="/nosotros" />}
        />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
