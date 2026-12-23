import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ApiError, errorMessage } from '../services/api'
import { getPlant } from '../services/plants'
import { createOrder } from '../services/orders'
import { formatMoney, parseOrderDraft, parseOrderRows, totalOf } from '../models/order'
import type { OrderDraftRow } from '../models/order'
import { PENDING_LABEL, plantAddress } from '../models/plant'
import type { Plant } from '../models/plant'
import { ROUTE_PATHS } from '../routes'

let rowSeq = 0

function makeRow(): OrderDraftRow {
  rowSeq += 1
  return { key: `row-${rowSeq}`, product: '', qty: '1', unitPrice: '' }
}

type RowField = 'product' | 'qty' | 'unitPrice'

// 下单表单：三列（产品/数量/单价），可增行删行，加一个要货日期
function OrderForm({ plantId }: { plantId: string }) {
  const [rows, setRows] = useState<OrderDraftRow[]>(() => [makeRow()])
  const [dueDate, setDueDate] = useState('')
  const [pending, setPending] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  function updateRow(key: string, field: RowField, value: string) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, [field]: value } : row)))
  }

  function addRow() {
    setRows((current) => [...current, makeRow()])
  }

  function removeRow(key: string) {
    setRows((current) => {
      const rest = current.filter((row) => row.key !== key)
      return rest.length > 0 ? rest : [makeRow()]
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = parseOrderDraft(rows, dueDate)
    if ('error' in parsed) {
      setFormError(parsed.error)
      return
    }
    setFormError(null)
    setDone(null)
    setPending(true)
    try {
      const order = await createOrder({ plantId, items: parsed.items, dueDate: parsed.dueDate })
      setDone(`已下单 · 单号 ${order.id}`)
      setRows([makeRow()])
      setDueDate('')
    } catch (reason) {
      setFormError(errorMessage(reason, '没下成功，请稍后重试'))
    } finally {
      setPending(false)
    }
  }

  const estimated = parseOrderRows(rows)

  return (
    <form className="orderForm" onSubmit={handleSubmit} noValidate>
      <div className="orderHead">
        <h2>下单</h2>
      </div>

      <div className="orderGrid" aria-hidden="true">
        <span>产品</span>
        <span>数量</span>
        <span>单价</span>
      </div>

      {rows.map((row, index) => (
        <div className="orderRow" key={row.key}>
          <input
            className="orderInput orderInputName"
            aria-label={`第${index + 1}行产品名`}
            placeholder="产品名"
            value={row.product}
            onChange={(event) => updateRow(row.key, 'product', event.target.value)}
          />
          <input
            className="orderInput"
            aria-label={`第${index + 1}行数量`}
            inputMode="numeric"
            type="number"
            min="1"
            step="1"
            value={row.qty}
            onChange={(event) => updateRow(row.key, 'qty', event.target.value)}
          />
          <input
            className="orderInput"
            aria-label={`第${index + 1}行单价`}
            inputMode="decimal"
            type="number"
            min="0"
            step="0.01"
            placeholder="单价"
            value={row.unitPrice}
            onChange={(event) => updateRow(row.key, 'unitPrice', event.target.value)}
          />
          <button
            type="button"
            className="rowRemove"
            aria-label={`删除第${index + 1}行`}
            onClick={() => removeRow(row.key)}
          >
            ×
          </button>
        </div>
      ))}

      <div className="orderActions">
        <button type="button" className="btnGhost" onClick={addRow}>
          ＋ 加一行
        </button>
        {!('error' in estimated) && (
          <span className="orderTotal">合计 {formatMoney(totalOf(estimated.items))} 元</span>
        )}
      </div>

      <label className="dueField">
        <span className="dueLabel">要货日期</span>
        <input
          className="orderInput dueInput"
          type="date"
          value={dueDate}
          onChange={(event) => setDueDate(event.target.value)}
        />
      </label>

      {formError !== null && (
        <p className="formError" role="alert">
          {formError}
        </p>
      )}

      <button type="submit" className="btnPrimary btnBlock" disabled={pending}>
        {pending ? '提交中…' : '提交'}
      </button>

      {done !== null && (
        <p className="orderDone" role="status">
          {done}
        </p>
      )}
    </form>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="fact">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

type DetailState =
  | { status: 'loading' }
  | { status: 'ready'; plant: Plant }
  | { status: 'error'; message: string }

// 工厂详情：只留下单前真会看的几行事实，剩下的屏幅给表单
export default function PlantDetail() {
  const { id = '' } = useParams()
  const [state, setState] = useState<DetailState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    getPlant(id)
      .then((plant) => {
        if (alive) {
          setState({ status: 'ready', plant })
        }
      })
      .catch((reason: unknown) => {
        if (!alive) {
          return
        }
        if (reason instanceof ApiError && reason.status === 404) {
          setState({ status: 'error', message: '这家工厂没找到' })
          return
        }
        setState({ status: 'error', message: errorMessage(reason, '工厂没加载出来，请稍后重试') })
      })
    return () => {
      alive = false
    }
  }, [id, attempt])

  function reload() {
    setState({ status: 'loading' })
    setAttempt((count) => count + 1)
  }

  // 从一家厂切到另一家厂时组件不重挂：旧厂的数据不能当成新厂来显示
  const view: DetailState = state.status === 'ready' && state.plant.id !== id ? { status: 'loading' } : state

  return (
    <div className="page">
      <Link className="backLink" to={ROUTE_PATHS.plants}>
        ← 工厂
      </Link>

      {view.status === 'error' && (
        <div className="notice" role="alert">
          <p>{view.message}</p>
          <button type="button" className="btnPrimary" onClick={reload}>
            重新加载
          </button>
        </div>
      )}

      {view.status === 'loading' && <p className="hint">正在加载工厂…</p>}

      {view.status === 'ready' && (
        <>
          <header className="pageHead pageHeadTight">
            <h1>{view.plant.name}</h1>
            {view.plant.category !== undefined && <p className="pageLead">{view.plant.category}</p>}
          </header>

          <dl className="facts">
            <Fact label="地址" value={plantAddress(view.plant)} />
            <Fact label="产能" value={view.plant.capacity?.trim() || PENDING_LABEL} />
            {view.plant.contact !== undefined && <Fact label="联系" value={view.plant.contact} />}
            {view.plant.notes !== undefined && <Fact label="备注" value={view.plant.notes} />}
          </dl>

          {view.plant.products !== undefined && view.plant.products.length > 0 && (
            <p className="chips">
              {view.plant.products.map((product) => (
                <span className="chip" key={product.name}>
                  {product.name}
                </span>
              ))}
            </p>
          )}

          <OrderForm plantId={view.plant.id} />
        </>
      )}
    </div>
  )
}
