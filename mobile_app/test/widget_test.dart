import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_app/main.dart';

void main() {
  testWidgets(
    'Patient application begins at authentication, not fake medical data',
    (tester) async {
      await tester.pumpWidget(const CryptoHealthApp());
      expect(find.text('CryptoHealth'), findsOneWidget);
      expect(find.text('Sign in'), findsOneWidget);
      expect(find.text('Complete Blood Count'), findsNothing);
      await tester.tap(find.text('Create patient account'));
      await tester.pump();
      expect(find.text('Full name'), findsOneWidget);
    },
  );
}
