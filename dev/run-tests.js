// Builds index.html + ZIP and runs all test suites in order.
// Usage: node dev/run-tests.js
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const root = path.resolve(__dirname, '..');
const run = (label, file, args = []) => {
  console.log('\n=== ' + label + ' ===');
  execFileSync(process.execPath, [path.join(root, file), ...args], { cwd: root, stdio: 'inherit' });
};

run('Build & ZIP', 'dev/build.js');
run('Reminders (plugin.js)', 'dev/reminder-test.js');
run('Core smoke test', 'dev/smoke2.js', ['index.html']);
run('Today actions test', 'dev/today-test.js', ['index.html']);
run('Recover options test', 'dev/recover-test.js');
['phase0-test.js', 'phase1-test.js', 'phase2-test.js', 'phase3-test.js', 'phase4-test.js', 'phase5-test.js', 'phase6-test.js', 'phase7-test.js', 'phase8-test.js', 'phase9-test.js', 'phase10-test.js', 'phase11-test.js'].forEach(f => {
  const full = path.join(root, 'dev', f);
  if (fs.existsSync(full)) run(f, 'dev/' + f, ['index.html']);
});
if (fs.existsSync(path.join(root, 'dev', 'health-check.js'))) run('Code Health Check', 'dev/health-check.js');

console.log('\nALL SUITES PASSED.');
