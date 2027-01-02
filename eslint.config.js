// Mistakes only, no style rules: a name that doesn't exist, code that can't run, a promise nobody handles. Generated files are
// checked through their sources.
import js from "@eslint/js";
import globals from "globals";

const mistakes = {
  ...js.configs.recommended.rules,
  "no-empty": ["error", { allowEmptyCatch: true }],
  "no-unused-vars": ["error", { args: "none", caughtErrors: "none" }],
  "no-control-regex": "off",       // names and messages are cleaned of control characters on purpose
  "no-misleading-character-class": "off",   // and of invisible ones
  "require-atomic-updates": "off",
  "no-eval": "error", "no-implied-eval": "error", "no-new-func": "error",
};

export default [
  { ignores: ["node_modules/", "public/app.js", "public/fp.js", "public/analytics.js", "public/drawn-map.js", "public/us-map.js", "public/trout-land.js", "public/trout-introduced.js", "public/stocking-*.js", "public/grouse/", "src/trout-land.js", "lib/fp-engine.cjs"] },
  { files: ["api/**/*.js", "lib/**/*.js", "scripts/**/*.mjs", "tests/**/*.mjs", "eslint.config.js"], languageOptions: { ecmaVersion: 2024, sourceType: "module", globals: globals.node }, rules: mistakes },
  { files: ["scripts/**/*.mjs"], languageOptions: { globals: { document: "readonly" } }, rules: { "no-new-func": "off" } },   // they run our own source, and draw pictures in a browser
  { files: ["tests/**/*.mjs"], rules: { "no-new-func": "off", "no-useless-assignment": "off" } },
  { files: ["public/*.js"], languageOptions: { ecmaVersion: 2022, sourceType: "script", globals: { ...globals.browser, flyTrack: "readonly", FlyAuth: "readonly", FlyPhoto: "readonly", FlyListings: "readonly", DrawnMap: "readonly" } }, rules: mistakes },
];
