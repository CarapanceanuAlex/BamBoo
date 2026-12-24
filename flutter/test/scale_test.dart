import 'package:bamboo/scale.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('has four steps and a small default', () {
    expect(scaleSteps.map((s) => s.value), [0.875, 1, 1.125, 1.25]);
    expect(defaultScale, 0.875);
  });

  test('accepts only known steps', () {
    expect(isScaleValue(1.125), isTrue);
    expect(isScaleValue(1), isTrue);
    expect(isScaleValue(2), isFalse);
    expect(isScaleValue('1'), isFalse);
  });

  test('scales to whole pixels', () {
    expect(scaled(26, 1), 26);
    expect(scaled(26, 1.25), 33);
    expect(scaled(44, 0.875), 39);
  });
}
