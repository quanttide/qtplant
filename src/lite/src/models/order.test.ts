// 表单行的校验与金额显示：不合法就给一句人话，不抛异常
import { describe, expect, it } from 'vitest'
import { formatMoney, parseOrderDraft, parseOrderRows, totalOf } from './order'
import type { OrderDraftRow } from './order'

function row(partial: Partial<OrderDraftRow>): OrderDraftRow {
  return { key: Math.random().toString(36), product: '', qty: '1', unitPrice: '', ...partial }
}

describe('parseOrderRows', () => {
  it('字符串行转成接口要的条目', () => {
    const parsed = parseOrderRows([
      row({ product: '六角螺栓', qty: '100', unitPrice: '0.8' }),
      row({ product: '自攻螺丝', qty: '2', unitPrice: '18' }),
    ])
    expect(parsed).toEqual({
      items: [
        { product: '六角螺栓', qty: 100, unitPrice: 0.8 },
        { product: '自攻螺丝', qty: 2, unitPrice: 18 },
      ],
    })
  })

  it('产品名和单价都空的行跳过，不拦着用户提交', () => {
    const parsed = parseOrderRows([row({}), row({ product: '六角螺栓', qty: '1', unitPrice: '0.8' })])
    expect('items' in parsed && parsed.items).toHaveLength(1)
  })

  it('全空：先让用户填一行', () => {
    expect(parseOrderRows([row({})])).toEqual({ error: '先填一行产品再提交' })
  })

  it('有数量没产品名：点名第几行', () => {
    expect(parseOrderRows([row({ qty: '2', unitPrice: '0.8' })])).toEqual({ error: '第 1 行还差产品名' })
  })

  it('数量不是正整数：说清要求', () => {
    expect(parseOrderRows([row({ product: '六角螺栓', qty: '0', unitPrice: '0.8' })])).toEqual({
      error: '第 1 行的数量要填 1 以上的整数',
    })
    expect(parseOrderRows([row({ product: '六角螺栓', qty: '1.5', unitPrice: '0.8' })])).toEqual({
      error: '第 1 行的数量要填 1 以上的整数',
    })
  })

  it('单价为负或不是数字：拦下', () => {
    expect(parseOrderRows([row({ product: '六角螺栓', qty: '1', unitPrice: '-1' })])).toEqual({
      error: '第 1 行的单价要填 0 以上的数字',
    })
    expect(parseOrderRows([row({ product: '六角螺栓', qty: '1', unitPrice: 'abc' })])).toEqual({
      error: '第 1 行的单价要填 0 以上的数字',
    })
  })

  it('第二行错就点第二行', () => {
    expect(
      parseOrderRows([
        row({ product: '六角螺栓', qty: '1', unitPrice: '0.8' }),
        row({ product: '', qty: '1', unitPrice: '9' }),
      ]),
    ).toEqual({ error: '第 2 行还差产品名' })
  })
})

describe('parseOrderDraft', () => {
  it('行填好 + 要货日期齐了才能提交', () => {
    const parsed = parseOrderDraft([row({ product: '六角螺栓', qty: '2', unitPrice: '0.8' })], '2026-12-30')
    expect(parsed).toEqual({
      items: [{ product: '六角螺栓', qty: 2, unitPrice: 0.8 }],
      dueDate: '2026-12-30',
    })
  })

  it('没选要货日期：给一句人话', () => {
    expect(parseOrderDraft([row({ product: '六角螺栓', qty: '2', unitPrice: '0.8' })], '  ')).toEqual({
      error: '先选一个要货日期',
    })
  })

  it('行里没填东西：先报行的问题，不越过行去报日期', () => {
    expect(parseOrderDraft([row({})], '')).toEqual({ error: '先填一行产品再提交' })
  })
})

describe('金额', () => {
  it('去掉多余的零，不丢小数', () => {
    expect(formatMoney(28)).toBe('28')
    expect(formatMoney(26.5)).toBe('26.5')
    expect(formatMoney(26.05)).toBe('26.05')
  })

  it('合计按数量乘单价', () => {
    expect(totalOf([{ product: '六角螺栓', qty: 100, unitPrice: 0.8 }, { product: '自攻螺丝', qty: 2, unitPrice: 18 }])).toBe(116)
    expect(totalOf([])).toBe(0)
  })
})
