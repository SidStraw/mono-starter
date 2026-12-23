// Credential proxy for the Pi CI workflow.
//
// `serve` runs as the job user. It reads the provider API key from stdin and adds it to the requests
// Pi sends, so the Pi process, which runs as another user without sudo, never holds the key.
// `upstream` prints the API base URL that Pi's own catalog has for a provider and model.
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { findPackageJSON } from 'node:module';
import { dirname, join } from 'node:path';
import { text } from 'node:stream/consumers';
import { pathToFileURL } from 'node:url';

const [command, ...options] = process.argv.slice(2);

function stop(message) {
  console.error(message);
  process.exit(1);
}

async function upstream(provider, model) {
  // The catalog is a dependency of Pi, not of this repository, so it is located through Pi.
  const agent = realpathSync(findPackageJSON('@earendil-works/pi-coding-agent', import.meta.url));
  const catalog = dirname(
    realpathSync(findPackageJSON('@earendil-works/pi-ai', pathToFileURL(agent))),
  );
  const { getBuiltinModel } = await import(
    pathToFileURL(join(catalog, 'dist/providers/all.js')).href
  );
  let baseUrl;
  try {
    baseUrl = getBuiltinModel(provider, model)?.baseUrl;
  } catch {
    // An unknown provider is reported the same way as an unknown model.
  }
  if (!baseUrl)
    stop(
      `Pi has no built-in model "${model}" for provider "${provider}". Check PI_PROVIDER and PI_MODEL.`,
    );
  console.log(baseUrl);
}

async function serve(target, placeholder, stateDirectory, seconds = '900') {
  const key = (await text(process.stdin)).trim();
  if (!key || !target || !placeholder || !stateDirectory)
    stop('serve needs a key on stdin, an upstream URL, a placeholder and a state directory.');
  const destination = new URL(target);
  const client = destination.protocol === 'https:' ? https : http;
  // Pi authenticates with the placeholder; wherever it put it, the key takes its place.
  const withKey = (value) => value.split(placeholder).join(key);

  const server = http.createServer((request, response) => {
    const headers = {};
    for (const [name, value] of Object.entries(request.headers)) {
      if (name === 'host' || name === 'connection') continue;
      headers[name] = Array.isArray(value) ? value.map(withKey) : withKey(value);
    }
    const forwarded = client.request(
      {
        protocol: destination.protocol,
        hostname: destination.hostname,
        port: destination.port,
        method: request.method,
        path: withKey(request.url),
        headers,
      },
      (answer) => {
        response.writeHead(answer.statusCode, answer.headers);
        answer.pipe(response);
      },
    );
    // Only the error code is logged: messages can quote the request.
    forwarded.on('error', (error) => {
      console.error(`upstream request failed: ${error.code ?? 'unknown'}`);
      if (!response.headersSent) response.writeHead(502);
      response.end();
    });
    response.on('close', () => forwarded.destroy());
    request.pipe(forwarded);
  });

  server.listen(0, '127.0.0.1', () => {
    mkdirSync(stateDirectory, { recursive: true });
    writeFileSync(join(stateDirectory, 'pid'), String(process.pid));
    // Pi keeps the path of the provider's base URL and only the origin changes.
    writeFileSync(
      join(stateDirectory, 'base-url'),
      `http://127.0.0.1:${server.address().port}${destination.pathname.replace(/\/$/, '')}`,
    );
  });
  // The workflow stops the proxy; this limit applies if it could not.
  setTimeout(() => process.exit(0), Number(seconds) * 1000);
  process.on('SIGTERM', () => process.exit(0));
}

if (command === 'upstream') await upstream(...options);
else if (command === 'serve') await serve(...options);
else
  stop(
    'Usage: pi-proxy.mjs upstream <provider> <model> | serve <upstream-url> <placeholder> <state-directory> [seconds]',
  );
