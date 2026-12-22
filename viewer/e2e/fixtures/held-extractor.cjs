const fs = require('node:fs');

function startWhenReleased() {
  if (fs.existsSync(process.env.DIGUA_E2E_HOLD_FILE)) {
    setTimeout(startWhenReleased, 50);

    return;
  }

  require('./replay-extractor.cjs');
}

startWhenReleased();
