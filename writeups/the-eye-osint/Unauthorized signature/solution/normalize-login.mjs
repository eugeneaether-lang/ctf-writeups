import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const filename = process.argv[2];
if (!filename) throw Error('Usage: node normalize-login.mjs login.html');
const html = (await readFile(filename, 'utf8')).replace(/\r\n/g, '\n')
  .replace(/nonce="[^"]*"/g, 'nonce="{NONCE}"')
  .replace(/(name="csrf" value=")[^"]*(")/g, '$1{CSRF}$2').trim() + '\n';
const bytes = Buffer.from(html, 'utf8');
console.log(JSON.stringify({ bytes: bytes.length, sha256Prefix: createHash('sha256').update(bytes).digest('hex').slice(0, 24) }, null, 2));
