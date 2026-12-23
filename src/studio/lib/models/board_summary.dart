/// 生产看板上的三个数：本月下单件数、产量最高的产品、下单最多的一天。
class BoardSummary {
  const BoardSummary({
    required this.plantId,
    required this.monthOrderCount,
    this.topProduct,
    this.busiestDay,
  });

  /// 工厂标识，原样来自后台。
  final String plantId;

  /// 本月下单件数。
  final int monthOrderCount;

  /// 产量最高的产品；没有订单时为 null。
  final String? topProduct;

  /// 下单最多的一天（`YYYY-MM-DD`）；没有订单时为 null。
  final String? busiestDay;

  /// 这个月还没有订单。
  bool get isEmpty => monthOrderCount == 0;

  /// 产量最高的产品怎么给人看。
  String get topProductLabel => topProduct ?? '—';

  /// 下单最多的一天怎么给人看。
  String get busiestDayLabel {
    final day = busiestDay;
    if (day == null) return '—';
    final parsed = DateTime.tryParse(day);
    if (parsed == null) return day;
    return '${parsed.month} 月 ${parsed.day} 日';
  }

  factory BoardSummary.fromJson(Map<String, dynamic> json) {
    final plantId = json['plantId'];
    if (plantId is! String || plantId.isEmpty) {
      throw const FormatException('看板数据缺 plantId');
    }
    final monthOrderCount = json['monthOrderCount'];
    if (monthOrderCount is! int || monthOrderCount < 0) {
      throw const FormatException('看板数据缺 monthOrderCount，或 monthOrderCount 不是非负整数');
    }
    final topProduct = json['topProduct'];
    if (topProduct != null && topProduct is! String) {
      throw const FormatException('看板数据的 topProduct 不是文本');
    }
    final busiestDay = json['busiestDay'];
    if (busiestDay != null &&
        (busiestDay is! String || !_isIsoDate(busiestDay))) {
      throw const FormatException('看板数据的 busiestDay 不是 YYYY-MM-DD 的日期');
    }
    return BoardSummary(
      plantId: plantId,
      monthOrderCount: monthOrderCount,
      topProduct: topProduct as String?,
      busiestDay: busiestDay as String?,
    );
  }

  /// 严格看 `YYYY-MM-DD`：`DateTime.parse` 会把 13 月 40 日顺延成下一年，不挡不行。
  static bool _isIsoDate(String raw) {
    final match = RegExp(r'^(\d{4})-(\d{2})-(\d{2})$').firstMatch(raw);
    if (match == null) return false;
    final year = int.parse(match.group(1)!);
    final month = int.parse(match.group(2)!);
    final day = int.parse(match.group(3)!);
    if (month < 1 || month > 12 || day < 1) return false;
    final date = DateTime.utc(year, month, day);
    return date.year == year && date.month == month && date.day == day;
  }
}
