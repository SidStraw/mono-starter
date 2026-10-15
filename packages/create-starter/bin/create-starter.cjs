#!/usr/bin/env node
// Keep this entry compatible with older Node so it can print an actionable error.
if (Number(process.versions.node.split('.')[0]) < 20) {
  console.error(
    'create-sid-starter needs Node.js 20+ to start. Install a current Node.js LTS (includes npm/npx) from https://nodejs.org/en/download, then rerun the command. The project Node version is installed locally from the template.',
  );
  process.exitCode = 1;
} else {
  import('./create-starter.mjs').catch(() => {
    console.error('Could not start create-sid-starter. Retry with a current Node.js LTS.');
    process.exitCode = 1;
  });
}
