import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import handler from './api/[action].js';

assert.equal(typeof handler.fetch, 'function');
for (const file of ['public/index.html','public/app.js','public/style.css','server/schema.sql']) {
  assert(readFileSync(file).length > 0, file);
}
for (const dataset of ['vocab', 'lessons']) {
  const data = JSON.parse(readFileSync('public/data/' + dataset + '.json', 'utf8'));
  assert(data.length && data.every(entry => entry.id));
  assert.equal(new Set(data.map(entry => entry.id)).size, data.length);
  console.log(dataset, data.length);
}
