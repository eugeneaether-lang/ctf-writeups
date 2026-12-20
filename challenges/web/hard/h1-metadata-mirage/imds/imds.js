'use strict';
/*
 * Mock cloud metadata service (IMDSv1) for H1 "Metadata Mirage".
 *
 * Represents 169.254.169.254:80 on a private, egress-isolated Docker network. The «Зеркало» app
 * routes the parsed metadata address to this sidecar. The instance's IAM security-credentials document
 * carries the flag as the session Token — exactly what a real stolen set of instance creds would
 * leak. IMDSv1 (plain GET, no PUT-token handshake) keeps the intended request a simple GET SSRF.
 *
 * The flag is read fresh on every request: from /run/cyberflag.env when the platform has pushed a
 * new one into the running container, otherwise from $FLAG at boot. No restart is needed.
 */
const http = require('http');
const fs = require('fs');

const PORT = 80;
const ROLE = 'zerkalo-preview-role';

function currentFlag() {
  try {
    const m = /^FLAG=(.*)$/m.exec(fs.readFileSync('/run/cyberflag.env', 'utf8'));
    if (m && m[1].trim()) return m[1].trim();
  } catch (_) { /* no pushed flag yet */ }
  return (process.env.FLAG || 'FLAG_NOT_CONFIGURED').trim();
}

function credentials() {
  return {
    Code: 'Success',
    LastUpdated: '2026-01-14T09:41:07Z',
    Type: 'AWS-HMAC',
    AccessKeyId: 'ASIAZ3RK4L0PREVIEW42',
    SecretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    // Real instance creds carry an opaque session token; here it is the prize.
    Token: currentFlag(),
    Expiration: '2026-01-14T15:41:07Z',
  };
}

// Exact-match routes (trailing slash matters, like the real IMDS tree).
const ROUTES = {
  '/': () => ['latest'],
  '/latest': () => ['meta-data', 'dynamic'],
  '/latest/': () => ['meta-data', 'dynamic'],
  '/latest/meta-data': () => metaIndex(),
  '/latest/meta-data/': () => metaIndex(),
  '/latest/meta-data/instance-id': () => 'i-0a9fe169254c0ffee',
  '/latest/meta-data/instance-type': () => 't3.small',
  '/latest/meta-data/local-ipv4': () => '169.254.169.254',
  '/latest/meta-data/iam': () => ['info', 'security-credentials/'],
  '/latest/meta-data/iam/': () => ['info', 'security-credentials/'],
  '/latest/meta-data/iam/security-credentials': () => [ROLE],
  '/latest/meta-data/iam/security-credentials/': () => [ROLE],
};

function metaIndex() {
  return ['ami-id', 'hostname', 'iam/', 'instance-id', 'instance-type', 'local-ipv4', 'placement/'];
}

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];

  if (url === `/latest/meta-data/iam/security-credentials/${ROLE}`) {
    res.writeHead(200, { 'Content-Type': 'text/plain', 'Server': 'EC2ws' });
    res.end(JSON.stringify(credentials(), null, 2));
    return;
  }

  const handler = ROUTES[url];
  if (handler) {
    const out = handler();
    res.writeHead(200, { 'Content-Type': 'text/plain', 'Server': 'EC2ws' });
    res.end(Array.isArray(out) ? out.join('\n') + '\n' : String(out));
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain', 'Server': 'EC2ws' });
  res.end('- Not Found\n');
});

server.listen(PORT, '0.0.0.0', () => console.log(`mock-imds listening on ${PORT}`));
