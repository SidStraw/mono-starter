import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from 'vite-plus/test';

test('the published tarball runs through npx from an empty directory without workspace dependencies', () => {
  const temporary = mkdtempSync(join(tmpdir(), 'installer-package-'));
  const source = join(temporary, 'source');
  const consumer = join(temporary, 'consumer');
  const tarball = join(temporary, 'installer.tgz');
  function run(command: string, args: string[], cwd: string) {
    const result = spawnSync(command, args, {
      cwd,
      encoding: 'utf8',
      timeout: 20_000,
      env: { ...process.env, npm_config_update_notifier: 'false' },
    });
    if (result.status !== 0) throw new Error(`${command} failed: ${result.stderr}`);
    return result.stdout;
  }
  try {
    run('pnpm', ['pack', '--out', tarball], resolve('packages/create-starter'));
    const files = run('tar', ['-tzf', tarball], temporary).trim().split('\n').sort();
    expect(files).toEqual([
      'package/README.md',
      'package/bin/create-starter.cjs',
      'package/bin/create-starter.mjs',
      'package/package.json',
    ]);
    const manifest = JSON.parse(run('tar', ['-xOf', tarball, 'package/package.json'], temporary));
    expect(manifest.name).toBe('create-sid-starter');
    expect(manifest.private).not.toBe(true);
    expect(manifest.dependencies).toBeUndefined();
    expect(manifest.devDependencies).toBeUndefined();
    mkdirSync(source);
    mkdirSync(consumer);
    // The fixture follows whichever pnpm runs this test, so it does not depend on one version.
    const pnpm = run('pnpm', ['--version'], temporary).trim();
    const engines = { node: `^${process.versions.node}`, pnpm: `^${pnpm}` };
    writeFileSync(
      join(source, 'package.json'),
      JSON.stringify({ name: 'fixture', packageManager: `pnpm@${pnpm}`, engines }),
    );
    writeFileSync(join(source, 'pnpm-lock.yaml'), 'lockfileVersion: 9.0\n');
    run('git', ['init', '--initial-branch=main'], source);
    run('git', ['add', '.'], source);
    run(
      'git',
      [
        '-c',
        'user.name=Fixture',
        '-c',
        'user.email=fixture@example.invalid',
        'commit',
        '-m',
        'fixture',
      ],
      source,
    );
    const output = run(
      'npx',
      [
        '--yes',
        '--offline',
        '--cache',
        join(temporary, 'npm-cache'),
        `--package=${tarball}`,
        'create-sid-starter',
        'my-project',
        '--repo',
        source,
        '--no-install',
      ],
      consumer,
    );
    expect(output).toContain(`Template requires Node.js ${engines.node}, pnpm ${engines.pnpm}`);
    expect(JSON.parse(readFileSync(join(consumer, 'my-project/package.json'), 'utf8')).name).toBe(
      'my-project',
    );
    expect(existsSync(join(consumer, 'my-project/.git'))).toBe(false);
    expect(existsSync(join(consumer, 'node_modules'))).toBe(false);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}, 30_000);
