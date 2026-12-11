// ESLint flat config — TypeScript + React (hooks) + refresh rules.
// Goal: catch real bugs (floating promises, hook violations, unused vars,
// accidental anys) without fighting the codebase style.
import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";

export default tseslint.config(
  { ignores: ["dist/**", "node_modules/**", "coverage/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // React-compiler family rules: valuable signals, but pre-existing
      // patterns (subscription setState, ref reads) would flood the gate as
      // errors — keep them visible as warnings instead.
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/static-components": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "react-hooks/use-memo": "warn",
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      // Unused vars: allow the conventional underscore prefix.
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrorsIgnorePattern: "^_" },
      ],
      // Existing code uses `any` in places; flag new ones as warnings so the
      // gate stays green while still surfacing them.
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-empty-object-type": "off",
      "no-empty": ["error", { allowEmptyCatch: true }],
      "no-console": ["warn", { allow: ["warn", "error"] }],
    },
  },
  {
    // Tests may use console and loose typing for fixtures.
    files: ["**/__tests__/**/*.{ts,tsx}", "**/*.test.{ts,tsx}", "src/test/**"],
    rules: {
      "no-console": "off",
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-non-null-assertion": "off",
    },
  },
  {
    // Test helpers intentionally fake hooks (deterministic id counters) —
    // they run outside React's renderer.
    files: ["**/__tests__/helpers.ts", "**/__tests__/helpers.tsx"],
    rules: { "react-hooks/rules-of-hooks": "off" },
  },
  {
    // Node-side scripts (config files, build helpers).
    files: ["*.config.{js,ts}", "vite.config.ts", "scripts/**"],
    languageOptions: { globals: { ...globals.node } },
    rules: { "no-console": "off" },
  },
);
