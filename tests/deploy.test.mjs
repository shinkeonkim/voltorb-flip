import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';

const dir = new URL('../deploy/', import.meta.url);
test('사이트 파일이 모두 ConfigMap 목록에 있고 1MiB 한도 안이다', () => {
  const files = readdirSync(new URL('site/', dir)).sort();
  const listed = [...readFileSync(new URL('kustomization.yaml', dir), 'utf8').matchAll(/^ {2}- site\/(.+)$/gm)].map((m) => m[1]).sort();
  assert.deepEqual(listed, files);
  assert.ok(files.reduce((t, f) => t + statSync(new URL(`site/${f}`, dir)).size, 0) < 900_000);
});
