/**
 * Rebuilds the site with a Pages deploy hook. The site's HTML is prerendered at build time with what is
 * published, so every publication (or restore) needs a new build for search engines, social networks
 * and the first paint to see it. It takes a minute or two; meanwhile, the browser catches up on load.
 */
import type { Deployer } from "@majornutcracker/cms/server";

export const deployHook = (url: string): Deployer => ({
  deploy: () =>
    fetch(url, { method: "POST" }).then((res) => {
      if (!res.ok) console.error(`deploy hook: HTTP ${res.status}`);
    }),
});
