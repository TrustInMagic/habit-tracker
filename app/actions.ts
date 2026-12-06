'use server';

import { getPrisma } from '@/lib/prisma';
import type { ActionResult, GoalRecord, MonthRecord } from '@/lib/types';

const DEFAULT_GOALS = [
  { name: 'Work', unit: 'hours', expected: 160 },
  { name: 'Gym', unit: 'days', expected: 20 },
  { name: 'Morning exercise', unit: 'days', expected: 15 },
  { name: 'Cold Shower', unit: 'days', expected: 30 },
  { name: 'Read', unit: 'days', expected: 20 },
  { name: 'Meditate morning', unit: 'days', expected: 30 },
  { name: 'PE', unit: 'days', expected: 12 },
] as const;

const ALLOWED_UNITS = new Set(['days', 'hours', 'times']);

function toGoalRecord(goal: {
  id: string;
  monthId: string;
  name: string;
  unit: string;
  expected: number;
  achieved: number;
  sortOrder: number;
}): GoalRecord {
  return {
    id: goal.id,
    monthId: goal.monthId,
    name: goal.name,
    unit: goal.unit,
    expected: goal.expected,
    achieved: goal.achieved,
    sortOrder: goal.sortOrder,
  };
}

function toMonthRecord(month: {
  id: string;
  name: string;
  year: number;
  createdAt: Date;
  goals: Array<{
    id: string;
    monthId: string;
    name: string;
    unit: string;
    expected: number;
    achieved: number;
    sortOrder: number;
  }>;
}): MonthRecord {
  return {
    id: month.id,
    name: month.name,
    year: month.year,
    createdAt: month.createdAt.toISOString(),
    goals: month.goals.map(toGoalRecord),
  };
}

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function isUniqueConstraintError(error: unknown) {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2002'
  );
}

function isValidNonNegativeNumber(value: number) {
  return Number.isFinite(value) && value >= 0;
}

export async function getMonths(): Promise<ActionResult<MonthRecord[]>> {
  try {
    if (!process.env.DATABASE_URL) {
      return {
        success: false,
        error:
          'DATABASE_URL is missing. Add your Neon pooled connection string and restart the app.',
      };
    }

    const db = getPrisma();
    const months = await db.month.findMany({
      include: {
        goals: {
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        },
      },
      orderBy: [{ year: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
    });

    return { success: true, data: months.map(toMonthRecord) };
  } catch (error: unknown) {
    console.error('getMonths failed:', error);
    return {
      success: false,
      error:
        'Could not load months. Check DATABASE_URL, the Neon database status, and that the initial migration has been applied.',
    };
  }
}

export async function createMonth(
  rawName: string,
  year: number,
): Promise<ActionResult<MonthRecord>> {
  const name = rawName.trim();

  if (!name || name.length > 50) {
    return { success: false, error: 'Enter a month name of 1–50 characters.' };
  }

  if (!Number.isInteger(year) || year < 1900 || year > 2200) {
    return {
      success: false,
      error: 'Enter a valid year between 1900 and 2200.',
    };
  }

  try {
    const db = getPrisma();
    const month = await db.month.create({
      data: {
        name,
        year,
        goals: {
          create: DEFAULT_GOALS.map((goal, index) => ({
            ...goal,
            achieved: 0,
            sortOrder: index,
          })),
        },
      },
      include: {
        goals: {
          orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        },
      },
    });

    return { success: true, data: toMonthRecord(month) };
  } catch (error: unknown) {
    if (isUniqueConstraintError(error)) {
      return {
        success: false,
        error: `${name} ${year} already exists. Choose a different name or year.`,
      };
    }

    console.error('createMonth failed:', error);
    return {
      success: false,
      error: getErrorMessage(error, 'Could not create the month.'),
    };
  }
}

export async function deleteMonth(
  monthId: string,
): Promise<ActionResult<null>> {
  if (!monthId) return { success: false, error: 'Missing month ID.' };

  try {
    const db = getPrisma();
    await db.month.delete({ where: { id: monthId } });
    return { success: true, data: null };
  } catch (error: unknown) {
    console.error('deleteMonth failed:', error);
    return {
      success: false,
      error: getErrorMessage(error, 'Could not delete the month.'),
    };
  }
}

export async function updateGoal(
  goalId: string,
  expected: number,
  achieved: number,
): Promise<ActionResult<GoalRecord>> {
  if (!goalId) return { success: false, error: 'Missing goal ID.' };
  if (
    !isValidNonNegativeNumber(expected) ||
    !isValidNonNegativeNumber(achieved)
  ) {
    return {
      success: false,
      error: 'Goal values must be valid, non-negative numbers.',
    };
  }

  try {
    const db = getPrisma();
    const goal = await db.goalCategory.update({
      where: { id: goalId },
      data: { expected, achieved },
    });

    return { success: true, data: toGoalRecord(goal) };
  } catch (error: unknown) {
    console.error('updateGoal failed:', error);
    return {
      success: false,
      error: getErrorMessage(error, 'Could not save this goal.'),
    };
  }
}

export async function addCustomGoal(
  monthId: string,
  rawName: string,
  unit: string,
  expected: number,
): Promise<ActionResult<GoalRecord>> {
  const name = rawName.trim();

  if (!monthId) return { success: false, error: 'Missing month ID.' };
  if (!name || name.length > 60) {
    return { success: false, error: 'Enter a goal name of 1–60 characters.' };
  }
  if (!ALLOWED_UNITS.has(unit)) {
    return {
      success: false,
      error: 'Choose days, hours, or times as the unit.',
    };
  }
  if (!isValidNonNegativeNumber(expected)) {
    return {
      success: false,
      error: 'Expected target must be a non-negative number.',
    };
  }

  try {
    const db = getPrisma();
    const monthExists = await db.month.findUnique({
      where: { id: monthId },
      select: { id: true },
    });

    if (!monthExists) {
      return {
        success: false,
        error: 'This month no longer exists. Reload the page.',
      };
    }

    const currentMax = await db.goalCategory.aggregate({
      where: { monthId },
      _max: { sortOrder: true },
    });

    const goal = await db.goalCategory.create({
      data: {
        monthId,
        name,
        unit,
        expected,
        achieved: 0,
        sortOrder: (currentMax._max.sortOrder ?? -1) + 1,
      },
    });

    return { success: true, data: toGoalRecord(goal) };
  } catch (error: unknown) {
    console.error('addCustomGoal failed:', error);
    return {
      success: false,
      error: getErrorMessage(error, 'Could not add this goal.'),
    };
  }
}

export async function deleteGoal(goalId: string): Promise<ActionResult<null>> {
  if (!goalId) return { success: false, error: 'Missing goal ID.' };

  try {
    const db = getPrisma();
    await db.goalCategory.delete({ where: { id: goalId } });
    return { success: true, data: null };
  } catch (error: unknown) {
    console.error('deleteGoal failed:', error);
    return {
      success: false,
      error: getErrorMessage(error, 'Could not delete this goal.'),
    };
  }
}
