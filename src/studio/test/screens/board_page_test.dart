import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:qtplant_studio/main.dart';
import 'package:qtplant_studio/services/board_api.dart';

Widget appWith(http.Client client) => MaterialApp(
  home: BoardPage(api: BoardApi(client: client, baseUrl: 'http://gw/qtplant')),
);

MockClient jsonClient(Object body) =>
    MockClient((_) async => http.Response(jsonEncode(body), 200,
        headers: {'content-type': 'application/json; charset=utf-8'}));

void main() {
  testWidgets('空数据时页面写一句人话', (tester) async {
    await tester.pumpWidget(
      appWith(
        jsonClient({
          'plantId': 'plant-furniture',
          'monthOrderCount': 0,
          'topProduct': null,
          'busiestDay': null,
        }),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('还没有订单'), findsOneWidget);
    expect(find.text('0'), findsNothing);
    expect(find.byIcon(Icons.refresh), findsOneWidget);
  });

  testWidgets('有数据时三个数上下排', (tester) async {
    await tester.pumpWidget(
      appWith(
        jsonClient({
          'plantId': 'plant-furniture',
          'monthOrderCount': 128,
          'topProduct': '实木餐桌',
          'busiestDay': '2026-12-18',
        }),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('本月下单件数'), findsOneWidget);
    expect(find.text('128'), findsOneWidget);
    expect(find.text('产量最高的产品'), findsOneWidget);
    expect(find.text('实木餐桌'), findsOneWidget);
    expect(find.text('下单最多的一天'), findsOneWidget);
    expect(find.text('12 月 18 日'), findsOneWidget);
    expect(find.text('还没有订单'), findsNothing);
  });

  testWidgets('接口挂了显示人话，不是异常堆栈', (tester) async {
    final client = MockClient(
      (_) async => http.Response('oops', 502),
    );
    await tester.pumpWidget(
      MaterialApp(
        home: BoardPage(
          api: BoardApi(client: client, baseUrl: 'http://gw/qtplant'),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('看板数据加载失败（HTTP 502）'), findsOneWidget);
    expect(find.textContaining('Exception'), findsNothing);
  });
}
