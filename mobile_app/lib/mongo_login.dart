// Match the existing Flutter 3.x Material API for this staging variant.
// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'services/api.dart';

/// Patient-only, passwordless staging login. Existing password login is separate.
class MongoLoginPage extends StatefulWidget {
  final CryptoApi api;
  final VoidCallback onLogin;
  const MongoLoginPage({super.key, required this.api, required this.onLogin});

  @override
  State<MongoLoginPage> createState() => _MongoLoginPageState();
}

class _MongoLoginPageState extends State<MongoLoginPage> {
  final email = TextEditingController();
  final name = TextEditingController();
  final code = TextEditingController();
  bool creating = false, syntheticOnly = false, busy = false;
  String? challenge, message;

  @override
  void dispose() {
    email.dispose();
    name.dispose();
    code.dispose();
    super.dispose();
  }

  Future<void> submit() async {
    if (busy) return;
    setState(() {
      busy = true;
      message = null;
    });
    try {
      if (challenge == null) {
        final result = await widget.api.requestEmailCode(
          email.text.trim(),
          register: creating,
          name: name.text.trim(),
          syntheticOnly: syntheticOnly,
        );
        if (mounted) {
          setState(() {
            challenge = result;
            message = 'Check your email for a six-digit code. It expires in 10 minutes.';
          });
        }
      } else {
        await widget.api.verifyEmailCode(challenge!, code.text.trim());
        code.clear();
        if (mounted) widget.onLogin();
      }
    } on ApiException catch (e) {
      if (mounted) setState(() => message = e.message);
    } catch (_) {
      if (mounted) setState(() => message = 'Could not connect. Please try again.');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  void resetChallenge() {
    code.clear();
    setState(() {
      challenge = null;
      message = null;
    });
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Icon(Icons.health_and_safety_outlined, size: 64),
              Text('CryptoHealth Mongo Staging',
                textAlign: TextAlign.center,
                style: Theme.of(context).textTheme.headlineSmall),
              const Text(
                'Test only. Sign in with the same patient email as the MongoDB web portal. Use synthetic records only.',
                textAlign: TextAlign.center,
              ),
              const Text(
                'The first request may take around a minute while the test server wakes up.',
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 16),
              if (creating && challenge == null)
                TextField(
                  controller: name,
                  enabled: !busy,
                  decoration: const InputDecoration(labelText: 'Full name'),
                ),
              TextField(
                controller: email,
                enabled: !busy && challenge == null,
                keyboardType: TextInputType.emailAddress,
                autofillHints: const [AutofillHints.email],
                decoration: const InputDecoration(labelText: 'Email'),
              ),
              if (challenge == null)
                CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  value: syntheticOnly,
                  onChanged: busy ? null : (v) => setState(() => syntheticOnly = v ?? false),
                  title: const Text('I will use only synthetic test records.'),
                  controlAffinity: ListTileControlAffinity.leading,
                ),
              if (challenge != null)
                TextField(
                  controller: code,
                  enabled: !busy,
                  keyboardType: TextInputType.number,
                  autofillHints: const [AutofillHints.oneTimeCode],
                  inputFormatters: [
                    FilteringTextInputFormatter.digitsOnly,
                    LengthLimitingTextInputFormatter(6),
                  ],
                  decoration: const InputDecoration(labelText: 'Verification code'),
                ),
              if (message != null)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 12),
                  child: Text(message!),
                ),
              FilledButton(
                onPressed: busy || !syntheticOnly ? null : submit,
                child: Text(busy ? 'Please wait…' : challenge == null
                    ? 'Send verification code' : 'Verify and sign in'),
              ),
              if (challenge != null)
                TextButton(
                  onPressed: busy ? null : resetChallenge,
                  child: const Text('Change email or request a new code'),
                )
              else
                TextButton(
                  onPressed: busy ? null : () => setState(() {
                    creating = !creating;
                    message = null;
                  }),
                  child: Text(creating ? 'Back to sign in' : 'Create patient account'),
                ),
              const Text('Providers must use the web portal.', textAlign: TextAlign.center),
            ],
          ),
        ),
      ),
    ),
  );
}
