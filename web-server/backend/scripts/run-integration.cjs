const { spawn } = require('node:child_process');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const server = spawn(process.execPath, [path.join(root, 'dist/main.js')], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let started = false;
let output = '';
server.stderr.on('data', (chunk) => {
  process.stderr.write(chunk);
});
server.stdout.on('data', (chunk) => {
  output += chunk.toString();
  if (!started && output.includes('Homfix API')) {
    started = true;
    const verification = spawn(process.execPath, ['scripts/verify-integration.cjs'], {
      cwd: root,
      stdio: 'inherit',
    });
    verification.on('exit', (code) => {
      process.exitCode = code || 0;
      server.kill();
    });
  }
});
server.on('exit', (code) => {
  if (!started) {
    console.error(output);
    process.exitCode = code || 1;
  }
});
