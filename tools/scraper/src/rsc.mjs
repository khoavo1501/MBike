/**
 * Giải mã payload RSC của Next.js App Router (self.__next_f.push([1, "..."]))
 * để lấy dữ liệu sản phẩm/danh sách sản phẩm mà trang render sẵn.
 */

/**
 * Ghép các chunk self.__next_f.push thành một chuỗi text duy nhất.
 * @param {string} html
 * @returns {string}
 */
export function decodeFlight(html) {
  const pattern = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g;
  let match;
  let out = '';
  while ((match = pattern.exec(html)) !== null) {
    try {
      out += JSON.parse(match[1]);
    } catch {
      // Bỏ qua chunk không phải JSON string hợp lệ
    }
  }
  return out;
}

/**
 * Tìm các JSON object đứng sau marker `"state":{"data":` trong payload đã giải mã.
 * @param {string} decoded
 * @returns {unknown[]}
 */
export function extractStateObjects(decoded) {
  const marker = '"state":{"data":';
  const objects = [];
  let pos = 0;

  while ((pos = decoded.indexOf(marker, pos)) !== -1) {
    const start = pos + marker.length;
    if (decoded[start] !== '{') {
      pos = start;
      continue;
    }

    let depth = 0;
    let inString = false;
    let escaped = false;
    let end = -1;

    for (let i = start; i < decoded.length; i++) {
      const ch = decoded[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }

    if (end === -1) break;
    try {
      objects.push(JSON.parse(decoded.slice(start, end)));
    } catch {
      // object không hợp lệ -> bỏ qua
    }
    pos = end;
  }

  return objects;
}

/**
 * Lấy object sản phẩm chi tiết từ HTML trang sản phẩm.
 * @param {string} html
 * @returns {object|null}
 */
export function extractProduct(html) {
  const objects = extractStateObjects(decodeFlight(html));
  return (
    objects.find(
      (obj) =>
        obj &&
        typeof obj === 'object' &&
        !Array.isArray(obj) &&
        typeof obj.alias === 'string' &&
        typeof obj.title === 'string' &&
        Array.isArray(obj.variants),
    ) ?? null
  );
}

/**
 * Lấy danh sách sản phẩm + phân trang từ HTML trang danh mục.
 * @param {string} html
 * @returns {{ items: {slug: string}[], page: number, pageTotal: number, total: number }}
 */
export function extractCategoryList(html) {
  const objects = extractStateObjects(decodeFlight(html));

  // Trang danh mục chứa nhiều object phân trang (danh mục, thương hiệu, sản phẩm...).
  // Chỉ lấy object mà item là sản phẩm: có alias + gallery.
  const isProductItem = (item) =>
    item && typeof item === 'object' && typeof item.alias === 'string' && Array.isArray(item.gallery);

  const candidates = objects
    .filter(
      (obj) =>
        obj &&
        typeof obj === 'object' &&
        Array.isArray(obj.data) &&
        typeof obj.pageTotal === 'number' &&
        typeof obj.total === 'number' &&
        obj.data.some(isProductItem),
    )
    .map((obj) => ({ obj, productCount: obj.data.filter(isProductItem).length }))
    .sort((a, b) => b.productCount - a.productCount);

  const list = candidates[0]?.obj;
  if (!list) {
    return { items: [], page: 1, pageTotal: 1, total: 0 };
  }

  const items = list.data.filter(isProductItem).map((item) => ({ slug: item.alias }));

  return {
    items,
    page: Number(list.page) || 1,
    pageTotal: Number(list.pageTotal) || 1,
    total: Number(list.total) || items.length,
  };
}
