import { AlertCircle, Inbox } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from './ui/alert.jsx'
import { Button } from './ui/button.jsx'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from './ui/empty.jsx'
import { Spinner } from './ui/spinner.jsx'

export function LoadingState({ message = 'Dang tai du lieu...', className = '' }) {
  return (
    <div role="status" aria-live="polite" className={`flex items-center justify-center gap-3 py-12 text-muted-foreground ${className}`}>
      <Spinner />
      <span>{message}</span>
    </div>
  )
}

export function ErrorState({
  title = 'Khong the tai du lieu',
  message = 'Da xay ra loi. Vui long thu lai.',
  onRetry,
  className = '',
}) {
  return (
    <Alert variant="destructive" className={className}>
      <AlertCircle />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>{message}</span>
        {onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Thu lai</Button>}
      </AlertDescription>
    </Alert>
  )
}

export function EmptyState({
  title = 'Chua co du lieu',
  description,
  icon: Icon = Inbox,
  action,
  className = '',
}) {
  return (
    <Empty className={`min-h-64 border bg-background ${className}`}>
      <EmptyHeader>
        <EmptyMedia variant="icon"><Icon /></EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {action}
    </Empty>
  )
}
