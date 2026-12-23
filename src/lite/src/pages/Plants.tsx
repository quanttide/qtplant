import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../services/api'
import { listPlants } from '../services/plants'
import { plantCapacity, plantIntro } from '../models/plant'
import type { Plant } from '../models/plant'
import { plantPath } from '../routes'

type PlantsState =
  | { status: 'loading' }
  | { status: 'ready'; plants: Plant[] }
  | { status: 'error'; message: string }

// 工厂清单：一屏就是「这家厂叫什么、做什么、产能在哪、点进去下单」
export default function Plants() {
  const [state, setState] = useState<PlantsState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    listPlants()
      .then((plants) => {
        if (alive) {
          setState({ status: 'ready', plants })
        }
      })
      .catch((reason: unknown) => {
        if (alive) {
          setState({ status: 'error', message: errorMessage(reason, '工厂没加载出来，请稍后重试') })
        }
      })
    return () => {
      alive = false
    }
  }, [attempt])

  // 重试：先回到骨架态，再改 attempt 触发重新取数
  function reload() {
    setState({ status: 'loading' })
    setAttempt((count) => count + 1)
  }

  return (
    <div className="page">
      <header className="pageHead">
        <h1>工厂</h1>
        <p className="pageLead">量潮工厂中心 · 看厂、下单</p>
      </header>

      {state.status === 'error' && (
        <div className="notice" role="alert">
          <p>{state.message}</p>
          <button type="button" className="btnPrimary" onClick={reload}>
            重新加载
          </button>
        </div>
      )}

      {state.status === 'loading' && <p className="hint">正在加载工厂…</p>}

      {state.status === 'ready' && state.plants.length === 0 && (
        <div className="notice">
          <p>还没有收录工厂</p>
          <p className="hint">先在 src/site/data 收录一家厂，这里就有内容了</p>
        </div>
      )}

      {state.status === 'ready' && state.plants.length > 0 && (
        <ul className="plantList">
          {state.plants.map((plant) => (
            <li key={plant.id}>
              <Link
                className="plantCard"
                to={plantPath(plant.id)}
                aria-label={`${plant.name} 工厂详情`}
              >
                <span className="plantCardTop">
                  <span className="plantName">{plant.name}</span>
                  {plant.category !== undefined && <span className="chip">{plant.category}</span>}
                </span>
                <span className="plantIntro">{plantIntro(plant)}</span>
                <span className="plantFoot">
                  <span className="plantCapacity">{plantCapacity(plant)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
