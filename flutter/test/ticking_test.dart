import 'package:bamboo/widgets/ticking.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('a countdown stops ticking when it ends', (tester) async {
    var left = 2;
    var builds = 0;
    await tester.pumpWidget(
      EverySecond(
        active: () => left > 0,
        builder: (_) {
          builds++;
          return const SizedBox();
        },
      ),
    );
    for (var i = 0; i < 6; i++) {
      left--;
      await tester.pump(const Duration(seconds: 1));
    }
    // The first build and one tick for each second left; the parent never rebuilt.
    expect(builds, 3);
    expect(tester.binding.transientCallbackCount, 0);
  });
}
