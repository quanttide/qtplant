// 订单服务：POST /orders、GET /orders?plantId=、GET /orders/summary?plantId=
import { ApiError, apiRequest, asObject, asText, optionalText } from './api'
import type { CreateOrderInput, Order, OrderItem, OrderSummary } from '../models/order'

function parseItem(value: unknown): OrderItem {
  const raw = asObject(value, '订单条目')
  const product = asText(raw.product, '订单条目')
  const qty = Number(raw.qty)
  if (!Number.isFinite(qty) || qty < 1) {
    throw new ApiError('订单条目的数量不对', 'payload')
  }
  const unitPrice = Number(raw.unitPrice)
  if (!Number.isFinite(unitPrice) || unitPrice < 0) {
    throw new ApiError('订单条目的单价不对', 'payload')
  }
  return { product, qty, unitPrice }
}

export function parseOrder(value: unknown): Order {
  const raw = asObject(value, '订单')
  const id = asText(raw.id, '订单')
  const plantId = optionalText(raw.plantId) ?? ''
  const items = Array.isArray(raw.items) ? raw.items.map(parseItem) : []
  const dueDate = optionalText(raw.dueDate) ?? undefined
  const createdAt = optionalText(raw.createdAt) ?? undefined
  return {
    id,
    plantId,
    items,
    ...(dueDate === undefined ? {} : { dueDate }),
    ...(createdAt === undefined ? {} : { createdAt }),
  }
}

/** 下单：POST /orders → 201 {"order":{…}}；没包层直接给订单对象也认 */
export async function createOrder(input: CreateOrderInput): Promise<Order> {
  const body = await apiRequest<unknown>('/orders', { method: 'POST', body: input })
  const root = asObject(body, '订单')
  return parseOrder('order' in root ? root.order : root)
}

/** 工厂订单：GET /orders?plantId= → {"orders":[…]} */
export async function listOrders(plantId: string): Promise<Order[]> {
  const query = `?plantId=${encodeURIComponent(plantId)}`
  const body = await apiRequest<unknown>(`/orders${query}`)
  const root = asObject(body, '订单列表')
  if (!Array.isArray(root.orders)) {
    throw new ApiError('订单列表的数据格式不对', 'payload')
  }
  return root.orders.map(parseOrder)
}

/** 生产看板：GET /orders/summary?plantId= → {plantId,count,topProduct,busiestDay} */
export async function getOrderSummary(plantId: string): Promise<OrderSummary> {
  const query = `?plantId=${encodeURIComponent(plantId)}`
  const body = await apiRequest<unknown>(`/orders/summary${query}`)
  const raw = asObject(body, '看板')
  const count = Number(raw.count)
  if (!Number.isFinite(count) || count < 0) {
    throw new ApiError('看板的数据格式不对', 'payload')
  }
  return {
    plantId: optionalText(raw.plantId) ?? plantId,
    count,
    topProduct: optionalText(raw.topProduct),
    busiestDay: optionalText(raw.busiestDay),
  }
}
