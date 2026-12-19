import { mockRepository } from './mock/repository.js'
import { catalogRepository } from './api/catalogRepository.js'

const useApi=import.meta.env.VITE_DATA_SOURCE==='api'
export const catalogService=useApi?catalogRepository:mockRepository
export { mockRepository }
