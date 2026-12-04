import {
  appendObservation,
  createAutoObservation,
  createCheckRecord,
  createObservation,
  editPurchase as editPurchaseRule,
  newId,
  parseSnagData,
  productSchema,
  recordPurchase as recordPurchaseRule,
  shoppingListSchema,
  transitionProduct,
  undoPurchase as undoPurchaseRule,
  describeZodError,
  taskSchema,
  type Availability,
  type Clock,
  type Cents,
  type ObservationInput,
  type PriceCheck,
  type PriceCheckFailure,
  type PriceObservation,
  type Product,
  type Purchase,
  type PurchaseInput,
  type ShoppingList,
  type SnagData,
  type Task,
  type TaskKind,
  type TokenSource,
} from '../domain'
import { err, ok, type Result } from '../shared/storage/result'

/**
 * Every change to user data is a pure function from the current data to the
 * next data plus a result value. The provider applies it, validates the whole
 * dataset, persists it, and only then updates the screen. Keeping these pure
 * makes all the rules testable without React or storage.
 */
export interface Deps {
  clock: Clock
  token?: TokenSource
}

export type Mutation<T> = (
  data: SnagData,
  deps: Deps,
) => Result<{ data: SnagData; value: T }, string>

/** Fields a person edits on a product. Status and ids are managed by Snag. */
export interface ProductInput {
  name: string
  color?: string
  size?: string
  retailer?: string
  url?: string
  imageUrl?: string
  notes?: string
  referenceCents: Cents | null
  targetCents: Cents | null
  considerCents: Cents | null
  availability: Availability
}

function finish<T>(
  data: SnagData,
  value: T,
): Result<{ data: SnagData; value: T }, string> {
  // Safety net: no mutation may leave the dataset inconsistent.
  const checked = parseSnagData(data)
  return checked.ok ? ok({ data: checked.value, value }) : err(checked.error)
}

function findProduct(data: SnagData, productId: string): Product | undefined {
  return data.products.find((p) => p.id === productId)
}

const MISSING_PRODUCT = 'That item no longer exists.'

export function addList(input: {
  name: string
  occasion?: string
}): Mutation<ShoppingList> {
  return (data, deps) => {
    const parsed = shoppingListSchema.safeParse({
      id: newId('list', deps.token),
      name: input.name,
      occasion: input.occasion || undefined,
      createdAt: deps.clock.nowIso(),
    })
    if (!parsed.success) return err(describeZodError(parsed.error))
    return finish({ ...data, lists: [...data.lists, parsed.data] }, parsed.data)
  }
}

export function updateList(
  listId: string,
  input: { name: string; occasion?: string },
): Mutation<ShoppingList> {
  return (data) => {
    const existing = data.lists.find((l) => l.id === listId)
    if (!existing) return err('That list no longer exists.')
    const parsed = shoppingListSchema.safeParse({
      ...existing,
      name: input.name,
      occasion: input.occasion || undefined,
    })
    if (!parsed.success) return err(describeZodError(parsed.error))
    return finish(
      {
        ...data,
        lists: data.lists.map((l) => (l.id === listId ? parsed.data : l)),
      },
      parsed.data,
    )
  }
}

function withoutProducts(
  data: SnagData,
  productIds: ReadonlySet<string>,
): SnagData {
  return {
    ...data,
    products: data.products.filter((p) => !productIds.has(p.id)),
    observations: data.observations.filter((o) => !productIds.has(o.productId)),
    priceChecks: data.priceChecks.filter((c) => !productIds.has(c.productId)),
    purchases: data.purchases.filter((p) => !productIds.has(p.productId)),
    tasks: data.tasks.filter(
      (t) => t.productId === null || !productIds.has(t.productId),
    ),
  }
}

/** Deletes a list and everything that belongs to its products. */
export function deleteList(listId: string): Mutation<null> {
  return (data) => {
    if (!data.lists.some((l) => l.id === listId)) {
      return err('That list no longer exists.')
    }
    const inList = data.products.filter((p) => p.listId === listId)
    // Deleting would silently erase purchase records and change "spent".
    const purchased = inList.filter((p) => p.status === 'purchased')
    if (purchased.length > 0) {
      const names = purchased.map((p) => `"${p.name}"`).join(', ')
      return err(
        `This list has purchased items (${names}). Undo the purchase of each one first, then delete the list.`,
      )
    }
    const ids = new Set(inList.map((p) => p.id))
    const next = withoutProducts(data, ids)
    return finish(
      { ...next, lists: next.lists.filter((l) => l.id !== listId) },
      null,
    )
  }
}

export function addProduct(
  listId: string,
  input: ProductInput,
): Mutation<Product> {
  return (data, deps) => {
    if (!data.lists.some((l) => l.id === listId)) {
      return err('That list no longer exists.')
    }
    const now = deps.clock.nowIso()
    const parsed = productSchema.safeParse({
      ...input,
      id: newId('product', deps.token),
      listId,
      status: 'wanted',
      createdAt: now,
      updatedAt: now,
    })
    if (!parsed.success) return err(describeZodError(parsed.error))
    return finish(
      { ...data, products: [...data.products, parsed.data] },
      parsed.data,
    )
  }
}

export function updateProduct(
  productId: string,
  input: ProductInput,
): Mutation<Product> {
  return (data, deps) => {
    const existing = findProduct(data, productId)
    if (!existing) return err(MISSING_PRODUCT)
    const parsed = productSchema.safeParse({
      id: existing.id,
      listId: existing.listId,
      status: existing.status,
      createdAt: existing.createdAt,
      ...input,
      updatedAt: deps.clock.nowIso(),
    })
    if (!parsed.success) return err(describeZodError(parsed.error))
    return finish(
      {
        ...data,
        products: data.products.map((p) =>
          p.id === productId ? parsed.data : p,
        ),
      },
      parsed.data,
    )
  }
}

/** Sets only the buy target; used by "Use this" on a suggestion. */
export function setTarget(
  productId: string,
  targetCents: Cents,
): Mutation<Product> {
  return (data, deps) => {
    const existing = findProduct(data, productId)
    if (!existing) return err(MISSING_PRODUCT)
    const parsed = productSchema.safeParse({
      ...existing,
      targetCents,
      updatedAt: deps.clock.nowIso(),
    })
    if (!parsed.success) return err(describeZodError(parsed.error))
    return finish(
      {
        ...data,
        products: data.products.map((p) =>
          p.id === productId ? parsed.data : p,
        ),
      },
      parsed.data,
    )
  }
}

/**
 * Saves an image Snag found for a product's link, but only if the product has
 * no image yet and still has the link it was found for. It is checked against
 * the data as it is when the change is applied, so an image the owner typed in
 * the meantime is never overwritten. Missing product or a changed link: no-op.
 */
export function setImageIfEmpty(
  productId: string,
  imageUrl: string,
  forLink: string,
): Mutation<Product | null> {
  return (data, deps) => {
    const existing = findProduct(data, productId)
    if (!existing) return ok({ data, value: null })
    if (existing.imageUrl !== undefined || existing.url !== forLink) {
      return ok({ data, value: existing })
    }
    // Snag keeps https images only.
    if (!imageUrl.startsWith('https://'))
      return err('Only https images are saved.')
    const parsed = productSchema.safeParse({
      ...existing,
      imageUrl,
      updatedAt: deps.clock.nowIso(),
    })
    if (!parsed.success) return err(describeZodError(parsed.error))
    return finish(
      {
        ...data,
        products: data.products.map((p) =>
          p.id === productId ? parsed.data : p,
        ),
      },
      parsed.data,
    )
  }
}

export function setAvailability(
  productId: string,
  availability: Availability,
): Mutation<Product> {
  return (data, deps) => {
    const existing = findProduct(data, productId)
    if (!existing) return err(MISSING_PRODUCT)
    const next: Product = {
      ...existing,
      availability,
      updatedAt: deps.clock.nowIso(),
    }
    return finish(
      {
        ...data,
        products: data.products.map((p) => (p.id === productId ? next : p)),
      },
      next,
    )
  }
}

export function deleteProduct(productId: string): Mutation<null> {
  return (data) => {
    const existing = findProduct(data, productId)
    if (!existing) return err(MISSING_PRODUCT)
    // Deleting would silently erase what was spent; make that a deliberate step.
    if (existing.status === 'purchased') {
      return err(
        'This item is marked purchased. Undo the purchase first, then delete it.',
      )
    }
    return finish(withoutProducts(data, new Set([productId])), null)
  }
}

/** Moves a product between wanted and skipped. */
export function setProductStatus(
  productId: string,
  to: 'wanted' | 'skipped',
): Mutation<Product> {
  return (data, deps) => {
    const existing = findProduct(data, productId)
    if (!existing) return err(MISSING_PRODUCT)
    const moved = transitionProduct(existing, to, deps.clock)
    if (!moved.ok) return err(moved.error)
    return finish(
      {
        ...data,
        products: data.products.map((p) =>
          p.id === productId ? moved.value : p,
        ),
      },
      moved.value,
    )
  }
}

export function addObservation(
  input: ObservationInput,
): Mutation<PriceObservation> {
  return (data, deps) => {
    if (!findProduct(data, input.productId)) return err(MISSING_PRODUCT)
    const created = createObservation(input, deps)
    if (!created.ok) return err(created.error)
    const appended = appendObservation(data.observations, created.value)
    if (!appended.ok) return err(appended.error)
    return finish({ ...data, observations: appended.value }, created.value)
  }
}

/** What the page reader reported, as the browser received and validated it. */
export type PriceCheckOutcome =
  | {
      ok: true
      checkedUrl: string
      priceCents: Cents
      availability: Availability
      variant: 'matched' | 'not-confirmed'
    }
  | { ok: false; kind: PriceCheckFailure; reason: string }

/**
 * Records one automatic check: a new price observation when it found a price,
 * and always a line in the check log, so a failure is remembered and the last
 * good price can be shown as stale. History is only ever appended to.
 *
 * `link` is the address that was asked about. If the item's link has changed
 * since (the owner edited it while the check ran), nothing is recorded: the
 * price would belong to a page the item no longer points at.
 */
export function recordPriceCheck(
  productId: string,
  link: string,
  outcome: PriceCheckOutcome,
  today: string,
): Mutation<{ check: PriceCheck; observation: PriceObservation | null }> {
  return (data, deps) => {
    const product = findProduct(data, productId)
    if (!product) return err(MISSING_PRODUCT)
    if (product.status !== 'wanted') {
      return err('Only items you still want can be price checked.')
    }
    if (product.url !== link) {
      return err('The link changed while checking, so the result was dropped.')
    }

    if (!outcome.ok) {
      const check = createCheckRecord(
        {
          productId,
          url: link,
          failureKind: outcome.kind,
          reason: outcome.reason,
        },
        deps,
      )
      if (!check.ok) return err(check.error)
      return finish(
        { ...data, priceChecks: [...data.priceChecks, check.value] },
        { check: check.value, observation: null },
      )
    }

    const observation = createAutoObservation(
      {
        productId,
        priceCents: outcome.priceCents,
        observedOn: today,
        checkedUrl: outcome.checkedUrl,
        variant: outcome.variant,
        pageAvailability: outcome.availability,
        ...(product.retailer ? { retailer: product.retailer } : {}),
      },
      deps,
    )
    if (!observation.ok) return err(observation.error)
    const appended = appendObservation(data.observations, observation.value)
    if (!appended.ok) return err(appended.error)
    const check = createCheckRecord(
      { productId, url: link, observationId: observation.value.id },
      deps,
    )
    if (!check.ok) return err(check.error)
    return finish(
      {
        ...data,
        observations: appended.value,
        priceChecks: [...data.priceChecks, check.value],
      },
      { check: check.value, observation: observation.value },
    )
  }
}

export function recordPurchase(
  productId: string,
  input: PurchaseInput,
): Mutation<Purchase> {
  return (data, deps) => {
    const existing = findProduct(data, productId)
    if (!existing) return err(MISSING_PRODUCT)
    const recorded = recordPurchaseRule(existing, input, deps)
    if (!recorded.ok) return err(recorded.error)
    return finish(
      {
        ...data,
        products: data.products.map((p) =>
          p.id === productId ? recorded.value.product : p,
        ),
        purchases: [...data.purchases, recorded.value.purchase],
      },
      recorded.value.purchase,
    )
  }
}

/** Addressed by purchase id, so a form left open cannot overwrite a newer record. */
export function editPurchase(
  purchaseId: string,
  input: PurchaseInput,
): Mutation<Purchase> {
  return (data) => {
    const existing = data.purchases.find((p) => p.id === purchaseId)
    if (!existing) return err('That purchase no longer exists.')
    const edited = editPurchaseRule(existing, input)
    if (!edited.ok) return err(edited.error)
    return finish(
      {
        ...data,
        purchases: data.purchases.map((p) =>
          p.id === purchaseId ? edited.value : p,
        ),
      },
      edited.value,
    )
  }
}

export function undoPurchase(productId: string): Mutation<null> {
  return (data, deps) => {
    const existing = findProduct(data, productId)
    if (!existing) return err(MISSING_PRODUCT)
    const undone = undoPurchaseRule(existing, data.purchases, deps.clock)
    if (!undone.ok) return err(undone.error)
    return finish(
      {
        ...data,
        products: data.products.map((p) =>
          p.id === productId ? undone.value.product : p,
        ),
        purchases: undone.value.purchases,
      },
      null,
    )
  }
}

/** Budget, consider margin and suggestion discount in one commit, so they save together or not at all. */
export function setSettings(
  budgetCents: Cents | null,
  considerMarginPercent: number,
  /** Left as saved when omitted. */
  suggestionDiscountPercent?: number,
): Mutation<null> {
  return (data) =>
    finish(
      {
        ...data,
        settings: {
          ...data.settings,
          budgetCents,
          considerMarginPercent,
          ...(suggestionDiscountPercent === undefined
            ? {}
            : { suggestionDiscountPercent }),
        },
      },
      null,
    )
}

export interface TaskInput {
  title: string
  kind: TaskKind
  dueOn: string | null
  productId: string | null
  sourceNote: string | null
}

export function addTask(input: TaskInput): Mutation<Task> {
  return (data, deps) => {
    const parsed = taskSchema.safeParse({
      ...input,
      id: newId('task', deps.token),
      done: false,
      completedAt: null,
      createdAt: deps.clock.nowIso(),
    })
    if (!parsed.success) return err(describeZodError(parsed.error))
    return finish({ ...data, tasks: [...data.tasks, parsed.data] }, parsed.data)
  }
}

export function setTaskDone(taskId: string, done: boolean): Mutation<Task> {
  return (data, deps) => {
    const existing = data.tasks.find((t) => t.id === taskId)
    if (!existing) return err('That task no longer exists.')
    const next: Task = {
      ...existing,
      done,
      completedAt: done ? deps.clock.nowIso() : null,
    }
    return finish(
      { ...data, tasks: data.tasks.map((t) => (t.id === taskId ? next : t)) },
      next,
    )
  }
}

/** Moves a task to another date, or removes its date with `null`. */
export function rescheduleTask(
  taskId: string,
  dueOn: string | null,
): Mutation<Task> {
  return (data) => {
    const existing = data.tasks.find((t) => t.id === taskId)
    if (!existing) return err('That task no longer exists.')
    // Only the date changes: a completed task keeps its completion time.
    const parsed = taskSchema.safeParse({ ...existing, dueOn })
    if (!parsed.success) return err(describeZodError(parsed.error))
    return finish(
      {
        ...data,
        tasks: data.tasks.map((t) => (t.id === taskId ? parsed.data : t)),
      },
      parsed.data,
    )
  }
}

export function deleteTask(taskId: string): Mutation<null> {
  return (data) => {
    if (!data.tasks.some((t) => t.id === taskId)) {
      return err('That task no longer exists.')
    }
    return finish(
      { ...data, tasks: data.tasks.filter((t) => t.id !== taskId) },
      null,
    )
  }
}

/** Replaces everything (used by import). The incoming data is fully validated. */
export function replaceAll(incoming: unknown): Mutation<null> {
  return () => {
    const checked = parseSnagData(incoming)
    return checked.ok
      ? ok({ data: checked.value, value: null })
      : err(checked.error)
  }
}
