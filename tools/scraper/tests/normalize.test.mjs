import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProduct, validateProduct } from '../src/normalize.mjs';
import { parseInfoTable, decodeEntities } from '../src/text.mjs';

const rawProduct = {
  title: 'Xe Đạp Địa Hình MTB MEREC Challenger - Phanh Đĩa, Bánh 27.5 Inches',
  alias: 'xe-dap-dia-hinh-mtb-merec-challenger-phanh-dia-banh-27-5-inches',
  price: 6990000,
  sellPrice: 0,
  dealPrice: 6730000,
  description: '$27',
  shortDescription: '',
  information:
    '<table><tbody><tr><th colspan="2"><h3>Thông tin</h3></th></tr>' +
    '<tr><th>Nh&agrave; sản xuất</th><td>TIANJIN<br />China</td></tr>' +
    '<tr><th>Năm sản xuất</th><td>2024</td></tr></tbody></table>',
  brand: { title: 'MEREC' },
  categories: [{ title: 'Xe đạp', alias: 'xe-dap' }],
  types: [{ title: 'Xe đạp địa hình', alias: 'xe-dap-dia-hinh' }],
  gallery: ['https://api.xedap.vn/products/MEREC/challenger-blackred.jpg', 'https://api.xedap.vn/products/MEREC/challenger-blackred.jpg'],
  thumbnail: 'https://api.xedap.vn/products/MEREC/challenger-blackred.jpg',
  variants: [
    {
      sku: '6918068021605',
      price: 6990000,
      sellPrice: 0,
      dealPrice: 4990000,
      stock: 3,
      images: ['https://api.xedap.vn/products/MEREC/challenger-blackred.jpg'],
      items: [{ title: 'Black/Red' }, { title: 'One size' }],
    },
    {
      sku: '6918068021612',
      price: 6990000,
      sellPrice: 0,
      dealPrice: 0,
      stock: 5,
      images: [],
      items: [{ title: 'Grey/Orange' }, { title: 'M' }],
    },
  ],
};

const options = {
  sourceUrl: 'https://xedap.vn/shop/xe-dap-dia-hinh-mtb-merec-challenger-phanh-dia-banh-27-5-inches/',
  source: 'xedap.vn',
};

test('decodeEntities giải mã entity tiếng Việt và numeric', () => {
  assert.equal(decodeEntities('Nh&agrave; sản xuất &#224; &amp; &quot;ok&quot;'), 'Nhà sản xuất à & "ok"');
});

test('parseInfoTable bóc bảng thông số thành object', () => {
  const specs = parseInfoTable(rawProduct.information);
  assert.deepEqual(specs, { 'Nhà sản xuất': 'TIANJIN China', 'Năm sản xuất': '2024' });
});

test('normalizeProduct map đúng schema Catalog + RAG', () => {
  const product = normalizeProduct(rawProduct, options);

  assert.equal(product.slug, rawProduct.alias);
  assert.equal(product.brand, 'MEREC');
  assert.equal(product.category, 'Xe đạp địa hình');
  assert.equal(product.bike_type, 'mtb');
  assert.equal(product.base_price, 4990000); // giá khuyến mãi thấp nhất
  assert.equal(product.description, 'Thông tin Nhà sản xuất TIANJIN China Năm sản xuất 2024'); // không lấy placeholder "$27"
  assert.equal(product.images.length, 1); // dedupe ảnh
  assert.equal(product.images[0].is_primary, true);
  assert.deepEqual(product.specs, { 'Nhà sản xuất': 'TIANJIN China', 'Năm sản xuất': '2024' });

  const [first, second] = product.variants;
  assert.equal(first.sku, '6918068021605');
  assert.equal(first.price, 6990000);
  assert.equal(first.sale_price, 4990000);
  assert.equal(first.frame_size, null); // "One size" -> null
  assert.equal(first.color, 'Black/Red');
  assert.equal(first.label, 'Black/Red / One size');
  assert.equal(second.sale_price, null); // dealPrice = 0 không phải giảm giá
  assert.equal(second.frame_size, 'M');
  assert.equal(second.color, 'Grey/Orange');
});

test('validateProduct chấp nhận dữ liệu hợp lệ và bắt lỗi giá/sku', () => {
  const product = normalizeProduct(rawProduct, options);
  assert.deepEqual(validateProduct(product, new Set()), []);

  const duplicateSku = validateProduct(product, new Set(['6918068021605']));
  assert.ok(duplicateSku.some((e) => e.includes('sku trùng sản phẩm khác')));

  const badSale = normalizeProduct(
    { ...rawProduct, variants: [{ ...rawProduct.variants[0], dealPrice: 9000000 }] },
    options,
  );
  // dealPrice > price bị bỏ qua -> sale_price null, dữ liệu vẫn hợp lệ
  assert.equal(badSale.variants[0].sale_price, null);
  assert.deepEqual(validateProduct(badSale, new Set()), []);
});

test('bỏ biến thể sku rỗng/"0" và khử trùng sku giữ bản đầy đủ hơn', () => {
  const product = normalizeProduct(
    {
      ...rawProduct,
      variants: [
        { sku: '1001', price: 5000000, stock: 2, items: [{ title: 'Đen' }, { title: 'M' }], images: ['https://img/1.jpg'] },
        { sku: '1001', price: 5000000, stock: 2, items: [{ title: null }, { title: 'M' }], images: [] },
        { sku: '0', price: 5000000, stock: 0, items: [{ title: 'Đỏ' }, { title: 'L' }], images: [] },
        { sku: '', price: 5000000, stock: 0, items: [{ title: 'Trắng' }], images: [] },
      ],
    },
    options,
  );

  assert.equal(product.variants.length, 1);
  assert.equal(product.variants[0].sku, '1001');
  assert.equal(product.variants[0].label, 'Đen / M');
  assert.equal(product.variants[0].color, 'Đen');
  assert.equal(product.variants[0].frame_size, 'M');
  assert.deepEqual(validateProduct(product, new Set()), []);
});

test('mô tả dự phòng được ghép từ dữ liệu cấu trúc khi nguồn thiếu mô tả', () => {
  const product = normalizeProduct(
    {
      ...rawProduct,
      description: '$27',
      shortDescription: '',
      information: '<table><tr><td>Đang cập nhật</td></tr></table>',
    },
    options,
  );
  // information chỉ có 1 ô nên parseInfoTable rỗng và realText vẫn có chữ -> cần trường hợp rỗng hoàn toàn
  const emptyInfo = normalizeProduct(
    { ...rawProduct, description: '$27', shortDescription: '', information: '' },
    options,
  );

  assert.equal(emptyInfo.specs && Object.keys(emptyInfo.specs).length, 0);
  assert.match(emptyInfo.description, /^Xe Đạp Địa Hình MTB MEREC Challenger/);
  assert.match(emptyInfo.description, /của hãng MEREC/);
  assert.match(emptyInfo.description, /thuộc nhóm Xe đạp địa hình/);
  assert.match(emptyInfo.description, /Các phiên bản: Black\/Red \/ One size, Grey\/Orange \/ M\./);
  assert.ok(product.description.length > 0);
  assert.ok(emptyInfo.description.length <= 800);
});

test('bike_type map theo loại xe', () => {
  const road = normalizeProduct({ ...rawProduct, alias: 'xe-dap-dua-a', title: 'Xe đạp đua Road', types: [{ title: 'Xe đạp đua' }] }, options);
  const kids = normalizeProduct({ ...rawProduct, alias: 'xe-dap-tre-em-a', title: 'Xe đạp trẻ em', types: [{ title: 'Xe đạp trẻ em' }] }, options);
  assert.equal(road.bike_type, 'road');
  assert.equal(kids.bike_type, 'kids');
});
