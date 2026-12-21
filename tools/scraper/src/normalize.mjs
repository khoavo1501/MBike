/**
 * Chuẩn hóa dữ liệu sản phẩm cào được về schema dùng cho Catalog + RAG.
 * Xem tools/scraper/README.md để biết schema đầu ra.
 */

import { parseInfoTable, stripHtml, truncate } from './text.mjs';

const BIKE_TYPE_RULES = [
  [/địa hình|mtb|mountain/i, 'mtb'],
  [/đua|road|đường trường/i, 'road'],
  [/touring|phượt/i, 'touring'],
  [/gấp|folding/i, 'folding'],
  [/trẻ em|youth|kids|thiếu nhi/i, 'kids'],
  [/nữ|đường phố|thể thao|city|thành phố/i, 'city'],
];

const SIZE_PATTERN = /^(one\s*size|free\s*size|xxs|xs|s|m|l|xl|xxl|xxxl|\d{2,3}\s*(cm)?)$/i;
const PLACEHOLDER_PATTERN = /^\$\d+$/;

function toPrice(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
}

/** Giá khuyến mãi hợp lệ nhỏ nhất (nếu có), ngược lại null. */
function pickSalePrice(price, ...candidates) {
  const valid = candidates.map(toPrice).filter((p) => p > 0 && p < price);
  return valid.length ? Math.min(...valid) : null;
}

function uniqueImages(urls) {
  const seen = new Set();
  const result = [];
  for (const url of urls ?? []) {
    if (typeof url !== 'string') continue;
    const clean = url.trim();
    if (!/^https?:\/\//i.test(clean) || seen.has(clean)) continue;
    seen.add(clean);
    result.push(clean);
  }
  return result;
}

function mapBikeType(text) {
  for (const [pattern, type] of BIKE_TYPE_RULES) {
    if (pattern.test(text)) return type;
  }
  return 'city';
}

function splitVariantItems(items) {
  let frameSize = null;
  const colors = [];
  for (const item of items ?? []) {
    const title = String(item?.title ?? '').trim();
    if (!title) continue;
    if (SIZE_PATTERN.test(title)) {
      if (!/^one\s*size$/i.test(title)) frameSize = title;
    } else {
      colors.push(title);
    }
  }
  return { frameSize, color: colors.length ? colors.join(' / ') : null };
}

function realText(value) {
  if (typeof value !== 'string') return '';
  const text = stripHtml(value);
  if (!text || PLACEHOLDER_PATTERN.test(text)) return '';
  return truncate(text, 800);
}

/**
 * @param {object} raw Object sản phẩm thô lấy từ payload trang xedap.vn
 * @param {{ sourceUrl?: string, source?: string }} [options]
 */
export function normalizeProduct(raw, options = {}) {
  const title = String(raw.title ?? raw.fullName ?? '').trim();
  const slug = String(raw.alias ?? '').trim();
  const types = Array.isArray(raw.types) ? raw.types : [];
  const categories = Array.isArray(raw.categories) ? raw.categories : [];

  const category = types[0]?.title ?? categories[0]?.title ?? null;
  const typeText = types.map((t) => `${t?.title ?? ''} ${t?.alias ?? ''}`).join(' ');

  const productImages = uniqueImages(raw.gallery);
  if (productImages.length === 0) {
    const thumb = uniqueImages([raw.thumbnail]);
    productImages.push(...thumb);
  }

  // Nguồn có 2 dạng rác:
  // - biến thể hết hàng mang sku "0" hoặc rỗng -> bỏ;
  // - biến thể bị lặp lại cùng sku, trong đó một bản thiếu nhãn thuộc tính -> giữ bản đầy đủ hơn.
  const variantsBySku = new Map();
  for (const variant of Array.isArray(raw.variants) ? raw.variants : []) {
    const sku = String(variant?.sku ?? '').trim();
    if (!sku || sku === '0') continue;

    const itemTitles = (variant.items ?? [])
      .map((item) => String(item?.title ?? '').trim())
      .filter(Boolean);
    const price = toPrice(variant.price ?? raw.price);
    const salePrice = pickSalePrice(price, variant.sellPrice, variant.dealPrice);
    const { frameSize, color } = splitVariantItems(variant.items);

    const normalized = {
      sku,
      frame_size: frameSize,
      color,
      label: itemTitles.join(' / ') || null,
      price,
      sale_price: salePrice,
      stock: Number.isFinite(Number(variant.stock)) ? Math.max(0, Number(variant.stock)) : 0,
      images: uniqueImages(variant.images),
    };

    const existing = variantsBySku.get(sku);
    if (!existing) {
      variantsBySku.set(sku, normalized);
      continue;
    }
    const richness = (v) => (v.label ? v.label.split(' / ').length : 0) + (v.images.length > 0 ? 1 : 0);
    if (richness(normalized) > richness(existing)) variantsBySku.set(sku, normalized);
    else if (richness(normalized) === richness(existing) && (normalized.stock > 0) !== (existing.stock > 0) && normalized.stock > 0) {
      variantsBySku.set(sku, normalized);
    }
  }
  const variants = [...variantsBySku.values()];

  const effectivePrices = variants
    .map((v) => v.sale_price ?? v.price)
    .filter((p) => p > 0);
  const basePrice = effectivePrices.length
    ? Math.min(...effectivePrices)
    : (pickSalePrice(toPrice(raw.price), raw.sellPrice, raw.dealPrice) ?? toPrice(raw.price));

  const brand = String(raw.brand?.title ?? '').trim() || null;
  let description =
    realText(raw.shortDescription) || realText(raw.description) || realText(raw.information);
  if (!description) {
    // Nhiều sản phẩm nguồn không có mô tả: ghép câu mô tả từ dữ liệu cấu trúc để RAG vẫn có ngữ cảnh.
    const labels = variants.map((v) => v.label).filter(Boolean);
    const parts = [title];
    if (brand) parts.push(`của hãng ${brand}`);
    if (category) parts.push(`thuộc nhóm ${category}`);
    let fallback = `${parts.join(' ')}.`;
    if (labels.length) fallback += ` Các phiên bản: ${labels.slice(0, 12).join(', ')}.`;
    description = truncate(fallback, 800);
  }

  return {
    name: title,
    slug,
    brand,
    category,
    bike_type: mapBikeType(`${typeText} ${title}`),
    base_price: basePrice,
    description,
    specs: parseInfoTable(raw.information),
    source_url: options.sourceUrl ?? null,
    source: options.source ?? 'xedap.vn',
    images: productImages.map((url, index) => ({ url, is_primary: index === 0 })),
    variants,
  };
}

/**
 * Kiểm tra dữ liệu sau chuẩn hóa. Trả về mảng lỗi (rỗng = hợp lệ).
 * @param {object} product
 * @param {Set<string>} [seenSkus] SKU đã gặp ở sản phẩm khác (dùng để phát hiện trùng)
 * @returns {string[]}
 */
export function validateProduct(product, seenSkus = new Set()) {
  const errors = [];

  if (!product.name) errors.push('thiếu name');
  if (!product.slug) errors.push('thiếu slug');
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.slug ?? '')) errors.push(`slug không hợp lệ: ${product.slug}`);
  if (!Number.isInteger(product.base_price) || product.base_price < 0) errors.push('base_price không hợp lệ');
  if (!Array.isArray(product.variants) || product.variants.length === 0) errors.push('không có biến thể');

  const localSkus = new Set();
  for (const variant of product.variants ?? []) {
    if (!variant.sku) errors.push('biến thể thiếu sku');
    if (variant.sku && localSkus.has(variant.sku)) errors.push(`sku trùng trong sản phẩm: ${variant.sku}`);
    if (variant.sku && seenSkus.has(variant.sku)) errors.push(`sku trùng sản phẩm khác: ${variant.sku}`);
    if (variant.sku) localSkus.add(variant.sku);
    if (!Number.isInteger(variant.price) || variant.price < 0) errors.push(`giá không hợp lệ (${variant.sku})`);
    if (variant.sale_price !== null && (variant.sale_price < 0 || variant.sale_price > variant.price)) {
      errors.push(`sale_price không hợp lệ (${variant.sku})`);
    }
  }

  return errors;
}
