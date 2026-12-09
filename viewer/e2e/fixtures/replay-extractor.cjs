const fs = require('node:fs');
const path = require('node:path');

let request = '';

process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => (request += chunk));
process.stdin.on('end', () => {
  const { repository_root: root } = JSON.parse(request);
  const side = fs.readFileSync(path.join(root, '.digua-e2e'), 'utf8').trim();

  process.stdout.write(fs.readFileSync(path.join(__dirname, `${side}-snapshot.json`)));
});
