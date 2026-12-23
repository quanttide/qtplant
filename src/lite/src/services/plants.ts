// 工厂服务：GET /plants（清单）、GET /plants/{id}（单厂）
import { ApiError, apiRequest, asObject, asText, optionalText } from './api'
import type { Plant, PlantProduct } from '../models/plant'

const TEXT_FIELDS = ['category', 'city', 'address', 'contact', 'notes'] as const

function parseProduct(value: unknown): PlantProduct {
  const raw = asObject(value, '工厂产品')
  const name = asText(raw.name, '工厂产品')
  const product: PlantProduct = { name }
  const unit = optionalText(raw.unit)
  if (unit !== null) {
    product.unit = unit
  }
  if (raw.price !== undefined && raw.price !== null && raw.price !== '') {
    const price = Number(raw.price)
    if (!Number.isFinite(price) || price < 0) {
      throw new ApiError('工厂产品的数据格式不对', 'payload')
    }
    product.price = price
  }
  return product
}

/** 校验只到「渲染不炸」这一层：缺 id 或厂名就是协议错误，其余字段缺省就不补值 */
export function parsePlant(value: unknown): Plant {
  const raw = asObject(value, '工厂')
  const id = asText(raw.id, '工厂')
  const name = asText(raw.name, '工厂')
  const plant: Plant = { id, name }
  for (const field of TEXT_FIELDS) {
    const text = optionalText(raw[field])
    if (text !== null) {
      plant[field] = text
    }
  }
  // 产能给数字也认：转成字符串原样显示，不另造单位
  if (typeof raw.capacity === 'number' && Number.isFinite(raw.capacity)) {
    plant.capacity = String(raw.capacity)
  } else {
    const capacity = optionalText(raw.capacity)
    if (capacity !== null) {
      plant.capacity = capacity
    }
  }
  if (Array.isArray(raw.products)) {
    plant.products = raw.products.map(parseProduct)
  }
  return plant
}

/** 工厂清单：GET /plants → {"plants":[{…}]} */
export async function listPlants(): Promise<Plant[]> {
  const body = await apiRequest<unknown>('/plants')
  const root = asObject(body, '工厂清单')
  if (!Array.isArray(root.plants)) {
    throw new ApiError('工厂清单的数据格式不对', 'payload')
  }
  return root.plants.map(parsePlant)
}

/** 单厂：GET /plants/{id}；单厂体既可能直接给字段，也可能包一层 {"plant":{…}}，两种都认 */
export async function getPlant(id: string): Promise<Plant> {
  const body = await apiRequest<unknown>(`/plants/${encodeURIComponent(id)}`)
  const root = asObject(body, '工厂')
  return parsePlant('plant' in root ? root.plant : root)
}
