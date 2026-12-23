import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { errorMessage } from '../services/api'
import { getOrderSummary } from '../services/orders'
import type { OrderSummary } from '../models/order'
import { listPlants } from '../services/plants'

type BoardState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'empty'; plantName?: string; note: string }
  | { status: 'ready'; plantName?: string; summary: OrderSummary }

// 生产看板：一屏三个数，不画图
export default function Board() {
  const [searchParams] = useSearchParams()
  const wantedId = searchParams.get('plantId') ?? ''
  const [state, setState] = useState<BoardState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true

    async function load(): Promise<BoardState> {
      let plantId = wantedId
      let plantName: string | undefined
      if (plantId === '') {
        // 没指定工厂就看第一家：看板是给「这家厂的厂长」看的，不做多厂切换，免得一屏塞两个控件
        const plants = await listPlants()
        if (plants.length === 0) {
          return { status: 'empty', note: '还没有收录工厂' }
        }
        plantId = plants[0].id
        plantName = plants[0].name
      }
      const summary = await getOrderSummary(plantId)
      if (summary.count === 0) {
        return { status: 'empty', note: '还没有订单', ...(plantName === undefined ? {} : { plantName }) }
      }
      return { status: 'ready', summary, ...(plantName === undefined ? {} : { plantName }) }
    }

    load()
      .then((next) => {
        if (alive) {
          setState(next)
        }
      })
      .catch((reason: unknown) => {
        if (alive) {
          setState({ status: 'error', message: errorMessage(reason, '看板没加载出来，请稍后重试') })
        }
      })
    return () => {
      alive = false
    }
  }, [wantedId, attempt])

  function reload() {
    setState({ status: 'loading' })
    setAttempt((count) => count + 1)
  }

  const plantName =
    state.status === 'ready' || state.status === 'empty' ? state.plantName ?? '本月到现在' : '本月到现在'

  return (
    <div className="page">
      <header className="pageHead">
        <h1>生产看板</h1>
        <p className="pageLead">{plantName}</p>
      </header>

      {state.status === 'loading' && <p className="hint">正在加载看板…</p>}

      {state.status === 'error' && (
        <div className="notice" role="alert">
          <p>{state.message}</p>
          <button type="button" className="btnPrimary" onClick={reload}>
            重新加载
          </button>
        </div>
      )}

      {state.status === 'empty' && (
        <div className="boardEmpty">
          <p className="boardEmptyText">{state.note}</p>
          <p className="hint">下单之后，这里会显示下单件数、产量最高的产品和下单最多的一天</p>
        </div>
      )}

      {state.status === 'ready' && (
        <section className="boardList" aria-label="本月三个数">
          <div className="boardRow">
            <span className="boardLabel">本月下单</span>
            <span className="boardValue">
              {state.summary.count}
              <small>件</small>
            </span>
          </div>
          <div className="boardRow">
            <span className="boardLabel">产量最高</span>
            <span className="boardValue">{state.summary.topProduct ?? '—'}</span>
          </div>
          <div className="boardRow">
            <span className="boardLabel">下单最多</span>
            <span className="boardValue">{state.summary.busiestDay ?? '—'}</span>
          </div>
        </section>
      )}
    </div>
  )
}
