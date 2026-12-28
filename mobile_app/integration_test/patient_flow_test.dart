import 'dart:convert';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/main.dart';
import 'package:mobile_app/services/api.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  testWidgets('Android patient sign-in and records flow (synthetic API)', (
    tester,
  ) async {
    final api = CryptoApi(
      baseUrl: 'https://staging.example.invalid',
      client: MockClient((r) async {
        final path = r.url.path;
        if (path == '/api/auth/login') {
          return http.Response(
            jsonEncode({
              'data': {
                'user': {
                  'id': 'patient-test',
                  'role': 'patient',
                  'full_name': 'Synthetic Patient',
                },
                'session': {'access_token': 'test-only'},
              },
            }),
            200,
          );
        }
        if (path == '/api/reports') {
          return http.Response(
            jsonEncode({
              'data': {
                'reports': [
                  {
                    'id': 'report-test',
                    'file_name': 'synthetic-report.pdf',
                    'report_type': 'Other',
                    'status': 'VERIFIED',
                  },
                ],
              },
            }),
            200,
          );
        }
        return http.Response('{"data":[]}', 200);
      }),
    );
    await tester.pumpWidget(CryptoHealthApp(api: api));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byType(EditableText).at(0),
      'patient@example.invalid',
    );
    await tester.enterText(
      find.byType(EditableText).at(1),
      'synthetic-password',
    );
    await tester.tap(find.text('Sign in'));
    await tester.pumpAndSettle();
    expect(find.text('Welcome, Synthetic Patient'), findsOneWidget);
    await tester.tap(find.text('Records'));
    await tester.pumpAndSettle();
    expect(find.text('synthetic-report.pdf'), findsOneWidget);
  });
}
