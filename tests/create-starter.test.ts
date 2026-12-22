import { spawnSync } from 'node:child_process';
import {
  existsSync,
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vite-plus/test';

const cli = resolve('packages/create-starter/bin/create-starter.cjs');
let temporary: string;
let source: string;

function git(...args: string[]) {
  const result = spawnSync('git', args, { cwd: source, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.stderr);
  return result.stdout.trim();
}

function write(path: string, content: string) {
  mkdirSync(dirname(join(source, path)), { recursive: true });
  writeFileSync(join(source, path), content);
}

const realGit = spawnSync('which', ['git'], { encoding: 'utf8' }).stdout.trim();
// The template pins one pnpm for CI and accepts a range locally; the fake pnpm 12.8.2
// is deliberately inside the range but different from the pin.
const nodeRange = `>=${process.versions.node.split('.')[0]}.0.0`;
const pnpmRange = '>=12.8.2 <13.0.0';

function templateManifest(engines: Record<string, string>, extra: Record<string, unknown> = {}) {
  write(
    'package.json',
    JSON.stringify({ name: 'template', packageManager: 'pnpm@12.21.0', engines, ...extra }),
  );
  git('add', '.');
  // A case may repeat the manifest that is already committed.
  git('commit', '--allow-empty', '-m', 'template manifest');
}

function toolsEnvironment(tools: Record<string, string | null> = {}, installSuccess = false) {
  const bin = join(temporary, 'bin');
  mkdirSync(bin, { recursive: true });
  const versions: Record<string, string | null> = { pnpm: '12.8.2', npm: '10.0.0', ...tools };
  for (const [command, executable] of [
    ['node', process.execPath],
    ['git', realGit],
  ]) {
    if (!command || !executable || command in versions) continue;
    if (!existsSync(join(bin, command))) symlinkSync(executable, join(bin, command));
  }
  for (const [command, toolVersion] of Object.entries(versions)) {
    if (toolVersion === null) continue;
    const path = join(bin, command);
    writeFileSync(
      path,
      `#!${process.execPath}
const fs = require('node:fs');
if (process.env.COREPACK_ENABLE_NETWORK !== '0' || process.env.COREPACK_ENABLE_PROJECT_SPEC !== '0' || process.env.COREPACK_ENABLE_AUTO_PIN !== '0' || process.env.npm_config_manage_package_manager_versions !== 'false' || process.env.pnpm_config_pm_on_fail !== 'ignore' || process.env.pnpm_config_runtime_on_fail !== 'error') {
  fs.writeFileSync(${JSON.stringify(join(temporary, 'unexpected-download'))}, 'automatic management was enabled'); process.exit(9);
}
if (process.argv[2] === '--version') { console.log(${JSON.stringify(toolVersion)}); }
else { fs.appendFileSync(${JSON.stringify(join(temporary, 'calls.jsonl'))}, JSON.stringify({command:${JSON.stringify(command)},args:process.argv.slice(2),path:process.env.PATH})+'\\n'); process.exitCode = ${installSuccess ? 0 : 1}; }
`,
    );
    chmodSync(path, 0o755);
  }
  return {
    ...process.env,
    PATH: bin,
    PNPM_CONFIG_PM_ON_FAIL: 'download',
    NPM_CONFIG_MANAGE_PACKAGE_MANAGER_VERSIONS: 'true',
  };
}

function create(name: string, ...options: string[]) {
  return withTools({}, name, ...options);
}

function withTools(tools: Record<string, string | null>, name: string, ...options: string[]) {
  return spawnSync(process.execPath, [cli, join(temporary, name), '--repo', source, ...options], {
    encoding: 'utf8',
    timeout: 20_000,
    env: toolsEnvironment(tools),
    cwd: temporary,
  });
}

beforeEach(() => {
  temporary = mkdtempSync(join(tmpdir(), 'starter-cli-test-'));
  source = join(temporary, 'source');
  mkdirSync(source);
  git('init', '--initial-branch=main');
  git('config', 'user.email', 'fixture@example.invalid');
  git('config', 'user.name', 'Fixture');
  write(
    'package.json',
    JSON.stringify({
      name: 'template',
      packageManager: 'pnpm@12.21.0',
      engines: { node: nodeRange, pnpm: pnpmRange },
    }),
  );
  write('pnpm-lock.yaml', 'lockfileVersion: 9.0\n');
  write('apps/web/src/main.ts', 'export const version = 1;\n');
  write('.env.example', 'EXAMPLE=\n');
  write('.github/workflows/ci.yml', 'name: CI\n');
  for (const path of [
    'backlog/tasks/old.md',
    '.env.local',
    'apps/web/.env',
    '.npmrc',
    '.aws/config',
    '.pi/agent/auth.json',
    'server.key',
    'node_modules/stale.js',
    'packages/core/dist/index.js',
  ]) {
    write(path, 'excluded fixture');
  }
  git('add', '.');
  git('commit', '-m', 'fixture');
});

afterEach(() => rmSync(temporary, { recursive: true, force: true }));

test('copies fresh tracked template files, renames root, and excludes history and local state', () => {
  const result = create('my-app', '--no-install');
  expect({ status: result.status, stderr: result.stderr }).toEqual({ status: 0, stderr: '' });
  const target = join(temporary, 'my-app');
  expect(JSON.parse(readFileSync(join(target, 'package.json'), 'utf8')).name).toBe('my-app');
  expect(readFileSync(join(target, 'apps/web/src/main.ts'), 'utf8')).toContain('version = 1');
  expect(existsSync(join(target, '.github/workflows/ci.yml'))).toBe(true);
  expect(existsSync(join(target, '.env.example'))).toBe(true);
  for (const path of [
    '.git',
    'backlog',
    '.env.local',
    'apps/web/.env',
    '.aws',
    '.pi',
    'server.key',
    'node_modules',
    '.toolchain',
    'packages/core/dist',
  ]) {
    expect({ path, exists: existsSync(join(target, path)) }).toEqual({ path, exists: false });
  }
  expect(readFileSync(join(target, '.npmrc'), 'utf8')).toBe(
    'manage-package-manager-versions=false\n',
  );
  expect(result.stdout).toContain(git('rev-parse', 'HEAD'));
});

test('fetches a newer commit on a second invocation and supports a pinned tag', () => {
  git('tag', 'v1');
  expect(create('first', '--no-install').status).toBe(0);
  write('apps/web/src/main.ts', 'export const version = 2;\n');
  git('add', '.');
  git('commit', '-m', 'new template');
  expect(create('latest', '--no-install').status).toBe(0);
  expect(create('pinned', '--no-install', '--ref', 'v1').status).toBe(0);
  expect(readFileSync(join(temporary, 'latest/apps/web/src/main.ts'), 'utf8')).toContain(
    'version = 2',
  );
  expect(readFileSync(join(temporary, 'pinned/apps/web/src/main.ts'), 'utf8')).toContain(
    'version = 1',
  );
});

test('refuses existing destinations and dangling symlinks without changing them', () => {
  mkdirSync(join(temporary, 'existing'));
  writeFileSync(join(temporary, 'existing/keep.txt'), 'keep');
  symlinkSync(join(temporary, 'missing'), join(temporary, 'linked'));
  for (const name of ['existing', 'linked']) {
    expect(create(name, '--no-install').stderr).toContain('Destination already exists');
  }
  expect(readFileSync(join(temporary, 'existing/keep.txt'), 'utf8')).toBe('keep');
});

test('clone errors leave no destination and do not echo source credentials', () => {
  const result = create(
    'failed',
    '--no-install',
    '--repo',
    join(temporary, 'secret-value@missing'),
  );
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('git failed');
  expect(result.stderr).not.toContain('secret-value');
  expect(existsSync(join(temporary, 'failed'))).toBe(false);
});

test('rejects tracked symlinks before writing a destination', () => {
  symlinkSync('/etc/passwd', join(source, 'linked'));
  git('add', '.');
  git('commit', '-m', 'symlink fixture');
  const result = create('unsafe', '--no-install');
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('symlink');
  expect(existsSync(join(temporary, 'unsafe'))).toBe(false);
});

test('installation failures keep generated files and report recovery instructions', () => {
  const result = create('recoverable');
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('pnpm failed');
  expect(result.stderr).toContain('Project files were kept');
  expect(existsSync(join(temporary, 'recoverable/package.json'))).toBe(true);
});

test('reports missing required tools without downloading or creating project files', () => {
  const result = withTools({ git: null, pnpm: null, npm: null }, 'missing-tools');
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('git: not found on PATH');
  expect(result.stderr).toContain('pnpm: not found on PATH');
  expect(result.stdout).toContain('npm: not found on PATH (optional');
  expect(result.stdout).not.toContain('Fetching template');
  expect(existsSync(join(temporary, 'missing-tools'))).toBe(false);
  expect(existsSync(join(temporary, 'unexpected-download'))).toBe(false);
});

test('generation accepts tools inside the template ranges and npm is optional', () => {
  const result = withTools({ npm: null }, 'files-only', '--no-install');
  expect(result.status).toBe(0);
  expect(result.stdout).toContain(`Template requires Node.js ${nodeRange}, pnpm ${pnpmRange}`);
  expect(existsSync(join(temporary, 'files-only/.toolchain'))).toBe(false);
  expect(existsSync(join(temporary, 'calls.jsonl'))).toBe(false);
  expect(existsSync(join(temporary, 'unexpected-download'))).toBe(false);
});

test('doctor checks the active environment without fetching or creating files', () => {
  const result = withTools({ pnpm: '10.33.2' }, 'doctor-only', '--doctor');
  expect(result.status).toBe(0);
  expect(result.stdout).toContain('pnpm: 10.33.2');
  expect(result.stdout).toContain('Environment check passed');
  expect(result.stdout).not.toContain('Fetching template');
  expect(existsSync(join(temporary, 'doctor-only'))).toBe(false);
  expect(existsSync(join(temporary, 'unexpected-download'))).toBe(false);
});

test('rejects pnpm outside the range before destination creation without automatic switching', () => {
  const result = withTools({ pnpm: '10.33.2' }, 'wrong-pnpm', '--no-install');
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain(`current 10.33.2, required ${pnpmRange}`);
  expect(result.stderr).toContain('existing version manager');
  expect(existsSync(join(temporary, 'wrong-pnpm'))).toBe(false);
  expect(existsSync(join(temporary, 'unexpected-download'))).toBe(false);
});

test('rejects incompatible Node and legacy runtime download declarations', () => {
  templateManifest({ node: '>=99.0.0', pnpm: pnpmRange });
  const wrong = create('wrong-node', '--no-install');
  expect(wrong.status).not.toBe(0);
  expect(wrong.stderr).toContain('required >=99.0.0');
  expect(existsSync(join(temporary, 'wrong-node'))).toBe(false);
  templateManifest(
    { node: nodeRange, pnpm: pnpmRange },
    { devEngines: { runtime: { onFail: 'download' } } },
  );
  const legacy = create('legacy', '--no-install');
  expect(legacy.stderr).toContain('devEngines.runtime is not supported');
  expect(existsSync(join(temporary, 'legacy'))).toBe(false);
});

test('compares the active pnpm against each supported range form', () => {
  const cases: [range: string, version: string, accepted: boolean][] = [
    ['>=12.8.2 <13.0.0', '12.8.1', false],
    ['>=12.8.2 <13.0.0', '12.99.0', true],
    ['>=12.8.2 <13.0.0', '13.0.0', false],
    ['^12.8.2', '12.30.1', true],
    ['^12.8.2', '13.0.0', false],
    ['~12.21.0', '12.21.9', true],
    ['~12.21.0', '12.22.0', false],
    ['12.x', '12.0.0', true],
    ['12', '11.9.9', false],
    ['>12.20', '12.21.0', true],
    ['>12.21', '12.21.5', false],
    ['<=12.21', '12.21.5', true],
    ['10.33.2 || >= 12.8.2', '10.33.2', true],
    ['10.33.2 || >= 12.8.2', '11.0.0', false],
  ];
  let committed = '';
  for (const [range, version, accepted] of cases) {
    if (range !== committed) templateManifest({ node: nodeRange, pnpm: range });
    committed = range;
    const name = `range-${cases.findIndex((entry) => entry[0] === range && entry[1] === version)}`;
    const result = withTools({ pnpm: version }, name, '--no-install');
    expect({ range, version, accepted: result.status === 0 }).toEqual({ range, version, accepted });
    expect(existsSync(join(temporary, name))).toBe(accepted);
  }
});

test('rejects range syntax it cannot evaluate and ranges that exclude the pinned pnpm', () => {
  for (const [engines, message] of [
    [{ node: '24.11.0 - 24.20.0', pnpm: pnpmRange }, 'unsupported syntax'],
    [{ node: nodeRange, pnpm: '>=12.8.2-rc.1' }, 'unsupported syntax'],
    [{ node: nodeRange, pnpm: '>=13.0.0' }, 'must accept the packageManager version'],
  ] as const) {
    templateManifest(engines);
    const result = create('invalid-range', '--no-install');
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(message);
    expect(existsSync(join(temporary, 'invalid-range'))).toBe(false);
  }
});

test('a template without engines.pnpm accepts only the pinned packageManager version', () => {
  templateManifest({ node: nodeRange });
  const result = create('pinned-only', '--no-install');
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('current 12.8.2, required 12.21.0');
});

test('distinguishes a broken executable from a missing tool without leaking stderr', () => {
  const env = toolsEnvironment({ pnpm: null });
  const path = join(temporary, 'bin/pnpm');
  writeFileSync(path, Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0, 0, 0, 0]));
  chmodSync(path, 0o755);
  const result = spawnSync(process.execPath, [cli, '--doctor'], {
    env,
    cwd: temporary,
    encoding: 'utf8',
  });
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('cannot execute (ENOEXEC/-8)');
  expect(result.stderr).not.toContain('pnpm: not found');
  expect(result.stderr).toContain(path);
});

test('reports permission and failed-probe errors instead of claiming tools are missing', () => {
  const env = toolsEnvironment();
  const path = join(temporary, 'bin/pnpm');
  chmodSync(path, 0o644);
  const denied = spawnSync(process.execPath, [cli, '--doctor'], {
    env,
    cwd: temporary,
    encoding: 'utf8',
  });
  expect(denied.stderr).toContain('permission denied (EACCES)');
  chmodSync(path, 0o755);
  writeFileSync(path, `#!${process.execPath}\nconsole.error('secret-value');process.exitCode=7;\n`);
  const failed = spawnSync(process.execPath, [cli, '--doctor'], {
    env,
    cwd: temporary,
    encoding: 'utf8',
  });
  expect(failed.stderr).toContain('version check failed (exit 7)');
  expect(failed.stderr).not.toContain('secret-value');
});

test('successful installation uses the user-selected pnpm without changing PATH or installing tools', () => {
  const env = toolsEnvironment({}, true);
  const result = spawnSync(
    process.execPath,
    [cli, join(temporary, 'installed'), '--repo', source],
    { env, cwd: temporary, encoding: 'utf8' },
  );
  expect(result.status).toBe(0);
  const calls: { command: string; args: string[]; path: string }[] = readFileSync(
    join(temporary, 'calls.jsonl'),
    'utf8',
  )
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  expect(calls.map((call) => call.command)).toEqual(['pnpm', 'pnpm', 'pnpm', 'pnpm']);
  expect(calls[0]?.args).toEqual(['install', '--frozen-lockfile']);
  expect(calls.every((call) => call.path === env.PATH)).toBe(true);
  expect(existsSync(join(temporary, 'installed/.toolchain'))).toBe(false);
  expect(existsSync(join(temporary, 'unexpected-download'))).toBe(false);
});

test('a directory-sensitive manager changing pnpm stops before dependency installation', () => {
  const env = toolsEnvironment({}, true);
  const path = join(temporary, 'bin/pnpm');
  const script = readFileSync(path, 'utf8').replace(
    "if (process.argv[2] === '--version')",
    "if (process.argv[2] === '--version' && process.cwd().endsWith('/changed')) { console.log('10.33.2'); process.exit(0); }\nif (process.argv[2] === '--version')",
  );
  writeFileSync(path, script);
  const result = spawnSync(process.execPath, [cli, join(temporary, 'changed'), '--repo', source], {
    env,
    cwd: temporary,
    encoding: 'utf8',
  });
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain(`current 10.33.2, required ${pnpmRange}`);
  expect(result.stderr).toContain('Project files were kept');
  expect(existsSync(join(temporary, 'changed/package.json'))).toBe(true);
  expect(existsSync(join(temporary, 'calls.jsonl'))).toBe(false);
  expect(existsSync(join(temporary, 'unexpected-download'))).toBe(false);
});

test('help works without a destination, and invalid options and names fail', () => {
  const result = spawnSync(process.execPath, [cli, '--help'], { encoding: 'utf8' });
  expect(result.status).toBe(0);
  expect(result.stdout).toContain('--no-install');
  expect(create('Invalid', '--no-install').status).not.toBe(0);
  expect(create('valid', '--unknown').status).not.toBe(0);
});
