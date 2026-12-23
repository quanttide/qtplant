import type { Plant } from '../models/plant'
import type { Order, OrderSummary } from '../models/order'

// 页面测试的夹具：数据形状照 provider 契约（GET /plants），字段可缺省（缺省按规范显示「待确认」）
export const testPlants: Plant[] = [
  {
    id: 'anhui-fasteners',
    name: '安徽紧固件厂',
    category: '五金紧固件',
    city: '滁州',
    address: '琅琊区创业路 18 号',
    capacity: '每月 120 万件',
    products: [
      { name: '六角螺栓', unit: '件', price: 0.8 },
      { name: '自攻螺丝', unit: '盒', price: 18 },
    ],
    contact: '0550-555 0100',
    notes: '专做汽车紧固件，小批量也接',
  },
  {
    id: 'chuzhou-carton',
    name: '滁州纸箱厂',
    category: '纸箱包装',
    city: '滁州',
    capacity: '每月 30 万平方米',
  },
  {
    // 故意不给 capacity/contact：卡片与详情要能把「待确认」说清楚，而不是留空
    id: 'nanjing-gear',
    name: '南京齿轮厂',
    category: '齿轮加工',
    city: '南京',
  },
]

export const testSummary: OrderSummary = {
  plantId: 'anhui-fasteners',
  count: 4200,
  topProduct: '六角螺栓',
  busiestDay: '2026-12-18',
}

export const testOrder: Order = {
  id: 'ord-7',
  plantId: 'anhui-fasteners',
  items: [{ product: '六角螺栓', qty: 100, unitPrice: 0.8 }],
  dueDate: '2026-12-30',
}
