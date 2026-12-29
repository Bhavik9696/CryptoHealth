import 'dart:convert';

// Match the existing Flutter 3.x Material API for this staging variant.
// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/main.dart';
import 'package:mobile_app/services/api.dart';

void main() {
  testWidgets('Opt-in Mongo app requires synthetic acknowledgement and logs in by email code', (tester) async {
    final api = CryptoApi(mongoStaging: true, client: MockClient((request) async {
      final path = request.url.path;
      Object? data;
      if (path.endsWith('/request')) {
        expect(jsonDecode(request.body), {'email':'test@example.invalid','mode':'login'});
        data = {'challenge_id':'synthetic-challenge'};
      } else if (path.endsWith('/verify')) {
        expect(jsonDecode(request.body), {'challenge_id':'synthetic-challenge','code':'001234'});
        data = {'user':{'role':'patient','full_name':'Sample Patient'},'session':{'access_token':'sample-token'}};
      } else if (path.endsWith('/reports')) {
        data = {'reports':[]};
      } else {
        data = [];
      }
      return http.Response(jsonEncode({'success':true,'data':data}),200);
    }));
    await tester.pumpWidget(CryptoHealthApp(api:api));
    expect(find.text('CryptoHealth Mongo Staging'),findsOneWidget);
    expect(find.text('Password'),findsNothing);
    expect(tester.widget<FilledButton>(find.widgetWithText(FilledButton,'Send verification code')).onPressed,isNull);
    await tester.enterText(find.byType(TextField).first,'test@example.invalid');
    await tester.tap(find.byType(CheckboxListTile));
    await tester.pump();
    await tester.tap(find.widgetWithText(FilledButton,'Send verification code'));
    await tester.pumpAndSettle();
    expect(find.text('Verification code'),findsOneWidget);
    await tester.enterText(find.byType(TextField).last,'001234');
    await tester.tap(find.widgetWithText(FilledButton,'Verify and sign in'));
    await tester.pumpAndSettle();
    expect(find.text('Welcome, Sample Patient'),findsOneWidget);
    expect(find.text('CryptoHealth · Test only'),findsOneWidget);
  });
}
