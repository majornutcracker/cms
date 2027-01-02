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
  {
    // A site takes text, variables, migrations and messages from /schema without shipping zod: a bundler
    // drops a module nobody uses, but not one that also builds a schema.
    files: ["src/site/**/*.{ts,tsx}", "src/schema/*.ts"],
    ignores: [
      "**/*.test.ts",
      "src/schema/index.ts",
      "src/schema/collection-schema.ts",
      "src/schema/fields.ts",
      "src/schema/promotion-schema.ts",
    ],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "zod",
                "**/fields.ts",
                "**/collection-schema.ts",
                "**/promotion-schema.ts",
              ],
              allowTypeImports: true,
              message: "This module reaches the site's bundle: no zod.",
            },
          ],
        },
      ],
    },
  },
);
