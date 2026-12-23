// 工厂服务：清单包装、单厂两种包法、字段缺省不补值、协议错误不外泄
import { afterEach, describe, expect, it, vi } from 'vitest'
import { API_BASE_URL, ApiError } from './api'
import { getPlant, listPlants, parsePlant } from './plants'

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

describe('listPlants', () => {
  it('取回 {"plants":[…]} 并保留可选字段与产品', async () => {
    stubJson({
      plants: [
        {
          id: 'anhui-fasteners',
          name: '安徽紧固件厂',
          category: '五金紧固件',
          city: '滁州',
          address: '琅琊区创业路 18 号',
          capacity: '每月 120 万件',
          products: [{ name: '六角螺栓', unit: '件', price: 0.8 }, { name: '自攻螺丝', unit: '盒', price: 18 }],
          contact: '0550-555 0100',
          notes: '专做汽车紧固件',
        },
      ],
    })
    const plants = await listPlants()
    expect(plants).toHaveLength(1)
    expect(plants[0]).toMatchObject({
      id: 'anhui-fasteners',
      name: '安徽紧固件厂',
      category: '五金紧固件',
      city: '滁州',
      capacity: '每月 120 万件',
      contact: '0550-555 0100',
    })
    expect(plants[0].products).toEqual([
      { name: '六角螺栓', unit: '件', price: 0.8 },
      { name: '自攻螺丝', unit: '盒', price: 18 },
    ])
  })

  it('字段缺省就真的缺省（不补空串），交给规范层的「待确认」', async () => {
    stubJson({ plants: [{ id: 'nanjing-gear', name: '南京齿轮厂' }] })
    const plants = await listPlants()
    expect(plants[0].capacity).toBeUndefined()
    expect(plants[0].contact).toBeUndefined()
    expect(plants[0].products).toBeUndefined()
  })

  it('产能给数字也认，原样转字符串', async () => {
    stubJson({ plants: [{ id: 'x', name: 'X 厂', capacity: 1200000 }] })
    const plants = await listPlants()
    expect(plants[0].capacity).toBe('1200000')
  })

  it('请求清单的地址就是 /plants', async () => {
    const mock = stubJson({ plants: [] })
    await listPlants()
    expect((mock.mock.calls[0] as [string])[0]).toBe(`${API_BASE_URL}/plants`)
  })

  it('缺 plants 包装：报协议错误，不返回空数组糊弄页面', async () => {
    stubJson({ data: [] })
    await expect(listPlants()).rejects.toMatchObject({ kind: 'payload', message: '工厂清单的数据格式不对' })
  })

  it('工厂缺 id 或厂名：报协议错误并说清是工厂数据', async () => {
    stubJson({ plants: [{ name: '没有 id 的厂' }] })
    await expect(listPlants()).rejects.toBeInstanceOf(ApiError)
    await expect(listPlants()).rejects.toThrow(/工厂的数据格式不对/)
  })

  it('产品缺名称：报协议错误并说清是工厂产品数据', async () => {
    stubJson({ plants: [{ id: 'x', name: 'X 厂', products: [{ unit: '件' }] }] })
    await expect(listPlants()).rejects.toMatchObject({ message: '工厂产品的数据格式不对' })
  })
})

describe('getPlant', () => {
  it('单厂直接给字段', async () => {
    stubJson({ id: 'nanjing-gear', name: '南京齿轮厂', city: '南京' })
    const plant = await getPlant('nanjing-gear')
    expect(plant.name).toBe('南京齿轮厂')
  })

  it('单厂包一层 {"plant":{…}} 也认', async () => {
    stubJson({ plant: { id: 'anhui-fasteners', name: '安徽紧固件厂' } })
    const plant = await getPlant('anhui-fasteners')
    expect(plant.id).toBe('anhui-fasteners')
  })

  it('id 先转义再拼路径', async () => {
    const mock = stubJson({ id: 'a b', name: '空格厂' })
    await getPlant('a b')
    expect((mock.mock.calls[0] as [string])[0]).toBe(`${API_BASE_URL}/plants/a%20b`)
  })

  it('404 带状态码抛给页面，由页面决定说「这家工厂没找到」', async () => {
    stubJson({ error: '工厂不存在' }, 404)
    await expect(getPlant('nope')).rejects.toMatchObject({ kind: 'http', status: 404 })
  })
})

describe('parsePlant', () => {
  it('文本字段为空串等于没写', () => {
    const plant = parsePlant({ id: 'x', name: 'X 厂', capacity: '   ', contact: '' })
    expect(plant.capacity).toBeUndefined()
    expect(plant.contact).toBeUndefined()
  })

  it('产品价格缺省就不写，不补 0', () => {
    const plant = parsePlant({ id: 'x', name: 'X 厂', products: [{ name: '螺栓' }] })
    expect(plant.products).toEqual([{ name: '螺栓' }])
  })
})
