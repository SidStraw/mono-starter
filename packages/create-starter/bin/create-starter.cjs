#!/usr/bin/env node
// Keep this entry compatible with older Node so it can print an actionable error.
if (Number(process.versions.node.split('.')[0]) < 20) {
  console.error(
    'create-sid-starter needs Node.js 20+ to start. Activate a compatible Node.js version using your existing version manager, then rerun the command. This installer does not install or switch Node/pnpm.',
  );
  process.exitCode = 1;
} else {
  import('./create-starter.mjs').catch(() => {
    console.error('Could not start create-sid-starter. Retry with a current Node.js LTS.');
    process.exitCode = 1;
  });
}
