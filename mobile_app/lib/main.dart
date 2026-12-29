// Keep the existing Material API compatible with Flutter 3.x releases.
// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:printing/printing.dart';
import 'package:qr_flutter/qr_flutter.dart';

import 'services/api.dart';
import 'mongo_login.dart';

void main() => runApp(const CryptoHealthApp());

class CryptoHealthApp extends StatefulWidget {
  final CryptoApi? api;
  const CryptoHealthApp({super.key, this.api});
  @override
  State<CryptoHealthApp> createState() => _CryptoHealthAppState();
}

class _CryptoHealthAppState extends State<CryptoHealthApp> {
  late final CryptoApi api = widget.api ?? CryptoApi();
  @override
  void dispose() {
    api.dispose();
    super.dispose();
  }

  void changed() => setState(() {});
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: api.mongoStaging ? 'CryptoHealth Mongo Staging' : 'CryptoHealth',
    debugShowCheckedModeBanner: false,
    theme: ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xff0f766e)),
    ),
    home: api.patient == null
        ? (api.mongoStaging
              ? MongoLoginPage(api: api, onLogin: changed)
              : LoginPage(api: api, onLogin: changed))
        : PatientHome(api: api, onLogout: changed),
  );
}

class LoginPage extends StatefulWidget {
  final CryptoApi api;
  final VoidCallback onLogin;
  const LoginPage({super.key, required this.api, required this.onLogin});
  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final email = TextEditingController(),
      password = TextEditingController(),
      name = TextEditingController();
  bool creating = false, busy = false;
  String? message;
  @override
  void dispose() {
    email.dispose();
    password.dispose();
    name.dispose();
    super.dispose();
  }

  Future<void> run(Future<void> Function() action) async {
    setState(() {
      busy = true;
      message = null;
    });
    try {
      await action();
    } catch (e) {
      if (mounted) setState(() => message = e.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(28),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Icon(
                Icons.health_and_safety_outlined,
                size: 64,
                color: Color(0xff0f766e),
              ),
              Text(
                'CryptoHealth',
                style: Theme.of(context).textTheme.headlineMedium,
                textAlign: TextAlign.center,
              ),
              const Text(
                'Your records. Your permission.',
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 28),
              if (creating)
                TextField(
                  controller: name,
                  decoration: const InputDecoration(labelText: 'Full name'),
                ),
              TextField(
                controller: email,
                keyboardType: TextInputType.emailAddress,
                decoration: const InputDecoration(labelText: 'Email'),
              ),
              TextField(
                controller: password,
                obscureText: true,
                decoration: const InputDecoration(labelText: 'Password'),
              ),
              if (message != null)
                Padding(
                  padding: const EdgeInsets.all(8),
                  child: Text(message!),
                ),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: busy
                    ? null
                    : () => run(() async {
                        if (creating) {
                          await widget.api.register(
                            email.text.trim(),
                            password.text,
                            name.text.trim(),
                          );
                          if (mounted) {
                            setState(() {
                              creating = false;
                              message =
                                  'Account created. Confirm your email if required, then sign in.';
                            });
                          }
                        } else {
                          await widget.api.login(
                            email.text.trim(),
                            password.text,
                          );
                          widget.onLogin();
                        }
                      }),
                child: Text(
                  busy
                      ? 'Please wait…'
                      : creating
                      ? 'Create patient account'
                      : 'Sign in',
                ),
              ),
              TextButton(
                onPressed: busy
                    ? null
                    : () => setState(() => creating = !creating),
                child: Text(
                  creating ? 'Back to sign in' : 'Create patient account',
                ),
              ),
              TextButton(
                onPressed: busy
                    ? null
                    : () => run(() async {
                        await widget.api.reset(email.text.trim());
                        if (mounted) {
                          setState(
                            () => message =
                                'If registered, a reset email has been requested.',
                          );
                        }
                      }),
                child: const Text('Forgot password?'),
              ),
              const Text(
                'Prototype: use synthetic records only.',
                textAlign: TextAlign.center,
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

class PatientHome extends StatefulWidget {
  final CryptoApi api;
  final VoidCallback onLogout;
  const PatientHome({super.key, required this.api, required this.onLogout});
  @override
  State<PatientHome> createState() => _PatientHomeState();
}

class _PatientHomeState extends State<PatientHome> {
  int tab = 0;
  bool busy = true;
  String? error;
  List<Json> reports = [], shares = [], audit = [];
  CryptoApi get api => widget.api;
  @override
  void initState() {
    super.initState();
    refresh();
  }

  Future<void> refresh() async {
    if (mounted) {
      setState(() {
        busy = true;
        error = null;
      });
    }
    try {
      final result = await Future.wait([
        api.reports(),
        api.shares(),
        api.audit(),
      ]);
      if (mounted) {
        setState(() {
          reports = result[0];
          shares = result[1];
          audit = result[2];
        });
      }
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
      if (api.patient == null) widget.onLogout();
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  void notify(String text) {
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));
    }
  }

  Future<void> perform(Future<void> Function() action) async {
    try {
      await action();
    } catch (e) {
      notify(e.toString());
      if (api.patient == null) widget.onLogout();
    }
  }

  Future<void> link() async => perform(() async {
    final result = await api.link();
    if (!mounted) return;
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('One-time hospital code'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            SelectableText(
              '${result['code']}',
              style: Theme.of(ctx).textTheme.headlineMedium,
            ),
            Text('Expires: ${result['expiresAt']}'),
            const Text('Give this only to your intended hospital.'),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  });
  Future<void> share(Json report) async => perform(() async {
    int minutes = 30;
    bool download = false, once = true;
    final recipient = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, update) => AlertDialog(
          title: const Text('Create temporary access'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              DropdownButtonFormField<int>(
                initialValue: minutes,
                items: [15, 30, 60, 120, 1440]
                    .map(
                      (v) =>
                          DropdownMenuItem(value: v, child: Text('$v minutes')),
                    )
                    .toList(),
                onChanged: (v) => update(() => minutes = v ?? 30),
              ),
              SwitchListTile(
                title: const Text('One-time access'),
                value: once,
                onChanged: (v) => update(() => once = v),
              ),
              SwitchListTile(
                title: const Text('Allow download'),
                value: download,
                onChanged: (v) => update(() => download = v),
              ),
              TextField(
                controller: recipient,
                decoration: const InputDecoration(
                  labelText: 'Doctor user ID (optional)',
                ),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Create'),
            ),
          ],
        ),
      ),
    );
    final recipientId = recipient.text;
    recipient.dispose();
    if (ok != true) return;
    final grant = await api.share(
      '${report['id']}',
      minutes,
      download,
      once,
      recipientId,
    );
    final token = '${grant['access_token']}';
    final value = api.shareUrl(token);
    if (!mounted) return;
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Share once with your doctor'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            SizedBox(width: 200, height: 200, child: QrImageView(data: value)),
            const Text('The raw token is shown only now. Keep it private.'),
            SelectableText(value),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () async {
              await Clipboard.setData(ClipboardData(text: value));
              notify('Copied');
            },
            child: const Text('Copy'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Close'),
          ),
        ],
      ),
    );
    await refresh();
  });
  Future<void> verify(Json report) async => perform(() async {
    final result = await api.verify('${report['id']}');
    notify(
      result['signature_valid'] == true && result['hash_valid'] == true
          ? 'Issuer signature and file integrity verified'
          : 'Verification failed',
    );
    await refresh();
  });
  Future<void> view(Json report) async => perform(() async {
    final bytes = await api.file('${report['id']}');
    if (!mounted) return;
    await Navigator.push(
      context,
      MaterialPageRoute<void>(
        builder: (_) => ReportViewer(
          bytes: bytes,
          mime: '${report['mime_type']}',
          title: '${report['file_name']}',
        ),
      ),
    );
  });
  Future<void> revoke(Json grant) async => perform(() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Revoke future access?'),
        content: const Text(
          'The doctor cannot open it again. Already viewed copies cannot be recalled.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Revoke'),
          ),
        ],
      ),
    );
    if (ok == true) {
      await api.revoke('${grant['id']}');
      await refresh();
    }
  });
  Future<void> profile() async => perform(() async {
    final name = TextEditingController(
      text: '${api.patient?['full_name'] ?? ''}',
    );
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Edit name'),
        content: TextField(controller: name),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Save'),
          ),
        ],
      ),
    );
    final newName = name.text;
    name.dispose();
    if (ok == true) {
      await api.updateName(newName);
      if (mounted) setState(() {});
    }
  });
  List<Widget> content() => switch (tab) {
    0 => [
      if (api.mongoStaging)
        const Card(child: Padding(
          padding: EdgeInsets.all(12),
          child: Text('Mongo staging: synthetic records only. Never upload or share real patient data.'),
        )),
      Text(
        'Welcome, ${api.patient?['full_name'] ?? 'Patient'}',
        style: Theme.of(context).textTheme.headlineSmall,
      ),
      const SizedBox(height: 12),
      Card(
        child: ListTile(
          leading: const Icon(Icons.folder),
          title: Text('${reports.length} medical records'),
          subtitle: const Text('Issued by linked healthcare providers'),
        ),
      ),
      Card(
        child: ListTile(
          leading: const Icon(Icons.qr_code),
          title: const Text('Link a hospital'),
          subtitle: const Text('Generate a five-minute code'),
          onTap: link,
        ),
      ),
      Card(
        child: ListTile(
          leading: const Icon(Icons.person),
          title: const Text('Edit profile'),
          onTap: profile,
        ),
      ),
    ],
    1 =>
      reports.isEmpty
          ? [
              const Text(
                'No medical reports yet. Link your hospital to receive a report.',
              ),
            ]
          : reports
                .map(
                  (r) => Card(
                    child: ListTile(
                      leading: const Icon(Icons.description_outlined),
                      title: Text('${r['title'] ?? r['file_name']}'),
                      subtitle: Text('${r['report_type']} · ${r['status']}'),
                      onTap: () => view(r),
                      trailing: PopupMenuButton<String>(
                        onSelected: (v) {
                          if (v == 'view') view(r);
                          if (v == 'verify') verify(r);
                          if (v == 'share') share(r);
                        },
                        itemBuilder: (_) => const [
                          PopupMenuItem(
                            value: 'view',
                            child: Text('View report'),
                          ),
                          PopupMenuItem(
                            value: 'verify',
                            child: Text('Verify issuer'),
                          ),
                          PopupMenuItem(
                            value: 'share',
                            child: Text('Share temporarily'),
                          ),
                        ],
                      ),
                    ),
                  ),
                )
                .toList(),
    2 =>
      shares.isEmpty
          ? [const Text('No access grants. Share a report from Records.')]
          : shares
                .map(
                  (s) => Card(
                    child: ListTile(
                      leading: const Icon(Icons.share_outlined),
                      title: Text('${s['report_type']} · ${s['status']}'),
                      subtitle: Text('Expires ${s['expires_at']}'),
                      trailing: s['status'] == 'ACTIVE'
                          ? TextButton(
                              onPressed: () => revoke(s),
                              child: const Text('Revoke'),
                            )
                          : null,
                    ),
                  ),
                )
                .toList(),
    _ =>
      audit.isEmpty
          ? [const Text('No audit events yet.')]
          : audit
                .map(
                  (a) => Card(
                    child: ListTile(
                      leading: const Icon(Icons.history),
                      title: Text('${a['action']} · ${a['result']}'),
                      subtitle: Text('${a['actor_role']} • ${a['created_at']}'),
                    ),
                  ),
                )
                .toList(),
  };
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: Text(api.mongoStaging ? 'CryptoHealth · Test only' : 'CryptoHealth'),
      actions: [
        IconButton(
          tooltip: 'Refresh',
          onPressed: refresh,
          icon: const Icon(Icons.refresh),
        ),
        IconButton(
          tooltip: 'Sign out',
          onPressed: () async {
            try {
              await api.logout();
            } finally {
              widget.onLogout();
            }
          },
          icon: const Icon(Icons.logout),
        ),
      ],
    ),
    body: busy
        ? const Center(child: CircularProgressIndicator())
        : error != null
        ? Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(error!),
                  FilledButton(onPressed: refresh, child: const Text('Retry')),
                ],
              ),
            ),
          )
        : RefreshIndicator(
            onRefresh: refresh,
            child: ListView(
              padding: const EdgeInsets.all(16),
              physics: const AlwaysScrollableScrollPhysics(),
              children: content(),
            ),
          ),
    bottomNavigationBar: NavigationBar(
      selectedIndex: tab,
      onDestinationSelected: (i) => setState(() => tab = i),
      destinations: const [
        NavigationDestination(icon: Icon(Icons.home_outlined), label: 'Home'),
        NavigationDestination(
          icon: Icon(Icons.folder_outlined),
          label: 'Records',
        ),
        NavigationDestination(
          icon: Icon(Icons.share_outlined),
          label: 'Sharing',
        ),
        NavigationDestination(icon: Icon(Icons.history), label: 'Activity'),
      ],
    ),
  );
}

class ReportViewer extends StatelessWidget {
  final Uint8List bytes;
  final String mime, title;
  const ReportViewer({
    super.key,
    required this.bytes,
    required this.mime,
    required this.title,
  });
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(title)),
    body: mime == 'application/pdf'
        ? PdfPreview(
            build: (_) => bytes,
            allowPrinting: false,
            allowSharing: false,
            canChangeOrientation: false,
            canChangePageFormat: false,
            canDebug: false,
          )
        : Center(
            child: InteractiveViewer(
              child: Image.memory(
                bytes,
                errorBuilder: (_, _, _) =>
                    const Text('Unable to display this image.'),
              ),
            ),
          ),
  );
}
