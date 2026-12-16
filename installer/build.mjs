// Builds the jalon-setup installer.
//   node installer/build.mjs          → dist/installer/jalon-setup.cjs (runs with any Node ≥ 20)
//   node installer/build.mjs --sea    → + native executable for the current OS (Node single executable application)
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { build } from "esbuild";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "dist", "installer");
const version = process.env.JALON_VERSION ?? JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version;

mkdirSync(out, { recursive: true });
const bundle = path.join(out, "jalon-setup.cjs");
await build({
  entryPoints: [path.join(root, "installer", "src", "index.ts")],
  outfile: bundle,
  bundle: true,
  platform: "node",
  target: "node20",
  format: "cjs",
  minify: true,
  legalComments: "none",
  loader: { ".yaml": "text" },
  define: { __VERSION__: JSON.stringify(version) },
  logLevel: "warning",
});
console.log(`bundle   ${path.relative(root, bundle)} (v${version})`);

if (process.argv.includes("--sea")) {
  const os = { win32: "windows", darwin: "macos", linux: "linux" }[process.platform] ?? process.platform;
  const exe = path.join(out, `jalon-setup-${os}-${process.arch}${process.platform === "win32" ? ".exe" : ""}`);
  const blob = path.join(out, "sea-prep.blob");
  const config = path.join(out, "sea-config.json");
  writeFileSync(
    config,
    JSON.stringify({ main: bundle, output: blob, disableExperimentalSEAWarning: true, useCodeCache: false, useSnapshot: false }),
  );
  execFileSync(process.execPath, ["--experimental-sea-config", config], { stdio: "inherit" });
  copyFileSync(process.execPath, exe);
  if (process.platform === "darwin") execFileSync("codesign", ["--remove-signature", exe]);
  const postject = path.join(root, "node_modules", "postject", "dist", "cli.js");
  execFileSync(
    process.execPath,
    [
      postject,
      exe,
      "NODE_SEA_BLOB",
      blob,
      "--sentinel-fuse",
      "NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2",
      ...(process.platform === "darwin" ? ["--macho-segment-name", "NODE_SEA"] : []),
    ],
    { stdio: "inherit" },
  );
  // Ad-hoc signature so macOS agrees to run it (Gatekeeper still asks on first launch).
  if (process.platform === "darwin") execFileSync("codesign", ["--sign", "-", exe]);
  rmSync(blob);
  rmSync(config);
  console.log(`binary   ${path.relative(root, exe)}`);
}
