import type { Task } from '../../domain'
import { daysBetween, toIsoDate } from '../../domain/dates'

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

function completedTime(task: Task): number {
  return task.completedAt === null ? 0 : Date.parse(task.completedAt)
}

function newestCompletedFirst(a: Task, b: Task): number {
  return completedTime(b) - completedTime(a) || a.title.localeCompare(b.title)
}

/** The local calendar date a task was completed on, if that was recorded. */
export function completedOn(task: Task): string | null {
  return task.completedAt === null
    ? null
    : toIsoDate(new Date(task.completedAt))
}

/** How many days of completed tasks are listed before asking for more. */
export const RECENT_DONE_DAYS = 30

/**
 * Splits completed tasks (already newest first) into those finished in the last
 * `RECENT_DONE_DAYS` calendar days, today included, and everything older. A
 * task with no recorded completion time counts as older.
 */
export function splitDone(
  done: readonly Task[],
  today: string,
): { recent: Task[]; older: Task[] } {
  const recent: Task[] = []
  const older: Task[] = []
  for (const task of done) {
    const date = completedOn(task)
    if (date !== null && daysBetween(date, today) < RECENT_DONE_DAYS) {
      recent.push(task)
    } else older.push(task)
  }
  return { recent, older }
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
  const { done, ...open } = groups
  for (const list of Object.values(open)) list.sort(byDueThenTitle)
  done.sort(newestCompletedFirst)
  return groups
}

export function tasksOn(tasks: readonly Task[], date: string): Task[] {
  return tasks.filter((t) => t.dueOn === date).sort(byDueThenTitle)
}

const SOURCE_LINK = /https?:\/\/\S+/i

/**
 * Whether a source note says enough to call a promotion confirmed: a link, or
 * at least two words and ten characters ("Retailer email"). Snag cannot check
 * the claim; this only filters out throwaway notes like "yes".
 */
export function isSourceNoteEnough(note: string): boolean {
  const text = note.trim()
  if (SOURCE_LINK.test(text)) return true
  return text.length >= 10 && text.split(/\s+/).length >= 2
}

/** A promotion task whose source note is enough to show it as confirmed. */
export function isConfirmedPromotion(task: Task): boolean {
  return (
    task.kind === 'promotion' &&
    task.sourceNote !== null &&
    isSourceNoteEnough(task.sourceNote)
  )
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
    if (isConfirmedPromotion(task)) marks.promotions += 1
    else marks.own += 1
  }
  return marks
}
