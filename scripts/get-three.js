#!/usr/bin/env node
// Pre-download the 3D engine for Beast Mode so it works fully offline:  npm run vendor:three
require('../backend/services/threeVendor').prefetch()
  .then(s => console.log(`three.js ${require('../backend/services/threeVendor').VERSION} cached (${s.cached}/${s.total} core files)`))
  .catch(e => { console.error('Download failed:', e.message); process.exit(1); });
