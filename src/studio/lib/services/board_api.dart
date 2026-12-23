import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

import '../models/board_summary.dart';

/// 读生产看板：`GET /orders/summary`。
///
/// 基址取 `--dart-define=QTPLANT_API_BASE_URL=...`，缺省 `http://localhost:8080`。
/// 所有失败都翻成人话，界面直接把 [BoardApiException.message] 显示出来。
class BoardApi {
  BoardApi({http.Client? client, String? baseUrl})
    : _client = client ?? http.Client(),
      baseUrl = _resolveBase(baseUrl);

  final http.Client _client;
  final String baseUrl;

  static const String _fromEnv = String.fromEnvironment(
    'QTPLANT_API_BASE_URL',
  );
  static const String _defaultBaseUrl = 'http://localhost:8080';

  static String _resolveBase(String? override) {
    final raw = (override != null && override.isNotEmpty)
        ? override
        : (_fromEnv.isNotEmpty ? _fromEnv : _defaultBaseUrl);
    return raw.replaceFirst(RegExp(r'/$'), '');
  }

  /// 取本月生产看板。失败抛 [BoardApiException]，消息可直接给厂长看。
  Future<BoardSummary> fetchSummary() async {
    final uri = Uri.parse('$baseUrl/orders/summary');
    final http.Response resp;
    try {
      resp = await _client
          .get(uri, headers: const {'Accept': 'application/json'})
          .timeout(const Duration(seconds: 20));
    } on TimeoutException {
      throw const BoardApiException('工厂后台响应太慢，稍后再刷新一次');
    } on SocketException {
      throw const BoardApiException('连不上工厂后台，检查网络或接口地址');
    } on http.ClientException {
      throw const BoardApiException('连不上工厂后台，检查网络或接口地址');
    }

    if (resp.statusCode == 404) {
      throw const BoardApiException('这家工厂还没有看板数据');
    }
    if (resp.statusCode != 200) {
      throw BoardApiException('看板数据加载失败（HTTP ${resp.statusCode}）');
    }

    try {
      final body = jsonDecode(utf8.decode(resp.bodyBytes));
      if (body is! Map<String, dynamic>) {
        throw const FormatException('看板数据不是对象');
      }
      return BoardSummary.fromJson(body);
    } on FormatException catch (e) {
      throw BoardApiException('看板数据格式不对：${e.message}');
    } on TypeError {
      throw const BoardApiException('看板数据格式不对，请联系管理员');
    }
  }

  void close() => _client.close();
}

/// 看板接口的失败：一条能直接显示给人看的中文消息。
class BoardApiException implements Exception {
  const BoardApiException(this.message);

  final String message;

  @override
  String toString() => message;
}
