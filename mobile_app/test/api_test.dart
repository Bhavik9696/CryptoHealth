import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/services/api.dart';

void main() {
  test(
    'authenticated patient API, bearer token, one-time grant, logout',
    () async {
      final api = CryptoApi(
        baseUrl: 'https://example.invalid',
        client: MockClient((request) async {
          final path = request.url.path;
          if (path == '/api/auth/login') {
            return http.Response(
              jsonEncode({
                'success': true,
                'data': {
                  'user': {'id': 'patient', 'role': 'patient'},
                  'session': {'access_token': 'synthetic-test-token'},
                },
              }),
              200,
            );
          }
          expect(
            request.headers['Authorization'] ??
                request.headers['authorization'],
            'Bearer synthetic-test-token',
          );
          if (path == '/api/reports') {
            return http.Response(
              jsonEncode({
                'success': true,
                'data': {
                  'reports': [
                    {'id': 'report-1', 'file_name': 'demo.pdf'},
                  ],
                },
              }),
              200,
            );
          }
          if (path == '/api/sharing') {
            final payload = jsonDecode(request.body) as Map;
            expect(payload['report_id'], 'report-1');
            expect(payload['max_uses'], 1);
            return http.Response(
              jsonEncode({
                'success': true,
                'data': {'id': 'share-1', 'access_token': 'synthetic-token'},
              }),
              201,
            );
          }
          return http.Response('{"success":true}', 200);
        }),
      );
      await api.login('patient@example.invalid', 'synthetic-password');
      expect(api.patient?['role'], 'patient');
      expect((await api.reports()).single['file_name'], 'demo.pdf');
      expect(
        (await api.share('report-1', 30, false, true, ''))['id'],
        'share-1',
      );
      await api.logout();
      expect(api.patient, isNull);
      api.dispose();
    },
  );

  test('rejects provider login in patient app', () async {
    final api = CryptoApi(
      baseUrl: 'https://example.invalid',
      client: MockClient(
        (_) async => http.Response(
          jsonEncode({
            'success': true,
            'data': {
              'user': {'role': 'doctor'},
              'session': {'access_token': 'synthetic'},
            },
          }),
          200,
        ),
      ),
    );
    await expectLater(
      api.login('doctor@example.invalid', 'synthetic'),
      throwsA(isA<ApiException>()),
    );
    expect(api.patient, isNull);
    api.dispose();
  });
}
