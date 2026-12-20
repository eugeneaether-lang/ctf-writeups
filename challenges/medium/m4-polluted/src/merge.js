'use strict';
/*
 * Recursive settings merge for «Отклик» — M4 "Polluted".
 *
 * THE BUG (OWASP A08:2025 / prototype pollution):
 *   deepMerge walks a user-supplied patch and writes into the target's existing nested
 *   objects. The author "hardened" it by rejecting the `__proto__` key — the vector every
 *   tutorial warns about — but left `constructor` / `prototype` traversable. So a patch of
 *   the shape {"constructor":{"prototype":{...}}} walks target.constructor (=== Object) and
 *   then Object.prototype, planting an inherited property on every object in the process.
 *
 * Why the naive `__proto__` guard does not save it:
 *   - JSON.parse('{"__proto__":{...}}') produces an OWN key named "__proto__"; Object.keys
 *     surfaces it and the guard rejects the request → that classic route is closed.
 *   - constructor.prototype reaches the very same Object.prototype without ever using the
 *     "__proto__" key, so the guard never fires.
 *
 * Fix (documented in the writeup): reject `constructor`/`prototype` too, use a null-proto
 * target, or merge with a strict allowlist of known setting keys.
 */

function isMergeableObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

class ReservedKeyError extends Error {
  constructor(key) {
    super(`reserved key: ${key}`);
    this.name = 'ReservedKeyError';
    this.key = key;
  }
}

// Recursively merge `patch` into `target`. Nested objects are merged in place so that a
// partial patch (e.g. {"notifications":{"digest":"daily"}}) keeps the sibling fields.
function deepMerge(target, patch) {
  for (const key of Object.keys(patch)) {
    if (key === '__proto__') throw new ReservedKeyError(key); // the one guard the author added
    const val = patch[key];
    if (isMergeableObject(val)) {
      const cur = target[key];
      // Recurse into an object/function that is already there (this is what lets the
      // patch step through `constructor` → `prototype`); otherwise start a fresh branch.
      if (cur && (typeof cur === 'object' || typeof cur === 'function')) {
        deepMerge(cur, val);
      } else {
        target[key] = {};
        deepMerge(target[key], val);
      }
    } else {
      target[key] = val;
    }
  }
  return target;
}

module.exports = { deepMerge, ReservedKeyError, isMergeableObject };
