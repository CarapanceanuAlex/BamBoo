import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('images from the shared assets package are bundled', () async {
    for (final name in ['hero.jpg', 'bamboo-logo.png', 'emojis/happy.png']) {
      final data = await rootBundle.load('packages/bamboo_assets/$name');
      expect(data.lengthInBytes, greaterThan(0), reason: name);
    }
  });
}
