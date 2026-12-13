import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { updateContent } from "./content/store.ts";
import { SiteRoutes } from "./routes.tsx";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <SiteRoutes />
    </BrowserRouter>
  </StrictMode>,
);

// After the first paint, without competing with it: download what was published since the build
const check = () => void updateContent();
if ("requestIdleCallback" in window)
  requestIdleCallback(check, { timeout: 3000 });
else setTimeout(check, 1500);
