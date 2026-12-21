/**
 * Nguồn dữ liệu: xedap.vn (website bán xe đạp, Việt Nam).
 * Chỉ cào trang công khai, có throttle; dữ liệu dùng cho mục đích học tập.
 */

import { extractCategoryList, extractProduct } from '../rsc.mjs';
import { normalizeProduct } from '../normalize.mjs';

export const xedapSource = {
  id: 'xedap.vn',
  baseUrl: 'https://xedap.vn',
  userAgent: 'MBikeLearningScraper/1.0 (do an hoc tap; lien he nhom qua repo)',
  // Các danh mục xe đạp (không gồm phụ kiện)
  categories: [
    { slug: 'xe-dap-dia-hinh', path: '/shop/xe-dap/xe-dap-dia-hinh/' },
    { slug: 'xe-dap-dua', path: '/shop/xe-dap/xe-dap-dua/' },
    { slug: 'xe-dap-nu', path: '/shop/xe-dap/xe-dap-nu/' },
    { slug: 'xe-dap-the-thao-duong-pho', path: '/shop/xe-dap/xe-dap-the-thao-duong-pho/' },
    { slug: 'xe-dap-tre-em', path: '/shop/xe-dap/xe-dap-tre-em/' },
  ],

  /** URL trang danh mục theo trang: /page/1/ giữ nguyên, trang >= 2 thêm /page/N/ */
  categoryUrl(path, page) {
    const base = `${this.baseUrl}${path}`;
    return page <= 1 ? base : `${base}page/${page}/`;
  },

  productUrl(slug) {
    return `${this.baseUrl}/shop/${slug}/`;
  },

  parseCategoryList(html) {
    return extractCategoryList(html);
  },

  parseProduct(html, slug) {
    const raw = extractProduct(html);
    if (!raw) return null;
    return normalizeProduct(raw, { sourceUrl: this.productUrl(slug), source: this.id });
  },
};
