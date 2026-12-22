import {
  Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Line, LineChart,
  ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'

const axisTick = { fontSize: 11, fill: '#5b6b7a' }
const legendText = { color: '#34445a' }
const formatLegend = (value) => <span style={legendText}>{value}</span>

const tooltipStyle = {
  border: '1px solid #e2e8f0', borderRadius: 12, boxShadow: '0 10px 30px rgba(15,23,42,.10)',
  fontSize: 12, padding: '8px 12px',
}

function ChartFrame({ label, children }) {
  return <div role="img" aria-label={label}>{children}</div>
}

function ChartEmpty({ children }) {
  return <p className="ds-chart-empty">{children}</p>
}

export function TrendChart({ data, ariaLabel = 'Tren kasus dan penyelesaian tujuh hari terakhir' }) {
  if (!data?.length) return <ChartEmpty>Tidak ada data tren pada rentang ini.</ChartEmpty>
  return (
    <ChartFrame label={ariaLabel}>
      <ResponsiveContainer width="100%" height={270}>
        <LineChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
          <CartesianGrid stroke="#edf1f6" vertical={false} />
          <XAxis dataKey="label" tick={axisTick} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={tooltipStyle} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} formatter={formatLegend} />
          <Line name="Kasus" type="monotone" dataKey="total" stroke="#2e868c" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 5 }} />
          <Line name="Selesai" type="monotone" dataKey="close" stroke="#1b2c57" strokeWidth={2.5} dot={{ r: 2.5 }} />
        </LineChart>
      </ResponsiveContainer>
    </ChartFrame>
  )
}

export function StatusPilarChart({ data, ariaLabel = 'Komposisi status kasus per pilar' }) {
  if (!data?.length) return <ChartEmpty>Tidak ada data pilar pada tanggal ini.</ChartEmpty>
  return (
    <ChartFrame label={ariaLabel}>
      <ResponsiveContainer width="100%" height={270}>
        <BarChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
          <CartesianGrid stroke="#edf1f6" vertical={false} />
          <XAxis dataKey="short" tick={axisTick} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={tooltipStyle} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} formatter={formatLegend} />
          <Bar name="Open" dataKey="open" stackId="a" fill="#c22a26" radius={[0, 0, 0, 0]} />
          <Bar name="Progress" dataKey="progress" stackId="a" fill="#a86f09" />
          <Bar name="Close" dataKey="close" stackId="a" fill="#2e868c" radius={[5, 5, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  )
}

export function CompletionChart({ data, ariaLabel = 'Persentase penyelesaian PICA per pilar dibanding target 80 persen' }) {
  if (!data?.length) return <ChartEmpty>Tidak ada data penyelesaian pada tanggal ini.</ChartEmpty>
  const rows = data.map((p) => ({
    nama: p.nama.replace(' / PRODUCTIVITY', '').replace(' / SAFETY', ''),
    completion: p.completion == null ? 0 : Math.round(p.completion * 100),
    tampil: p.completion == null ? '—' : `${Math.round(p.completion * 100)}%`,
    warna: p.warna,
    kosong: p.completion == null,
  }))
  return (
    <ChartFrame label={ariaLabel}>
      <ResponsiveContainer width="100%" height={270}>
        <BarChart data={rows} layout="vertical" margin={{ top: 26, right: 42, left: 12, bottom: 0 }}>
          <CartesianGrid stroke="#edf1f6" horizontal={false} />
          <XAxis type="number" domain={[0, 100]} unit="%" tick={axisTick} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="nama" width={112} tick={{ fontSize: 11, fill: '#4a5568' }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={tooltipStyle} formatter={(v, n, p) => [p.payload.kosong ? '—' : `${v}%`, 'Completion']} />
          <ReferenceLine x={80} stroke="#c8a52b" strokeDasharray="5 4" label={{ value: 'Target 80%', position: 'top', fill: '#8a6c10', fontSize: 11 }} />
          <Bar dataKey="completion" radius={[0, 6, 6, 0]} barSize={17}>
            {rows.map((r) => <Cell key={r.nama} fill={r.kosong ? '#d9dee7' : r.warna} />)}
            <LabelList dataKey="tampil" position="right" style={{ fontSize: 11, fill: '#52677b' }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  )
}

export function DowntimeChart({ data, ariaLabel = 'Total downtime dalam menit per line' }) {
  if (!data?.length) return <ChartEmpty>Tidak ada downtime pada filter ini.</ChartEmpty>
  return (
    <ChartFrame label={ariaLabel}>
      <ResponsiveContainer width="100%" height={270}>
        <BarChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
          <CartesianGrid stroke="#edf1f6" vertical={false} />
          <XAxis dataKey="line" tick={axisTick} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={tooltipStyle} formatter={(v) => [`${v} menit`, 'Downtime']} />
          <Bar dataKey="menit" fill="#a62e2e" radius={[6, 6, 0, 0]} barSize={38} />
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  )
}
