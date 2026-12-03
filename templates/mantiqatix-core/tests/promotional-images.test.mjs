import assert from 'node:assert/strict';
import test from 'node:test';
import { sanitizePublicPromotionalImages, validatePromotionalImages } from '../supabase/functions/catalog-admin/_shared/promotional-images.mjs';

test('accepts unique public HTTPS image URLs and normalizes them', () => {
  const result = validatePromotionalImages(['https://example.com/image.png','https://example.com/image.png']);
  assert.equal(result.valid, true);
  assert.deepEqual(result.images, ['https://example.com/image.png']);
});

test('rejects non-HTTPS, local and IP destinations', () => {
  for (const url of ['http://example.com/image.png','https://localhost/image.png','https://127.0.0.1/image.png','https://user:pass@example.com/image.png','https://example.com:8443/image.png']) {
    assert.equal(validatePromotionalImages([url]).valid, false, url);
  }
});

test('enforces the ten-image cap and fails closed on malformed values', () => {
  const ten = Array.from({length:10},(_,i)=>`https://cdn.example.com/${i}.png`);
  assert.equal(validatePromotionalImages(ten).valid, true);
  assert.equal(validatePromotionalImages([...ten,'https://cdn.example.com/10.png']).valid, false);
  assert.deepEqual(sanitizePublicPromotionalImages('not-an-array'), []);
});
