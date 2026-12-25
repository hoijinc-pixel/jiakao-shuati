// 重新构建前端（部署时不需要，assets/ 里已有预构建产物）。
// 改完 client-src/ 里的源码后：在本目录执行 bun install && bun run build.mjs，
// 新的 app.js / app.css 会写到站点根目录的 assets/，然后 push 到 GitHub 即可。
import tailwind from "bun-plugin-tailwind";
const result = await Bun.build({
  entrypoints: ["./client-src/main.tsx"],
  outdir: "../assets",
  naming: { entry: "app.[ext]", chunk: "[name]-[hash].[ext]", asset: "[name]-[hash].[ext]" },
  minify: true,
  target: "browser",
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [tailwind],
});
if (!result.success) { for (const log of result.logs) console.error(log); process.exit(1); }
console.log("built:", result.outputs.map((o) => o.path).join(", "));
