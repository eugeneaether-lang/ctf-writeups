import { readFile, writeFile } from 'node:fs/promises';
const [input, output = 'suspect.html'] = process.argv.slice(2);
if (!input) throw Error('Usage: node decode-mail.mjs suspect.eml [suspect.html]');
const source = await readFile(input, 'utf8');
const boundary = source.match(/^Content-Type: multipart\/alternative;\s*boundary="([^"]+)"/im)?.[1];
if (!boundary) throw Error('Expected this challenge multipart/alternative fixture');
let html;
for (const part of source.split('--' + boundary)) {
  if (!/^Content-Type: text\/html\b/im.test(part)) continue;
  if (!/^Content-Transfer-Encoding: base64\s*$/im.test(part)) throw Error('Unexpected HTML transfer encoding');
  const separator = part.match(/\r?\n\r?\n/);
  html = Buffer.from(part.slice(separator.index + separator[0].length).replace(/\s/g, ''), 'base64').toString('utf8');
}
if (!html) throw Error('HTML part not found');
await writeFile(output, html);
for (const name of ['From', 'To', 'Subject']) console.log(source.match(new RegExp('^' + name + ':.*$', 'im'))?.[0] || '');
for (const tag of html.matchAll(/<img\b[^>]*>/gi)) console.log(tag[0].replaceAll('&amp;', '&'));
console.log(`Decoded HTML written to ${output}. Read as text; no network requests were sent.`);
