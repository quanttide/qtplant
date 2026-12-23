// 工厂档案的展示口径：一句介绍、产能、地址，缺字段说「待确认」
import { describe, expect, it } from 'vitest'
import { PENDING_LABEL, plantAddress, plantCapacity, plantIntro } from './plant'

describe('plantIntro', () => {
  it('优先用备注', () => {
    expect(plantIntro({ id: 'x', name: 'X 厂', category: '五金', city: '滁州', notes: '专做紧固件' })).toBe('专做紧固件')
  })

  it('没备注就用品类 · 城市拼一句', () => {
    expect(plantIntro({ id: 'x', name: 'X 厂', category: '五金', city: '滁州' })).toBe('五金 · 滁州')
  })

  it('什么都没给：写待确认', () => {
    expect(plantIntro({ id: 'x', name: 'X 厂' })).toBe(PENDING_LABEL)
  })
})

describe('plantCapacity', () => {
  it('有产能就带上前缀', () => {
    expect(plantCapacity({ id: 'x', name: 'X 厂', capacity: '每月 120 万件' })).toBe('产能 每月 120 万件')
  })

  it('没产能就明说待确认', () => {
    expect(plantCapacity({ id: 'x', name: 'X 厂' })).toBe('产能待确认')
  })
})

describe('plantAddress', () => {
  it('城市和街道拼起来', () => {
    expect(plantAddress({ id: 'x', name: 'X 厂', city: '滁州', address: '创业路 18 号' })).toBe('滁州 创业路 18 号')
  })

  it('只有城市也不丢', () => {
    expect(plantAddress({ id: 'x', name: 'X 厂', city: '南京' })).toBe('南京')
  })

  it('什么都没给：写待确认', () => {
    expect(plantAddress({ id: 'x', name: 'X 厂' })).toBe(PENDING_LABEL)
  })
})
