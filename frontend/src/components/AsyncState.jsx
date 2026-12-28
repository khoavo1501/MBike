import { AlertCircle, Inbox } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from './ui/alert.jsx'
import { Button } from './ui/button.jsx'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from './ui/empty.jsx'
import { Spinner } from './ui/spinner.jsx'

export function LoadingState({ message = '\u0110ang t\u1ea3i d\u1eef li\u1ec7u...', className = '' }) {
  return (
    <div role="status" aria-live="polite" className={`flex items-center justify-center gap-3 py-12 text-muted-foreground ${className}`}>
      <Spinner />
      <span>{message}</span>
    </div>
  )
}

export function ErrorState({
  title = 'Kh\u00f4ng th\u1ec3 t\u1ea3i d\u1eef li\u1ec7u',
  message = '\u0110\u00e3 x\u1ea3y ra l\u1ed7i. Vui l\u00f2ng th\u1eed l\u1ea1i.',
  onRetry,
  className = '',
}) {
  return (
    <Alert variant="destructive" className={className}>
      <AlertCircle />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>{message}</span>
        {onRetry && <Button variant="outline" size="sm" onClick={onRetry}>{'Th\u1eed l\u1ea1i'}</Button>}
      </AlertDescription>
    </Alert>
  )
}

export function EmptyState({
  title = 'Ch\u01b0a c\u00f3 d\u1eef li\u1ec7u',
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
