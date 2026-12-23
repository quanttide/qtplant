// 订单与看板：字段以 provider 契约为准（POST /orders、GET /orders/summary）。
export interface OrderItem {
  product: string
  qty: number
  unitPrice: number
}

export interface Order {
  id: string
  plantId: string
  items: OrderItem[]
  dueDate?: string
  createdAt?: string
}

export interface CreateOrderInput {
  plantId: string
  items: OrderItem[]
  dueDate: string
}

export interface OrderSummary {
  plantId: string
  /** 本月下单件数 */
  count: number
  /** 产量最高的产品；没有订单时为 null */
  topProduct: string | null
  /** 下单最多的一天；没有订单时为 null */
  busiestDay: string | null
}

/** 下单表单一行的本地状态：输入框里全是字符串，提交时才转成数字 */
export interface OrderDraftRow {
  key: string
  product: string
  qty: string
  unitPrice: string
}

/** 金额显示：去掉多余的小数位，36.50 不写成 36.5000 */
export function formatMoney(value: number): string {
  if (!Number.isFinite(value)) {
    return '—'
  }
  const fixed = value.toFixed(2)
  return fixed.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')
}

export function totalOf(items: OrderItem[]): number {
  return items.reduce((sum, item) => sum + item.unitPrice * item.qty, 0)
}

export interface ParsedOrderItems {
  items: OrderItem[]
}

export interface InvalidOrderItems {
  error: string
}

/**
 * 表单行 → 接口条目。校验只做「能不能下单」这一层：
 * 产品名不能空、数量是正整数、单价是非负数；不合法就给一句人话，不抛异常。
 * 空行（产品名和单价都没填）直接跳过，不拦着用户提交。
 */
export function parseOrderRows(rows: OrderDraftRow[]): ParsedOrderItems | InvalidOrderItems {
  const items: OrderItem[] = []
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index]
    const product = row.product.trim()
    const qtyText = row.qty.trim()
    const priceText = row.unitPrice.trim()
    // 数量有默认值 1：没填产品名、也没填单价的行就是空行，直接跳过，
    // 不该因为「默认 1 件」就把用户还没动手的那一行判成填错
    const blank = product === '' && priceText === ''
    if (blank) {
      continue
    }
    const position = `第 ${index + 1} 行`
    if (product === '') {
      return { error: `${position}还差产品名` }
    }
    const qty = Number(qtyText)
    if (!Number.isInteger(qty) || qty < 1) {
      return { error: `${position}的数量要填 1 以上的整数` }
    }
    const unitPrice = Number(priceText)
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      return { error: `${position}的单价要填 0 以上的数字` }
    }
    items.push({ product, qty, unitPrice })
  }
  if (items.length === 0) {
    return { error: '先填一行产品再提交' }
  }
  return { items }
}

export interface ParsedOrderDraft {
  items: OrderItem[]
  dueDate: string
}

export interface InvalidOrderDraft {
  error: string
}

/** 整张下单草稿：行校验通过后，还差一个要货日期 */
export function parseOrderDraft(rows: OrderDraftRow[], dueDateText: string): ParsedOrderDraft | InvalidOrderDraft {
  const parsed = parseOrderRows(rows)
  if ('error' in parsed) {
    return parsed
  }
  const dueDate = dueDateText.trim()
  if (dueDate === '') {
    return { error: '先选一个要货日期' }
  }
  return { items: parsed.items, dueDate }
}
