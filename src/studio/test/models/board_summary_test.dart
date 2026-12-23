import 'package:flutter_test/flutter_test.dart';
import 'package:qtplant_studio/models/board_summary.dart';

void main() {
  group('BoardSummary.fromJson', () {
    test('四个字段齐全时原样解析', () {
      final summary = BoardSummary.fromJson({
        'plantId': 'plant-furniture',
        'monthOrderCount': 128,
        'topProduct': '实木餐桌',
        'busiestDay': '2026-12-18',
      });

      expect(summary.plantId, 'plant-furniture');
      expect(summary.monthOrderCount, 128);
      expect(summary.topProductLabel, '实木餐桌');
      expect(summary.busiestDayLabel, '12 月 18 日');
      expect(summary.isEmpty, isFalse);
    });

    test('空数据：monthOrderCount 为 0，topProduct 与 busiestDay 都是 null', () {
      final summary = BoardSummary.fromJson({
        'plantId': 'plant-furniture',
        'monthOrderCount': 0,
        'topProduct': null,
        'busiestDay': null,
      });

      expect(summary.monthOrderCount, 0);
      expect(summary.isEmpty, isTrue);
      expect(summary.topProductLabel, '—');
      expect(summary.busiestDayLabel, '—');
    });

    test('缺 plantId 抛格式错误', () {
      expect(
        () => BoardSummary.fromJson({'monthOrderCount': 3}),
        throwsA(isA<FormatException>()),
      );
    });

    test('monthOrderCount 不是非负整数抛格式错误', () {
      expect(
        () => BoardSummary.fromJson({
          'plantId': 'p',
          'monthOrderCount': -1,
        }),
        throwsA(isA<FormatException>()),
      );
      expect(
        () => BoardSummary.fromJson({
          'plantId': 'p',
          'monthOrderCount': '3',
        }),
        throwsA(isA<FormatException>()),
      );
    });

    test('busiestDay 不是 YYYY-MM-DD 抛格式错误', () {
      expect(
        () => BoardSummary.fromJson({
          'plantId': 'p',
          'monthOrderCount': 1,
          'busiestDay': '2026/12/18',
        }),
        throwsA(isA<FormatException>()),
      );
      expect(
        () => BoardSummary.fromJson({
          'plantId': 'p',
          'monthOrderCount': 1,
          'busiestDay': '2026-13-40',
        }),
        throwsA(isA<FormatException>()),
      );
    });
  });
}
