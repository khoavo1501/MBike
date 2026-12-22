import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const outputPath = fileURLToPath(new URL('../output/products.json', import.meta.url));
const seedCopyPath = fileURLToPath(new URL('../../../backend/database/seeders/data/products.json', import.meta.url));

function loadDataset() {
  return JSON.parse(fs.readFileSync(outputPath, 'utf8'));
}

test('dataset đã làm sạch có 80–100 sản phẩm và đúng thống kê trong meta', () => {
  const data = loadDataset();
  const products = data.products;

  assert.ok(products.length >= 80, `Cần tối thiểu 80 sản phẩm, hiện có ${products.length}`);
  assert.ok(products.length <= 100, `Mục tiêu P1 là 80–100 sản phẩm, hiện có ${products.length}`);

  assert.equal(data.meta.total_products, products.length);
  assert.equal(data.meta.total_variants, products.reduce((sum, p) => sum + p.variants.length, 0));
  assert.equal(data.meta.failed_count, data.failed.length);
  assert.equal(data.meta.source, 'xedap.vn');
});

test('slug sản phẩm và SKU biến thể đều duy nhất, đúng định dạng', () => {
  const { products } = loadDataset();
  const slugs = new Set();
  const skus = new Set();

  for (const product of products) {
    assert.match(product.slug, /^[a-z0-9-]+$/);
    assert.ok(product.name.trim().length > 0);
    assert.ok(product.description.trim().length > 0, `Sản phẩm ${product.slug} thiếu mô tả`);
    assert.ok(product.source_url.startsWith('https://xedap.vn/'), `source_url sai: ${product.source_url}`);
    assert.equal(typeof product.specs, 'object');
    assert.ok(!slugs.has(product.slug), `Slug trùng ${product.slug}`);
    slugs.add(product.slug);

    for (const variant of product.variants) {
      assert.ok(variant.sku && variant.sku !== '0', `SKU rỗng: ${product.slug}`);
      assert.ok(!skus.has(variant.sku), `SKU trùng ${variant.sku}`);
      skus.add(variant.sku);
    }
  }
});

test('giá và ảnh hợp lệ theo quy tắc làm sạch', () => {
  const { products } = loadDataset();

  for (const product of products) {
    assert.ok(Number.isInteger(product.base_price) && product.base_price >= 0);
    assert.ok(product.images.length > 0, `Sản phẩm ${product.slug} không có ảnh`);

    const primaryCount = product.images.filter((image) => image.is_primary).length;
    assert.equal(primaryCount, 1, `Sản phẩm ${product.slug} phải có đúng 1 ảnh primary`);

    const imageUrls = new Set(product.images.map((image) => image.url));
    assert.equal(imageUrls.size, product.images.length, `Ảnh trùng trong ${product.slug}`);

    for (const image of product.images) {
      assert.match(image.url, /^https?:\/\//);
    }

    assert.ok(product.variants.length > 0, `Sản phẩm ${product.slug} không có biến thể`);
    let minVariantPrice = Number.POSITIVE_INFINITY;

    for (const variant of product.variants) {
      assert.ok(Number.isInteger(variant.price) && variant.price > 0, `Giá sai ở ${variant.sku}`);
      if (variant.sale_price !== null && variant.sale_price !== undefined) {
        assert.ok(
          Number.isInteger(variant.sale_price) && variant.sale_price > 0 && variant.sale_price < variant.price,
          `sale_price sai ở ${variant.sku}`
        );
      }
      minVariantPrice = Math.min(minVariantPrice, variant.sale_price ?? variant.price);
    }

    assert.equal(product.base_price, minVariantPrice, `base_price không khớp giá thấp nhất ở ${product.slug}`);
  }
});

test('bản sao seed data trong backend giống hệt output scraper', () => {
  assert.ok(fs.existsSync(seedCopyPath), 'Thiếu backend/database/seeders/data/products.json');
  assert.deepEqual(
    JSON.parse(fs.readFileSync(seedCopyPath, 'utf8')),
    loadDataset(),
    'backend/database/seeders/data/products.json cần được đồng bộ từ tools/scraper/output/products.json'
  );
});
