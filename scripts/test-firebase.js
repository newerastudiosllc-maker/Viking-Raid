/* Run the Firestore rules and live cloud tests inside the Firebase emulators.
   Uses Java from PATH, or a JRE unpacked under .tools/ (gitignored). */
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const env = Object.assign({}, process.env);

function hasJava() {
  const r = spawnSync("java", ["-version"], { stdio: "ignore" });
  return r.status === 0;
}

if (!hasJava()) {
  const tools = path.join(root, ".tools");
  let found = "";
  try {
    for (const name of fs.readdirSync(tools)) {
      const bin = path.join(tools, name, "bin");
      if (fs.existsSync(path.join(bin, "java"))) { found = bin; break; }
    }
  } catch (e) {}
  if (found) env.PATH = found + path.delimiter + (env.PATH || "");
  else {
    console.error("Java is needed for the Firestore emulator. Install Java 11+ or unpack a JRE under .tools/.");
    process.exit(1);
  }
}

const bin = path.join(root, "node_modules", ".bin", process.platform === "win32" ? "firebase.cmd" : "firebase");
const script = "node test_firestore_rules.js && node test_cloud_live.js";
const r = spawnSync(bin, [
  "emulators:exec", "--only", "firestore,auth",
  "--project", "demo-viking-raid",
  script,
], { cwd: root, env: env, stdio: "inherit" });
if (r.error) { console.error(r.error.message); process.exit(1); }
process.exit(r.status == null ? 1 : r.status);
