import 'dart:convert';
import 'dart:typed_data';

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
  String? _token;
  Json? patient;
  CryptoApi({http.Client? client, String? baseUrl})
    : _http = client ?? http.Client(),
      base =
          (baseUrl ??
                  const String.fromEnvironment(
                    'API_URL',
                    defaultValue: 'http://10.0.2.2:5000',
                  ))
              .replaceFirst(RegExp(r'/$'), '');

  Uri _url(String path) {
    final uri = Uri.parse('$base/api$path');
    if (kReleaseMode && uri.scheme != 'https') {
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
    if (body != null) request.body = jsonEncode(body);
    final response = await http.Response.fromStream(
      await _http.send(request).timeout(const Duration(seconds: 20)),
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
    final data =
        (await request(
              '/auth/login',
              method: 'POST',
              body: {'email': email, 'password': password},
            ))['data']
            as Map;
    final user = Map<String, dynamic>.from(data['user'] as Map);
    if (user['role'] != 'patient')
      throw const ApiException(
        'Use the web portal for provider accounts.',
        403,
      );
    final session = data['session'] as Map?;
    _token = session?['access_token'] as String?;
    if (_token == null)
      throw const ApiException('Sign-in did not return a session.', 401);
    patient = user;
  }

  Future<void> register(String email, String password, String name) async {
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

  void dispose() => _http.close();
}
