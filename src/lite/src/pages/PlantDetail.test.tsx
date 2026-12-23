// 工厂详情页：事实、下单表单（增删行、要货日期）、成功后显示单号
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import App from '../App'
import { routesFetch } from '../test/fetch'
import { testOrder, testPlants } from '../test/fixtures'

let routes: Record<string, unknown>
let fetchMock: ReturnType<typeof routesFetch>

beforeEach(() => {
  routes = {
    'GET /plants/anhui-fasteners': testPlants[0],
    'POST /orders': { status: 201, body: { order: testOrder } },
  }
  fetchMock = routesFetch(routes)
  window.history.pushState({}, '', '/plant/anhui-fasteners')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

function openDetail() {
  render(<App />)
}

async function fillFirstRow(product: string, qty: string, unitPrice: string) {
  fireEvent.change(screen.getByLabelText('第1行产品名'), { target: { value: product } })
  fireEvent.change(screen.getByLabelText('第1行数量'), { target: { value: qty } })
  fireEvent.change(screen.getByLabelText('第1行单价'), { target: { value: unitPrice } })
}

function postCalls() {
  return fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === 'POST')
}

describe('工厂详情', () => {
  it('厂名、地址、产能、联系、产品都在，且带返回入口', async () => {
    openDetail()
    expect(await screen.findByRole('heading', { level: 1, name: '安徽紧固件厂' })).toBeInTheDocument()
    expect(screen.getByText('滁州 琅琊区创业路 18 号')).toBeInTheDocument()
    expect(screen.getByText('每月 120 万件')).toBeInTheDocument()
    expect(screen.getByText('0550-555 0100')).toBeInTheDocument()
    expect(screen.getByText('六角螺栓')).toBeInTheDocument()
    expect(screen.getByText('自攻螺丝')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← 工厂' })).toHaveAttribute('href', '/')
  })

  it('工厂不存在：说「这家工厂没找到」，不吐状态码', async () => {
    routes['GET /plants/anhui-fasteners'] = { status: 404, body: { error: '工厂不存在' } }
    openDetail()
    expect(await screen.findByRole('alert')).toHaveTextContent('这家工厂没找到')
  })

  it('提交成功后原地显示单号，并按契约发出载荷', async () => {
    openDetail()
    await screen.findByRole('heading', { level: 1 })
    await fillFirstRow('六角螺栓', '100', '0.8')
    fireEvent.change(screen.getByLabelText('要货日期'), { target: { value: '2026-12-30' } })
    fireEvent.click(screen.getByRole('button', { name: '提交' }))

    expect(await screen.findByText('已下单 · 单号 ord-7')).toBeInTheDocument()
    const calls = postCalls()
    expect(calls).toHaveLength(1)
    const [url, init] = calls[0] as [string, RequestInit]
    expect(url).toMatch(/\/orders$/)
    expect(JSON.parse(init.body as string)).toEqual({
      plantId: 'anhui-fasteners',
      items: [{ product: '六角螺栓', qty: 100, unitPrice: 0.8 }],
      dueDate: '2026-12-30',
    })
  })

  it('可增行、可删行，删到只剩一行也留着一行空白', async () => {
    openDetail()
    await screen.findByRole('heading', { level: 1 })
    expect(screen.getAllByLabelText(/产品名/)).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /加一行/ }))
    expect(screen.getAllByLabelText(/产品名/)).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: '删除第2行' }))
    expect(screen.getAllByLabelText(/产品名/)).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: '删除第1行' }))
    expect(screen.getAllByLabelText(/产品名/)).toHaveLength(1)
  })

  it('没填产品就提交：点名第几行，且不发请求', async () => {
    openDetail()
    await screen.findByRole('heading', { level: 1 })
    fireEvent.click(screen.getByRole('button', { name: '提交' }))
    expect(screen.getByRole('alert')).toHaveTextContent('先填一行产品再提交')
    expect(postCalls()).toHaveLength(0)
  })

  it('没选要货日期就提交：说清还差什么，且不发请求', async () => {
    openDetail()
    await screen.findByRole('heading', { level: 1 })
    await fillFirstRow('六角螺栓', '1', '0.8')
    fireEvent.click(screen.getByRole('button', { name: '提交' }))
    expect(screen.getByRole('alert')).toHaveTextContent('先选一个要货日期')
    expect(postCalls()).toHaveLength(0)
  })

  it('下单失败：把服务端的人话显示出来', async () => {
    routes['POST /orders'] = { status: 400, body: { error: '要货日期不能早于今天' } }
    openDetail()
    await screen.findByRole('heading', { level: 1 })
    await fillFirstRow('六角螺栓', '1', '0.8')
    fireEvent.change(screen.getByLabelText('要货日期'), { target: { value: '2020-01-01' } })
    fireEvent.click(screen.getByRole('button', { name: '提交' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('要货日期不能早于今天')
  })

  it('压入页不显示底部页签，把一屏留给表单', async () => {
    openDetail()
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByRole('navigation', { name: '主导航' })).toBeNull()
  })
})
