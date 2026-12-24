import 'package:bamboo/theme/theme.dart';
import 'package:bamboo/widgets/text_field.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('counts code points, as the backend does', (tester) async {
    final controller = TextEditingController();
    addTearDown(controller.dispose);
    await tester.pumpWidget(
      MaterialApp(
        theme: buildTheme(Brightness.light, textScale: 1, uiScale: 1),
        home: Scaffold(
          body: BambooTextField(
            label: 'Bio',
            controller: controller,
            maxLength: 7,
          ),
        ),
      ),
    );
    // Five code points, one character.
    const family = '👨‍👩‍👧';
    await tester.enterText(find.byType(TextField), 'a$family$family');
    expect(controller.text, 'a$family');
    await tester.enterText(find.byType(TextField), 'a${family}b');
    expect(controller.text, 'a${family}b');
    // Full: further typing changes nothing.
    await tester.enterText(find.byType(TextField), 'xa${family}b');
    expect(controller.text, 'a${family}b');
  });
}
