// Flag source for server components (Node runtime only — never import this from middleware).
//
// Read per request: from /run/cyberflag.env once the platform has pushed a new flag into this
// running container (docker cp), otherwise from $FLAG. A file left in
// the /run volume by an earlier container is cleared at boot by the Dockerfile CMD, so it cannot
// outrank this boot's $FLAG.
import fs from 'node:fs';

const FLAG_FILE = '/run/cyberflag.env';

export function currentFlag() {
  try {
    const m = /^FLAG=(.*)$/m.exec(fs.readFileSync(FLAG_FILE, 'utf8'));
    if (m && m[1].trim()) return m[1].trim();
  } catch (_) { /* no pushed flag yet */ }
  return (process.env.FLAG || 'FLAG_NOT_CONFIGURED').trim();
}
