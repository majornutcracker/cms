// Conventional Commits. Types match the Majornutcracker convention (mn-core).
export default {
  extends: ["@commitlint/config-conventional"],
  // Dependabot release notes have long lines.
  ignores: [(message) => message.includes("Signed-off-by: dependabot[bot]")],
  rules: {
    "type-enum": [
      2,
      "always",
      [
        "feat",
        "fix",
        "docs",
        "style",
        "refactor",
        "perf",
        "test",
        "chore",
        "build",
        "ci",
        "bump",
      ],
    ],
    // Lowercase subjects. Repos written in Spanish may turn this off ([0]) so a
    // subject can start with a proper noun.
    "subject-case": [
      2,
      "never",
      ["sentence-case", "start-case", "pascal-case", "upper-case"],
    ],
  },
};
