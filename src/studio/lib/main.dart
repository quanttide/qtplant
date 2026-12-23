import 'package:flutter/material.dart';

import 'models/board_summary.dart';
import 'services/board_api.dart';

void main() {
  runApp(const QtPlantApp());
}

class QtPlantApp extends StatelessWidget {
  const QtPlantApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: '量潮工厂工作台',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF0F766E)),
        scaffoldBackgroundColor: const Color(0xFFF7F8FA),
        useMaterial3: true,
      ),
      home: BoardPage(),
    );
  }
}

/// 生产看板：本月下单多少件、产量最高的产品是什么、下单最多的一天是哪天。
class BoardPage extends StatefulWidget {
  BoardPage({super.key, BoardApi? api}) : api = api ?? BoardApi();

  final BoardApi api;

  @override
  State<BoardPage> createState() => _BoardPageState();
}

class _BoardPageState extends State<BoardPage> {
  BoardSummary? _summary;
  String? _error;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _refresh();
  }

  @override
  void dispose() {
    widget.api.close();
    super.dispose();
  }

  Future<void> _refresh() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final summary = await widget.api.fetchSummary();
      if (!mounted) return;
      setState(() {
        _summary = summary;
        _loading = false;
      });
    } on BoardApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.message;
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(24, 20, 16, 8),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const _TodayLine(),
              const SizedBox(height: 32),
              Expanded(child: _buildBody(context)),
              Align(
                alignment: Alignment.centerRight,
                child: IconButton(
                  onPressed: _loading ? null : _refresh,
                  tooltip: '刷新',
                  iconSize: 28,
                  icon: const Icon(Icons.refresh),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildBody(BuildContext context) {
    if (_loading) {
      return const Center(child: Text('正在读本月生产数据…'));
    }

    final summary = _summary;
    if (_error != null) {
      return Center(
        child: Text(
          _error!,
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.bodyLarge,
        ),
      );
    }
    if (summary == null || summary.isEmpty) {
      return Center(
        child: Text(
          '还没有订单',
          style: Theme.of(context).textTheme.titleMedium,
        ),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        _Metric(label: '本月下单件数', value: '${summary.monthOrderCount}'),
        const SizedBox(height: 36),
        _Metric(label: '产量最高的产品', value: summary.topProductLabel),
        const SizedBox(height: 36),
        _Metric(label: '下单最多的一天', value: summary.busiestDayLabel),
      ],
    );
  }
}

class _TodayLine extends StatelessWidget {
  const _TodayLine();

  static const _weekdays = ['一', '二', '三', '四', '五', '六', '日'];

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    final weekday = _weekdays[now.weekday - 1];
    return Text(
      '今天是 ${now.year} 年 ${now.month} 月 ${now.day} 日，星期$weekday',
      style: Theme.of(context).textTheme.bodyMedium?.copyWith(
        color: const Color(0xFF5B6270),
      ),
    );
  }
}

class _Metric extends StatelessWidget {
  const _Metric({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: Theme.of(context).textTheme.bodySmall?.copyWith(
            color: const Color(0xFF5B6270),
            letterSpacing: 1.2,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          value,
          style: const TextStyle(
            fontSize: 44,
            fontWeight: FontWeight.w600,
            height: 1.1,
            color: Color(0xFF0B4F4A),
          ),
        ),
      ],
    );
  }
}
