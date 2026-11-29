/**
 * PostToolUse hook for Edit|Write: lints just the file that changed.
 * website/**\/*.ts(x) goes through eslint, pi/**\/*.py goes through ruff, anything
 * else is ignored. reads the hook payload as json on stdin. on a lint failure it
 * prints the tool output to stderr and exits 2 so claude sees it; clean files
 * exit 0 silently.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const LINT_FAILED_EXIT_CODE = 2;
const LINT_TIMEOUT_MS = 60_000;
const WEBSITE_EXTENSIONS = ['.ts', '.tsx'];

/**
 * Reads all of stdin as a string.
 * @returns {Promise<string>} the raw stdin text.
 */
async function readStdin() {
  let text = '';
  for await (const chunk of process.stdin) text += chunk;
  return text;
}

/**
 * Picks the lint command for a file, or null when the file isn't ours.
 * @param {string} filePath - absolute path of the edited file.
 * @param {string} repoRoot - absolute path of the repo root.
 * @returns {{cmd: string, args: string[], cwd: string} | null} command to run.
 */
function lintCommandFor(filePath, repoRoot) {
  const rel = path.relative(repoRoot, filePath).split(path.sep).join('/');
  const ext = path.extname(filePath);
  if (rel.startsWith('website/') && !rel.includes('node_modules/') && WEBSITE_EXTENSIONS.includes(ext)) {
    // run eslint's entry point with node directly: spawning npx needs a shell on windows, which breaks paths with spaces
    const website = path.join(repoRoot, 'website');
    const eslintBin = path.join(website, 'node_modules', 'eslint', 'bin', 'eslint.js');
    return { cmd: process.execPath, args: [eslintBin, filePath], cwd: website };
  }
  if (rel.startsWith('pi/') && ext === '.py') {
    return { cmd: 'ruff', args: ['check', filePath], cwd: repoRoot };
  }
  return null;
}

const payload = JSON.parse(await readStdin());
const filePath = payload?.tool_input?.file_path;
const repoRoot = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const lint = filePath ? lintCommandFor(path.resolve(filePath), path.resolve(repoRoot)) : null;
if (!lint) process.exit(0);

const result = spawnSync(lint.cmd, lint.args, {
  cwd: lint.cwd,
  encoding: 'utf8',
  timeout: LINT_TIMEOUT_MS,
});
if (result.status === 0) process.exit(0);

const reason = result.error ? String(result.error) : '';
process.stderr.write(`lint failed for ${filePath}:\n${result.stdout || ''}${result.stderr || ''}${reason}\n`);
process.exit(LINT_FAILED_EXIT_CODE);
