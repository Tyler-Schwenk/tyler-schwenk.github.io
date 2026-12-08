/**
 * Stop hook: before claude finishes a turn, type-checks the website if any of its ts files
 * have uncommitted changes, and ruffs any changed pi python files. on failure it prints the
 * output to stderr and exits 2, which sends claude back to fix it.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const CHECK_FAILED_EXIT_CODE = 2;
const CHECK_TIMEOUT_MS = 170_000;
const WEBSITE_TS = /^website\/(?!node_modules\/).*\.tsx?$/;
const PI_PY = /^pi\/.*\.py$/;

/**
 * Lists repo-relative paths with uncommitted changes, untracked files included.
 * @param {string} repoRoot - absolute path of the repo root.
 * @returns {string[]} changed paths, forward slashes.
 */
function changedFiles(repoRoot) {
  const result = spawnSync('git', ['status', '--porcelain', '--untracked-files=all'], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  // porcelain lines are "XY path", or "XY old -> new" for renames
  return result.stdout.split('\n').filter(Boolean).map((line) => line.slice(3).split(' -> ').pop());
}

/**
 * Runs one check and returns its failure output, or null when it passes.
 * @param {string} label - what's being checked, for the failure message.
 * @param {string} cmd - executable to run.
 * @param {string[]} args - its arguments.
 * @param {string} cwd - directory to run it in.
 * @returns {string | null} failure text.
 */
function runCheck(label, cmd, args, cwd) {
  const result = spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout: CHECK_TIMEOUT_MS });
  if (result.status === 0) return null;
  const reason = result.error ? String(result.error) : '';
  return `${label} failed:\n${result.stdout || ''}${result.stderr || ''}${reason}`;
}

const repoRoot = path.resolve(process.env.CLAUDE_PROJECT_DIR || process.cwd());
const changed = changedFiles(repoRoot);
const failures = [];

if (changed.some((file) => WEBSITE_TS.test(file))) {
  // run tsc's entry point with node directly: spawning npx needs a shell on windows, which breaks paths with spaces
  const website = path.join(repoRoot, 'website');
  const tscBin = path.join(website, 'node_modules', 'typescript', 'bin', 'tsc');
  failures.push(runCheck('tsc --noEmit (website)', process.execPath, [tscBin, '--noEmit'], website));
}

const piFiles = changed.filter((file) => PI_PY.test(file) && existsSync(path.join(repoRoot, file)));
if (piFiles.length > 0) {
  failures.push(runCheck('ruff check (pi)', 'ruff', ['check', ...piFiles], repoRoot));
}

const report = failures.filter(Boolean).join('\n');
if (!report) process.exit(0);
process.stderr.write(`${report}\nfix these before finishing.\n`);
process.exit(CHECK_FAILED_EXIT_CODE);
