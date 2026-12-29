import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:mobile_app/services/api.dart';

http.Response reply(Object? data, [int status = 200]) =>
    http.Response(jsonEncode({'success': true, 'data': data}), status);

class NoRedirectClient extends http.BaseClient {
  final http.Client delegate;
  NoRedirectClient(this.delegate);
  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) {
    expect(request.followRedirects, false);
    return delegate.send(request);
  }
  @override
  void close() => delegate.close();
}

void main() {
  test('Mongo patient OTP, report, link, share, verify, audit, revoke, profile, logout contract', () async {
    final calls = <String>[];
    final token = List.filled(96, 'a').join();
    final api = CryptoApi(mongoStaging: true, client: NoRedirectClient(MockClient((req) async {
      final path = req.url.path;
      calls.add(path);
      expect(req.url.origin, CryptoApi.mongoApiUrl);
      if (path == '/api/auth/email/request') {
        final data = jsonDecode(req.body);
        expect(data, {'email':'test@example.invalid','mode':'register','role':'patient','fullName':'Test Patient','acceptTerms':true});
        return reply({'challenge_id':'test-challenge','expires_in':600,'resend_after':60},202);
      }
      if (path == '/api/auth/email/verify') {
        expect(jsonDecode(req.body), {'challenge_id':'test-challenge','code':'001234'});
        return reply({'user': {'id':'patient','role':'patient','full_name':'Test Patient'},'session':{'access_token':'test-bearer','expires_in':3600}});
      }
      expect(req.headers['Authorization'] ?? req.headers['authorization'], 'Bearer test-bearer');
      switch(path) {
        case '/api/reports': return reply({'reports':[{'id':'r','file_name':'synthetic.pdf','mime_type':'application/pdf','status':'PENDING'}],'pagination':{'total':1}});
        case '/api/reports/r/file': return http.Response('%PDF-synthetic',200,headers:{'content-type':'application/pdf','x-issuer-verified':'true'});
        case '/api/verification/reports/r': return reply({'signature_valid':true,'hash_valid':true,'status':'VERIFIED'});
        case '/api/patient-links/generate': return reply({'code':'ABCDEFG2','expiresAt':'2026-12-29T12:00:00Z','expiresInMinutes':5},201);
        case '/api/sharing':
          if (req.method == 'GET') return reply([{'id':'s','report_type':'Demo','status':'ACTIVE','expires_at':'2026-12-29T12:00:00Z'}]);
          expect(jsonDecode(req.body), {'report_id':'r','duration_minutes':30,'can_view':true,'can_download':false,'max_uses':1,'recipient_id':'doctor'});
          return reply({'id':'s','access_token':token},201);
        case '/api/sharing/s/revoke': expect(req.method,'POST'); return reply({'id':'s','status':'REVOKED'});
        case '/api/audit/logs': return reply([{'id':'a','actor_role':'patient','action':'ACCESS_GRANT_CREATED','result':'success'}]);
        case '/api/auth/profile': expect(jsonDecode(req.body),{'full_name':'New Name'}); return reply({'full_name':'New Name','role':'patient'});
        case '/api/auth/logout': return reply(null);
        default: fail('Unexpected path: $path');
      }
    })));
    expect(api.mongoStaging,true);
    await expectLater(api.requestEmailCode('test@example.invalid',register:true,syntheticOnly:false),throwsA(isA<ApiException>()));
    expect(calls,isEmpty);
    final challenge = await api.requestEmailCode('test@example.invalid',register:true,name:'Test Patient',syntheticOnly:true);
    await api.verifyEmailCode(challenge,'001234');
    expect(api.patient?['id'],'patient');
    expect((await api.reports()).single['id'],'r');
    expect(utf8.decode(await api.file('r')),'%PDF-synthetic');
    expect((await api.verify('r'))['hash_valid'],true);
    expect((await api.link())['code'],'ABCDEFG2');
    final share = await api.share('r',30,false,true,'doctor');
    expect(api.shareUrl(share['access_token'] as String),'${CryptoApi.mongoWebUrl}/shared#$token');
    expect((await api.shares()).single['status'],'ACTIVE');
    await api.revoke('s');
    expect((await api.audit()).single['action'],'ACCESS_GRANT_CREATED');
    await api.updateName('New Name');
    expect(api.patient?['full_name'],'New Name');
    await api.logout();
    expect(api.patient,isNull);
    api.dispose();
  });

  test('Mongo login rejects provider identities and revokes the returned session', () async {
    var loggedOut = false;
    final api = CryptoApi(mongoStaging:true,client:MockClient((req) async {
      if (req.url.path.endsWith('/request')) {
        expect(jsonDecode(req.body),{'email':'test@example.invalid','mode':'login'});
        return reply({'challenge_id':'test-challenge'},202);
      }
      if (req.url.path.endsWith('/verify')) {
        return reply({'user':{'role':'doctor'},'session':{'access_token':'provider-token'}});
      }
      expect(req.url.path,'/api/auth/logout');
      expect(req.headers['Authorization'] ?? req.headers['authorization'],'Bearer provider-token');
      loggedOut = true;
      return reply(null);
    }));
    final challenge = await api.requestEmailCode('test@example.invalid',register:false,syntheticOnly:true);
    await expectLater(api.verifyEmailCode(challenge,'123456'),throwsA(isA<ApiException>()));
    expect(loggedOut,true);
    expect(api.patient,isNull);
    api.dispose();
  });

  test('Mongo rejects HTTP even for debug and refuses password endpoints', () async {
    final api = CryptoApi(mongoStaging:true,baseUrl:'http://example.invalid',client:MockClient((_) async => throw StateError('Unexpected network')));
    await expectLater(api.requestEmailCode('test@example.invalid',register:false,syntheticOnly:true),throwsA(isA<ApiException>()));
    await expectLater(api.login('test@example.invalid','password'),throwsA(isA<ApiException>()));
    api.dispose();
  });
}
