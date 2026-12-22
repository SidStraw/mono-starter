#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, delimiter, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const help = `Usage: create-sid-starter <directory> [options]

Create a project from the latest SidStraw/mono-starter default branch.
Requires Node.js 20+ to start, active pnpm and Git. Supports macOS and Linux.
Active Node/pnpm must satisfy the template's package.json engines ranges; activate
them with your existing version manager. This installer does not install tools,
switch versions or override PATH.

  --repo <repository>  Use another Git URL or local Git repository
  --ref <branch/tag>   Select a branch or tag instead of the default branch
  --no-install         Generate files only; follow README to install later
  --doctor             Check this machine without creating a project
  --help               Show this help

Dependencies use the template lockfile; latest refers to the template commit.
Existing destinations are never overwritten. No Git commit or remote write.
`;

// These settings apply only to children, and never alter the user's PATH or config.
// The installer compares versions against the template ranges itself, so pnpm must
// neither download the pinned packageManager version nor reject another one in range.
function childEnvironment() {
  const overrides = {
    COREPACK_ENABLE_NETWORK: '0',
    COREPACK_ENABLE_PROJECT_SPEC: '0',
    COREPACK_ENABLE_AUTO_PIN: '0',
    npm_config_manage_package_manager_versions: 'false',
    npm_config_package_manager_strict_version: 'false',
    pnpm_config_pm_on_fail: 'ignore',
    pnpm_config_runtime_on_fail: 'error',
  };
  const env = { ...process.env };
  const keys = new Set(Object.keys(overrides).map((key) => key.toLowerCase()));
  for (const key of Object.keys(env)) if (keys.has(key.toLowerCase())) delete env[key];
  return { ...env, ...overrides };
}

/** @param {string} command @param {string} cwd */
function toolPath(command, cwd) {
  for (const directory of (process.env.PATH ?? '').split(delimiter)) {
    const candidate = resolve(cwd, directory, command);
    try {
      if (!lstatSync(candidate).isDirectory()) return candidate;
    } catch {
      /* Try the next PATH entry. */
    }
  }
  return null;
}

/** @param {string} name @param {string} cwd */
function inspectTool(name, cwd) {
  const path = toolPath(name, cwd);
  if (!path) return { name, path: null, version: null, issue: 'not found on PATH' };
  const result = spawnSync(path, ['--version'], {
    cwd,
    env: childEnvironment(),
    encoding: 'utf8',
    timeout: 5000,
    shell: false,
  });
  const code = result.error && 'code' in result.error ? result.error.code : null;
  const errno = result.error && 'errno' in result.error ? result.error.errno : null;
  let issue = null;
  if (code === 'ENOEXEC' || errno === -8)
    issue = 'cannot execute (ENOEXEC/-8); activate a valid executable for this platform';
  else if (code === 'EACCES')
    issue = 'permission denied (EACCES); check the executable permissions';
  else if (code === 'ETIMEDOUT')
    issue = 'version check timed out; activate your version manager in this terminal';
  else if (code === 'ENOENT')
    issue = 'executable or its interpreter is missing (ENOENT); activate your version manager';
  else if (result.error || result.status !== 0)
    issue = `version check failed (exit ${result.status ?? 'unknown'}); automatic downloads are disabled; activate your version manager`;
  const version = !issue
    ? (result.stdout.match(/(?:^|\s)v?(\d+\.\d+\.\d+)(?:\s|$)/)?.[1] ?? null)
    : null;
  if (!issue && !version) issue = 'version output was not recognized';
  return { name, path, version, issue };
}

/** @param {string} cwd */
function checkEnvironment(cwd) {
  console.log(
    `Environment: ${process.platform}/${process.arch}, installer Node.js ${process.versions.node}`,
  );
  const tools = {
    node: inspectTool('node', cwd),
    pnpm: inspectTool('pnpm', cwd),
    git: inspectTool('git', cwd),
  };
  const npm = inspectTool('npm', cwd);
  const problems = [];
  if (!['darwin', 'linux'].includes(process.platform) || !['arm64', 'x64'].includes(process.arch))
    problems.push('Supported platforms: macOS/Linux on arm64 or x64.');
  for (const tool of Object.values(tools)) {
    console.log(`${tool.name}: ${tool.version ?? tool.issue} (${tool.path ?? 'no executable'})`);
    if (tool.issue)
      problems.push(`${tool.name}: ${tool.issue}. Path: ${tool.path ?? '(not found)'}`);
  }
  console.log(`npm: ${npm.version ?? npm.issue} (optional; needed only to launch through npx)`);
  if (problems.length)
    throw new Error(
      `Environment check failed:\n${problems.map((problem) => `- ${problem}`).join('\n')}\nActivate the required tools using your existing version manager and rerun. No tools were installed or switched.`,
    );
  return tools;
}

/** @param {number[]} left @param {number[]} right */
function compareVersions(left, right) {
  for (let index = 0; index < 3; index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return Math.sign(difference);
  }
  return 0;
}

/**
 * Bounds for one comparator of an npm-style range: an optional operator followed by a
 * full or partial version. Hyphen ranges and prerelease tags are rejected, not guessed.
 * @param {string} comparator
 * @returns {[('>=' | '>' | '<' | '<='), number[]][]}
 */
function comparatorBounds(comparator) {
  const match = /^(>=|<=|>|<|=|\^|~)?v?(\d+)(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?$/.exec(comparator);
  if (!match)
    throw new Error(
      `Template version range uses unsupported syntax: "${comparator}". Use comparators such as >=24.11.0, ^24.11.0, ~12.8.0, 24.x or an exact version, joined by spaces or ||.`,
    );
  const major = Number(match[2]);
  const minor = match[3] === undefined || /[xX*]/.test(match[3]) ? null : Number(match[3]);
  const patch =
    minor === null || match[4] === undefined || /[xX*]/.test(match[4]) ? null : Number(match[4]);
  const floor = [major, minor ?? 0, patch ?? 0];
  // The first version above everything a partial version such as 24 or 24.11 covers.
  const above = minor === null ? [major + 1, 0, 0] : patch === null ? [major, minor + 1, 0] : null;
  switch (match[1] ?? '=') {
    case '>=':
      return [['>=', floor]];
    case '>':
      return above ? [['>=', above]] : [['>', floor]];
    case '<':
      return [['<', floor]];
    case '<=':
      return above ? [['<', above]] : [['<=', floor]];
    case '~':
      return [
        ['>=', floor],
        ['<', minor === null ? [major + 1, 0, 0] : [major, minor + 1, 0]],
      ];
    case '^':
      return [
        ['>=', floor],
        [
          '<',
          major > 0 || minor === null
            ? [major + 1, 0, 0]
            : minor > 0 || patch === null
              ? [major, minor + 1, 0]
              : [major, minor, patch + 1],
        ],
      ];
    default:
      return above
        ? [
            ['>=', floor],
            ['<', above],
          ]
        : [
            ['>=', floor],
            ['<=', floor],
          ];
  }
}

/** @param {string | null} version @param {string} range */
function satisfies(version, range) {
  const parsed = /^(\d+)\.(\d+)\.(\d+)$/.exec(version ?? '');
  const current = parsed ? parsed.slice(1).map(Number) : null;
  const alternatives = range
    .replace(/(>=|<=|>|<|=|\^|~)\s+/g, '$1')
    .split('||')
    .map((alternative) =>
      alternative.trim().split(/\s+/).filter(Boolean).flatMap(comparatorBounds),
    );
  if (alternatives.some((bounds) => bounds.length === 0))
    throw new Error('Template version range must not be empty.');
  return (
    current !== null &&
    alternatives.some((bounds) =>
      bounds.every(([operator, bound]) => {
        const order = compareVersions(current, bound);
        if (operator === '>=') return order >= 0;
        if (operator === '>') return order > 0;
        if (operator === '<') return order < 0;
        return order <= 0;
      }),
    )
  );
}

/** @param {unknown} manifest */
function templateVersions(manifest) {
  if (
    !manifest ||
    typeof manifest !== 'object' ||
    !('packageManager' in manifest) ||
    typeof manifest.packageManager !== 'string' ||
    !/^pnpm@\d+\.\d+\.\d+$/.test(manifest.packageManager)
  )
    throw new Error('Template must specify an exact pnpm packageManager version.');
  const engines = 'engines' in manifest ? manifest.engines : null;
  if (
    !engines ||
    typeof engines !== 'object' ||
    !('node' in engines) ||
    typeof engines.node !== 'string'
  )
    throw new Error('Template must declare an engines.node requirement.');
  const pinned = manifest.packageManager.slice('pnpm@'.length);
  // Without engines.pnpm, only the pinned packageManager version is known to work.
  const pnpm = 'pnpm' in engines ? engines.pnpm : pinned;
  if (typeof pnpm !== 'string') throw new Error('Template engines.pnpm must be a version range.');
  // Parsing both ranges here reports unsupported syntax before anything is created.
  satisfies(null, engines.node);
  if (!satisfies(pinned, pnpm))
    throw new Error('Template engines.pnpm must accept the packageManager version.');
  if (
    'devEngines' in manifest &&
    manifest.devEngines &&
    typeof manifest.devEngines === 'object' &&
    'runtime' in manifest.devEngines
  )
    throw new Error(
      'Template devEngines.runtime is not supported: tool versions must be managed by the user.',
    );
  return { node: engines.node, pnpm };
}

/** @param {ReturnType<typeof checkEnvironment>} tools @param {{node: string, pnpm: string}} required */
function checkVersions(tools, required) {
  const problems = [];
  for (const name of /** @type {const} */ (['node', 'pnpm'])) {
    if (!satisfies(tools[name].version, required[name]))
      problems.push(
        `${name}: current ${tools[name].version}, required ${required[name]}. Path: ${tools[name].path}`,
      );
  }
  if (!satisfies(process.versions.node, required.node))
    problems.push(
      `Installer Node.js: current ${process.versions.node}, required ${required.node}. Relaunch the installer after activating Node.`,
    );
  if (problems.length)
    throw new Error(
      `Version requirements not met:\n${problems.map((problem) => `- ${problem}`).join('\n')}\nActivate versions inside these ranges using your existing version manager, then rerun. No tools were installed or switched.`,
    );
}

/** @param {string} command @param {string[]} args @param {string} cwd @param {boolean} [capture] */
function run(command, args, cwd, capture = false) {
  const result = spawnSync(command, args, {
    cwd,
    env: childEnvironment(),
    encoding: 'utf8',
    stdio: capture ? 'pipe' : 'inherit',
  });
  // Captured stderr and arguments can contain credentials; never echo them.
  if (result.error || result.status !== 0)
    throw new Error(
      `${basename(command)} failed. Check your active environment, access and network, then retry.`,
    );
  return result.stdout ?? '';
}

/** @param {string} path */
function excluded(path) {
  const ignored = new Set([
    '.git',
    'backlog',
    'node_modules',
    '.toolchain',
    'dist',
    '.vite',
    '.cache',
    '.pnpm-store',
    '.store',
    '.home',
    '.browsers',
    '.aws',
    '.ssh',
    '.codex',
    '.agents',
    'test-results',
    'playwright-report',
    '.DS_Store',
    '.npmrc',
    '.netrc',
  ]);
  return (
    path
      .split('/')
      .some(
        (part) =>
          ignored.has(part) ||
          (part.startsWith('.env') && part !== '.env.example') ||
          /\.(?:pem|key|p12|pfx|tgz)$/.test(part),
      ) || path.startsWith('.pi/agent/')
  );
}

/** @param {string} target @param {string} name @param {{node: string, pnpm: string}} required @param {ReturnType<typeof checkEnvironment>} original */
function install(target, name, required, original) {
  const active = checkEnvironment(target);
  checkVersions(active, required);
  if (active.node.path !== original.node.path || active.pnpm.path !== original.pnpm.path)
    throw new Error(
      'Tool selection changed in the target directory. Activate your version manager and rerun from a stable environment.',
    );
  const pnpm = active.pnpm.path;
  if (!pnpm) throw new Error('pnpm is missing.');
  run(pnpm, ['install', '--frozen-lockfile'], target);
  run(
    pnpm,
    [
      'exec',
      'backlog',
      'init',
      name,
      '--defaults',
      '--no-git',
      '--integration-mode',
      'cli',
      '--agent-instructions',
      'agents',
      '--include-remote',
      'false',
      '--check-branches',
      'false',
      '--auto-open-browser',
      'false',
    ],
    target,
  );
  run(pnpm, ['exec', 'backlog', 'config', 'set', 'filesystemOnly', 'true'], target);
  run(pnpm, ['exec', 'vp', 'fmt', 'AGENTS.md'], target);
}

function main() {
  const { values, positionals } = parseArgs({
    options: {
      repo: { type: 'string', default: 'https://github.com/SidStraw/mono-starter.git' },
      ref: { type: 'string' },
      'no-install': { type: 'boolean', default: false },
      doctor: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h' },
    },
    allowPositionals: true,
  });
  if (values.help) {
    console.log(help);
    return;
  }
  if (values.doctor) {
    checkEnvironment(process.cwd());
    console.log(
      'Environment check passed. Template versions will be checked when creating a project.',
    );
    return;
  }
  if (positionals.length !== 1 || !positionals[0]) throw new Error(help);
  const target = resolve(positionals[0]);
  const name = basename(target);
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(name))
    throw new Error('Directory name must use lowercase letters, digits, hyphens or underscores.');
  // lstat also detects dangling symlinks; existsSync alone does not.
  try {
    lstatSync(target);
    throw new Error('Destination already exists. Choose a new directory.');
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
  }
  const host = checkEnvironment(process.cwd());
  const temporary = mkdtempSync(join(tmpdir(), 'sid-starter-'));
  const source = join(temporary, 'source');
  let created = false;
  try {
    console.log('Fetching template...');
    const args = ['clone', '--depth', '1', '--no-local'];
    if (values.ref) args.push('--branch', values.ref);
    args.push('--', values.repo, source);
    run('git', args, temporary, true);
    const revision = run('git', ['rev-parse', 'HEAD'], source, true).trim();
    const files = run('git', ['ls-files', '-z'], source, true)
      .split('\0')
      .filter(Boolean)
      .filter((file) => !excluded(file));
    for (const file of files) {
      if (!lstatSync(join(source, file)).isFile())
        throw new Error('Template contains a symlink or unsupported file.');
    }
    const manifest = JSON.parse(readFileSync(join(source, 'package.json'), 'utf8'));
    const required = templateVersions(manifest);
    console.log(`Template requires Node.js ${required.node}, pnpm ${required.pnpm}`);
    checkVersions(host, required);
    manifest.name = name;
    if (!existsSync(join(source, 'pnpm-lock.yaml')))
      throw new Error('Template lockfile is missing.');
    mkdirSync(dirname(target), { recursive: true });
    mkdirSync(target);
    created = true;
    for (const file of files) {
      mkdirSync(dirname(join(target, file)), { recursive: true });
      copyFileSync(join(source, file), join(target, file));
    }
    writeFileSync(join(target, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    // Do not copy arbitrary registry credentials from the source's .npmrc.
    // pnpm 10 must not switch versions; engines.pnpm then reports the accepted range.
    writeFileSync(join(target, '.npmrc'), 'manage-package-manager-versions=false\n');
    console.log(`Created ${name} from template commit ${revision}`);
  } catch (error) {
    if (created) rmSync(target, { recursive: true, force: true });
    throw error;
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
  if (!values['no-install']) {
    try {
      install(
        target,
        name,
        templateVersions(JSON.parse(readFileSync(join(target, 'package.json'), 'utf8'))),
        host,
      );
    } catch (error) {
      console.error(
        'Project files were kept. Activate the required tools using your version manager, follow README setup, then initialize Backlog if needed.',
      );
      throw error;
    }
  }
  console.log(`Ready: ${target}`);
  console.log(
    values['no-install']
      ? 'Follow README to install project dependencies and initialize Backlog using your active tools.'
      : 'Next: cd into the project, then pnpm dev with your active environment.',
  );
  console.log('For full verification: pnpm exec playwright install chromium, then pnpm verify.');
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Could not create project.');
  process.exitCode = 1;
}
