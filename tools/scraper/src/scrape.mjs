#!/usr/bin/env node
/**
 * Scraper v1 dữ liệu sản phẩm xe đạp (xedap.vn) -> JSON đã làm sạch.
 *
 * Cách chạy (từ thư mục tools/scraper):
 *   node src/scrape.mjs                      # cào toàn bộ danh mục xe đạp
 *   node src/scrape.mjs --limit 90           # chỉ cào 90 sản phẩm đầu
 *   node src/scrape.mjs --delay 1500         # giãn thời gian giữa các request (ms)
 *   node src/scrape.mjs --categories xe-dap-dia-hinh,xe-dap-tre-em
 *   node src/scrape.mjs --out output/products.json
 */

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { xedapSource } from './sources/xedap.mjs';
import { validateProduct } from './normalize.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCRAPER_ROOT = path.resolve(__dirname, '..');

const DEFAULTS = {
  limit: 0, // 0 = không giới hạn
  maxPages: 0, // 0 = lấy hết số trang của danh mục
  delay: 1200, // ms giữa 2 request
  retries: 3,
  timeout: 25000,
  out: path.join(SCRAPER_ROOT, 'output', 'products.json'),
  categories: null, // null = tất cả danh mục trong source
};

function parseArgs(argv) {
  const args = { ...DEFAULTS };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const next = () => argv[++i];
    switch (flag) {
      case '--limit': args.limit = Number(next()) || 0; break;
      case '--max-pages': args.maxPages = Number(next()) || 0; break;
      case '--delay': args.delay = Math.max(0, Number(next()) || 0); break;
      case '--out': args.out = path.resolve(process.cwd(), next()); break;
      case '--categories': args.categories = next().split(',').map((s) => s.trim()).filter(Boolean); break;
      case '--help':
      case '-h':
        console.log(`Cách dùng: node src/scrape.mjs [--limit N] [--max-pages N] [--delay ms] [--categories a,b] [--out file]`);
        process.exit(0);
      default:
        throw new Error(`Tham số không hợp lệ: ${flag}`);
    }
  }
  return args;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function politeFetch(url, { timeout, retries, userAgent }) {
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': userAgent, accept: 'text/html,application/xhtml+xml' },
        signal: AbortSignal.timeout(timeout),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (error) {
      lastError = error;
      if (attempt < retries) await sleep(1000 * attempt * 2);
    }
  }
  throw new Error(`Không tải được ${url}: ${lastError?.message ?? lastError}`);
}

async function collectSlugs(source, categories, options, request) {
  const slugs = [];
  const seen = new Set();

  for (const category of categories) {
    let page = 1;
    let pageTotal = 1;
    do {
      const url = source.categoryUrl(category.path, page);
      const html = await request(url);
      const list = source.parseCategoryList(html);
      pageTotal = list.pageTotal || 1;
      for (const item of list.items) {
        if (!seen.has(item.slug)) {
          seen.add(item.slug);
          slugs.push({ slug: item.slug, category: category.slug });
        }
      }
      console.log(`[list] ${category.slug} trang ${page}/${pageTotal}: +${list.items.length} (tổng ${slugs.length})`);
      page++;
      if (page <= pageTotal) await sleep(options.delay);
    } while (page <= pageTotal && (options.maxPages === 0 || page <= options.maxPages));
  }

  return slugs;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const source = xedapSource;
  const request = (url) =>
    politeFetch(url, { timeout: options.timeout, retries: options.retries, userAgent: source.userAgent });

  const categories = options.categories
    ? source.categories.filter((c) => options.categories.includes(c.slug))
    : source.categories;
  if (categories.length === 0) throw new Error('Không có danh mục hợp lệ. Xem lại --categories.');

  console.log(`Nguồn: ${source.id} | Danh mục: ${categories.map((c) => c.slug).join(', ')}`);
  console.log('Đang lấy danh sách sản phẩm...');
  let candidates = await collectSlugs(source, categories, options, request);
  if (options.limit > 0) candidates = candidates.slice(0, options.limit);
  console.log(`Tổng sản phẩm sẽ cào: ${candidates.length}`);
  if (candidates.length) await sleep(options.delay);

  const products = [];
  const failed = [];
  const seenSlugs = new Set();
  const seenSkus = new Set();

  for (let i = 0; i < candidates.length; i++) {
    const { slug, category } = candidates[i];
    const label = `[${i + 1}/${candidates.length}] ${slug}`;
    try {
      const html = await request(source.productUrl(slug));
      const product = source.parseProduct(html, slug);
      if (!product) {
        failed.push({ slug, category, reason: 'không tìm thấy dữ liệu sản phẩm trong trang' });
        console.warn(`${label} -> LỖI: không có dữ liệu`);
        continue;
      }
      product.category_slug = category;

      const errors = validateProduct(product, seenSkus);
      if (seenSlugs.has(product.slug)) errors.push(`slug trùng: ${product.slug}`);
      if (errors.length > 0) {
        failed.push({ slug, category, reason: errors.join('; ') });
        console.warn(`${label} -> BỎ QUA: ${errors.join('; ')}`);
        continue;
      }

      seenSlugs.add(product.slug);
      for (const variant of product.variants) seenSkus.add(variant.sku);
      products.push(product);
      console.log(`${label} -> OK (${product.variants.length} biến thể)`);
    } catch (error) {
      failed.push({ slug, category, reason: error.message });
      console.warn(`${label} -> LỖI: ${error.message}`);
    }
    if (i < candidates.length - 1) await sleep(options.delay);
  }

  const report = {
    meta: {
      source: source.id,
      source_home: source.baseUrl,
      scraped_at: new Date().toISOString(),
      purpose: 'Chỉ dùng cho mục đích học tập (đồ án MBike).',
      categories: categories.map((c) => c.slug),
      total_products: products.length,
      total_variants: products.reduce((sum, p) => sum + p.variants.length, 0),
      failed_count: failed.length,
    },
    products,
    failed,
  };

  await mkdir(path.dirname(options.out), { recursive: true });
  await writeFile(options.out, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  console.log('---------------------------------------------');
  console.log(`Đã ghi: ${options.out}`);
  console.log(`Sản phẩm hợp lệ: ${report.meta.total_products} | Biến thể: ${report.meta.total_variants} | Lỗi/bỏ qua: ${failed.length}`);
  if (failed.length) {
    console.log('Chi tiết lỗi nằm trong trường "failed" của file JSON.');
  }
}

main().catch((error) => {
  console.error('Lỗi scraper:', error.message);
  process.exit(1);
});
