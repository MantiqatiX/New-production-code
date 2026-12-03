import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeCatalogItemDetailsMetadata } from '../supabase/functions/catalog-admin/_shared/catalog-item-details.mjs';

test('updates owner-editable details while preserving server-managed metadata', () => {
  const input = {catalog_public:{is_available:true,show_price:false,stock_managed:true,category:'Old'},internal_flag:'keep'};
  const result = mergeCatalogItemDetailsMetadata(input,{category:'  Drinks  ',unit:' cup ',imageUrl:'https://cdn.example.com/drink.png',imageSource:'OWNER'});
  assert.equal(result.catalog_public.is_available,true);
  assert.equal(result.catalog_public.show_price,false);
  assert.equal(result.catalog_public.stock_managed,true);
  assert.equal(result.catalog_public.category,'Drinks');
  assert.equal(result.catalog_public.unit,'cup');
  assert.equal(result.catalog_public.image_source,'owner');
  assert.equal(result.internal_flag,'keep');
});
