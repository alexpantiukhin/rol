import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["plugins/std-tests/*.test.ts"],
    retry: 0,
  },
});
