import { products } from '../../../data/products.js'

const stock=new Map(products.map((product)=>[product.id,product.stock]))
const reservations=new Map()
let reservationSequence=0

export const mockInventoryStore={
  getStock(productId){const available=stock.get(productId);if(available===undefined)return null;return {product_id:productId,available,reserved:[...reservations.values()].filter((item)=>item.product_id===productId&&item.status==='reserved').reduce((sum,item)=>sum+item.quantity,0)}},
  reserve(productId,quantity=1,reference=null){const available=stock.get(productId);if(available===undefined)throw new Error('Không tìm thấy sản phẩm.');if(!Number.isInteger(quantity)||quantity<1)throw new Error('Số lượng đặt giữ không hợp lệ.');if(quantity>available)throw new Error('Tồn kho không đủ.');stock.set(productId,available-quantity);const reservation={id:`RSV-${++reservationSequence}`,product_id:productId,quantity,reference,status:'reserved'};reservations.set(reservation.id,reservation);return {...reservation,available:available-quantity}},
  release(reservationId){const reservation=reservations.get(reservationId);if(!reservation||reservation.status!=='reserved')throw new Error('Không tìm thấy lượt giữ kho đang hoạt động.');stock.set(reservation.product_id,stock.get(reservation.product_id)+reservation.quantity);const released={...reservation,status:'released'};reservations.set(reservationId,released);return released},
  adjust(productId,delta,reason){const available=stock.get(productId);if(available===undefined)throw new Error('Không tìm thấy sản phẩm.');if(!Number.isInteger(delta)||available+delta<0)throw new Error('Điều chỉnh tồn kho không hợp lệ.');stock.set(productId,available+delta);return {product_id:productId,delta,reason,available:available+delta}},
}
