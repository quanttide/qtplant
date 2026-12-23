# 工厂工作台（qtplant studio）

量潮工厂工作台：厂长上班第一眼看的页面。只有一页「生产看板」，三个数上下排——本月下单件数、产量最高的产品、下单最多的一天；最上面一行是今天几号，右下角一个刷新按钮。数据为空时写「还没有订单」。

## 依赖的接口

```http
GET {base}/orders/summary
```

返回：

```json
{ "plantId": "plant-furniture", "monthOrderCount": 128, "topProduct": "实木餐桌", "busiestDay": "2026-12-18" }
```

- `monthOrderCount`：本月下单件数；`0` 就是空态。
- `topProduct` / `busiestDay`：没订单时是 `null`；`busiestDay` 是 `YYYY-MM-DD` 的日期。

接口失败由 `BoardApi` 翻成中文一句话（连不上、超时、HTTP 码、数据格式不对），页面直接显示，不露异常堆栈。

## 怎么跑

基址通过 `--dart-define` 注入，缺省 `http://localhost:8080`：

```bash
flutter run -d chrome --dart-define=QTPLANT_API_BASE_URL=http://localhost:8080
```

打包同理，把变量带在 `flutter build` 后面即可。

## 目录

```
src/studio/
├── lib/main.dart                 # QtPlantApp + BoardPage（生产看板，唯一一页）
├── lib/models/board_summary.dart # 看板数据与解析
├── lib/services/board_api.dart   # GET /orders/summary，错误映射成人话
├── web/                          # Web 平台文件（flutter create --platforms web 生成）
└── test/                         # model 单测 + BoardPage 空态/有数据/报错 widget test
```

## 校验

```bash
flutter pub get
flutter analyze
flutter test
```

## 版本

`0.1.0-alpha.1`，首次成端只此一次写入 `pubspec.yaml`；之后按发版流程走。
