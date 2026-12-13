import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: [".turbo", "dist"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.es2021, ...globals.browser },
    },
    plugins: { "react-hooks": reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // The core knows nothing about any site or platform: sites and adapters depend on it, never
      // the other way around.
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@site", "@site/*", "**/examples/**"],
              message: "The core must not depend on a client site.",
            },
            {
              group: [
                "@majornutcracker/cms-*",
                "@cloudflare/*",
                "**/cms-cloudflare/**",
              ],
              message: "The core must not depend on a platform adapter.",
            },
          ],
        },
      ],
    },
  },
);
