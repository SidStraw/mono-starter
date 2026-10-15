import { spawnSync } from 'node:child_process';
import {
  existsSync,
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

const cli = resolve('packages/create-starter/bin/create-starter.mjs');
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

function create(name: string, ...options: string[]) {
  return spawnSync(process.execPath, [cli, join(temporary, name), '--repo', source, ...options], {
    encoding: 'utf8',
    timeout: 20_000,
  });
}

beforeEach(() => {
  temporary = mkdtempSync(join(tmpdir(), 'starter-cli-test-'));
  source = join(temporary, 'source');
  mkdirSync(source);
  git('init', '--initial-branch=main');
  git('config', 'user.email', 'fixture@example.invalid');
  git('config', 'user.name', 'Fixture');
  write('package.json', JSON.stringify({ name: 'template', packageManager: 'invalid-for-test' }));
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
    '.npmrc',
    '.aws',
    '.pi',
    'server.key',
    'node_modules',
    '.toolchain',
    'packages/core/dist',
  ]) {
    expect({ path, exists: existsSync(join(target, path)) }).toEqual({ path, exists: false });
  }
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
  expect(result.stderr).toContain('exact pnpm');
  expect(result.stderr).toContain('Project files were kept');
  expect(existsSync(join(temporary, 'recoverable/package.json'))).toBe(true);
});

test('help works without a destination, and invalid options and names fail', () => {
  const result = spawnSync(process.execPath, [cli, '--help'], { encoding: 'utf8' });
  expect(result.status).toBe(0);
  expect(result.stdout).toContain('--no-install');
  expect(create('Invalid', '--no-install').status).not.toBe(0);
  expect(create('valid', '--unknown').status).not.toBe(0);
});
