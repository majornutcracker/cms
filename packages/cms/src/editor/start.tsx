/**
 * Starts the panel (the client's index.html): the editor, or the guide at /tutorial. Each page loads
 * only its own code: the guide needs the brand and its content, not the editor's configuration.
 */
import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import {
  configureEditor,
  type EditorConfig,
  type TutorialContent,
} from "./config.ts";
import { installTheme } from "./theme.ts";

export interface PanelEntry {
  /** The organization: its logo and its name (the same as in the configuration) */
  brand: EditorConfig["brand"];
  /** The guide of the panel, if the site has one (the same as `modules.tutorial`) */
  tutorial?: () => Promise<TutorialContent>;
  /** The site's configuration, loaded with the editor */
  load: () => Promise<EditorConfig>;
}

export function startPanel({ brand, tutorial, load }: PanelEntry) {
  installTheme();
  // /tutorial is the panel's guide (it opens from the account menu)
  const inTutorial =
    !!tutorial && location.pathname.replace(/\/+$/, "") === "/tutorial";
  const Page = inTutorial
    ? lazy(async () => {
        const [content, { Tutorial, setTutorial }] = await Promise.all([
          tutorial(),
          import("./tutorial/Tutorial.tsx"),
        ]);
        setTutorial(content, brand);
        return { default: Tutorial };
      })
    : lazy(async () => {
        configureEditor(await load());
        const [{ App }, { installStore }] = await Promise.all([
          import("./panel/App.tsx"),
          import("./store.ts"),
        ]);
        installStore();
        return { default: App };
      });

  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <Suspense fallback={null}>
        <Page />
      </Suspense>
    </StrictMode>,
  );
}
