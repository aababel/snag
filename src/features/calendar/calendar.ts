import type { Task } from '../../domain'

export interface TaskGroups {
  overdue: Task[]
  today: Task[]
  upcoming: Task[]
  undated: Task[]
  done: Task[]
}

function byDueThenTitle(a: Task, b: Task): number {
  return (
    (a.dueOn ?? '9999-12-31').localeCompare(b.dueOn ?? '9999-12-31') ||
    a.title.localeCompare(b.title)
  )
}

/** Splits tasks for the checklist views. `today` is `YYYY-MM-DD`. */
export function groupTasks(tasks: readonly Task[], today: string): TaskGroups {
  const groups: TaskGroups = {
    overdue: [],
    today: [],
    upcoming: [],
    undated: [],
    done: [],
  }
  for (const task of tasks) {
    if (task.done) groups.done.push(task)
    else if (task.dueOn === null) groups.undated.push(task)
    else if (task.dueOn < today) groups.overdue.push(task)
    else if (task.dueOn === today) groups.today.push(task)
    else groups.upcoming.push(task)
  }
  for (const list of Object.values(groups)) list.sort(byDueThenTitle)
  return groups
}

export function tasksOn(tasks: readonly Task[], date: string): Task[] {
  return tasks.filter((t) => t.dueOn === date).sort(byDueThenTitle)
}

export interface DayMarks {
  /** Your own scheduled checks and reminders. */
  own: number
  /** Promotions you confirmed with a source. */
  promotions: number
}

/** How many of each kind fall on a date, for the calendar dots. */
export function marksFor(tasks: readonly Task[], date: string): DayMarks {
  const marks: DayMarks = { own: 0, promotions: 0 }
  for (const task of tasks) {
    if (task.dueOn !== date) continue
    if (task.kind === 'promotion') marks.promotions += 1
    else marks.own += 1
  }
  return marks
}
