import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { afterEach, expect, test } from 'vite-plus/test';

const script = resolve('.github/pi-proxy.mjs');
const key = 'provider-key-for-this-test';
const placeholder = 'key-held-by-the-proxy';

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

interface Proxy {
  baseUrl: string;
  child: ChildProcess;
  output: () => string;
  state: string;
}

async function startProxy(upstream: string, seconds = '30'): Promise<Proxy> {
  const state = mkdtempSync(join(tmpdir(), 'pi-proxy-'));
  const child = spawn(process.execPath, [script, 'serve', upstream, placeholder, state, seconds]);
  let output = '';
  child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
  child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
  cleanups.push(() => {
    child.kill('SIGKILL');
    rmSync(state, { recursive: true, force: true });
  });
  child.stdin.end(key);
  const file = join(state, 'base-url');
  for (let attempt = 0; attempt < 100 && !existsSync(file); attempt += 1) await delay(50);
  return { baseUrl: readFileSync(file, 'utf8'), child, output: () => output, state };
}

function listen(server: Server): Promise<string> {
  cleanups.push(() => {
    server.closeAllConnections();
    server.close();
  });
  return new Promise((done) => {
    server.listen(0, '127.0.0.1', () => {
      done(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
    });
  });
}

test('adds the key wherever Pi put the placeholder and streams the answer back', async () => {
  const seen: {
    body: string;
    headers: IncomingHttpHeaders;
    method: string | undefined;
    url: string | undefined;
  }[] = [];
  let finish = () => {};
  const finished = new Promise<void>((done) => (finish = done));
  const origin = await listen(
    createServer((request, response) => {
      let body = '';
      request.on('data', (chunk: Buffer) => (body += chunk.toString()));
      request.on('end', () => {
        seen.push({ body, headers: request.headers, method: request.method, url: request.url });
        response.writeHead(201, {
          'content-type': 'text/event-stream',
          'x-request-id': 'upstream-1',
        });
        response.write('event: first\n\n');
        void finished.then(() => response.end('event: last\n\n'));
      });
    }),
  );
  const proxy = await startProxy(`${origin}/v1/`);
  expect(proxy.baseUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/v1$/);

  const answer = await fetch(`${proxy.baseUrl}/messages?beta=true&key=${placeholder}`, {
    method: 'POST',
    headers: {
      'x-api-key': placeholder,
      authorization: `Bearer ${placeholder}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ model: 'any', note: placeholder }),
  });
  expect(answer.status).toBe(201);
  expect(answer.headers.get('x-request-id')).toBe('upstream-1');
  // The first event arrives while the provider is still answering.
  const reader = answer.body!.getReader();
  const first = await reader.read();
  expect(new TextDecoder().decode(first.value)).toBe('event: first\n\n');
  finish();
  const last = await reader.read();
  expect(new TextDecoder().decode(last.value)).toBe('event: last\n\n');

  expect(seen).toHaveLength(1);
  expect(seen[0]?.method).toBe('POST');
  expect(seen[0]?.url).toBe(`/v1/messages?beta=true&key=${key}`);
  expect(seen[0]?.headers['x-api-key']).toBe(key);
  expect(seen[0]?.headers.authorization).toBe(`Bearer ${key}`);
  expect(seen[0]?.headers.host).toBe(new URL(origin).host);
  // Only credentials are replaced; the body is passed through as Pi wrote it.
  expect(seen[0]?.body).toBe(JSON.stringify({ model: 'any', note: placeholder }));

  // The key is in the proxy's memory only: not in its command line, its output or its files.
  const commandLine = spawnSync('ps', ['-o', 'args=', '-p', String(proxy.child.pid)], {
    encoding: 'utf8',
  }).stdout;
  expect(commandLine).toContain('pi-proxy.mjs');
  expect(commandLine).not.toContain(key);
  expect(proxy.output()).not.toContain(key);
  expect(readFileSync(join(proxy.state, 'base-url'), 'utf8')).not.toContain(key);
  expect(readFileSync(join(proxy.state, 'pid'), 'utf8')).toBe(String(proxy.child.pid));
});

test('reports an unreachable provider without quoting the request', async () => {
  const closed = createServer();
  const origin = await listen(closed);
  closed.close();
  const proxy = await startProxy(origin);
  const answer = await fetch(`${proxy.baseUrl}/v1/messages`, {
    method: 'POST',
    headers: { 'x-api-key': placeholder },
    body: '{}',
  });
  expect(answer.status).toBe(502);
  expect(proxy.output()).toBe('upstream request failed: ECONNREFUSED\n');
});

test('stops by itself when the workflow could not stop it', async () => {
  const proxy = await startProxy('http://127.0.0.1:9', '1');
  const code = await new Promise((done) => proxy.child.on('exit', done));
  expect(code).toBe(0);
});

test('finds the provider address in the catalog that Pi ships', () => {
  const lookup = (provider: string, model: string) =>
    spawnSync(process.execPath, [script, 'upstream', provider, model], { encoding: 'utf8' });
  // The model named in the README; a Pi update that drops it has to change the documentation too.
  expect(lookup('anthropic', 'claude-opus-5-5').stdout).toBe('https://api.anthropic.com\n');
  const unknown = lookup('anthropic', 'no-such-model');
  expect(unknown.status).toBe(1);
  expect(unknown.stderr).toContain(
    'Pi has no built-in model "no-such-model" for provider "anthropic"',
  );
  expect(lookup('no-such-provider', 'x').status).toBe(1);
});
