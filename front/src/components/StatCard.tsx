type StatCardProps = {
  label: string
  value: string
  detail?: string
  accent?: boolean
}

export default function StatCard({ label, value, detail, accent = false }: StatCardProps) {
  return (
    <div className={`stat-card ${accent ? 'stat-card-accent' : ''}`}>
      <span className="stat-label">{label}</span>
      <strong>{value}</strong>
      {detail && <span className="stat-detail">{detail}</span>}
    </div>
  )
}
