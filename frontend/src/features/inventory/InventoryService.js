import client from '../../api/client.js'

export const InventoryService={
  async getStock(productId){const response=await client.get(`/inventory/${encodeURIComponent(productId)}`);return response.data?.data??response.data},
  async reserve(productId,quantity=1,reference=null){const response=await client.post('/inventory/reservations',{product_id:productId,quantity,reference});return response.data?.data??response.data},
  async release(reservationId){const response=await client.post(`/inventory/reservations/${encodeURIComponent(reservationId)}/release`);return response.data?.data??response.data},
  async adjust(productId,delta,reason='manual adjustment'){const response=await client.post('/inventory/adjustments',{product_id:productId,delta,reason});return response.data?.data??response.data},
}
