import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;

typedef Json = Map<String, dynamic>;
List<Json> rows(dynamic value) => (value as List? ?? [])
    .map((e) => Map<String, dynamic>.from(e as Map))
    .toList();

class ApiException implements Exception {
  final String message;
  final int status;
  const ApiException(this.message, this.status);
  @override
  String toString() => message;
}

class CryptoApi {
  final http.Client _http;
  final String base;
  final bool mongoStaging;
  final String webBase;
  static const mongoApiUrl = 'https://cryptohealth-mongo-web-api.onrender.com';
  static const mongoWebUrl = 'https://cryptohealth-mongo-web.vercel.app';
  static const mongoEnabled = bool.fromEnvironment('MONGO_STAGING');
  String? _token;
  Json? patient;
  CryptoApi({
    http.Client? client,
    String? baseUrl,
    bool mongoStaging = mongoEnabled,
  })
    : _http = client ?? http.Client(),
      mongoStaging = mongoStaging,
      webBase = mongoStaging
          ? mongoWebUrl
          : const String.fromEnvironment('WEB_URL'),
      base =
          (baseUrl ??
                  (mongoStaging ? mongoApiUrl : const String.fromEnvironment(
                    'API_URL',
                    defaultValue: 'http://10.0.2.2:5000',
                  )))
              .replaceFirst(RegExp(r'/$'), '');

  Uri _url(String path) {
    final uri = Uri.parse('$base/api$path');
    if ((kReleaseMode || mongoStaging) && uri.scheme != 'https') {
      throw const ApiException('Release builds require an HTTPS API_URL.', 0);
    }
    return uri;
  }

  Map<String, String> get _headers => {
    'Content-Type': 'application/json',
    if (_token != null) 'Authorization': 'Bearer $_token',
  };
  Future<http.Response> _send(
    String path, {
    String method = 'GET',
    Json? body,
  }) async {
    final request = http.Request(method, _url(path))..headers.addAll(_headers);
    if (mongoStaging) request.followRedirects = false;
    if (body != null) request.body = jsonEncode(body);
    final response = await http.Response.fromStream(
      await _http.send(request).timeout(
        Duration(seconds: mongoStaging ? 75 : 20),
      ),
    ).timeout(const Duration(seconds: 45));
    if (response.statusCode < 200 || response.statusCode >= 300) {
      if (response.statusCode == 401) {
        _token = null;
        patient = null;
      }
      String message = 'Request failed (${response.statusCode}).';
      try {
        message =
            (jsonDecode(response.body) as Map)['message'] as String? ?? message;
      } catch (_) {}
      throw ApiException(message, response.statusCode);
    }
    return response;
  }

  Future<Json> request(
    String path, {
    String method = 'GET',
    Json? body,
  }) async => Map<String, dynamic>.from(
    jsonDecode((await _send(path, method: method, body: body)).body) as Map,
  );
  Future<void> login(String email, String password) async {
    if (mongoStaging) {
      throw const ApiException('Use email verification codes.', 400);
    }
    final data =
        (await request(
              '/auth/login',
              method: 'POST',
              body: {'email': email, 'password': password},
            ))['data']
            as Map;
    await _acceptSession(data);
  }

  Future<String> requestEmailCode(
    String email, {
    required bool register,
    String? name,
    required bool syntheticOnly,
  }) async {
    if (!mongoStaging || !syntheticOnly) {
      throw const ApiException('Acknowledge synthetic-only use.', 400);
    }
    final result = await request('/auth/email/request', method: 'POST', body: {
      'email': email,
      'mode': register ? 'register' : 'login',
      if (register) 'role': 'patient',
      if (register) 'fullName': name,
      if (register) 'acceptTerms': true,
    });
    final challenge = result['data']?['challenge_id'];
    if (challenge is! String || challenge.isEmpty) {
      throw const ApiException('Email challenge unavailable.', 503);
    }
    return challenge;
  }

  Future<void> verifyEmailCode(String challenge, String code) async {
    if (!mongoStaging || !RegExp(r'^\d{6}$').hasMatch(code)) {
      throw const ApiException('Enter a six-digit code.', 400);
    }
    final result = await request('/auth/email/verify', method: 'POST', body: {
      'challenge_id': challenge,
      'code': code,
    });
    await _acceptSession(result['data'] as Map);
  }

  Future<void> _acceptSession(Map data) async {
    final user = Map<String, dynamic>.from(data['user'] as Map);
    final session = data['session'] as Map?;
    final token = session?['access_token'] as String?;
    if (user['role'] != 'patient') {
      if (mongoStaging && token != null && token.isNotEmpty) {
        _token = token;
        try {
          await logout();
        } catch (_) {
          // Never retain a provider session in the patient app.
        }
      }
      throw const ApiException(
        'Use the web portal for provider accounts.',
        403,
      );
    }
    _token = token;
    if (_token == null || _token!.isEmpty) {
      throw const ApiException('Sign-in did not return a session.', 401);
    }
    patient = user;
  }

  Future<void> register(String email, String password, String name) async {
    if (mongoStaging) throw const ApiException('Use email verification codes.', 400);
    await request(
      '/auth/register',
      method: 'POST',
      body: {
        'email': email,
        'password': password,
        'fullName': name,
        'role': 'patient',
      },
    );
  }

  Future<void> reset(String email) async {
    if (mongoStaging) throw const ApiException('No password to reset.', 400);
    await request(
      '/auth/forgot-password',
      method: 'POST',
      body: {'email': email},
    );
  }

  Future<void> logout() async {
    try {
      if (_token != null) await request('/auth/logout', method: 'POST');
    } finally {
      _token = null;
      patient = null;
    }
  }

  Future<List<Json>> reports() async =>
      rows((await request('/reports?limit=100'))['data']['reports']);
  Future<List<Json>> shares() async =>
      rows((await request('/sharing?limit=100'))['data']);
  Future<List<Json>> audit() async =>
      rows((await request('/audit/logs?limit=100'))['data']);
  Future<Json> link() async => Map<String, dynamic>.from(
    (await request('/patient-links/generate', method: 'POST'))['data'] as Map,
  );
  Future<Json> verify(String id) async => Map<String, dynamic>.from(
    (await request('/verification/reports/$id'))['data'] as Map,
  );
  Future<Uint8List> file(String id) async =>
      (await _send('/reports/$id/file')).bodyBytes;
  Future<Json> share(
    String id,
    int minutes,
    bool download,
    bool once,
    String recipient,
  ) async => Map<String, dynamic>.from(
    (await request(
          '/sharing',
          method: 'POST',
          body: {
            'report_id': id,
            'duration_minutes': minutes,
            'can_view': true,
            'can_download': download,
            if (once) 'max_uses': 1,
            if (recipient.trim().isNotEmpty) 'recipient_id': recipient.trim(),
          },
        ))['data']
        as Map,
  );
  Future<void> revoke(String id) async {
    await request('/sharing/$id/revoke', method: 'POST');
  }

  Future<void> updateName(String name) async {
    final result = await request(
      '/auth/profile',
      method: 'PUT',
      body: {'full_name': name},
    );
    patient = {
      ...?patient,
      ...Map<String, dynamic>.from(result['data'] as Map),
    };
  }

  String shareUrl(String token) {
    if (mongoStaging && !RegExp(r'^[a-fA-F0-9]{96}$').hasMatch(token)) {
      throw const ApiException('Invalid sharing token.', 503);
    }
    return webBase.isEmpty
        ? token
        : '${webBase.replaceFirst(RegExp(r'/$'), '')}/shared#$token';
  }

  void dispose() => _http.close();
}
