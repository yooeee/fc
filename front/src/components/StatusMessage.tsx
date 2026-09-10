type StatusMessageProps = {
  type: 'loading' | 'error' | 'empty'
  message: string
  onRetry?: () => void
}

export default function StatusMessage({ type, message, onRetry }: StatusMessageProps) {
  return (
    <div className={`status-message status-${type}`}>
      {type === 'loading' && <span className="loader" aria-hidden="true" />}
      <p>{message}</p>
      {type === 'error' && onRetry && (
        <button className="text-button" type="button" onClick={onRetry}>
          다시 시도 ↗
        </button>
      )}
    </div>
  )
}
