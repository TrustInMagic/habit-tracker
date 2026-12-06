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
      <style jsx global>{`
        /* Slightly smaller sizing than the previous version. Only presentation changes. */
        .app-shell {
          font-size: 13.44px;
        }

        .app-shell .topbar-inner,
        .app-shell .app-container {
          width: min(1296px, calc(100% - 69.12px));
        }

        .app-shell .topbar-inner {
          min-height: 75.84px;
        }

        .app-shell .brand {
          gap: 13.44px;
        }

        .app-shell .brand-mark {
          width: 41.28px;
          height: 41.28px;
          border-radius: 13.44px;
        }

        .app-shell .brand-mark svg {
          width: 21.12px;
          height: 21.12px;
        }

        .app-shell .brand-copy {
          gap: 4.8px;
        }

        .app-shell .brand-copy strong {
          font-size: 15.36px;
        }

        .app-shell .brand-copy small {
          font-size: 8.64px;
        }

        .app-shell .topbar-right {
          gap: 22.08px;
        }

        .app-shell .system-status {
          font-size: 11.52px;
        }

        .app-shell .status-dot {
          width: 7.68px;
          height: 7.68px;
        }

        .app-shell .button {
          min-height: 41.28px;
          gap: 8.64px;
          padding: 0 17.28px;
          border-radius: 10.56px;
          font-size: 12.48px;
        }

        .app-shell .button svg {
          width: 16.32px;
          height: 16.32px;
        }

        .app-shell .button-topbar {
          min-height: 39.36px;
        }

        .app-shell .button-danger {
          width: 41.28px;
          min-width: 41.28px;
          padding: 0;
        }

        .app-shell .month-nav {
          min-height: 75.84px;
          gap: 10.56px;
          margin-bottom: 32.64px;
        }

        .app-shell .nav-tab {
          min-height: 39.36px;
          gap: 8.64px;
          padding: 0 14.4px;
          border-radius: 9.6px;
          font-size: 12.48px;
        }

        .app-shell .nav-tab svg {
          width: 15.36px;
          height: 15.36px;
        }

        .app-shell .month-nav-tab small {
          font-size: 10.56px;
        }

        .app-shell .nav-refresh {
          width: 36.48px;
          height: 36.48px;
          border-radius: 9.6px;
        }

        .app-shell .nav-refresh svg {
          width: 15.36px;
          height: 15.36px;
        }

        .app-shell .section-intro {
          gap: 22.08px;
          margin: 7.68px 0 27.84px;
        }

        .app-shell .eyebrow,
        .app-shell .panel-kicker {
          gap: 8.64px;
          font-size: 9.6px;
        }

        .app-shell .eyebrow {
          margin-bottom: 11.52px;
        }

        .app-shell .eyebrow-dot {
          width: 7.68px;
          height: 7.68px;
        }

        .app-shell .section-intro h2,
        .app-shell .month-hero h2,
        .app-shell .database-error h2 {
          font-size: clamp(27.84px, 3vw, 34.56px);
        }

        .app-shell .section-intro p,
        .app-shell .month-hero p {
          margin-top: 9.6px;
          font-size: 13.44px;
          line-height: 1.7;
        }

        .app-shell .stats-grid {
          gap: 17.28px;
          margin-bottom: 19.2px;
        }

        .app-shell .stat-card {
          min-height: 148.8px;
          padding: 21.12px 23.04px 19.2px;
          border-radius: 15.36px;
        }

        .app-shell .stat-topline {
          font-size: 12.48px;
        }

        .app-shell .stat-icon {
          width: 37.44px;
          height: 37.44px;
          border-radius: 10.56px;
        }

        .app-shell .stat-icon svg {
          width: 19.2px;
          height: 19.2px;
        }

        .app-shell .stat-value {
          margin-top: 11.52px;
          font-size: 34.56px;
        }

        .app-shell .stat-value small {
          font-size: 20.16px;
        }

        .app-shell .stat-foot {
          margin-top: 6.72px;
          font-size: 10.56px;
        }

        .app-shell .chart-panel {
          padding: 24.96px 27.84px 14.4px;
          border-radius: 15.36px;
        }

        .app-shell .panel-heading h3,
        .app-shell .section-heading-row h3,
        .app-shell .goals-panel-header h3 {
          margin-top: 7.68px;
          font-size: 18.24px;
        }

        .app-shell .panel-heading p {
          margin-top: 6.72px;
          font-size: 12.48px;
        }

        .app-shell .chart-period {
          gap: 8.64px;
          padding: 8.64px 11.52px;
          border-radius: 8.64px;
          font-size: 10.56px;
        }

        .app-shell .chart-period-dot {
          width: 7.68px;
          height: 7.68px;
        }

        .app-shell .chart-wrap {
          margin-top: 17.28px;
        }

        .app-shell .progress-chart {
          min-height: 259.2px;
        }

        .app-shell .chart-axis-label,
        .app-shell .chart-month-label {
          font-size: 10.56px;
        }

        .app-shell .chart-legend {
          gap: 8.64px;
          margin: 3.84px 0 7.68px;
          font-size: 10.56px;
        }

        .app-shell .legend-dot {
          width: 7.68px;
          height: 7.68px;
        }

        .app-shell .chart-empty {
          min-height: 198.72px;
          gap: 8.64px;
        }

        .app-shell .chart-empty p,
        .app-shell .empty-months h4,
        .app-shell .empty-goals h4 {
          font-size: 13.44px;
        }

        .app-shell .chart-empty span,
        .app-shell .empty-months p,
        .app-shell .empty-goals p {
          font-size: 11.52px;
        }

        .app-shell .empty-icon {
          width: 43.2px;
          height: 43.2px;
          border-radius: 13.44px;
        }

        .app-shell .empty-icon svg {
          width: 21.12px;
          height: 21.12px;
        }

        .app-shell .months-section {
          margin-top: 32.64px;
        }

        .app-shell .section-heading-row {
          margin-bottom: 14.4px;
        }

        .app-shell .muted-count {
          font-size: 10.56px;
        }

        .app-shell .month-card-grid {
          gap: 14.4px;
        }

        .app-shell .month-card {
          padding: 18.24px 19.2px 15.36px;
          border-radius: 13.44px;
        }

        .app-shell .month-card-icon {
          width: 34.56px;
          height: 34.56px;
          border-radius: 9.6px;
        }

        .app-shell .month-card-icon svg {
          width: 17.28px;
          height: 17.28px;
        }

        .app-shell .month-card-progress {
          padding: 6.72px 8.64px;
          font-size: 10.56px;
        }

        .app-shell .month-card-title {
          margin-top: 13.44px;
          font-size: 16.32px;
        }

        .app-shell .month-card-title span {
          font-size: 11.52px;
        }

        .app-shell .month-card-meta {
          margin: 5.76px 0 13.44px;
          font-size: 11.52px;
        }

        .app-shell .progress-track {
          height: 6.72px;
        }

        .app-shell .progress-track-large {
          height: 8.64px;
        }

        .app-shell .month-card-bottom {
          margin-top: 13.44px;
          padding-top: 11.52px;
          font-size: 11.52px;
        }

        .app-shell .month-card-bottom svg {
          width: 16.32px;
          height: 16.32px;
        }

        .app-shell .empty-months,
        .app-shell .empty-goals {
          min-height: 216px;
          gap: 11.52px;
          border-radius: 14.4px;
        }

        .app-shell .month-hero {
          gap: 25.92px;
          padding: 27.84px 30.72px;
          margin-bottom: 19.2px;
          border-radius: 15.36px;
        }

        .app-shell .month-hero h2 span {
          font-size: 20.16px;
        }

        .app-shell .month-hero-actions {
          gap: 11.52px;
        }

        .app-shell .month-total-box {
          min-width: 159.36px;
          padding: 13.44px 16.32px;
          border-radius: 11.52px;
        }

        .app-shell .month-total-box > span {
          font-size: 9.6px;
        }

        .app-shell .month-total-box strong {
          margin-top: 3.84px;
          font-size: 28.8px;
        }

        .app-shell .month-total-box strong small {
          font-size: 16.32px;
        }

        .app-shell .month-total-caption {
          margin-top: 2.88px;
          font-size: 9.6px;
        }

        .app-shell .goals-panel {
          border-radius: 15.36px;
        }

        .app-shell .goals-panel-header {
          padding: 21.12px 25.92px;
        }

        .app-shell .goals-count {
          font-size: 11.52px;
        }

        .app-shell .goal-row {
          grid-template-columns: minmax(216px, 1.4fr) minmax(124.8px, .75fr) minmax(124.8px, .75fr) minmax(168.96px, 1.05fr);
          gap: 21.12px;
          min-height: 105.6px;
          padding: 18.24px 25.92px;
        }

        .app-shell .goal-name-cell {
          gap: 13.44px;
        }

        .app-shell .goal-icon {
          width: 41.28px;
          height: 41.28px;
          border-radius: 11.52px;
        }

        .app-shell .goal-icon svg {
          width: 20.16px;
          height: 20.16px;
        }

        .app-shell .goal-name-text h4 {
          font-size: 13.44px;
        }

        .app-shell .goal-name-text span {
          margin-top: 5.76px;
          font-size: 10.56px;
        }

        .app-shell .icon-button {
          width: 32.64px;
          height: 32.64px;
          border-radius: 8.64px;
        }

        .app-shell .icon-button svg {
          width: 16.32px;
          height: 16.32px;
        }

        .app-shell .goal-input-cell label {
          margin-bottom: 7.68px;
          font-size: 9.6px;
        }

        .app-shell .number-input,
        .app-shell .form-field input,
        .app-shell .form-field select {
          height: 41.28px;
          padding: 0 12.48px;
          border-radius: 8.64px;
          font-size: 13.44px;
        }

        .app-shell .goal-progress-heading {
          margin-bottom: 8.64px;
          font-size: 11.52px;
        }

        .app-shell .goal-progress-heading strong {
          font-size: 13.44px;
        }

        .app-shell .goal-progress-cell .progress-track {
          height: 8.64px;
        }

        .app-shell .save-state {
          min-height: 15.36px;
          gap: 5.76px;
          margin-top: 7.68px;
          font-size: 9.6px;
        }

        .app-shell .autosave-note {
          gap: 8.64px;
          padding: 13.44px 25.92px;
          font-size: 10.56px;
        }

        .app-shell .autosave-note svg {
          width: 14.4px;
          height: 14.4px;
        }

        .app-shell .inline-alert {
          gap: 9.6px;
          margin-bottom: 13.44px;
          padding: 11.52px 13.44px;
          border-radius: 9.6px;
          font-size: 11.52px;
        }

        .app-shell .inline-alert > svg {
          width: 16.32px;
          height: 16.32px;
        }

        .app-shell .modal-backdrop {
          padding: 24px;
        }

        .app-shell .modal-card {
          width: min(100%, 483.84px);
          padding: 25.92px;
          border-radius: 17.28px;
        }

        .app-shell .modal-heading {
          gap: 19.2px;
          margin-bottom: 21.12px;
        }

        .app-shell .modal-heading h2 {
          font-size: 21.12px;
        }

        .app-shell .modal-heading p {
          margin-top: 7.68px;
          font-size: 12.48px;
        }

        .app-shell .modal-close {
          width: 34.56px;
          height: 34.56px;
        }

        .app-shell .modal-form {
          gap: 16.32px;
        }

        .app-shell .form-field {
          gap: 8.64px;
        }

        .app-shell .form-field label {
          font-size: 10.56px;
        }

        .app-shell .form-field input,
        .app-shell .form-field select {
          height: 44.16px;
          font-size: 13.44px;
        }

        .app-shell .form-row {
          gap: 13.44px;
        }

        .app-shell .modal-actions {
          gap: 10.56px;
          margin-top: 8.64px;
          padding-top: 15.36px;
        }

        .app-shell .form-error {
          gap: 8.64px;
          padding: 10.56px 11.52px;
          border-radius: 8.64px;
          font-size: 10.56px;
        }

        .app-shell .default-goals-note {
          gap: 8.64px;
          padding: 11.52px;
          border-radius: 9.6px;
          font-size: 10.56px;
          line-height: 1.65;
        }

        .app-shell .default-goals-note svg {
          width: 15.36px;
          height: 15.36px;
        }

        .app-shell .database-error {
          max-width: 777.6px;
          gap: 18.24px;
          margin: 55.68px auto;
          padding: 27.84px;
          border-radius: 15.36px;
        }

        .app-shell .database-error-icon {
          width: 47.04px;
          height: 47.04px;
          border-radius: 12.48px;
        }

        .app-shell .database-error-icon svg {
          width: 23.04px;
          height: 23.04px;
        }

        .app-shell .database-error h2 {
          margin-top: 8.64px;
          font-size: 24.96px;
        }

        .app-shell .database-error-copy > p {
          margin: 8.64px 0;
          font-size: 13.44px;
        }

        .app-shell .database-error-hint {
          margin: 13.44px 0 18.24px;
          font-size: 10.56px;
        }

        .app-shell .loading-state {
          min-height: 432px;
          gap: 12.48px;
          font-size: 12.48px;
        }

        .app-shell .loading-spinner svg {
          width: 24.96px;
          height: 24.96px;
        }

        .app-shell .app-footer {
          gap: 13.44px;
          padding: 24px 0 4.8px;
          font-size: 9.6px;
        }

        .app-shell .app-footer svg {
          width: 13.44px;
          height: 13.44px;
        }

        @media (max-width: 1100px) {
          .app-shell .goal-row {
            grid-template-columns: minmax(181.44px, 1.2fr) minmax(107.52px, .7fr) minmax(107.52px, .7fr);
            gap: 16.32px;
            padding: 16.32px 21.12px;
          }

          .app-shell .goal-progress-cell {
            grid-column: 2 / 4;
          }

          .app-shell .goal-name-cell {
            grid-row: span 2;
          }

          .app-shell .month-card-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media (max-width: 720px) {
          .app-shell .topbar-inner,
          .app-shell .app-container {
            width: min(100% - 27.84px, 1296px);
          }

          .app-shell .topbar-inner {
            min-height: 64.32px;
          }

          .app-shell .brand-mark {
            width: 36.48px;
            height: 36.48px;
          }

          .app-shell .brand-copy strong {
            font-size: 13.44px;
          }

          .app-shell .brand-copy small {
            font-size: 7.68px;
          }

          .app-shell .button {
            min-height: 38.4px;
            padding: 0 13.44px;
            font-size: 11.52px;
          }

          .app-shell .button-topbar {
            min-height: 36.48px;
          }

          .app-shell .month-nav {
            min-height: 62.4px;
            gap: 5.76px;
            margin-bottom: 23.04px;
          }

          .app-shell .nav-tab {
            min-height: 35.52px;
            gap: 7.68px;
            padding: 0 10.56px;
            font-size: 11.52px;
          }

          .app-shell .month-nav-tab {
            gap: 5.76px;
          }

          .app-shell .nav-refresh {
            width: 33.6px;
            height: 33.6px;
          }

          .app-shell .section-intro {
            align-items: flex-start;
            flex-direction: column;
            gap: 14.4px;
            margin-bottom: 19.2px;
          }

          .app-shell .section-intro h2,
          .app-shell .month-hero h2 {
            font-size: 26.88px;
          }

          .app-shell .section-intro p,
          .app-shell .month-hero p {
            font-size: 12.48px;
          }

          .app-shell .stats-grid {
            gap: 9.6px;
            margin-bottom: 13.44px;
          }

          .app-shell .stat-card {
            min-height: 124.8px;
            padding: 13.44px;
            border-radius: 12.48px;
          }

          .app-shell .stat-topline {
            gap: 6.72px;
            font-size: 9.6px;
          }

          .app-shell .stat-icon {
            width: 27.84px;
            height: 27.84px;
          }

          .app-shell .stat-icon svg {
            width: 15.36px;
            height: 15.36px;
          }

          .app-shell .stat-value {
            margin-top: 9.6px;
            font-size: 26.88px;
          }

          .app-shell .stat-value small {
            font-size: 16.32px;
          }

          .app-shell .stat-foot {
            font-size: 8.64px;
            line-height: 1.45;
          }

          .app-shell .chart-panel {
            padding: 18.24px 14.4px 11.52px;
            border-radius: 13.44px;
          }

          .app-shell .panel-heading h3,
          .app-shell .section-heading-row h3,
          .app-shell .goals-panel-header h3 {
            font-size: 15.36px;
          }

          .app-shell .panel-heading p {
            font-size: 10.56px;
          }

          .app-shell .chart-period {
            padding: 6.72px 8.64px;
            font-size: 8.64px;
          }

          .app-shell .progress-chart {
            min-height: 176.64px;
          }

          .app-shell .chart-axis-label,
          .app-shell .chart-month-label {
            font-size: 9.6px;
          }

          .app-shell .chart-legend {
            font-size: 9.6px;
          }

          .app-shell .months-section {
            margin-top: 24.96px;
          }

          .app-shell .month-card-grid {
            gap: 9.6px;
          }

          .app-shell .month-card {
            padding: 13.44px;
            border-radius: 11.52px;
          }

          .app-shell .month-card-title {
            margin-top: 10.56px;
            font-size: 14.4px;
          }

          .app-shell .month-card-title span,
          .app-shell .month-card-meta,
          .app-shell .month-card-bottom {
            font-size: 9.6px;
          }

          .app-shell .month-card-icon {
            width: 29.76px;
            height: 29.76px;
          }

          .app-shell .month-hero {
            align-items: flex-start;
            flex-direction: column;
            gap: 16.32px;
            padding: 21.12px;
            border-radius: 13.44px;
          }

          .app-shell .month-hero-actions {
            width: 100%;
            flex-wrap: wrap;
            gap: 8.64px;
          }

          .app-shell .month-total-box {
            min-width: 146.88px;
            margin-right: auto;
            padding: 10.56px 13.44px;
          }

          .app-shell .month-total-box strong {
            font-size: 24.96px;
          }

          .app-shell .goals-panel-header {
            padding: 16.32px;
          }

          .app-shell .goal-row {
            grid-template-columns: minmax(0, 1fr) minmax(90.24px, .65fr) minmax(90.24px, .65fr);
            gap: 11.52px;
            padding: 14.4px 15.36px;
          }

          .app-shell .goal-name-cell {
            grid-column: 1 / -1;
            grid-row: auto;
          }

          .app-shell .goal-name-text h4 {
            font-size: 12.48px;
          }

          .app-shell .goal-name-text span {
            font-size: 9.6px;
          }

          .app-shell .goal-icon {
            width: 34.56px;
            height: 34.56px;
          }

          .app-shell .goal-input-cell label {
            font-size: 8.64px;
          }

          .app-shell .number-input {
            height: 38.4px;
            font-size: 13.44px;
          }

          .app-shell .goal-progress-cell {
            grid-column: 1 / -1;
          }

          .app-shell .autosave-note {
            padding: 11.52px 15.36px;
            font-size: 9.6px;
            line-height: 1.55;
          }

          .app-shell .modal-card {
            width: min(100%, 466.56px);
            padding: 21.12px;
          }

          .app-shell .modal-heading h2 {
            font-size: 19.2px;
          }

          .app-shell .modal-heading p {
            font-size: 11.52px;
          }

          .app-shell .database-error {
            gap: 13.44px;
            margin: 30.72px auto;
            padding: 19.2px;
          }

          .app-shell .database-error h2 {
            font-size: 21.12px;
          }

          .app-shell .database-error-copy > p {
            font-size: 11.52px;
          }

          .app-shell .app-footer {
            padding-top: 18.24px;
            font-size: 8.64px;
          }
        }

        @media (max-width: 420px) {
          .app-shell .topbar-inner,
          .app-shell .app-container {
            width: calc(100% - 21.12px);
          }

          .app-shell .topbar-inner {
            min-height: 58.56px;
          }

          .app-shell .brand {
            gap: 8.64px;
          }

          .app-shell .brand-mark {
            width: 31.68px;
            height: 31.68px;
          }

          .app-shell .brand-copy strong {
            font-size: 12.48px;
          }

          .app-shell .brand-copy small {
            font-size: 6.72px;
          }

          .app-shell .button-topbar {
            gap: 5.76px;
            padding: 0 8.64px;
            font-size: 9.6px;
          }

          .app-shell .button-topbar svg {
            width: 13.44px;
            height: 13.44px;
          }

          .app-shell .month-nav {
            min-height: 56.64px;
            margin-bottom: 19.2px;
          }

          .app-shell .nav-tab {
            min-height: 32.64px;
            gap: 5.76px;
            padding: 0 8.64px;
            font-size: 10.56px;
          }

          .app-shell .nav-tab svg {
            width: 13.44px;
            height: 13.44px;
          }

          .app-shell .nav-refresh {
            width: 30.72px;
            height: 30.72px;
          }

          .app-shell .section-intro h2,
          .app-shell .month-hero h2 {
            font-size: 24px;
          }

          .app-shell .stats-grid {
            grid-template-columns: 1fr 1fr;
          }

          .app-shell .stat-card {
            min-height: 117.12px;
            padding: 11.52px;
          }

          .app-shell .stat-card:last-child {
            grid-column: 1 / -1;
            min-height: 93.12px;
          }

          .app-shell .stat-value {
            font-size: 24.96px;
          }

          .app-shell .month-card-grid {
            grid-template-columns: 1fr;
          }

          .app-shell .goal-row {
            grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
            gap: 10.56px;
            padding: 13.44px;
          }

          .app-shell .goal-name-cell,
          .app-shell .goal-progress-cell {
            grid-column: 1 / -1;
          }

          .app-shell .goal-input-cell label {
            font-size: 8.64px;
          }

          .app-shell .number-input {
            height: 37.44px;
            padding: 0 9.6px;
            font-size: 12.48px;
          }

          .app-shell .form-row {
            grid-template-columns: 1fr 1fr;
            gap: 9.6px;
          }

          .app-shell .modal-card {
            padding: 18.24px;
          }

          .app-shell .modal-actions .button {
            padding: 0 11.52px;
            font-size: 10.56px;
          }

          .app-shell .app-footer {
            align-items: flex-start;
            font-size: 7.68px;
          }
        }
      `}</style>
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
