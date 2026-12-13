import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: [".turbo", "dist"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.ts"],
    languageOptions: { ecmaVersion: 2022, globals: globals.es2021 },
    rules: {
      // The adapter only depends on the core: never on a client site, nor on another adapter.
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@site", "@site/*", "**/examples/**"],
              message: "The adapter must not depend on a client site.",
            },
            {
              group: [
                "@majornutcracker/*",
                "!@majornutcracker/cms",
                "!@majornutcracker/cms/*",
              ],
              message: "The adapter only depends on @majornutcracker/cms.",
            },
          ],
        },
      ],
    },
  },
);
