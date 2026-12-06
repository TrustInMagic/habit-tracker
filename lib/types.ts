export type GoalRecord = {
  id: string;
  monthId: string;
  name: string;
  unit: string;
  expected: number;
  achieved: number;
  sortOrder: number;
};

export type MonthRecord = {
  id: string;
  name: string;
  year: number;
  createdAt: string;
  goals: GoalRecord[];
};

export type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string };
