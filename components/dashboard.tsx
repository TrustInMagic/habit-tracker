'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  Activity,
  AlertCircle,
  Award,
  BookOpen,
  Brain,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  CirclePlus,
  Clock3,
  Droplets,
  Dumbbell,
  LoaderCircle,
  Plus,
  RefreshCw,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  addCustomGoal,
  createMonth,
  deleteGoal,
  deleteMonth,
  getMonths,
  updateGoal,
} from '@/app/actions';
import type { GoalRecord, MonthRecord } from '@/lib/types';

type DraftValues = { expected: string; achieved: string };
type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error';
type PendingSave = {
  expected: number;
  achieved: number;
  revision: number;
};

const DEBOUNCE_MS = 850;

function parseDraftNumber(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}


function sortMonths(months: MonthRecord[]) {
  return [...months].sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    const dateDifference = a.createdAt.localeCompare(b.createdAt);
    return dateDifference || a.id.localeCompare(b.id);
  });
}

function calculateGoalProgress(goal: Pick<GoalRecord, 'expected' | 'achieved'>) {
  if (goal.expected <= 0) return 0;
  return Math.round((goal.achieved / goal.expected) * 100);
}

function calculateMonthTotal(goals: GoalRecord[]) {
  if (goals.length === 0) return 0;
  const sum = goals.reduce((total, goal) => {
    if (goal.expected <= 0) return total;
    return total + Math.min((goal.achieved / goal.expected) * 100, 100);
  }, 0);
  return Math.round(sum / goals.length);
}

function goalIcon(name: string) {
  const normalized = name.toLowerCase();
  if (normalized.includes('work')) return BriefcaseBusiness;
  if (normalized.includes('gym') || normalized.includes('exercise')) return Dumbbell;
  if (normalized.includes('shower')) return Droplets;
  if (normalized.includes('read')) return BookOpen;
  if (normalized.includes('meditat')) return Brain;
  return Activity;
}

function ProgressBar({ value, large = false }: { value: number; large?: boolean }) {
  const width = Math.max(0, Math.min(value, 100));
  return (
    <div className={`progress-track${large ? ' progress-track-large' : ''}`}>
      <div
        className={`progress-fill${value >= 100 ? ' progress-fill-complete' : ''}`}
        style={{ width: `${width}%` }}
      />
    </div>
  );
}

function ProgressChart({ months }: { months: MonthRecord[] }) {
  const data = months.map((month) => ({
    label: month.name,
    year: month.year,
    value: calculateMonthTotal(month.goals),
  }));

  if (data.length === 0) {
    return (
      <div className="chart-empty">
        <div className="empty-icon"><TrendingUp size={21} /></div>
        <p>No monthly data yet</p>
        <span>Add your first month to start building your progress history.</span>
      </div>
    );
  }

  const width = 900;
  const height = 250;
  const left = 42;
  const right = 22;
  const top = 20;
  const bottom = 44;
  const innerWidth = width - left - right;
  const innerHeight = height - top - bottom;
  const points = data.map((item, index) => {
    const x = data.length === 1 ? left + innerWidth / 2 : left + (index / (data.length - 1)) * innerWidth;
    const y = top + innerHeight - (Math.max(0, Math.min(item.value, 100)) / 100) * innerHeight;
    return { ...item, x, y };
  });
  const linePoints = points.map((point) => `${point.x},${point.y}`).join(' ');
  const areaPoints = `${left},${top + innerHeight} ${linePoints} ${left + innerWidth},${top + innerHeight}`;
  const gridValues = [0, 25, 50, 75, 100];

  return (
    <div className="chart-wrap">
      <svg className="progress-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Monthly goal progress chart">
        <defs>
          <linearGradient id="progressArea" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#7c73ff" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#7c73ff" stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {gridValues.map((value) => {
          const y = top + innerHeight - (value / 100) * innerHeight;
          return (
            <g key={value}>
              <line x1={left} x2={width - right} y1={y} y2={y} className="chart-gridline" />
              <text x={left - 12} y={y + 4} textAnchor="end" className="chart-axis-label">{value}%</text>
            </g>
          );
        })}
        <polygon points={areaPoints} fill="url(#progressArea)" />
        {points.length > 1 && <polyline points={linePoints} className="chart-line" />}
        {points.map((point, index) => (
          <g key={`${point.label}-${point.year}-${index}`}>
            <circle cx={point.x} cy={point.y} r="9" className="chart-point-halo" />
            <circle cx={point.x} cy={point.y} r="4.5" className="chart-point" />
            <text x={point.x} y={height - 15} textAnchor="middle" className="chart-month-label">
              {point.label.length > 10 ? `${point.label.slice(0, 9)}…` : point.label}
            </text>
          </g>
        ))}
      </svg>
      <div className="chart-legend"><span className="legend-dot" /> Monthly completion average</div>
    </div>
  );
}

function ModalShell({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-heading">
          <div>
            <h2 id="modal-title">{title}</h2>
            <p>{subtitle}</p>
          </div>
          <button type="button" className="icon-button modal-close" onClick={onClose} aria-label="Close dialog">
            <X size={18} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

function GeneralDashboard({
  months,
  onSelectMonth,
  onAddMonth,
}: {
  months: MonthRecord[];
  onSelectMonth: (id: string) => void;
  onAddMonth: () => void;
}) {
  const averageProgress = months.length
    ? Math.round(months.reduce((sum, month) => sum + calculateMonthTotal(month.goals), 0) / months.length)
    : 0;
  const averageGoals = months.length
    ? (months.reduce((sum, month) => sum + month.goals.length, 0) / months.length).toFixed(1)
    : '0';

  return (
    <div className="dashboard-content page-enter">
      <div className="section-intro">
        <div>
          <div className="eyebrow"><span className="eyebrow-dot" /> YOUR PERFORMANCE AT A GLANCE</div>
          <h2>General Dashboard</h2>
          <p>Track consistency, measure progress, and keep your monthly targets in focus.</p>
        </div>
        <button className="button button-primary" onClick={onAddMonth}>
          <Plus size={16} /> Add month
        </button>
      </div>

      <section className="stats-grid" aria-label="Overview statistics">
        <article className="stat-card">
          <div className="stat-topline"><span>Tracked months</span><span className="stat-icon stat-icon-violet"><CalendarDays size={18} /></span></div>
          <div className="stat-value">{months.length}</div>
          <div className="stat-foot">Total monthly records</div>
        </article>
        <article className="stat-card">
          <div className="stat-topline"><span>Average progress</span><span className="stat-icon stat-icon-green"><Award size={18} /></span></div>
          <div className="stat-value">{averageProgress}<small>%</small></div>
          <div className="stat-foot">Across all tracked months</div>
        </article>
        <article className="stat-card">
          <div className="stat-topline"><span>Goals per month</span><span className="stat-icon stat-icon-amber"><Target size={18} /></span></div>
          <div className="stat-value">{averageGoals}</div>
          <div className="stat-foot">Average categories tracked</div>
        </article>
      </section>

      <section className="panel chart-panel">
        <div className="panel-heading">
          <div>
            <div className="panel-kicker">LONG-TERM VIEW</div>
            <h3>Monthly progress</h3>
            <p>Your average completion percentage, month by month.</p>
          </div>
          <div className="chart-period"><span className="chart-period-dot" /> All months</div>
        </div>
        <ProgressChart months={months} />
      </section>

      <section className="months-section">
        <div className="section-heading-row">
          <div>
            <div className="panel-kicker">YOUR TRACKING HISTORY</div>
            <h3>Your months</h3>
          </div>
          <span className="muted-count">{months.length} {months.length === 1 ? 'record' : 'records'}</span>
        </div>

        {months.length === 0 ? (
          <div className="empty-months panel">
            <div className="empty-icon"><CalendarDays size={21} /></div>
            <h4>Your first month starts here</h4>
            <p>Create a month and your seven core goals will be added automatically.</p>
            <button className="button button-primary" onClick={onAddMonth}><Plus size={16} /> Create first month</button>
          </div>
        ) : (
          <div className="month-card-grid">
            {months.map((month) => {
              const total = calculateMonthTotal(month.goals);
              return (
                <button className="month-card" key={month.id} onClick={() => onSelectMonth(month.id)}>
                  <div className="month-card-top">
                    <div className="month-card-icon"><CalendarDays size={17} /></div>
                    <span className="month-card-progress">{total}%</span>
                  </div>
                  <div className="month-card-title">{month.name} <span>{month.year}</span></div>
                  <div className="month-card-meta">{month.goals.length} tracked {month.goals.length === 1 ? 'goal' : 'goals'}</div>
                  <ProgressBar value={total} />
                  <div className="month-card-bottom"><span>Open month</span><ChevronRight size={15} /></div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function MonthDetail({
  month,
  onMonthDelete,
  onOptimisticGoalChange,
  onGoalAdded,
  onGoalDeleted,
}: {
  month: MonthRecord;
  onMonthDelete: () => void;
  onOptimisticGoalChange: (goalId: string, expected: number, achieved: number) => void;
  onGoalAdded: (goal: GoalRecord) => void;
  onGoalDeleted: (goalId: string) => void;
}) {
  const [drafts, setDrafts] = useState<Record<string, DraftValues>>(() =>
    Object.fromEntries(month.goals.map((goal) => [goal.id, {
      expected: String(goal.expected),
      achieved: String(goal.achieved),
    }])) as Record<string, DraftValues>,
  );
  const [saveStates, setSaveStates] = useState<Record<string, SaveStatus>>({});
  const [isAddGoalOpen, setIsAddGoalOpen] = useState(false);
  const [deletingGoalId, setDeletingGoalId] = useState<string | null>(null);
  const [goalActionError, setGoalActionError] = useState('');

  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const latestValues = useRef(new Map<string, PendingSave>());
  const inFlight = useRef(new Set<string>());
  const revisionCounter = useRef(new Map<string, number>());
  const mounted = useRef(true);

  async function persistLatest(goalId: string) {
    if (inFlight.current.has(goalId)) return;
    const payload = latestValues.current.get(goalId);
    if (!payload) return;

    inFlight.current.add(goalId);
    const sentRevision = payload.revision;
    if (mounted.current) {
      setSaveStates((previous) => ({ ...previous, [goalId]: 'saving' }));
    }

    let result: Awaited<ReturnType<typeof updateGoal>> | null = null;
    try {
      result = await updateGoal(goalId, payload.expected, payload.achieved);
    } catch (error) {
      console.error('Goal save request failed:', error);
    }

    inFlight.current.delete(goalId);
    const newest = latestValues.current.get(goalId);

    if (newest?.revision === sentRevision) {
      latestValues.current.delete(goalId);
      if (mounted.current) {
        setSaveStates((previous) => ({
          ...previous,
          [goalId]: result?.success ? 'saved' : 'error',
        }));
        if (result && !result.success) setGoalActionError(result.error);
      }
    }

    // If the user typed again while this request was in flight, write the
    // newest revision after the previous request finishes. Never race writes.
    const next = latestValues.current.get(goalId);
    if (next && next.revision !== sentRevision && !timers.current.has(goalId)) {
      void persistLatest(goalId);
    }
  }

  function queueSave(goalId: string, expected: number, achieved: number, immediate = false) {
    const revision = (revisionCounter.current.get(goalId) ?? 0) + 1;
    revisionCounter.current.set(goalId, revision);
    latestValues.current.set(goalId, { expected, achieved, revision });

    const existingTimer = timers.current.get(goalId);
    if (existingTimer) clearTimeout(existingTimer);
    timers.current.delete(goalId);

    setSaveStates((previous) => ({ ...previous, [goalId]: 'pending' }));

    if (immediate) {
      void persistLatest(goalId);
      return;
    }

    const timer = setTimeout(() => {
      timers.current.delete(goalId);
      void persistLatest(goalId);
    }, DEBOUNCE_MS);
    timers.current.set(goalId, timer);
  }

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      for (const timer of timers.current.values()) clearTimeout(timer);
      timers.current.clear();

      // Save any debounced values when navigating away from this month.
      // Requests already in flight will pick up a newer revision in their
      // completion handler, so no two writes for the same goal race.
      for (const [goalId, payload] of latestValues.current.entries()) {
        if (!inFlight.current.has(goalId)) {
          void updateGoal(goalId, payload.expected, payload.achieved).catch((error) => {
            console.error('Final goal save failed:', error);
          });
        }
      }
    };
  }, []);

  const monthTotal = calculateMonthTotal(month.goals);
  const completedGoals = month.goals.filter((goal) => goal.expected > 0 && goal.achieved >= goal.expected).length;

  function handleInputChange(goal: GoalRecord, field: keyof DraftValues, rawValue: string) {
    const current = drafts[goal.id] ?? {
      expected: String(goal.expected),
      achieved: String(goal.achieved),
    };
    const nextDraft = { ...current, [field]: rawValue };
    setDrafts((previous) => ({ ...previous, [goal.id]: nextDraft }));

    const expected = parseDraftNumber(nextDraft.expected);
    const achieved = parseDraftNumber(nextDraft.achieved);
    if (expected !== null && achieved !== null) {
      onOptimisticGoalChange(goal.id, expected, achieved);
      queueSave(goal.id, expected, achieved);
    }
  }

  function handleInputBlur(goal: GoalRecord, field: keyof DraftValues) {
    const current = drafts[goal.id] ?? {
      expected: String(goal.expected),
      achieved: String(goal.achieved),
    };
    const parsedFieldValue = parseDraftNumber(current[field]) ?? 0;
    const nextDraft = { ...current, [field]: String(parsedFieldValue) };
    setDrafts((previous) => ({ ...previous, [goal.id]: nextDraft }));

    const expected = parseDraftNumber(nextDraft.expected) ?? goal.expected;
    const achieved = parseDraftNumber(nextDraft.achieved) ?? goal.achieved;
    onOptimisticGoalChange(goal.id, expected, achieved);
    queueSave(goal.id, expected, achieved, true);
  }

  async function handleDeleteGoal(goal: GoalRecord) {
    const accepted = window.confirm(`Remove "${goal.name}" from ${month.name} ${month.year}?`);
    if (!accepted) return;

    setDeletingGoalId(goal.id);
    setGoalActionError('');
    try {
      const result = await deleteGoal(goal.id);
      if (!result.success) {
        setGoalActionError(result.error);
        return;
      }
      const timer = timers.current.get(goal.id);
      if (timer) clearTimeout(timer);
      timers.current.delete(goal.id);
      latestValues.current.delete(goal.id);
      onGoalDeleted(goal.id);
    } catch (error) {
      console.error('Delete goal failed:', error);
      setGoalActionError('Could not delete this goal. Try again.');
    } finally {
      setDeletingGoalId(null);
    }
  }

  return (
    <div className="month-detail page-enter">
      <section className="month-hero panel">
        <div className="month-hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot green" /> MONTHLY TRACKER</div>
          <h2>{month.name} <span>{month.year}</span></h2>
          <p>Set your targets, log what you have achieved, and keep your momentum visible.</p>
        </div>
        <div className="month-hero-actions">
          <div className="month-total-box">
            <span>Month completion</span>
            <strong>{monthTotal}<small>%</small></strong>
            <div className="month-total-caption">{completedGoals} of {month.goals.length} goals completed</div>
          </div>
          <button className="button button-primary" onClick={() => setIsAddGoalOpen(true)}>
            <Plus size={16} /> Add goal
          </button>
          <button className="button button-danger" onClick={onMonthDelete} title="Delete this month" aria-label="Delete this month">
            <Trash2 size={17} />
          </button>
        </div>
      </section>

      {goalActionError && (
        <div className="inline-alert" role="alert"><AlertCircle size={16} /><span>{goalActionError}</span><button onClick={() => setGoalActionError('')} aria-label="Dismiss"><X size={15} /></button></div>
      )}

      <section className="panel goals-panel">
        <div className="goals-panel-header">
          <div>
            <div className="panel-kicker">YOUR MONTHLY ROUTINE</div>
            <h3>Goal categories</h3>
          </div>
          <div className="goals-count"><span>{month.goals.length}</span> categories</div>
        </div>

        {month.goals.length === 0 ? (
          <div className="empty-goals">
            <div className="empty-icon"><Target size={21} /></div>
            <h4>No goals in this month</h4>
            <p>Add a custom goal to start tracking this month.</p>
            <button className="button button-primary" onClick={() => setIsAddGoalOpen(true)}><Plus size={16} /> Add first goal</button>
          </div>
        ) : (
          <div className="goal-list">
            {month.goals.map((goal) => {
              const Icon = goalIcon(goal.name);
              const currentDraft = drafts[goal.id] ?? {
                expected: String(goal.expected),
                achieved: String(goal.achieved),
              };
              const expected = parseDraftNumber(currentDraft.expected) ?? goal.expected;
              const achieved = parseDraftNumber(currentDraft.achieved) ?? goal.achieved;
              const progress = calculateGoalProgress({ expected, achieved });
              const status = saveStates[goal.id] ?? 'idle';

              return (
                <article className="goal-row" key={goal.id}>
                  <div className="goal-name-cell">
                    <div className="goal-icon"><Icon size={18} /></div>
                    <div className="goal-name-text">
                      <h4>{goal.name}</h4>
                      <span>Tracked in {goal.unit}</span>
                    </div>
                    <button
                      className="icon-button goal-delete"
                      onClick={() => void handleDeleteGoal(goal)}
                      disabled={deletingGoalId === goal.id}
                      aria-label={`Delete ${goal.name}`}
                      title={`Delete ${goal.name}`}
                    >
                      {deletingGoalId === goal.id ? <LoaderCircle size={16} className="spin" /> : <Trash2 size={16} />}
                    </button>
                  </div>

                  <div className="goal-input-cell">
                    <label htmlFor={`expected-${goal.id}`}>Expected</label>
                    <input
                      id={`expected-${goal.id}`}
                      className="number-input"
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      spellCheck={false}
                      value={currentDraft.expected}
                      onChange={(event) => handleInputChange(goal, 'expected', event.target.value)}
                      onBlur={() => handleInputBlur(goal, 'expected')}
                      aria-label={`Expected ${goal.name}`}
                    />
                  </div>

                  <div className="goal-input-cell">
                    <label htmlFor={`achieved-${goal.id}`}>Achieved</label>
                    <input
                      id={`achieved-${goal.id}`}
                      className="number-input"
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      spellCheck={false}
                      value={currentDraft.achieved}
                      onChange={(event) => handleInputChange(goal, 'achieved', event.target.value)}
                      onBlur={() => handleInputBlur(goal, 'achieved')}
                      aria-label={`Achieved ${goal.name}`}
                    />
                  </div>

                  <div className="goal-progress-cell">
                    <div className="goal-progress-heading">
                      <span>Progress</span>
                      <strong className={progress >= 100 ? 'text-green' : progress >= 70 ? 'text-violet' : 'text-amber'}>{progress}%</strong>
                    </div>
                    <ProgressBar value={progress} />
                    <div className="save-state" aria-live="polite">
                      {status === 'pending' && <><Clock3 size={11} /> Waiting to save</>}
                      {status === 'saving' && <><LoaderCircle size={11} className="spin" /> Saving</>}
                      {status === 'saved' && <><Check size={11} /> Saved</>}
                      {status === 'error' && <><AlertCircle size={11} /> Save failed</>}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        <div className="autosave-note"><CheckCircle2 size={14} /> Changes save automatically after you stop typing. Leaving a field saves immediately.</div>
      </section>

      {isAddGoalOpen && (
        <AddGoalModal
          month={month}
          onClose={() => setIsAddGoalOpen(false)}
          onGoalAdded={(goal) => {
            onGoalAdded(goal);
            setDrafts((previous) => ({
              ...previous,
              [goal.id]: { expected: String(goal.expected), achieved: String(goal.achieved) },
            }));
            setIsAddGoalOpen(false);
          }}
        />
      )}
    </div>
  );
}

function AddGoalModal({
  month,
  onClose,
  onGoalAdded,
}: {
  month: MonthRecord;
  onClose: () => void;
  onGoalAdded: (goal: GoalRecord) => void;
}) {
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('days');
  const [expected, setExpected] = useState('10');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const expectedValue = parseDraftNumber(expected);
    if (!name.trim()) {
      setError('Enter a goal name.');
      return;
    }
    if (expectedValue === null) {
      setError('Enter a valid non-negative target.');
      return;
    }

    setIsSubmitting(true);
    setError('');
    try {
      const result = await addCustomGoal(month.id, name, unit, expectedValue);
      if (!result.success) {
        setError(result.error);
        return;
      }
      onGoalAdded(result.data);
    } catch (submitError) {
      console.error('Add goal request failed:', submitError);
      setError('Could not add this goal. Check the database connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <ModalShell
      title={`Add goal to ${month.name}`}
      subtitle="Create a target that belongs only to this month."
      onClose={onClose}
    >
      <form className="modal-form" onSubmit={handleSubmit}>
        <div className="form-field">
          <label htmlFor="goal-name">Goal name</label>
          <input id="goal-name" autoFocus maxLength={60} placeholder="e.g. Breathwork" value={name} onChange={(event) => setName(event.target.value)} required />
        </div>
        <div className="form-row">
          <div className="form-field">
            <label htmlFor="goal-unit">Unit</label>
            <select id="goal-unit" value={unit} onChange={(event) => setUnit(event.target.value)}>
              <option value="days">Days</option>
              <option value="hours">Hours</option>
              <option value="times">Times</option>
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="goal-expected">Expected target</label>
            <input id="goal-expected" type="text" inputMode="decimal" value={expected} onChange={(event) => setExpected(event.target.value)} required />
          </div>
        </div>
        {error && <div className="form-error"><AlertCircle size={14} /> {error}</div>}
        <div className="modal-actions">
          <button type="button" className="button button-quiet" onClick={onClose} disabled={isSubmitting}>Cancel</button>
          <button type="submit" className="button button-primary" disabled={isSubmitting}>
            {isSubmitting ? <LoaderCircle size={16} className="spin" /> : <Plus size={16} />}
            {isSubmitting ? 'Adding…' : 'Add goal'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export default function Dashboard() {
  const [months, setMonths] = useState<MonthRecord[]>([]);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [databaseError, setDatabaseError] = useState('');
  const [isMonthModalOpen, setIsMonthModalOpen] = useState(false);
  const [newMonthName, setNewMonthName] = useState('');
  const [newMonthYear, setNewMonthYear] = useState(String(new Date().getFullYear()));
  const [monthModalError, setMonthModalError] = useState('');
  const [isCreatingMonth, setIsCreatingMonth] = useState(false);

  const loadData = useCallback(async (manual = false) => {
    if (manual) setIsRefreshing(true);
    else setIsLoading(true);
    setDatabaseError('');

    try {
      const result = await getMonths();
      if (!result.success) {
        setDatabaseError(result.error);
        return;
      }
      setMonths(sortMonths(result.data));
    } catch (error) {
      console.error('Month loading request failed:', error);
      setDatabaseError('Could not reach the database. Check your environment variables and database status.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const activeMonth = useMemo(
    () => months.find((month) => month.id === activeTab),
    [months, activeTab],
  );

  async function handleCreateMonth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newMonthName.trim();
    const year = Number(newMonthYear);
    if (!name) {
      setMonthModalError('Enter a month name.');
      return;
    }

    setIsCreatingMonth(true);
    setMonthModalError('');
    try {
      const result = await createMonth(name, year);
      if (!result.success) {
        setMonthModalError(result.error);
        return;
      }
      setMonths((previous) => sortMonths([...previous, result.data]));
      setNewMonthName('');
      setNewMonthYear(String(new Date().getFullYear()));
      setIsMonthModalOpen(false);
      setActiveTab(result.data.id);
    } catch (error) {
      console.error('Create month request failed:', error);
      setMonthModalError('Could not create this month. Check the database connection and try again.');
    } finally {
      setIsCreatingMonth(false);
    }
  }

  async function handleDeleteMonth() {
    if (!activeMonth) return;
    const accepted = window.confirm(`Delete ${activeMonth.name} ${activeMonth.year} and all of its goals? This cannot be undone.`);
    if (!accepted) return;

    try {
      const result = await deleteMonth(activeMonth.id);
      if (!result.success) {
        window.alert(result.error);
        return;
      }
      setMonths((previous) => previous.filter((month) => month.id !== activeMonth.id));
      setActiveTab('dashboard');
    } catch (error) {
      console.error('Delete month request failed:', error);
      window.alert('Could not delete this month. Try again.');
    }
  }

  function handleOptimisticGoalChange(monthId: string, goalId: string, expected: number, achieved: number) {
    setMonths((previous) => previous.map((month) => {
      if (month.id !== monthId) return month;
      return {
        ...month,
        goals: month.goals.map((goal) => goal.id === goalId ? { ...goal, expected, achieved } : goal),
      };
    }));
  }

  function handleGoalAdded(monthId: string, goal: GoalRecord) {
    setMonths((previous) => previous.map((month) => {
      if (month.id !== monthId) return month;
      return { ...month, goals: [...month.goals, goal].sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id)) };
    }));
  }

  function handleGoalDeleted(monthId: string, goalId: string) {
    setMonths((previous) => previous.map((month) => {
      if (month.id !== monthId) return month;
      return { ...month, goals: month.goals.filter((goal) => goal.id !== goalId) };
    }));
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <button className="brand" onClick={() => setActiveTab('dashboard')} aria-label="Open Apex Goals dashboard">
            <span className="brand-mark"><TrendingUp size={20} strokeWidth={2.2} /></span>
            <span className="brand-copy"><strong>APEX<span>GOALS</span></strong><small>PERSONAL PERFORMANCE TRACKER</small></span>
          </button>
          <div className="topbar-right">
            <div className="system-status"><span className="status-dot" /> <span>Personal workspace</span></div>
            <button className="button button-topbar" onClick={() => { setMonthModalError(''); setIsMonthModalOpen(true); }}>
              <Plus size={16} /> <span>Add month</span>
            </button>
          </div>
        </div>
      </header>

      <div className="app-container">
        <nav className="month-nav" aria-label="Dashboard navigation">
          <button
            className={`nav-tab${activeTab === 'dashboard' ? ' active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            <TrendingUp size={15} /> Overview
          </button>
          <span className="nav-divider" />
          <div className="month-tabs">
            {months.map((month) => (
              <button
                className={`nav-tab month-nav-tab${activeTab === month.id ? ' active' : ''}`}
                key={month.id}
                onClick={() => setActiveTab(month.id)}
              >
                <CalendarDays size={14} />
                <span>{month.name}</span>
                <small>{month.year}</small>
              </button>
            ))}
          </div>
          <div className="nav-spacer" />
          <button className="nav-refresh" onClick={() => void loadData(true)} disabled={isRefreshing || isLoading} title="Refresh data" aria-label="Refresh data">
            <RefreshCw size={14} className={isRefreshing ? 'spin' : ''} />
          </button>
        </nav>

        {databaseError ? (
          <section className="database-error panel" role="alert">
            <div className="database-error-icon"><AlertCircle size={23} /></div>
            <div className="database-error-copy">
              <div className="panel-kicker">DATABASE CONNECTION</div>
              <h2>Could not load your goals</h2>
              <p>{databaseError}</p>
              <div className="database-error-hint">Check that <code>DATABASE_URL</code> and <code>DIRECT_URL</code> are set, then confirm the initial Prisma migration has been applied.</div>
              <button className="button button-primary" onClick={() => void loadData(true)} disabled={isRefreshing}>
                {isRefreshing ? <LoaderCircle size={16} className="spin" /> : <RefreshCw size={16} />}
                Try again
              </button>
            </div>
          </section>
        ) : isLoading ? (
          <div className="loading-state">
            <div className="loading-spinner"><LoaderCircle size={22} /></div>
            <p>Loading your goals…</p>
          </div>
        ) : activeTab === 'dashboard' || !activeMonth ? (
          <GeneralDashboard
            months={months}
            onSelectMonth={setActiveTab}
            onAddMonth={() => { setMonthModalError(''); setIsMonthModalOpen(true); }}
          />
        ) : (
          <MonthDetail
            key={activeMonth.id}
            month={activeMonth}
            onMonthDelete={() => void handleDeleteMonth()}
            onOptimisticGoalChange={(goalId, expected, achieved) => handleOptimisticGoalChange(activeMonth.id, goalId, expected, achieved)}
            onGoalAdded={(goal) => handleGoalAdded(activeMonth.id, goal)}
            onGoalDeleted={(goalId) => handleGoalDeleted(activeMonth.id, goalId)}
          />
        )}

        <footer className="app-footer">
          <span><Sparkles size={13} /> Consistency compounds.</span>
          <span>APEX GOALS <i>·</i> {new Date().getFullYear()}</span>
        </footer>
      </div>

      {isMonthModalOpen && (
        <ModalShell
          title="Track a new month"
          subtitle="Start with your seven core goals. You can customize them anytime."
          onClose={() => { if (!isCreatingMonth) setIsMonthModalOpen(false); }}
        >
          <form className="modal-form" onSubmit={handleCreateMonth}>
            <div className="form-field">
              <label htmlFor="month-name">Month name</label>
              <input id="month-name" autoFocus maxLength={50} placeholder="e.g. January" value={newMonthName} onChange={(event) => setNewMonthName(event.target.value)} required />
            </div>
            <div className="form-field">
              <label htmlFor="month-year">Year</label>
              <input id="month-year" type="number" min="1900" max="2200" step="1" value={newMonthYear} onChange={(event) => setNewMonthYear(event.target.value)} required />
            </div>
            {monthModalError && <div className="form-error"><AlertCircle size={14} /> {monthModalError}</div>}
            <div className="default-goals-note"><CirclePlus size={15} /><span>Work, Gym, Morning exercise, Cold Shower, Read, Meditate morning, and PE will be created.</span></div>
            <div className="modal-actions">
              <button type="button" className="button button-quiet" onClick={() => setIsMonthModalOpen(false)} disabled={isCreatingMonth}>Cancel</button>
              <button type="submit" className="button button-primary" disabled={isCreatingMonth}>
                {isCreatingMonth ? <LoaderCircle size={16} className="spin" /> : <Plus size={16} />}
                {isCreatingMonth ? 'Creating…' : 'Create month'}
              </button>
            </div>
          </form>
        </ModalShell>
      )}
    </main>
  );
}
