/**
 * Home's headline: the day's net calories — food eaten minus everything the
 * body burned (sleep, awake rest, daily life, digestion and workouts) — with
 * the two sides shown underneath as bars, and the burn broken into its parts.
 */
import type { DailySummary, GoalType, UserProfile } from '@/types'
import {
  LIFESTYLE_LABELS, calculateEnergyBalance, defaultLifestyle,
} from '@/utils/calculations'
import { Card } from './ui'
import { ChevronRight } from './icons'

export const BURN_PARTS = [
  { key: 'sleep', label: 'Sleep', color: 'rgb(var(--c-insight))' },
  { key: 'resting', label: 'Awake at rest', color: 'rgb(var(--c-brand))' },
  { key: 'dailyLife', label: 'Daily life', color: 'rgb(var(--c-protein))' },
  { key: 'digestion', label: 'Digestion', color: 'rgb(var(--c-fat))' },
  { key: 'workouts', label: 'Workouts', color: 'rgb(var(--c-burn))' },
] as const

/** Whether a balance moves toward the user's goal, for colouring it. */
export function balanceTone(net: number, goal: GoalType): 'good' | 'off' | 'neutral' {
  if (goal === 'lose') return net < 0 ? 'good' : 'off'
  if (goal === 'gain' || goal === 'build_muscle') return net > 0 ? 'good' : 'off'
  return Math.abs(net) <= 250 ? 'good' : 'neutral'
}

export function balanceLabel(net: number): string {
  if (Math.abs(net) < 25) return 'balanced'
  return net < 0 ? 'deficit' : 'surplus'
}

/** "+300" / "−1,614" with a true minus sign. */
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString()}`

const TONE = {
  good: { text: 'text-success', pill: 'bg-success/15 text-success' },
  off: { text: 'text-burn', pill: 'bg-burn/15 text-burn' },
  neutral: { text: 'text-ink', pill: 'bg-raised text-muted' },
} as const

export function EnergyBalanceCard({ summary, profile, isToday, onOpenTrend, onAddSteps, onEditRoutine }: {
  summary: DailySummary
  profile: UserProfile
  isToday: boolean
  onOpenTrend?: () => void
  onAddSteps?: () => void
  /** Opens the settings for sleep times and daily routine. */
  onEditRoutine?: () => void
}) {
  const b = calculateEnergyBalance({ summary, profile })
  const tone = TONE[balanceTone(b.net, profile.goal.type)]
  // Both bars share one scale so their lengths can be compared directly.
  const scale = Math.max(1, b.eaten, b.burned.total)
  const leftToEat = summary.calorieTarget - b.eaten

  return (
    <Card className="mb-3 pt-4">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-[15px] font-semibold">Net calories</h2>
          <p className="text-[12px] text-faint">{isToday ? 'Today so far · eaten − burned' : 'Eaten − burned'}</p>
        </div>
        {onOpenTrend && (
          <button
            onClick={onOpenTrend}
            className="flex items-center gap-0.5 text-[12.5px] font-semibold text-brand px-1 -mr-1 min-h-[32px] focusable rounded-lg"
          >
            Trend <ChevronRight size={15} />
          </button>
        )}
      </div>

      {/* The headline number. */}
      <div className="text-center py-4">
        <p className={`text-[46px] font-bold tabular-nums leading-none tracking-tight ${tone.text}`}>
          {b.net > 0 ? '+' : b.net < 0 ? '−' : ''}{Math.abs(b.net).toLocaleString()}
          <span className="text-[16px] font-semibold text-faint ml-1.5">kcal</span>
        </p>
        <span className={`inline-block text-[12px] font-semibold mt-2.5 px-2.5 py-1 rounded-full capitalize ${tone.pill}`}>
          {balanceLabel(b.net)}
        </span>
      </div>

      {/* Input and burn, on one scale. */}
      <div className="space-y-2.5">
        <div>
          <div className="flex items-baseline justify-between mb-1">
            <span className="text-[13px] font-medium">Eaten</span>
            <span className="text-[15px] font-bold tabular-nums">
              {b.eaten.toLocaleString()} <span className="text-[11.5px] font-medium text-faint">kcal</span>
            </span>
          </div>
          <div className="h-3 rounded-full bg-raised overflow-hidden">
            <div
              className="h-full rounded-full grad-primary transition-[width] duration-500"
              style={{ width: `${(b.eaten / scale) * 100}%` }}
            />
          </div>
        </div>

        <div>
          <div className="flex items-baseline justify-between mb-1">
            <span className="text-[13px] font-medium">Burned</span>
            <span className="text-[15px] font-bold tabular-nums">
              {b.burned.total.toLocaleString()} <span className="text-[11.5px] font-medium text-faint">kcal</span>
            </span>
          </div>
          <div className="h-3 rounded-full bg-raised overflow-hidden flex" aria-hidden="true">
            {BURN_PARTS.map((p) => (
              <div
                key={p.key}
                className="h-full transition-[width] duration-500"
                style={{ width: `${(b.burned[p.key] / scale) * 100}%`, background: p.color }}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-1 mt-3">
        {BURN_PARTS.map((p) => (
          <div key={p.key} className="flex items-center gap-2 text-[12px]">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: p.color }} />
            <span className="text-muted flex-1 truncate">{p.label}</span>
            <span className="tabular-nums font-semibold">{b.burned[p.key].toLocaleString()}</span>
          </div>
        ))}
      </div>

      <div className="mt-3 pt-2.5 border-t border-line/70 text-[11.5px] text-faint leading-snug space-y-1">
        <p>
          Food target {summary.calorieTarget.toLocaleString()} kcal ·{' '}
          {leftToEat >= 0
            ? <>{leftToEat.toLocaleString()} left to eat</>
            : <>{Math.abs(leftToEat).toLocaleString()} over</>}
        </p>
        {isToday && (
          <p>
            By midnight you'll burn about <strong className="text-muted">{b.fullDayBurn.toLocaleString()} kcal</strong>, so
            the day ends near{' '}
            <strong className="text-muted">
              {signed(b.eaten - b.fullDayBurn)} kcal
            </strong>{' '}
            if you eat nothing more.
          </p>
        )}
        <p>
          Based on {b.sleepHours} h of sleep and your “{LIFESTYLE_LABELS[profile.lifestyle ?? defaultLifestyle(profile.activityLevel)].title}” routine
          {b.burned.dailyLifeFromSteps ? ', plus your logged steps' : ''}.{' '}
          {onEditRoutine && (
            <button onClick={onEditRoutine} className="text-brand font-semibold focusable rounded">Change</button>
          )}
        </p>
        {!b.burned.dailyLifeFromSteps && onAddSteps && (
          <p>
            <button onClick={onAddSteps} className="text-brand font-semibold focusable rounded">Add your steps</button>{' '}
            to replace the typical walking for your routine.
          </p>
        )}
        <p>Burn figures are estimates from your height, weight, age and sex.</p>
      </div>
    </Card>
  )
}
