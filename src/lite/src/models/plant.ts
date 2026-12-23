// 工厂档案：字段与 provider 契约（GET /plants）对齐。
// Lite 只声明自己用得到的字段；缺字段按规范显示「待确认」，不编值。
export interface PlantProduct {
  name: string
  unit?: string
  price?: number
}

export interface Plant {
  id: string
  name: string
  category?: string
  city?: string
  address?: string
  /** 产能，给的是原文（如「每月 12 万件」）；缺省就写待确认 */
  capacity?: string
  products?: PlantProduct[]
  contact?: string
  notes?: string
}

/** 规范里字段缺省时的统一说法：宁可空着，也不编 */
export const PENDING_LABEL = '待确认'

/** 一句介绍：优先备注，其次品类 · 城市拼一句 */
export function plantIntro(plant: Plant): string {
  const notes = plant.notes?.trim()
  if (notes) {
    return notes
  }
  const parts = [plant.category, plant.city]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
  return parts.length > 0 ? parts.join(' · ') : PENDING_LABEL
}

/** 产能一行：没有就明说待确认，不拿空字符串糊弄 */
export function plantCapacity(plant: Plant): string {
  const capacity = plant.capacity?.trim()
  return capacity ? `产能 ${capacity}` : `产能${PENDING_LABEL}`
}

/** 地址一行：城市 + 街道拼起来，缺哪段说哪段 */
export function plantAddress(plant: Plant): string {
  const parts = [plant.city, plant.address]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
  return parts.length > 0 ? parts.join(' ') : PENDING_LABEL
}
