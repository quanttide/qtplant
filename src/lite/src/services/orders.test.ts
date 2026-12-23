// 订单服务：下单载荷、单号取回、看板三数、错误口径
import { afterEach, describe, expect, it, vi } from 'vitest'
import { API_BASE_URL } from './api'
import { createOrder, getOrderSummary, listOrders } from './orders'
import type { CreateOrderInput } from '../models/order'

function stubJson(body: unknown, status = 200) {
  const mock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

const input: CreateOrderInput = {
  plantId: 'anhui-fasteners',
  items: [
    { product: '六角螺栓', qty: 100, unitPrice: 0.8 },
    { product: '自攻螺丝', qty: 2, unitPrice: 18 },
  ],
  dueDate: '2026-12-30',
}

describe('createOrder', () => {
  it('POST /orders，body 按契约三个字段', async () => {
    const mock = stubJson({ order: { id: 'ord-1', plantId: 'anhui-fasteners', items: input.items, dueDate: '2026-12-30' } }, 201)
    const order = await createOrder(input)
    const [url, init] = mock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(`${API_BASE_URL}/orders`)
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body as string)).toEqual(input)
    expect(order.id).toBe('ord-1')
    expect(order.dueDate).toBe('2026-12-30')
    expect(order.items).toHaveLength(2)
  })

  it('没包层的订单对象也认', async () => {
    stubJson({ id: 'ord-2', plantId: 'anhui-fasteners', items: [], dueDate: '2026-12-30' }, 201)
    await expect(createOrder(input)).resolves.toMatchObject({ id: 'ord-2', plantId: 'anhui-fasteners' })
  })

  it('缺单号：报协议错误，不把 undefined 显示成单号', async () => {
    stubJson({ order: {} }, 201)
    await expect(createOrder(input)).rejects.toMatchObject({ message: '订单的数据格式不对' })
  })

  it('乱账条目（数量 < 1）拦在服务层', async () => {
    stubJson({ order: { id: 'ord-3', items: [{ product: '六角螺栓', qty: 0, unitPrice: 0.8 }] } }, 201)
    await expect(createOrder(input)).rejects.toMatchObject({ kind: 'payload', message: '订单条目的数量不对' })
  })

  it('单价为负：报协议错误', async () => {
    stubJson({ order: { id: 'ord-4', items: [{ product: '六角螺栓', qty: 1, unitPrice: -1 }] } }, 201)
    await expect(createOrder(input)).rejects.toMatchObject({ kind: 'payload', message: '订单条目的单价不对' })
  })

  it('400 时把服务端的 error 原话抛给页面', async () => {
    stubJson({ error: '要货日期不能早于今天' }, 400)
    await expect(createOrder(input)).rejects.toMatchObject({ message: '要货日期不能早于今天', status: 400 })
  })
})

describe('getOrderSummary', () => {
  it('看板三数照契约解析', async () => {
    const mock = stubJson({ plantId: 'anhui-fasteners', count: 4200, topProduct: '六角螺栓', busiestDay: '2026-12-18' })
    const summary = await getOrderSummary('anhui-fasteners')
    expect((mock.mock.calls[0] as [string])[0]).toBe(`${API_BASE_URL}/orders/summary?plantId=anhui-fasteners`)
    expect(summary).toEqual({
      plantId: 'anhui-fasteners',
      count: 4200,
      topProduct: '六角螺栓',
      busiestDay: '2026-12-18',
    })
  })

  it('空看板：count 为 0、两项为 null，页面据此写「还没有订单」', async () => {
    stubJson({ plantId: 'anhui-fasteners', count: 0, topProduct: null, busiestDay: null })
    const summary = await getOrderSummary('anhui-fasteners')
    expect(summary.count).toBe(0)
    expect(summary.topProduct).toBeNull()
    expect(summary.busiestDay).toBeNull()
  })

  it('count 缺失：报协议错误', async () => {
    stubJson({ plantId: 'anhui-fasteners' })
    await expect(getOrderSummary('anhui-fasteners')).rejects.toMatchObject({ kind: 'payload', message: '看板的数据格式不对' })
  })

  it('plantId 转义进查询串', async () => {
    const mock = stubJson({ plantId: 'a b', count: 1 })
    await getOrderSummary('a b')
    expect((mock.mock.calls[0] as [string])[0]).toBe(`${API_BASE_URL}/orders/summary?plantId=a%20b`)
  })
})

describe('listOrders', () => {
  it('按工厂取订单并解析条目', async () => {
    const mock = stubJson({
      orders: [
        { id: 'ord-1', plantId: 'anhui-fasteners', items: [{ product: '六角螺栓', qty: 100, unitPrice: 0.8 }], dueDate: '2026-12-30' },
      ],
    })
    const orders = await listOrders('anhui-fasteners')
    expect((mock.mock.calls[0] as [string])[0]).toBe(`${API_BASE_URL}/orders?plantId=anhui-fasteners`)
    expect(orders).toHaveLength(1)
    expect(orders[0].items[0]).toEqual({ product: '六角螺栓', qty: 100, unitPrice: 0.8 })
  })

  it('缺 orders 包装：报协议错误', async () => {
    stubJson({})
    await expect(listOrders('anhui-fasteners')).rejects.toMatchObject({ kind: 'payload', message: '订单列表的数据格式不对' })
  })
})
