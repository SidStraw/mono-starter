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
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, delimiter, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const help = `Usage: create-sid-starter <directory> [options]

Create a project from the latest SidStraw/mono-starter default branch.
Requires Node.js 24+, npm and Git. Supports macOS and Linux.

  --repo <repository>  Use another Git URL or local Git repository
  --ref <branch/tag>   Select a branch or tag instead of the default branch
  --no-install         Generate files only; follow README to install later
  --help               Show this help

Dependencies use the template lockfile; latest refers to the template commit.
Existing destinations are never overwritten. No Git commit or remote write.
`;

/** @param {string} command @param {string[]} args @param {string} cwd @param {boolean} [capture] */
function run(command, args, cwd, capture = false) {
  const result = spawnSync(command, args, {
    cwd,
    env: {
      ...process.env,
      PATH: `${join(cwd, '.toolchain/bin')}${delimiter}${process.env.PATH ?? ''}`,
    },
    encoding: 'utf8',
    stdio: capture ? 'pipe' : 'inherit',
  });
  if (result.error || result.status !== 0) {
    // Do not echo arguments or captured stderr: Git URLs may contain credentials.
    throw new Error(
      `${basename(command)} failed. Check access, prerequisites and network, then retry.`,
    );
  }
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

/** @param {string} target @param {string} name @param {string} packageManager */
function install(target, name, packageManager) {
  if (!/^pnpm@\d+\.\d+\.\d+(?:\+sha\d+\.[a-f0-9]+)?$/.test(packageManager)) {
    throw new Error('Template must specify an exact pnpm packageManager version.');
  }
  mkdirSync(join(target, '.toolchain/bin'), { recursive: true });
  run(
    'npm',
    [
      'install',
      '--prefix',
      '.toolchain',
      '--no-save',
      '--package-lock=false',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      packageManager,
    ],
    target,
  );
  symlinkSync(
    `../node_modules/@pnpm/exe.${process.platform}-${process.arch}/pnpm`,
    join(target, '.toolchain/bin/pnpm'),
  );
  symlinkSync('../../node_modules/.bin/node', join(target, '.toolchain/bin/node'));
  const pnpm = join(target, '.toolchain/bin/pnpm');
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
      help: { type: 'boolean', short: 'h' },
    },
    allowPositionals: true,
  });
  if (values.help) {
    console.log(help);
    return;
  }
  if (positionals.length !== 1 || !positionals[0]) throw new Error(help);
  if (Number(process.versions.node.split('.')[0]) < 24) throw new Error('Node.js 24+ is required.');
  if (!['darwin', 'linux'].includes(process.platform))
    throw new Error('Only macOS and Linux are supported.');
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
        JSON.parse(readFileSync(join(target, 'package.json'), 'utf8')).packageManager,
      );
    } catch (error) {
      console.error(
        'Project files were kept. Follow README setup, then initialize Backlog if needed.',
      );
      throw error;
    }
  }
  console.log(`Ready: ${target}`);
  console.log(
    values['no-install']
      ? 'Follow README to install tools and initialize Backlog.'
      : 'Next: cd into the project, export PATH="$PWD/.toolchain/bin:$PATH", then pnpm dev.',
  );
  console.log('For full verification: pnpm exec playwright install chromium, then pnpm verify.');
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Could not create project.');
  process.exitCode = 1;
}
