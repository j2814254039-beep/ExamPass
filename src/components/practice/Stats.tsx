const roundStatKinds: Record<string, string> = {已答:'answered',答对:'correct',答错:'wrong',待判定:'pending',正确率:'rate'}

export function Stats({ values, round = false }: { values: Record<string, string | number>; round?: boolean }) {
  return (
    <dl className={round ? "study-stats round-stats" : "study-stats"} aria-label={round ? "本轮答题统计" : undefined}>
      {Object.entries(values).map(([label, value]) => (
        <div key={label} data-stat={round ? roundStatKinds[label] : undefined}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
