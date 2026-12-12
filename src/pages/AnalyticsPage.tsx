/**
 * Analytics — nutrition, activity and weight over a selectable period.
 * Every series is computed from real logged data; unlogged days render as
 * gaps rather than zeroes so averages aren't visually misleading.
 */
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useStore, selectDailySummary } from '@/store/useStore'
import {
  BalanceChart, BarChart, ChartLegend, DonutChart, LineChart, targetStatus, type Point, type TargetGoal,
} from '@/charts/Charts'
import { BURN_PARTS, balanceLabel, balanceTone } from '@/components/EnergyBalanceCard'
import { Card, EmptyState, Field, Screen, Sheet } from '@/components/ui'
import { InfoIcon, SparkIcon } from '@/components/icons'
import { calculatePeriodStats, generateInsights } from '@/services/insights'
import {
  calculateWeightTrend, calorieAdherence, displayWeight, projectGoalDays, round, workoutSplit,
  calculateFiberTarget, calculateEnergyBalance, type EnergyBalance,
} from '@/utils/calculations'
import {
  addDays, dateRange, daysBetween, formatDate, lastNDays, today,
} from '@/utils/date'
import type { LocalDate } from '@/types'

type Period = '7' | '30' | '90' | 'custom'
type Tab = 'nutrition' | 'activity' | 'weight'

const PERIOD_LABELS: Record<Period, string> = {
  '7': '7 days', '30': '30 days', '90': '3 months', custom: 'Custom',
}

export function AnalyticsPage() {
  const [period, setPeriod] = useState<Period>('7')
  const [tab, setTab] = useState<Tab>('nutrition')
  // Home's "Trend" link opens Analytics on the energy balance chart.
  const [params] = useSearchParams()
  const focus = params.get('focus')
  useEffect(() => {
    if (focus !== 'balance') return
    setTab('nutrition')
    const t = window.setTimeout(() =>
      document.getElementById('energy-balance')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120)
    return () => window.clearTimeout(t)
  }, [focus])
  const [customOpen, setCustomOpen] = useState(false)
  const [custom, setCustom] = useState<{ from: LocalDate; to: LocalDate }>(
    () => ({ from: addDays(today(), -13), to: today() }),
  )

  const state = useStore()
  const profile = useStore((s) => s.profile)!
  const weights = useStore((s) => s.weights)

  const dates = useMemo(() => {
    if (period === 'custom') return dateRange(custom.from, custom.to)
    return lastNDays(Number(period))
  }, [period, custom])

  const days = useMemo(
    () => dates.map((d) => selectDailySummary(state, d)),
    [dates, state],
  )

  const stats = useMemo(() => {
    const inRange = weights.filter((w) => w.date >= dates[0] && w.date <= dates[dates.length - 1])
    return calculatePeriodStats(days, inRange)
  }, [days, weights, dates])

  const insights = useMemo(
    () => generateInsights({ days, weights, profile, today: today() }),
    [days, weights, profile],
  )

  const hasData = days.some((d) => d.hasAnyEntry)
  const labelFor = (d: LocalDate) =>
    dates.length <= 7 ? formatDate(d, 'weekday') : formatDate(d, 'short').replace(' ', ' ')

  return (
    <Screen title="Analytics" width="wide">
      {/* Period selector */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar mb-4 -mx-4 px-4">
        {(Object.keys(PERIOD_LABELS) as Period[]).map((p) => (
          <button
            key={p}
            onClick={() => { setPeriod(p); if (p === 'custom') setCustomOpen(true) }}
            className={period === p ? 'chip-on' : 'chip-off'}
          >
            {p === 'custom' && period === 'custom'
              ? `${formatDate(custom.from)} – ${formatDate(custom.to)}`
              : PERIOD_LABELS[p]}
          </button>
        ))}
      </div>

      {!hasData ? (
        <EmptyState
          icon="📊"
          title="No data for this period"
          body="Log meals, workouts or weight and your trends will appear here. A few days of data makes the charts much more useful."
        />
      ) : (
        <>
          {/* Period summary */}
          <Card className="mb-4">
            <h2 className="text-[14px] font-semibold mb-3">
              {period === 'custom'
                ? `${formatDate(custom.from)} – ${formatDate(custom.to)}`
                : `Last ${PERIOD_LABELS[period]}`}
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-6 gap-y-3.5 gap-x-3">
              <Stat label="Avg calories" value={stats.avgCalories.toLocaleString()} unit="kcal" />
              <Stat label="Avg protein" value={stats.avgProtein} unit="g" />
              <Stat label="Workouts" value={stats.workouts} unit={`· ${stats.workoutMinutes} min`} />
              <Stat label="Avg steps" value={stats.avgSteps.toLocaleString()} />
              <Stat
                label="Days logged"
                value={`${stats.loggedDays}/${stats.totalDays}`}
              />
              <Stat
                label="Weight change"
                value={stats.weightChangeKg === null
                  ? '—'
                  : `${stats.weightChangeKg > 0 ? '+' : ''}${displayWeight(stats.weightChangeKg, profile.units.weight)}`}
                unit={stats.weightChangeKg === null ? '' : profile.units.weight}
              />
            </div>
          </Card>

          <div className="flex gap-1.5 mb-4 lg:max-w-md">
            {([
              ['nutrition', 'Nutrition'], ['activity', 'Activity'], ['weight', 'Weight'],
            ] as Array<[Tab, string]>).map(([t, label]) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`flex-1 ${tab === t ? 'chip-on' : 'chip-off'}`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Charts sit two-up on desktop. */}
          <div className="lg:grid lg:grid-cols-2 lg:gap-x-4 lg:items-start">
            {tab === 'nutrition' && <NutritionTab days={days} labelFor={labelFor} stats={stats} />}
            {tab === 'activity' && <ActivityTab days={days} labelFor={labelFor} stats={stats} />}
            {tab === 'weight' && <WeightTab dates={dates} labelFor={labelFor} />}
          </div>

          {/* Insights */}
          {insights.length > 0 && (
            <>
              <div className="flex items-center gap-2 mt-6 mb-2.5 px-1">
                <SparkIcon size={17} className="text-insight" />
                <h2 className="text-[15px] font-semibold">Insights</h2>
              </div>
              <div className="space-y-2 lg:space-y-0 lg:grid lg:grid-cols-2 lg:gap-3">
                {insights.map((i) => (
                  <Card
                    key={i.id}
                    className={`flex gap-3 py-3 ${i.tone === 'positive' ? 'border-achievement/30 bg-achievement/[0.06]' : ''}`}
                  >
                    <span className="text-[17px] leading-none pt-0.5" aria-hidden="true">{i.icon}</span>
                    <p className="text-[13px] text-muted leading-relaxed flex-1">{i.text}</p>
                  </Card>
                ))}
              </div>
            </>
          )}
        </>
      )}

      <CustomRangeSheet
        open={customOpen}
        value={custom}
        onClose={() => setCustomOpen(false)}
        onApply={(v) => { setCustom(v); setPeriod('custom'); setCustomOpen(false) }}
      />
    </Screen>
  )
}

function Stat({ label, value, unit }: { label: string; value: React.ReactNode; unit?: string }) {
  return (
    <div>
      <p className="text-[11.5px] text-muted mb-0.5">{label}</p>
      <p className="text-[18px] font-bold tabular-nums leading-tight">
        {value}
        {unit && <span className="text-[12px] font-medium text-faint ml-1">{unit}</span>}
      </p>
    </div>
  )
}

function ChartCard({ title, note, children, id }: {
  title: string; note?: string; children: React.ReactNode; id?: string
}) {
  return (
    <Card className="mb-3 scroll-mt-4" id={id}>
      <h3 className="text-[14px] font-semibold mb-3">{title}</h3>
      {children}
      {note && (
        <p className="text-[11.5px] text-faint mt-3 flex items-start gap-1.5 leading-snug">
          <InfoIcon size={13} className="shrink-0 mt-[1px]" />
          <span>{note}</span>
        </p>
      )}
    </Card>
  )
}

/** A nutrient bar chart with its daily target line and a "days on target" count. */
function NutrientChart({ title, color, goal, points, target, average, note, height }: {
  title: string
  color: string
  goal: TargetGoal
  points: Point[]
  target?: number
  average: number
  note: string
  height?: number
}) {
  const logged = points.filter((p) => !p.empty)
  const count = (status: string) => logged.filter((p) => targetStatus(p.value, target, goal) === status).length
  const met = count('met')
  const over = count('over')

  return (
    <ChartCard title={title} note={note}>
      <BarChart points={points} target={target} goal={goal} color={color} unit=" g" height={height} />
      <div className="flex justify-between gap-3 mt-3 pt-3 border-t border-line/70 text-[12px]">
        <span className="text-muted">Average <strong className="text-ink">{average}g</strong>{target ? ` of ${target}g` : ''}</span>
        {target && logged.length > 0 ? (
          goal === 'reach' ? (
            <span className="text-muted">Need met on <strong className="text-ink">{met}</strong> of {logged.length} days</span>
          ) : (
            <span className="text-muted">Over on <strong className="text-ink">{over}</strong> of {logged.length} days</span>
          )
        ) : null}
      </div>
    </ChartCard>
  )
}

/**
 * Daily energy balance (eaten − burned) over the period, with averages, the
 * burn broken into its parts, and the weight change that balance implies
 * next to the weight change actually logged.
 */
function EnergyBalanceCard({ days, labelFor, weightChangeKg }: {
  days: Days; labelFor: LabelFn; weightChangeKg: number | null
}) {
  const profile = useStore((s) => s.profile)!
  const goal = profile.goal.type
  const todayDate = today()

  // Days with no food logged are gaps: counting them would show a huge,
  // meaningless "deficit" for a day the user simply didn't track.
  const rows = days.map((d) => ({
    d, b: d.caloriesConsumed > 0 ? calculateEnergyBalance({ summary: d, profile }) : null,
  }))
  const logged = rows.filter((r): r is { d: Days[number]; b: EnergyBalance } => r.b !== null)
  const points: Point[] = rows.map(({ d, b }) => ({ label: labelFor(d.date), value: b?.net ?? 0, empty: !b }))

  const avg = (f: (b: EnergyBalance) => number) =>
    logged.length ? Math.round(logged.reduce((t, r) => t + f(r.b), 0) / logged.length) : 0
  const totalNet = logged.reduce((t, r) => t + r.b.net, 0)
  const impliedKg = Math.round((totalNet / 7700) * 10) / 10
  const toneColor = (net: number) => {
    const t = balanceTone(net, goal)
    return t === 'good' ? 'rgb(var(--c-success))' : t === 'off' ? 'rgb(var(--c-burn))' : 'rgb(var(--c-brand))'
  }
  const describe = (net: number) =>
    `${net > 0 ? '+' : ''}${Math.round(net).toLocaleString()} kcal ${balanceLabel(net)}`
  const parts = BURN_PARTS.map((p) => ({ ...p, value: avg((b) => b.burned[p.key]) }))
  const avgBurned = avg((b) => b.burned.total)
  const includesToday = logged.some((r) => r.d.date === todayDate)
  const goodWord = goal === 'lose' ? 'deficit' : goal === 'maintain' ? 'near balance' : 'surplus'

  return (
    <ChartCard
      id="energy-balance"
      title="Energy balance"
      note={`Eaten minus burned (resting + digestion + movement + workouts). Bars below the line are a deficit, above a surplus; green means it helps your goal. 7,700 kcal ≈ 1 kg.${includesToday ? ' Today counts only the hours so far.' : ''}`}
    >
      {logged.length === 0 ? (
        <p className="text-[13px] text-muted py-6 text-center">Log some food to see your daily balance.</p>
      ) : (
        <>
          <BalanceChart points={points} colorFor={toneColor} describe={describe} unit="kcal" />

          <div className="grid grid-cols-3 gap-2 mt-3 pt-3 border-t border-line/70 text-center">
            <div>
              <p className="text-[11.5px] text-muted">Avg eaten</p>
              <p className="text-[16px] font-bold tabular-nums">{avg((b) => b.eaten).toLocaleString()}</p>
            </div>
            <div>
              <p className="text-[11.5px] text-muted">Avg burned</p>
              <p className="text-[16px] font-bold tabular-nums">{avgBurned.toLocaleString()}</p>
            </div>
            <div>
              <p className="text-[11.5px] text-muted">Avg {balanceLabel(avg((b) => b.net))}</p>
              <p className="text-[16px] font-bold tabular-nums" style={{ color: toneColor(avg((b) => b.net)) }}>
                {avg((b) => b.net) > 0 ? '+' : ''}{avg((b) => b.net).toLocaleString()}
              </p>
            </div>
          </div>

          <p className="text-[11.5px] text-muted mt-3 mb-1.5">Where the burn comes from (daily average)</p>
          <div className="flex h-2 rounded-full overflow-hidden bg-raised mb-2" aria-hidden="true">
            {parts.map((p) => (
              <div key={p.key} style={{ width: `${(p.value / Math.max(1, avgBurned)) * 100}%`, background: p.color }} />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 mb-3">
            {parts.map((p) => (
              <div key={p.key} className="flex items-center gap-2 text-[12px]">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: p.color }} />
                <span className="text-muted flex-1 truncate">{p.label}</span>
                <span className="tabular-nums font-semibold">{p.value.toLocaleString()}</span>
              </div>
            ))}
          </div>

          <div className="text-[12px] text-muted bg-raised rounded-xl px-3 py-2.5 leading-relaxed">
            Over {logged.length} logged day{logged.length === 1 ? '' : 's'}: a total{' '}
            <strong className="text-ink">{describe(totalNet)}</strong>, which on its own works out to about{' '}
            <strong className="text-ink">{impliedKg > 0 ? '+' : ''}{impliedKg} kg</strong>.
            {weightChangeKg !== null && (
              <> Your logged weight changed by <strong className="text-ink">{weightChangeKg > 0 ? '+' : ''}{weightChangeKg} kg</strong> — day-to-day water shifts make short periods noisy.</>
            )}
            {weightChangeKg === null && <> Log your weight to compare it with what actually happened.</>}
            {' '}Days in a {goodWord}: <strong className="text-ink">{logged.filter((r) => balanceTone(r.b.net, goal) === 'good').length}</strong> of {logged.length}.
          </div>
        </>
      )}
    </ChartCard>
  )
}

type Days = ReturnType<typeof selectDailySummary>[]
type LabelFn = (d: LocalDate) => string
type Stats = ReturnType<typeof calculatePeriodStats>

function NutritionTab({ days, labelFor, stats }: { days: Days; labelFor: LabelFn; stats: Stats }) {
  const calories: Point[] = days.map((d) => ({
    label: labelFor(d.date), value: d.caloriesConsumed, empty: d.caloriesConsumed === 0,
  }))
  const target = days[0]?.calorieTarget ?? 0
  const adherence = calorieAdherence(days)

  const fiberTarget = calculateFiberTarget(target)
  const macroTargets = days[0]?.macroTargets ?? { protein: 0, carbs: 0, fat: 0 }
  const macroPoints = (key: 'protein' | 'carbs' | 'fat' | 'fiber' | 'sugar'): Point[] =>
    days.map((d) => ({
      label: labelFor(d.date), value: Math.round(d.macros[key]), empty: d.caloriesConsumed === 0,
    }))

  const totalMacros = {
    protein: stats.avgProtein, carbs: stats.avgCarbs, fat: stats.avgFat,
  }
  const macroKcal = {
    protein: totalMacros.protein * 4,
    carbs: totalMacros.carbs * 4,
    fat: totalMacros.fat * 9,
  }
  const totalKcal = macroKcal.protein + macroKcal.carbs + macroKcal.fat

  return (
    <>
      <EnergyBalanceCard days={days} labelFor={labelFor} weightChangeKg={stats.weightChangeKg} />

      <ChartCard
        title="Daily calories"
        note={`Dashed line is your target of ${target.toLocaleString()} kcal. Bars above it are shown in orange. Grey bars are days with nothing logged.`}
      >
        <BarChart points={calories} target={target} unit=" kcal" />
        <div className="flex justify-between mt-3 pt-3 border-t border-line/70 text-[12px]">
          <span className="text-muted">Average <strong className="text-ink">{stats.avgCalories.toLocaleString()}</strong> kcal</span>
          <span className="text-muted">Within 10% of target on <strong className="text-ink">{adherence}%</strong> of days</span>
        </div>
      </ChartCard>

      <NutrientChart
        title="Protein" color="protein" goal="reach" points={macroPoints('protein')}
        target={macroTargets.protein} average={stats.avgProtein}
        note={`Dashed line is your daily protein need of ${macroTargets.protein}g. Full-colour bars crossed it; faded bars fell short.`}
      />

      <NutrientChart
        title="Fiber" color="success" goal="reach" points={macroPoints('fiber')}
        target={fiberTarget} average={stats.avgFiber} height={140}
        note={`Guide: about ${fiberTarget}g a day (14g per 1,000 kcal of your calorie target).`}
      />

      <NutrientChart
        title="Carbs" color="carbs" goal="limit" points={macroPoints('carbs')}
        target={macroTargets.carbs} average={stats.avgCarbs} height={140}
        note="Dashed line is your daily carb target. Bars above it are shown in orange."
      />

      <NutrientChart
        title="Fat" color="fat" goal="limit" points={macroPoints('fat')}
        target={macroTargets.fat} average={stats.avgFat} height={140}
        note="Dashed line is your daily fat target. Bars above it are shown in orange."
      />

      <NutrientChart
        title="Sugar" color="insight" goal="limit" points={macroPoints('sugar')}
        average={stats.avgSugar} height={120}
        note="Total sugars, including the natural sugar in fruit and milk, so there is no fixed target line."
      />

      {totalKcal > 0 && (
        <ChartCard title="Where your calories come from">
          <div className="flex items-center gap-5">
            <DonutChart
              slices={[
                { label: 'Protein', value: macroKcal.protein, color: 'rgb(var(--c-protein))' },
                { label: 'Carbs', value: macroKcal.carbs, color: 'rgb(var(--c-carbs))' },
                { label: 'Fat', value: macroKcal.fat, color: 'rgb(var(--c-fat))' },
              ]}
              center={
                <>
                  <span className="text-[17px] font-bold tabular-nums">{Math.round(totalKcal)}</span>
                  <span className="text-[10px] text-faint">avg kcal</span>
                </>
              }
            />
            <div className="flex-1">
              <ChartLegend
                items={[
                  { label: 'Protein', color: 'rgb(var(--c-protein))', value: `${Math.round((macroKcal.protein / totalKcal) * 100)}%` },
                  { label: 'Carbs', color: 'rgb(var(--c-carbs))', value: `${Math.round((macroKcal.carbs / totalKcal) * 100)}%` },
                  { label: 'Fat', color: 'rgb(var(--c-fat))', value: `${Math.round((macroKcal.fat / totalKcal) * 100)}%` },
                ]}
              />
            </div>
          </div>
        </ChartCard>
      )}
    </>
  )
}

function ActivityTab({ days, labelFor, stats }: { days: Days; labelFor: LabelFn; stats: Stats }) {
  const steps: Point[] = days.map((d) => ({
    label: labelFor(d.date), value: d.steps, empty: d.steps === 0,
  }))
  const burned: Point[] = days.map((d) => ({
    label: labelFor(d.date), value: d.caloriesBurned, empty: d.caloriesBurned === 0,
  }))
  const duration: Point[] = days.map((d) => ({
    label: labelFor(d.date),
    value: d.workouts.reduce((s, w) => s + w.durationMin, 0),
    empty: d.workouts.length === 0,
  }))

  const allWorkouts = days.flatMap((d) => d.workouts)
  const split = workoutSplit(allWorkouts)
  const splitTotal = split.strength + split.cardio + split.other
  const stepTarget = days[0]?.stepTarget ?? 0

  return (
    <>
      <ChartCard title="Steps" note={`Dashed line is your daily target of ${stepTarget.toLocaleString()} steps.`}>
        <BarChart points={steps} target={stepTarget} unit=" steps" />
        <p className="text-[12px] text-muted mt-2">
          Average <strong className="text-ink">{stats.avgSteps.toLocaleString()}</strong> steps per day
        </p>
      </ChartCard>

      <ChartCard
        title="Calories burned"
        note="Estimated from logged workouts plus a walking estimate based on your steps."
      >
        <BarChart points={burned} color="burn" unit=" kcal" height={140} />
        <p className="text-[12px] text-muted mt-2">
          Average <strong className="text-ink">~{stats.avgBurned}</strong> kcal per day
        </p>
      </ChartCard>

      <ChartCard title="Workout duration">
        <BarChart points={duration} unit=" min" height={140} />
        <p className="text-[12px] text-muted mt-2">
          <strong className="text-ink">{stats.workouts}</strong> workout{stats.workouts === 1 ? '' : 's'} ·{' '}
          <strong className="text-ink">{stats.workoutMinutes}</strong> minutes total
        </p>
      </ChartCard>

      {splitTotal > 0 && (
        <ChartCard title="Cardio vs strength">
          <div className="flex items-center gap-5">
            <DonutChart
              slices={[
                { label: 'Strength', value: split.strength, color: 'rgb(var(--c-brand))' },
                { label: 'Cardio', value: split.cardio, color: 'rgb(var(--c-burn))' },
                { label: 'Other', value: split.other, color: 'rgb(var(--c-fat))' },
              ].filter((s) => s.value > 0)}
              center={
                <>
                  <span className="text-[17px] font-bold tabular-nums">{splitTotal}</span>
                  <span className="text-[10px] text-faint">exercises</span>
                </>
              }
            />
            <div className="flex-1">
              <ChartLegend
                items={[
                  { label: 'Strength', color: 'rgb(var(--c-brand))', value: String(split.strength) },
                  { label: 'Cardio', color: 'rgb(var(--c-burn))', value: String(split.cardio) },
                  { label: 'Other', color: 'rgb(var(--c-fat))', value: String(split.other) },
                ].filter((i) => i.value !== '0')}
              />
            </div>
          </div>
        </ChartCard>
      )}
    </>
  )
}

function WeightTab({ dates, labelFor }: { dates: LocalDate[]; labelFor: LabelFn }) {
  const profile = useStore((s) => s.profile)!
  const allWeights = useStore((s) => s.weights)
  const unit = profile.units.weight

  const inRange = useMemo(
    () => allWeights
      .filter((w) => w.date >= dates[0] && w.date <= dates[dates.length - 1])
      .sort((a, b) => a.date.localeCompare(b.date)),
    [allWeights, dates],
  )

  const trend = useMemo(() => calculateWeightTrend(inRange), [inRange])
  const allTimeTrend = useMemo(() => calculateWeightTrend(allWeights), [allWeights])

  if (inRange.length === 0) {
    return (
      <EmptyState
        icon="⚖️"
        title="No weight entries in this period"
        body="Log your weight from the + button. A few entries a week is enough to see a reliable trend."
      />
    )
  }

  const points: Point[] = inRange.map((w) => ({
    label: labelFor(w.date), value: displayWeight(w.weightKg, unit),
  }))
  const smoothed: Point[] = trend.smoothed.map((s) => ({
    label: labelFor(s.date), value: displayWeight(s.weightKg, unit),
  }))

  const goal = profile.goal.targetWeightKg
  const daysToGoal = goal && allTimeTrend.current
    ? projectGoalDays(allTimeTrend.current, goal, allTimeTrend.ratePerWeek)
    : null

  return (
    <>
      <ChartCard
        title="Weight trend"
        note="The solid line is a 7-point moving average, which smooths out normal daily fluctuation from food, water and time of day."
      >
        <LineChart
          points={smoothed.length > 1 ? smoothed : points}
          color="fat"
          unit={` ${unit}`}
          decimals={1}
          target={goal ? displayWeight(goal, unit) : undefined}
        />
        <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-line/70">
          <Stat label="Starting" value={displayWeight(trend.start ?? 0, unit)} unit={unit} />
          <Stat label="Current" value={displayWeight(trend.current ?? 0, unit)} unit={unit} />
          <Stat
            label="Change"
            value={`${trend.changeKg > 0 ? '+' : ''}${displayWeight(trend.changeKg, unit)}`}
            unit={unit}
          />
        </div>
      </ChartCard>

      <Card>
        <h3 className="text-[14px] font-semibold mb-3">Progress toward your goal</h3>
        {goal ? (
          <>
            <div className="grid grid-cols-2 gap-3 mb-3">
              <Stat label="Goal weight" value={displayWeight(goal, unit)} unit={unit} />
              <Stat
                label="Trend"
                value={`${allTimeTrend.ratePerWeek > 0 ? '+' : ''}${round(displayWeight(Math.abs(allTimeTrend.ratePerWeek), unit) * Math.sign(allTimeTrend.ratePerWeek || 1), 2)}`}
                unit={`${unit}/week`}
              />
            </div>
            <p className="text-[12.5px] text-muted leading-relaxed">
              {daysToGoal === null
                ? 'Not enough of a consistent trend yet to project a date. Keep logging and this will fill in.'
                : daysToGoal === 0
                  ? 'You are at your goal weight.'
                  : `At your current trend you would reach ${displayWeight(goal, unit)} ${unit} in roughly ${daysToGoal} days (around ${formatDate(addDays(today(), daysToGoal), 'long')}). This is a rough projection, not a promise.`}
            </p>
          </>
        ) : (
          <p className="text-[12.5px] text-muted leading-relaxed">
            You haven't set a goal weight. You can add one from Profile → Goal &amp; targets.
          </p>
        )}
      </Card>
    </>
  )
}

function CustomRangeSheet({ open, value, onClose, onApply }: {
  open: boolean
  value: { from: LocalDate; to: LocalDate }
  onClose: () => void
  onApply: (v: { from: LocalDate; to: LocalDate }) => void
}) {
  const [from, setFrom] = useState(value.from)
  const [to, setTo] = useState(value.to)

  const span = daysBetween(from, to)
  const error = span < 0
    ? 'The start date must come before the end date.'
    : span > 365
      ? 'Choose a range of 365 days or fewer.'
      : null

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Custom range"
      footer={
        <button
          className="btn-primary w-full"
          disabled={error !== null}
          onClick={() => onApply({ from, to })}
        >
          Apply {error === null && `· ${span + 1} days`}
        </button>
      }
    >
      <div className="pb-3">
        <Field label="From">
          <input
            type="date" className="field" value={from} max={today()}
            onChange={(e) => setFrom(e.target.value)}
          />
        </Field>
        <Field label="To" error={error ?? undefined}>
          <input
            type="date" className="field" value={to} max={today()}
            onChange={(e) => setTo(e.target.value)}
          />
        </Field>
        <div className="flex flex-wrap gap-1.5">
          {[
            ['This week', 6], ['Last 14 days', 13], ['Last 60 days', 59],
          ].map(([label, back]) => (
            <button
              key={String(label)}
              className="chip-off"
              onClick={() => { setFrom(addDays(today(), -(back as number))); setTo(today()) }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </Sheet>
  )
}
