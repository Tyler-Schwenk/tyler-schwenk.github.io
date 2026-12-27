// builds the android app on windows: npm run build:android -- [debug|release]
// react native's c++ build goes past windows' 260 character paths from this folder, and
// can't work through a mapped drive, so it builds a mirror of it somewhere short.
import { spawnSync } from "node:child_process";
import { existsSync, globSync } from "node:fs";
import path from "node:path";

const VARIANT = process.argv[2] ?? "debug";
const MIRROR_DIR = process.env.OPIUM_DEN_BUILD_DIR ?? "C:\\od-build";
const REPO_DIR = path.resolve(import.meta.dirname, "..", "..");
const MOBILE_MIRROR_DIR = path.join(MIRROR_DIR, "mobile");
// robocopy's codes under 8 are all some kind of success
const ROBOCOPY_FAILED = 8;

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: "inherit", ...options });
  if (result.error) throw result.error;
  return result.status;
}

function mirror(folder, excluded) {
  const from = path.join(REPO_DIR, folder);
  const code = run("robocopy", [from, path.join(MIRROR_DIR, folder), "/MIR", "/MT:16", "/NFL", "/NDL", "/NJH", "/NJS", "/NP", "/XD", ...excluded]);
  if (code >= ROBOCOPY_FAILED) throw new Error(`robocopy couldn't copy ${from} (code ${code}) -- close whatever has ${MIRROR_DIR} open and run it again`);
}

function gradle(task) {
  // expo turns off cmake's shortening of long object paths. 0 leaves it on, which windows needs
  const args = ["/c", ".\\gradlew.bat", task, "--console=plain", "-q", "-Pexpo.android.cmakeObjectPathMax=0", ...process.argv.slice(3)];
  return run("cmd", args, { cwd: path.join(MOBILE_MIRROR_DIR, "android") });
}

if (!existsSync(path.join(REPO_DIR, "mobile", "android"))) {
  throw new Error("there's no android folder yet -- run npx expo prebuild --platform android first");
}
// each native library's own build output: left out of the copy, and left alone in the mirror
const nativeBuilds = globSync(["android/build", "android/app/build", "node_modules/{*,@*/*}/{android,ReactAndroid,ReactAndroid/*}/build"], {
  cwd: path.join(REPO_DIR, "mobile"),
}).flatMap((folder) => [path.join(REPO_DIR, "mobile", folder), path.join(MOBILE_MIRROR_DIR, folder)]);
const mirroredBuilds = existsSync(MOBILE_MIRROR_DIR)
  ? globSync(["android/build", "android/app/build", "node_modules/{*,@*/*}/android/build"], { cwd: MOBILE_MIRROR_DIR }).map((folder) => path.join(MOBILE_MIRROR_DIR, folder))
  : [];
mirror("mobile", [".cxx", ".gradle", ".expo", ...nativeBuilds, ...mirroredBuilds]);
// only the shared files the app imports, not the site's pages or its node_modules
mirror("website", ["node_modules", ".next", "out", "public", "docs"]);
const code = gradle(VARIANT === "release" ? ":app:assembleRelease" : ":app:assembleDebug");
if (code === 0) console.log(`built ${path.join(MOBILE_MIRROR_DIR, "android", "app", "build", "outputs", "apk", VARIANT)}`);
process.exit(code);
