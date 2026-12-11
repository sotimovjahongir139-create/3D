#!/usr/bin/env node
// Runs a bash script with Git Bash, from any terminal (PowerShell, cmd, Git Bash).
//
// On Windows, plain `bash` from PowerShell/cmd usually resolves to
// C:\Windows\System32\bash.exe, which is WSL: a different Linux system with
// its own SSH keys. So on Windows this looks for Git Bash explicitly and never
// uses the System32 one.
//
//   node scripts/run-bash.js scripts/deploy.sh [args...]

const { execFileSync, spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

function findGitBash() {
  if (process.platform !== "win32") return "bash";

  const candidates = [];
  try {
    // e.g. C:/Program Files/Git/mingw64/libexec/git-core -> C:/Program Files/Git
    const execPath = execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim();
    candidates.push(path.resolve(execPath, "..", "..", "..", "bin", "bash.exe"));
  } catch {
    // git not on PATH; fall through to the usual install locations
  }
  candidates.push(
    "C:\\Program Files\\Git\\bin\\bash.exe",
    "C:\\Program Files (x86)\\Git\\bin\\bash.exe",
    path.join(process.env.LOCALAPPDATA || "", "Programs", "Git", "bin", "bash.exe")
  );
  return candidates.find((p) => p && fs.existsSync(p) && !/\\System32\\/i.test(p));
}

const [script, ...args] = process.argv.slice(2);
if (!script) {
  console.error("Foydalanish: node scripts/run-bash.js <skript.sh> [parametrlar]");
  process.exit(1);
}

const bash = findGitBash();
if (!bash) {
  console.error("XATO: Git Bash topilmadi. Git for Windows ni o'rnating: https://git-scm.com/download/win");
  process.exit(1);
}

const result = spawnSync(bash, [script, ...args], { stdio: "inherit" });
if (result.error) {
  console.error(`XATO: ${bash} ishga tushmadi: ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
