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
Requires Node.js 20+ to start, npm and Git. Supports macOS and Linux.
Project Node/pnpm versions come from the template and are installed locally.

  --repo <repository>  Use another Git URL or local Git repository
  --ref <branch/tag>   Select a branch or tag instead of the default branch
  --no-install         Generate files only; follow README to install later
  --doctor             Check this machine without creating a project
  --help               Show this help

Dependencies use the template lockfile; latest refers to the template commit.
Existing destinations are never overwritten. No Git commit or remote write.
`;

/** @param {string} command @param {string} [cwd] */
function version(command, cwd = tmpdir()) {
  const result = spawnSync(command, ['--version'], {
    cwd,
    env: { ...process.env, COREPACK_ENABLE_NETWORK: '0' },
    encoding: 'utf8',
    timeout: 10_000,
  });
  if (result.error || result.status !== 0) return null;
  return result.stdout.match(/\d+\.\d+\.\d+/)?.[0] ?? null;
}

/** @param {boolean} skipInstall */
function checkEnvironment(skipInstall) {
  console.log(`Environment: ${process.platform}/${process.arch}, Node.js ${process.versions.node}`);
  const problems = [];
  if (Number(process.versions.node.split('.')[0]) < 20) {
    problems.push(
      'Node.js 20+ is required to start. Install Node.js LTS: https://nodejs.org/en/download',
    );
  }
  if (!['darwin', 'linux'].includes(process.platform) || !['arm64', 'x64'].includes(process.arch)) {
    problems.push('Supported platforms: macOS/Linux on arm64 or x64.');
  }
  const git = version('git');
  console.log(`Git: ${git ?? 'MISSING or unusable'}`);
  if (!git)
    problems.push('Install Git and make git available on PATH: https://git-scm.com/downloads');
  const npm = version('npm');
  console.log(`npm: ${npm ?? 'MISSING or unusable'}`);
  if (!npm && !skipInstall)
    problems.push(
      'npm is required to install the local toolchain. Reinstall Node.js LTS with npm: https://nodejs.org/en/download',
    );
  const pnpm = version('pnpm');
  console.log(
    `Host pnpm: ${pnpm ?? 'not installed'} (optional; a pinned project-local copy will be installed)`,
  );
  if (skipInstall) console.log('File generation only: local toolchain installation is skipped.');
  if (problems.length)
    throw new Error(
      `Environment check failed:\n${problems.map((problem) => `- ${problem}`).join('\n')}`,
    );
  return { pnpm };
}

/** @param {unknown} manifest */
function templateVersions(manifest) {
  if (
    !manifest ||
    typeof manifest !== 'object' ||
    !('packageManager' in manifest) ||
    typeof manifest.packageManager !== 'string' ||
    !/^pnpm@\d+\.\d+\.\d+$/.test(manifest.packageManager)
  ) {
    throw new Error(
      'Template must specify an exact pnpm packageManager version, such as pnpm@12.8.2.',
    );
  }
  const runtime =
    'devEngines' in manifest &&
    manifest.devEngines &&
    typeof manifest.devEngines === 'object' &&
    'runtime' in manifest.devEngines
      ? manifest.devEngines.runtime
      : null;
  if (
    !runtime ||
    typeof runtime !== 'object' ||
    !('name' in runtime) ||
    runtime.name !== 'node' ||
    !('version' in runtime) ||
    typeof runtime.version !== 'string' ||
    !/^\d+\.\d+\.\d+$/.test(runtime.version) ||
    !('onFail' in runtime) ||
    runtime.onFail !== 'download'
  ) {
    throw new Error(
      'Template must specify devEngines.runtime with name=node, an exact version, and onFail=download.',
    );
  }
  return { node: runtime.version, pnpm: manifest.packageManager.slice('pnpm@'.length) };
}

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

/** @param {string} target @param {string} name @param {{node: string, pnpm: string}} required */
function install(target, name, required) {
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
      `pnpm@${required.pnpm}`,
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
  const installedNode = version(join(target, '.toolchain/bin/node'), target);
  const installedPnpm = version(pnpm, target);
  if (installedNode !== required.node || installedPnpm !== required.pnpm) {
    throw new Error(
      `Local toolchain version mismatch. Expected Node ${required.node} / pnpm ${required.pnpm}; received Node ${installedNode ?? 'missing'} / pnpm ${installedPnpm ?? 'missing'}. Check devEngines.runtime and the lockfile, then follow README setup.`,
    );
  }
  console.log(`Verified local toolchain: Node.js ${installedNode}, pnpm ${installedPnpm}`);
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
    checkEnvironment(values['no-install']);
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
  const host = checkEnvironment(values['no-install']);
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
    if (process.versions.node !== required.node)
      console.log(
        `Host Node.js ${process.versions.node} differs; ${values['no-install'] ? 'install the required local version later using README setup' : 'the required version will be installed locally'}.`,
      );
    if (host.pnpm !== required.pnpm)
      console.log(
        `Host pnpm ${host.pnpm ?? 'missing'} differs; ${values['no-install'] ? `install pnpm ${required.pnpm} locally later using README setup` : `pnpm ${required.pnpm} will be installed locally`}.`,
      );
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
        templateVersions(JSON.parse(readFileSync(join(target, 'package.json'), 'utf8'))),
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
