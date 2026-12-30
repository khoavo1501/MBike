import InventoryReadPage from '../../inventory/pages/InventoryReadPage.jsx'
import StaffOrdersPage from './StaffOrdersPage.jsx'

export default function OperationsWorkspacePage({ resource, role }) {
  if (resource === 'orders') return <StaffOrdersPage role={role} />
  if (resource === 'inventory') return <InventoryReadPage role={role} />
  return null
}
