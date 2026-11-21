import { makeProduct } from '../../shared/test/factories'
import {
  EMPTY_PRODUCT_FORM,
  formValuesFromProduct,
  parseObservationForm,
  parseProductForm,
  parsePurchaseForm,
} from './formParsing'

describe('parseProductForm', () => {
  it('requires a name', () => {
    const r = parseProductForm(EMPTY_PRODUCT_FORM)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.name).toBeTruthy()
  })

  it('turns typed dollars into cents and blanks into null or undefined', () => {
    const r = parseProductForm({
      ...EMPTY_PRODUCT_FORM,
      name: '  UGG  ',
      reference: '$174.95',
      target: '145',
      color: ' Chestnut ',
    })
    expect(r).toEqual({
      ok: true,
      value: {
        name: 'UGG',
        color: 'Chestnut',
        size: undefined,
        retailer: undefined,
        url: undefined,
        imageUrl: undefined,
        notes: undefined,
        referenceCents: 17495,
        targetCents: 14500,
        considerCents: null,
        availability: 'unknown',
      },
    })
  })

  it('reports per-field errors for bad money, links, and consider < target', () => {
    const r = parseProductForm({
      ...EMPTY_PRODUCT_FORM,
      name: 'x',
      reference: 'abc',
      target: '100',
      consider: '50',
      url: 'javascript:alert(1)',
      imageUrl: 'not a link',
    })
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.errors.reference).toBeTruthy()
      expect(r.errors.consider).toMatch(/below your buy target/)
      expect(r.errors.url).toMatch(/http/)
      expect(r.errors.imageUrl).toMatch(/http/)
    }
  })

  it('accepts https links', () => {
    const r = parseProductForm({
      ...EMPTY_PRODUCT_FORM,
      name: 'x',
      url: 'https://shop.example/item',
    })
    expect(r.ok).toBe(true)
  })

  it('round-trips a product through the form', () => {
    const product = makeProduct({
      color: 'Blue',
      referenceCents: 17495,
      targetCents: 14500,
      considerCents: 16000,
    })
    const values = formValuesFromProduct(product)
    expect(values.reference).toBe('174.95')
    const r = parseProductForm(values)
    expect(r.ok && r.value.referenceCents).toBe(17495)
    expect(r.ok && r.value.considerCents).toBe(16000)
  })
})

describe('image links', () => {
  const parse = (imageUrl: string) =>
    parseProductForm({ ...EMPTY_PRODUCT_FORM, name: 'X', imageUrl })

  it('must be https; the retailer link may still be http', () => {
    const http = parse('http://example.com/a.png')
    expect(http.ok).toBe(false)
    if (!http.ok) expect(http.errors.imageUrl).toMatch(/https/)
    expect(parse('https://example.com/a.png').ok).toBe(true)
    expect(
      parseProductForm({
        ...EMPTY_PRODUCT_FORM,
        name: 'X',
        url: 'http://example.com/item',
      }).ok,
    ).toBe(true)
  })
})

describe('parseObservationForm', () => {
  const base = {
    price: '139',
    observedOn: '2026-11-18',
    retailer: '',
    note: '',
  }

  it('parses a valid observation', () => {
    expect(parseObservationForm(base, '2026-11-19')).toEqual({
      ok: true,
      value: {
        observedCents: 13900,
        observedOn: '2026-11-18',
        retailer: undefined,
        note: undefined,
      },
    })
  })

  it('allows today but not the future', () => {
    expect(
      parseObservationForm({ ...base, observedOn: '2026-11-19' }, '2026-11-19')
        .ok,
    ).toBe(true)
    const future = parseObservationForm(
      { ...base, observedOn: '2026-11-20' },
      '2026-11-19',
    )
    expect(future.ok).toBe(false)
  })

  it('requires a price and a date', () => {
    const r = parseObservationForm(
      { ...base, price: '', observedOn: '' },
      '2026-11-19',
    )
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.errors.price).toBeTruthy()
      expect(r.errors.observedOn).toBeTruthy()
    }
  })
})

describe('parseObservationForm price', () => {
  it('rejects a $0 price: nobody saw an item for free', () => {
    const r = parseObservationForm(
      { price: '0', observedOn: '2026-11-18', retailer: '', note: '' },
      '2026-11-19',
    )
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.price).toMatch(/more than \$0/)
  })
})

describe('parsePurchaseForm', () => {
  const base = {
    paid: '145',
    purchasedOn: '2026-11-18',
    tax: '',
    shipping: '',
    returnDeadline: '',
    retailer: '',
    note: '',
  }
  const today = '2026-11-19'

  it('leaves blank tax and shipping unset instead of guessing', () => {
    const r = parsePurchaseForm(base, today)
    expect(r).toEqual({
      ok: true,
      value: {
        purchasedOn: '2026-11-18',
        paidCents: 14500,
        taxCents: null,
        shippingCents: null,
        returnDeadline: null,
        retailer: undefined,
        note: undefined,
      },
    })
  })

  it('keeps an explicit zero distinct from blank', () => {
    const r = parsePurchaseForm({ ...base, shipping: '0' }, today)
    expect(r.ok && r.value.shippingCents).toBe(0)
  })

  it('parses tax, shipping, and a return deadline', () => {
    const r = parsePurchaseForm(
      {
        ...base,
        tax: '11.60',
        shipping: '8',
        returnDeadline: '2026-12-18',
      },
      today,
    )
    expect(r.ok && r.value).toMatchObject({
      taxCents: 1160,
      shippingCents: 800,
      returnDeadline: '2026-12-18',
    })
  })

  it('validates each field with a helpful message', () => {
    const r = parsePurchaseForm(
      {
        ...base,
        paid: '',
        tax: 'lots',
        purchasedOn: '2026-11-20',
        returnDeadline: '2026-11-01',
      },
      today,
    )
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.errors.paid).toBeTruthy()
      expect(r.errors.tax).toBeTruthy()
      expect(r.errors.purchasedOn).toMatch(/already made/)
      expect(r.errors.returnDeadline).toMatch(/before the purchase date/)
    }
  })

  it('has no discount: the amount typed is the price paid, as is', () => {
    const r = parsePurchaseForm({ ...base, paid: '$1,234.50' }, today)
    expect(r.ok && r.value.paidCents).toBe(123450)
    expect(r.ok && r.value).not.toHaveProperty('discountCents')
    expect(r.ok && r.value).not.toHaveProperty('itemCents')
  })

  it('requires a price paid and rejects negatives and junk', () => {
    for (const paid of ['', '   ', '-5', 'free', '1.234']) {
      const r = parsePurchaseForm({ ...base, paid }, today)
      expect(r.ok, paid).toBe(false)
      expect(!r.ok && r.errors.paid, paid).toBeTruthy()
    }
  })

  it('accepts $0 for an item you got for free', () => {
    const r = parsePurchaseForm({ ...base, paid: '0' }, today)
    expect(r.ok && r.value.paidCents).toBe(0)
  })
})
