import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/template_model.dart';
import '../models/user_model.dart';
import '../models/creation_model.dart';
import '../models/personalization_data.dart';

class ApiService {
  static final ApiService instance = ApiService._internal();
  ApiService._internal();

  String _baseUrl = const String.fromEnvironment(
    'BACKEND_URL',
    defaultValue: 'https://myinvitation-abun.onrender.com/api',
  );
  String? _authToken;

  void configure({String? baseUrl, String? token}) {
    if (baseUrl != null) _baseUrl = baseUrl;
    if (token != null) _authToken = token;
  }

  String get baseUrl {
    if (kIsWeb) {
      try {
        final host = Uri.base.host;
        if (host == 'localhost' || host == '127.0.0.1') {
          return 'http://localhost:5000/api';
        }
      } catch (_) {}
    }
    return _baseUrl;
  }

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        if (_authToken != null) 'Authorization': 'Bearer $_authToken',
      };

  // ---------------- AUTH ----------------

  Future<Map<String, dynamic>> login(String identifier, String password) async {
    // 1. Direct Supabase Auth (works globally on cloud!)
    try {
      final supa = Supabase.instance.client;
      final clean = identifier.trim().toLowerCase();
      final email = clean.contains('@')
          ? clean
          : '${clean.replaceAll(RegExp(r'[^a-zA-Z0-9]'), '')}@myinvitation.app';

      final res = await supa.auth.signInWithPassword(
        email: email,
        password: password,
      );

      if (res.user != null) {
        final u = res.user!;
        final meta = u.userMetadata ?? {};
        if (meta['is_banned'] == true) {
          await supa.auth.signOut();
          return {
            'success': false,
            'error': 'Your account has been banned by the administrator.',
          };
        }
        final userModel = UserModel(
          id: u.id,
          username: meta['username']?.toString() ?? identifier,
          fullName: meta['full_name']?.toString() ?? 'User',
          phone: meta['phone']?.toString() ?? (identifier.contains('@') ? '' : identifier),
          email: u.email,
        );
        _authToken = res.session?.accessToken;
        return {
          'success': true,
          'token': _authToken ?? 'token_${u.id}',
          'user': userModel,
        };
      }
    } catch (supaErr) {
      debugPrint('Supabase login check: $supaErr');
      final errStr = supaErr.toString().toLowerCase();
      if (errStr.contains('banned')) {
        return {
          'success': false,
          'error': 'Your account has been banned by the administrator.',
        };
      }
    }

    // 2. Fallback to API endpoint
    try {
      final response = await http
          .post(
            Uri.parse('$baseUrl/auth/login'),
            headers: _headers,
            body: jsonEncode({'identifier': identifier, 'password': password}),
          )
          .timeout(const Duration(seconds: 4));

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        _authToken = data['token'];
        return {
          'success': true,
          'token': data['token'],
          'user': UserModel.fromJson(data['user']),
        };
      } else {
        try {
          final err = jsonDecode(response.body);
          return {
            'success': false,
            'error': err['error'] ?? 'Invalid username/phone or password.',
          };
        } catch (_) {
          return {
            'success': false,
            'error': 'Invalid username/phone or password.',
          };
        }
      }
    } catch (e) {
      return {
        'success': false,
        'error': 'Invalid credentials or unable to reach authentication server.',
      };
    }
  }

  Future<Map<String, dynamic>> register({
    required String fullName,
    required String username,
    required String phone,
    required String password,
  }) async {
    UserModel? registeredUser;
    String? token;

    // 1. Register on Supabase Auth
    try {
      final supa = Supabase.instance.client;
      final clean = username.trim().toLowerCase();
      final email = clean.contains('@')
          ? clean
          : '${clean.replaceAll(RegExp(r'[^a-zA-Z0-9]'), '')}@myinvitation.app';

      final res = await supa.auth.signUp(
        email: email,
        password: password,
        data: {
          'full_name': fullName,
          'username': username,
          'phone': phone,
        },
      );

      if (res.user != null) {
        final u = res.user!;
        try {
          await supa.from('profiles').upsert({
            'id': u.id,
            'full_name': fullName,
            'email': email,
            'phone': phone,
            'role': 'customer',
          });
        } catch (_) {}

        registeredUser = UserModel(
          id: u.id,
          username: username,
          fullName: fullName,
          phone: phone,
          email: email,
        );
        token = res.session?.accessToken ?? 'token_${u.id}';
        _authToken = token;
      }
    } catch (supaErr) {
      debugPrint('Supabase register error: $supaErr');
      final s = supaErr.toString().toLowerCase();
      if (s.contains('already registered') || s.contains('user already exists')) {
        return {'success': false, 'error': 'Account already exists! Please Sign In.'};
      }
    }

    // 2. Also register/sync on Backend API so username/phone login & Admin CustomersPanel stay synced
    try {
      final response = await http
          .post(
            Uri.parse('$baseUrl/auth/register'),
            headers: _headers,
            body: jsonEncode({
              'fullName': fullName,
              'username': username,
              'phone': phone,
              'password': password,
            }),
          )
          .timeout(const Duration(seconds: 4));

      if (response.statusCode == 201) {
        final data = jsonDecode(response.body);
        token ??= data['token'];
        _authToken = token;
        return {
          'success': true,
          'token': token,
          'user': registeredUser ?? UserModel.fromJson(data['user']),
        };
      } else if (registeredUser == null) {
        final err = jsonDecode(response.body);
        return {'success': false, 'error': err['error'] ?? 'Registration failed'};
      }
    } catch (e) {
      if (registeredUser == null) {
        return {
          'success': false,
          'error': 'Registration failed: unable to connect to server.',
        };
      }
    }

    return {
      'success': true,
      'token': token ?? '',
      'user': registeredUser,
    };
  }

  // ---------------- OCCASIONS ----------------

  Future<List<Map<String, dynamic>>> getOccasions() async {
    // 1. Direct Supabase Query (Instant global cloud)
    try {
      final supa = Supabase.instance.client;
      final List<dynamic> rows = await supa
          .from('occasions')
          .select()
          .eq('is_active', true)
          .order('display_order', ascending: true);
      if (rows.isNotEmpty) {
        return List<Map<String, dynamic>>.from(rows);
      }
    } catch (_) {}

    // 2. Fallback to Backend API
    try {
      final res = await http.get(Uri.parse('$baseUrl/occasions'), headers: _headers).timeout(const Duration(seconds: 2));
      if (res.statusCode == 200) {
        final data = jsonDecode(res.body);
        return List<Map<String, dynamic>>.from(data['occasions'] ?? []);
      }
    } catch (_) {}

    return [
      {'id': 'wedding', 'title': 'Wedding', 'subtitle': 'Vedic Vivaham'},
      {'id': 'half_saree', 'title': 'Half Saree Ceremony', 'subtitle': 'Langa Voni'},
      {'id': 'birthday', 'title': 'Birthday', 'subtitle': 'Celebration'},
      {'id': 'housewarming', 'title': 'Housewarming', 'subtitle': 'Gruhapravesam'},
      {'id': 'engagement', 'title': 'Engagement', 'subtitle': 'Nishchitartham'},
      {'id': 'ai_invitations', 'title': 'AI-Generated Invitations', 'subtitle': 'Cinematic Magic'},
    ];
  }

  /// Natural alphanumeric comparator so invitations sort order-number-wise (e.g. 001, 002 ... 008, 012, 017)
  static int compareTemplateNaturalOrder(TemplateModel a, TemplateModel b) {
    return _compareNaturalStrings(a.title.isNotEmpty ? a.title : a.id, b.title.isNotEmpty ? b.title : b.id);
  }

  static int _compareNaturalStrings(String a, String b) {
    final re = RegExp(r'(\d+|\D+)');
    final matchesA = re.allMatches(a.toLowerCase()).map((m) => m.group(0)!).toList();
    final matchesB = re.allMatches(b.toLowerCase()).map((m) => m.group(0)!).toList();
    final len = matchesA.length < matchesB.length ? matchesA.length : matchesB.length;
    for (int i = 0; i < len; i++) {
      final pa = matchesA[i];
      final pb = matchesB[i];
      final na = int.tryParse(pa);
      final nb = int.tryParse(pb);
      if (na != null && nb != null) {
        final cmp = na.compareTo(nb);
        if (cmp != 0) return cmp;
      } else {
        final cmp = pa.compareTo(pb);
        if (cmp != 0) return cmp;
      }
    }
    return matchesA.length.compareTo(matchesB.length);
  }

  // ---------------- TEMPLATES ----------------

  Future<List<TemplateModel>> getTemplates({
    String? religion,
    String? orientation,
    bool? hasPhoto,
    String? category,
  }) async {
    // 1. Direct Supabase Query (Instant global cloud)
    try {
      final supa = Supabase.instance.client;
      var query = supa.from('templates').select('*, template_versions(version_number, config)').eq('is_published', true);
      if (category != null && category != 'All') query = query.ilike('category', category);
      if (religion != null && religion != 'All') query = query.ilike('religion', religion);
      if (orientation != null && orientation != 'All') query = query.eq('orientation', orientation);
      if (hasPhoto != null) query = query.eq('has_photo', hasPhoto);
      final List<dynamic> rows = await query;
      final list = rows.map((r) => TemplateModel.fromJson(r as Map<String, dynamic>)).toList();
      list.sort(compareTemplateNaturalOrder);
      return list;
    } catch (e) {
      debugPrint('Supabase getTemplates notice: $e');
    }

    // 2. Fallback to API endpoint
    try {
      final queryParams = <String, String>{};
      if (religion != null && religion != 'All') queryParams['religion'] = religion;
      if (orientation != null && orientation != 'All') queryParams['orientation'] = orientation;
      if (hasPhoto != null) queryParams['hasPhoto'] = hasPhoto.toString();
      if (category != null && category != 'All') queryParams['category'] = category;

      final uri = Uri.parse('$baseUrl/templates').replace(queryParameters: queryParams);
      final response = await http.get(uri, headers: _headers).timeout(const Duration(seconds: 4));

      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        final list = (data['templates'] as List)
            .map((item) => TemplateModel.fromJson(item))
            .toList();
        list.sort(compareTemplateNaturalOrder);
        return list;
      }
    } catch (_) {}

    return [];
  }

    Future<TemplateModel?> getTemplateById(String id) async {
    // 1. Direct Supabase Query (Instant global cloud)
    try {
      final supa = Supabase.instance.client;
      final row = await supa
          .from('templates')
          .select('*, template_versions(version_number, config)')
          .eq('id', id)
          .single();
      return TemplateModel.fromJson(row);
    } catch (_) {}

    // 2. Fallback to API
    try {
      final uri = Uri.parse('$baseUrl/templates/$id');
      final response = await http.get(uri, headers: _headers).timeout(const Duration(seconds: 2));
      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        return TemplateModel.fromJson(data as Map<String, dynamic>);
      }
    } catch (_) {}

    return null;
  }

  // ---------------- VIDEO RENDERING ----------------

  Future<Map<String, dynamic>> renderVideo(
    PersonalizationData data, {
    void Function(double progress, String step)? onProgress,
  }) async {
    try {
      onProgress?.call(0.01, 'Preparing your invitation...');
      final uri = Uri.parse('$baseUrl/render?async=true');
      final request = http.MultipartRequest('POST', uri);
      request.headers['x-async-render'] = 'true';

      data.toFormFields().forEach((k, v) => request.fields[k] = v);
      try {
        final supaUser = Supabase.instance.client.auth.currentUser;
        if (supaUser != null) {
          request.fields['userId'] = supaUser.id;
        }
      } catch (_) {}

      onProgress?.call(0.04, 'Processing wedding details...');

      // Add uploaded photos only if hasPhoto is true
      if (data.hasPhoto) {
        // Add multi-slot dynamic photos (photo_1..photo_5, etc.)
        for (final entry in data.slotPhotoPaths.entries) {
          final slotKey = entry.key;
          final p = entry.value;
          if (!kIsWeb && File(p).existsSync()) {
            request.files.add(await http.MultipartFile.fromPath(slotKey, p));
          }
        }
        for (final entry in data.slotPhotoBytes.entries) {
          final slotKey = entry.key;
          if (!request.files.any((f) => f.field == slotKey)) {
            request.files.add(http.MultipartFile.fromBytes(
              slotKey,
              entry.value,
              filename: '$slotKey.jpg',
            ));
          }
        }

        // Add woman (Bride) photo only if photo_1 was not already added
        if (!request.files.any((f) => f.field == 'photo_1' || f.field == 'womanPhoto')) {
          if (!kIsWeb && data.womanPhotoPath != null && File(data.womanPhotoPath!).existsSync()) {
            request.files.add(await http.MultipartFile.fromPath('womanPhoto', data.womanPhotoPath!));
          } else if (data.womanPhotoBytes != null) {
            request.files.add(http.MultipartFile.fromBytes(
              'womanPhoto',
              data.womanPhotoBytes!,
              filename: 'bride_photo.jpg',
            ));
          }
        }

        // Add man (Groom) photo only if photo_2 was not already added
        if (!request.files.any((f) => f.field == 'photo_2' || f.field == 'manPhoto')) {
          if (!kIsWeb && data.manPhotoPath != null && File(data.manPhotoPath!).existsSync()) {
            request.files.add(await http.MultipartFile.fromPath('manPhoto', data.manPhotoPath!));
          } else if (data.manPhotoBytes != null) {
            request.files.add(http.MultipartFile.fromBytes(
              'manPhoto',
              data.manPhotoBytes!,
              filename: 'groom_photo.jpg',
            ));
          }
        }

        // Add primary fallback photo
        if (request.files.isEmpty) {
          if (!kIsWeb && data.primaryPhotoPath != null && File(data.primaryPhotoPath!).existsSync()) {
            request.files.add(await http.MultipartFile.fromPath('photo', data.primaryPhotoPath!));
          } else if (data.primaryPhotoBytes != null) {
            request.files.add(http.MultipartFile.fromBytes(
              'photo',
              data.primaryPhotoBytes!,
              filename: 'couple_photo.jpg',
            ));
          }
        }
      }

      onProgress?.call(0.08, 'Preparing uploaded photos...');
      final streamedResponse = await request.send().timeout(const Duration(seconds: 180));
      final response = await http.Response.fromStream(streamedResponse);

      if (response.statusCode == 200 || response.statusCode == 202) {
        final resData = jsonDecode(response.body);
        final jobId = resData['jobId'];

        if (jobId != null && resData['status'] == 'processing') {
          // Poll job status with real updates
          final serverHost = baseUrl.replaceAll('/api', '');
          int attempts = 0;
          while (attempts < 360) {
            await Future.delayed(const Duration(milliseconds: 1000));
            attempts++;
            try {
              final statusRes = await http.get(Uri.parse('$baseUrl/render/status/$jobId'), headers: _headers)
                  .timeout(const Duration(seconds: 5));
              if (statusRes.statusCode == 200) {
                final job = jsonDecode(statusRes.body);
                final double p = (job['progress'] as num?)?.toDouble() ?? 0.5;
                final String step = job['step'] ?? 'Rendering your invitation video...';
                onProgress?.call(p, step);

                if (job['status'] == 'completed') {
                  final rawUrl = job['videoUrl'] ?? '';
                  final fullUrl = rawUrl.startsWith('http') ? rawUrl : '$serverHost$rawUrl';
                  onProgress?.call(1.0, 'Video ready!');
                  return {
                    'success': true,
                    'videoUrl': fullUrl,
                    'downloadPath': job['downloadPath'],
                    'creationId': job['creationId'],
                  };
                } else if (job['status'] == 'failed') {
                  return {
                    'success': false,
                    'error': job['error'] ?? 'Video rendering failed on backend engine.',
                  };
                }
              }
            } catch (_) {}
          }
          return {
            'success': false,
            'error': 'Video render polling timed out. Please try again.',
          };
        } else if (resData['success'] == true) {
          final String rawUrl = resData['videoUrl'] ?? '';
          final String serverHost = baseUrl.replaceAll('/api', '');
          final String fullUrl = rawUrl.startsWith('http') ? rawUrl : '$serverHost$rawUrl';
          onProgress?.call(1.0, 'Video ready!');
          return {
            'success': true,
            'videoUrl': fullUrl,
            'downloadPath': resData['downloadPath'],
            'creationId': resData['creationId'],
          };
        }
      } else {
        return {
          'success': false,
          'error': 'Server returned error status ${response.statusCode}: ${response.body}',
        };
      }
    } catch (e) {
      debugPrint('Video render server request error: $e');
      final errStr = e.toString();
      if (errStr.contains('Connection reset by peer') || errStr.contains('Software caused connection abort')) {
        return {
          'success': false,
          'error': 'Network connection interrupted while uploading photos. Please check your internet connection and tap Retry Generation.',
        };
      }
      return {
        'success': false,
        'error': 'Video render connection error: $e',
      };
    }

    return {
      'success': false,
      'error': 'Video rendering failed to initiate.',
    };
  }

  Future<void> recordGeneration({
    required String id,
    required String templateId,
    required String title,
    required String coupleNames,
    required String videoUrl,
    String thumbnailUrl = '',
    Map<String, dynamic>? userData,
  }) async {
    String? userId;
    try {
      userId = Supabase.instance.client.auth.currentUser?.id;
    } catch (_) {}

    try {
      await http
          .post(
            Uri.parse('$baseUrl/creations/record'),
            headers: _headers,
            body: jsonEncode({
              'id': id,
              'userId': userId,
              'templateId': templateId,
              'title': title,
              'coupleNames': coupleNames,
              'videoUrl': videoUrl,
              'thumbnailUrl': thumbnailUrl,
              'userData': userData ?? {},
            }),
          )
          .timeout(const Duration(seconds: 5));
    } catch (_) {}
  }

  // ---------------- CREATIONS ----------------

  Future<List<CreationModel>> getCreations() async {
    try {
      final response = await http.get(Uri.parse('$baseUrl/creations'), headers: _headers)
          .timeout(const Duration(seconds: 4));
      if (response.statusCode == 200) {
        final data = jsonDecode(response.body);
        return (data['creations'] as List)
            .map((item) => CreationModel.fromJson(item))
            .toList();
      }
    } catch (_) {}

    return [
      CreationModel(
        id: 'cr_01',
        title: 'Sai Krishna & Deepika Subha Vivaham',
        coupleNames: 'Sai Krishna & Deepika',
        eventDate: 'Sunday, 15 Dec 2026',
        venue: 'Sri Venkateswara Kalyana Mandapam, Hyderabad',
        videoUrl: 'assets/templates/template_01_sample_result.mp4',
        thumbnailUrl: 'assets/templates/thumb_01_green.jpg',
        createdAt: DateTime.now().subtract(const Duration(hours: 2)),
      ),
    ];
  }
}
