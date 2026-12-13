import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  base: "/",
  build: {
    target: "es2022",
    rollupOptions: {
      input: {
        popover: `${root}index.html`,
        background: `${root}background.html`,
        overlay: `${root}overlay.html`,
      },
    },
  },
});
