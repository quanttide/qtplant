import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:qtplant_studio/services/board_api.dart';

const _envBase = String.fromEnvironment('QTPLANT_API_BASE_URL');

BoardApi apiWith(MockClient client, {String baseUrl = 'http://gw/qtplant'}) =>
    BoardApi(client: client, baseUrl: baseUrl);

void main() {
  group('BoardApi', () {
    test('打 GET /orders/summary，基址不带双斜杠', () async {
      late http.Request seen;
      final client = MockClient((req) async {
        seen = req;
        return http.Response(
          jsonEncode({
            'plantId': 'plant-furniture',
            'monthOrderCount': 7,
            'topProduct': '实木餐桌',
            'busiestDay': '2026-12-18',
          }),
          200,
          headers: const {'content-type': 'application/json; charset=utf-8'},
        );
      });

      final summary = await apiWith(client, baseUrl: 'http://gw/qtplant/')
          .fetchSummary();

      expect(seen.url.toString(), 'http://gw/qtplant/orders/summary');
      expect(summary.monthOrderCount, 7);
    });

    test('404 说清是没有看板数据', () async {
      final client = MockClient((_) async => http.Response('', 404));
      expect(
        () => apiWith(client).fetchSummary(),
        throwsA(
          isA<BoardApiException>().having(
            (e) => e.message,
            'message',
            '这家工厂还没有看板数据',
          ),
        ),
      );
    });

    test('坏 JSON 说成数据格式不对', () async {
      final client = MockClient(
        (_) async => http.Response('not json', 200),
      );
      expect(
        () => apiWith(client).fetchSummary(),
        throwsA(
          isA<BoardApiException>().having(
            (e) => e.message,
            'message',
            contains('看板数据格式不对'),
          ),
        ),
      );
    });

    test('未注入 --dart-define 时缺省 localhost:8080', () {
      if (_envBase.isNotEmpty) {
        // 本次跑带 QTPLANT_API_BASE_URL，改由下一条断言基址注入生效。
        expect(BoardApi().baseUrl, _envBase);
      } else {
        expect(BoardApi().baseUrl, 'http://localhost:8080');
      }
    });
  });
}
