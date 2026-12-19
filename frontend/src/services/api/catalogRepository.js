import client from '../../api/client.js'

const unwrap=(response)=>response.data?.data??response.data
export const catalogRepository={
  async listProducts(filters={}){const {data}=await client.get('/products',{params:{q:filters.q||undefined,type:filters.type&&filters.type!=='Tất cả'?filters.type:undefined,brand:filters.brand&&filters.brand!=='Tất cả'?filters.brand:undefined,sort:filters.sort}});const payload=unwrap({data});return Array.isArray(payload)?payload:payload?.data||[]},
  async getProduct(slug){const {data}=await client.get('/products/'+slug);return unwrap({data})},
  async getCategories(){const {data}=await client.get('/categories');return unwrap({data})},
  async getBrands(){const {data}=await client.get('/brands');return unwrap({data})},
}
