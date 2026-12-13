/** The panel (index.html): the editor of @majornutcracker/cms with the site's configuration. */
import { startPanel } from "@majornutcracker/cms/editor";
import { brand } from "./brand.tsx";
import "./styles.css";

startPanel({
  brand,
  load: () => import("./cms.config.ts").then((m) => m.config),
});
