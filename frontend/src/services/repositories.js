import { catalogRepository } from './api/catalogRepository.js'

// In mock mode, MSW supplies the same HTTP contract used by the live API.
export const catalogService=catalogRepository
