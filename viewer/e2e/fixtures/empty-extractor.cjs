let request = '';

process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => (request += chunk));
process.stdin.on('end', () => {
  const { revision } = JSON.parse(request);

  process.stdout.write(JSON.stringify({ schema_version: 1, revision, extractor: { id: 'empty', version: '0' }, projects: [], symbols: [], edges: [], db_access: [], unresolved: [] }));
});
