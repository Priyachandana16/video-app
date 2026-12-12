import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:image_picker/image_picker.dart';
import '../models/personalization_data.dart';
import '../models/template_model.dart';
import '../models/creation_model.dart';
import '../services/api_service.dart';
import '../services/storage_service.dart';
import '../services/download_service.dart';
import '../services/on_device_render_service.dart';

class PersonalizationProvider extends ChangeNotifier {
  PersonalizationData _data = PersonalizationData();
  final ImagePicker _picker = ImagePicker();

  bool _isRendering = false;
  double _renderProgress = 0.01;
  String _renderStep = 'Preparing your invitation...';
  String? _renderedVideoUrl;
  String? _renderedLocalPath;
  String? _creationId;
  String? _renderError;

  List<CreationModel> _creations = [];
  bool _isLoadingCreations = false;

  PersonalizationData get data => _data;
  bool get isRendering => _isRendering;
  double get renderProgress => _renderProgress;
  String get renderStep => _renderStep;
  String? get renderedVideoUrl => _renderedVideoUrl;
  String? get renderedLocalPath => _renderedLocalPath;
  String? get creationId => _creationId;
  String? get renderError => _renderError;
  List<CreationModel> get creations => _creations;
  bool get isLoadingCreations => _isLoadingCreations;

  bool? _userPhotoPreference;
  bool? get userPhotoPreference => _userPhotoPreference;

  TemplateModel? _selectedTemplate;
  TemplateModel? get selectedTemplate => _selectedTemplate;

  PersonalizationProvider() {
    loadCreations();
  }

  void setPhotoPreference(bool hasPhoto) {
    _userPhotoPreference = hasPhoto;
    _data.hasPhoto = hasPhoto;
    if (!hasPhoto) {
      _data.clearPhotos();
    }
    notifyListeners();
  }

  void updateTemplate(TemplateModel template, {bool? hasPhoto}) {
    _selectedTemplate = template;
    _data.templateId = template.id;
    if (hasPhoto != null) {
      _userPhotoPreference = hasPhoto;
      _data.hasPhoto = hasPhoto && template.hasPhoto;
    } else if (_userPhotoPreference != null) {
      _data.hasPhoto = _userPhotoPreference! && template.hasPhoto;
    } else {
      _data.hasPhoto = template.hasPhoto;
    }
    if (!_data.hasPhoto) {
      _data.clearPhotos();
    } else {
      // Validate existing photo slots against the new template's slots
      final validSlots = template.imageElements.map((e) => e.field).toSet();
      if (validSlots.isNotEmpty) {
        _data.slotPhotoPaths.removeWhere((k, v) => !validSlots.contains(k));
        _data.slotPhotoBytes.removeWhere((k, v) => !validSlots.contains(k));
      }
    }
    notifyListeners();
  }

  void updateTemplateId(String templateId, {bool? hasPhoto}) {
    _data.templateId = templateId;
    if (hasPhoto != null) {
      _userPhotoPreference = hasPhoto;
      _data.hasPhoto = hasPhoto;
      if (!hasPhoto) _data.clearPhotos();
    } else if (_userPhotoPreference != null) {
      _data.hasPhoto = _userPhotoPreference!;
      if (!_userPhotoPreference!) _data.clearPhotos();
    }
    notifyListeners();
  }

  void updateForm({
    String? brideName,
    String? groomName,
    String? parentsNames,
    String? ceremonyTitle,
    String? eventDate,
    String? muhurthamTime,
    String? venue,
    String? rsvp,
    String? contactPhone,
    bool? hasPhoto,
    String? womanPhotoPath,
    String? manPhotoPath,
  }) {
    _data = _data.copyWith(
      brideName: brideName,
      groomName: groomName,
      parentsNames: parentsNames,
      ceremonyTitle: ceremonyTitle,
      eventDate: eventDate,
      muhurthamTime: muhurthamTime,
      venue: venue,
      rsvp: rsvp,
      contactPhone: contactPhone,
      hasPhoto: hasPhoto,
      womanPhotoPath: womanPhotoPath,
      manPhotoPath: manPhotoPath,
    );
    notifyListeners();
  }

  void setCustomText(String key, String value) {
    _data.setCustomText(key, value);
    notifyListeners();
  }

  void updateCustomTexts(Map<String, String> values) {
    values.forEach((k, v) {
      _data.setCustomText(k, v);
    });
    notifyListeners();
  }

  void updatePhotoPlacement({
    required String placement,
    double scale = 1.0,
    double offsetX = 0.0,
    double offsetY = 0.0,
  }) {
    _data = _data.copyWith(
      photoPlacement: placement,
      photoScale: scale,
      photoOffsetX: offsetX,
      photoOffsetY: offsetY,
    );
    notifyListeners();
  }

  void updateSlotAdjustment({
    required String slotKey,
    required double scale,
    required double offsetX,
    required double offsetY,
    required String shape,
    String? placement,
  }) {
    _data.setSlotScale(slotKey, scale);
    _data.setSlotOffsetX(slotKey, offsetX);
    _data.setSlotOffsetY(slotKey, offsetY);
    _data.setSlotShape(slotKey, shape);
    if (slotKey == 'photo_1' || slotKey == 'womanPhoto' || slotKey == 'photo') {
      _data = _data.copyWith(
        photoPlacement: placement ?? _data.photoPlacement,
        photoScale: scale,
        photoOffsetX: offsetX,
        photoOffsetY: offsetY,
      );
    }
    notifyListeners();
  }

  Future<void> pickWomanPhoto() async {
    try {
      print('[PhotoPicker] Opening gallery picker for womanPhoto');
      final XFile? image = await _picker.pickImage(
        source: ImageSource.gallery,
        maxWidth: 1280,
        maxHeight: 1280,
        imageQuality: 85,
      );
      if (image != null) {
        final bytes = await image.readAsBytes();
        print('[PhotoPicker] Picked womanPhoto: ${bytes.length} bytes (name: ${image.name})');
        _data.womanPhotoPath = image.path;
        _data.womanPhotoBytes = bytes;
        _data.primaryPhotoPath = image.path;
        _data.primaryPhotoBytes = bytes;
        _data.slotPhotoPaths['photo_1'] = image.path;
        _data.slotPhotoBytes['photo_1'] = bytes;
        notifyListeners();
      } else {
        print('[PhotoPicker] Woman photo pick canceled or null');
      }
    } catch (e, stack) {
      print('[PhotoPicker] Error picking woman photo: $e\n$stack');
    }
  }

  Future<void> pickManPhoto() async {
    try {
      print('[PhotoPicker] Opening gallery picker for manPhoto');
      final XFile? image = await _picker.pickImage(
        source: ImageSource.gallery,
        maxWidth: 1280,
        maxHeight: 1280,
        imageQuality: 85,
      );
      if (image != null) {
        final bytes = await image.readAsBytes();
        print('[PhotoPicker] Picked manPhoto: ${bytes.length} bytes (name: ${image.name})');
        _data.manPhotoPath = image.path;
        _data.manPhotoBytes = bytes;
        _data.slotPhotoPaths['photo_2'] = image.path;
        _data.slotPhotoBytes['photo_2'] = bytes;
        notifyListeners();
      } else {
        print('[PhotoPicker] Man photo pick canceled or null');
      }
    } catch (e, stack) {
      print('[PhotoPicker] Error picking man photo: $e\n$stack');
    }
  }

  void removeWomanPhoto() {
    _data.womanPhotoPath = null;
    _data.womanPhotoBytes = null;
    notifyListeners();
  }

  void removeManPhoto() {
    _data.manPhotoPath = null;
    _data.manPhotoBytes = null;
    notifyListeners();
  }

  Future<void> pickSlotPhoto(String slotKey) async {
    try {
      print('[PhotoPicker] Opening gallery picker for slot: $slotKey');
      final XFile? image = await _picker.pickImage(
        source: ImageSource.gallery,
        maxWidth: 1280,
        maxHeight: 1280,
        imageQuality: 85,
      );
      if (image != null) {
        final bytes = await image.readAsBytes();
        print('[PhotoPicker] Successfully picked $slotKey: ${bytes.length} bytes (name: ${image.name}, path: ${image.path})');
        _data.slotPhotoPaths[slotKey] = image.path;
        _data.slotPhotoBytes[slotKey] = bytes;
        if (slotKey == 'photo_1' || slotKey == 'womanPhoto') {
          _data.womanPhotoPath = image.path;
          _data.womanPhotoBytes = bytes;
          _data.primaryPhotoPath = image.path;
          _data.primaryPhotoBytes = bytes;
        } else if (slotKey == 'photo_2' || slotKey == 'manPhoto') {
          _data.manPhotoPath = image.path;
          _data.manPhotoBytes = bytes;
        }
        notifyListeners();
      } else {
        print('[PhotoPicker] Slot $slotKey pick canceled or null');
      }
    } catch (e, stack) {
      print('[PhotoPicker] Error picking photo for $slotKey: $e\n$stack');
    }
  }

  void removeSlotPhoto(String slotKey) {
    _data.slotPhotoPaths.remove(slotKey);
    _data.slotPhotoBytes.remove(slotKey);
    if (slotKey == 'photo_1' || slotKey == 'womanPhoto') {
      _data.womanPhotoPath = null;
      _data.womanPhotoBytes = null;
      _data.primaryPhotoPath = null;
      _data.primaryPhotoBytes = null;
    } else if (slotKey == 'photo_2' || slotKey == 'manPhoto') {
      _data.manPhotoPath = null;
      _data.manPhotoBytes = null;
    }
    notifyListeners();
  }

  Future<void> pickPrimaryPhoto() async {
    await pickWomanPhoto();
  }

  Future<void> pickAdditionalPhoto() async {
    await pickManPhoto();
  }

  Future<bool> startRendering({TemplateModel? template}) async {
    if (template != null) {
      _selectedTemplate = template;
    }
    if (_isRendering) return false;
    _isRendering = true;
    _renderProgress = 0.01;
    _renderStep = 'Preparing your invitation...';
    _renderError = null;
    notifyListeners();

    try {
      // Refresh latest published version (font sizes, coordinates, media) before rendering
      if (_selectedTemplate != null && _selectedTemplate!.id.isNotEmpty) {
        try {
          final latest = await ApiService.instance
              .getTemplateById(_selectedTemplate!.id)
              .timeout(const Duration(seconds: 3));
          if (latest != null) {
            _selectedTemplate = latest;
          }
        } catch (_) {}
      }

      Map<String, dynamic> result;
      if (!kIsWeb) {
        debugPrint('[PersonalizationProvider] Launching Native On-Device FFmpeg Engine...');
        result = await OnDeviceRenderService.instance.renderOnDevice(
          _data,
          template: _selectedTemplate,
          onProgress: (progress, step) {
            if (progress > _renderProgress) {
              _renderProgress = progress.clamp(0.01, 1.0);
            }
            if (step.isNotEmpty) {
              _renderStep = step;
            }
            notifyListeners();
          },
        );

        if (result['success'] != true) {
          debugPrint('[PersonalizationProvider] Native render failed, trying cloud fallback: ${result['error']}');
          result = await ApiService.instance.renderVideo(
            _data,
            onProgress: (progress, step) {
              if (progress > _renderProgress) {
                _renderProgress = progress.clamp(0.01, 1.0);
              }
              if (step.isNotEmpty) {
                _renderStep = step;
              }
              notifyListeners();
            },
          );
        }
      } else {
        result = await ApiService.instance.renderVideo(
          _data,
          onProgress: (progress, step) {
            if (progress > _renderProgress) {
              _renderProgress = progress.clamp(0.01, 1.0);
            }
            if (step.isNotEmpty) {
              _renderStep = step;
            }
            notifyListeners();
          },
        );
      }

      if (result['success'] == true) {
        _renderProgress = 1.0;
        _renderStep = 'Video ready!';
        _renderedVideoUrl = result['videoUrl'];
        _renderedLocalPath = result['downloadPath'];
        _creationId = result['creationId'];
        _isRendering = false;

        final resolvedCouple = _data.coupleTitle.trim().isNotEmpty
            ? _data.coupleTitle.trim()
            : (_data.customTextValues.values.where((v) => v.trim().isNotEmpty).take(2).join(' & ').isNotEmpty
                ? _data.customTextValues.values.where((v) => v.trim().isNotEmpty).take(2).join(' & ')
                : (_selectedTemplate?.title ?? 'Royal Invitation'));
        final resolvedTitle = _data.ceremonyTitle.trim().isNotEmpty
            ? '$resolvedCouple ${_data.ceremonyTitle.trim()}'
            : resolvedCouple;
        final resolvedThumb = (_selectedTemplate?.thumbnailUrl.isNotEmpty ?? false)
            ? _selectedTemplate!.thumbnailUrl
            : 'assets/templates/thumb_01_green.jpg';

        final newCreation = CreationModel(
          id: _creationId ?? 'cr_${DateTime.now().millisecondsSinceEpoch}',
          title: resolvedTitle,
          coupleNames: resolvedCouple,
          eventDate: _data.eventDate.trim().isNotEmpty ? _data.eventDate.trim() : 'Royal Celebration',
          venue: _data.venue.trim(),
          videoUrl: _renderedVideoUrl ?? 'assets/templates/template_01_sample_result.mp4',
          thumbnailUrl: resolvedThumb,
          createdAt: DateTime.now(),
        );

        _creations.insert(0, newCreation);
        await StorageService.instance.saveCreation(newCreation);

        if (!kIsWeb && _selectedTemplate != null) {
          unawaited(ApiService.instance.recordGeneration(
            id: newCreation.id,
            templateId: _selectedTemplate!.id,
            title: newCreation.title,
            coupleNames: newCreation.coupleNames,
            videoUrl: newCreation.videoUrl,
            thumbnailUrl: _selectedTemplate!.thumbnailUrl,
            userData: _data.toFormFields(),
          ));
        }

        notifyListeners();
        return true;
      } else {
        _renderError = result['error'] ?? 'Video rendering failed';
        _isRendering = false;
        notifyListeners();
        return false;
      }
    } catch (e) {
      _renderError = e.toString();
      _isRendering = false;
      notifyListeners();
      return false;
    }
  }

  Future<void> loadCreations() async {
    _isLoadingCreations = true;
    notifyListeners();

    try {
      final serverCreations = await ApiService.instance.getCreations();
      final localCreations = await StorageService.instance.getCreations();

      final Map<String, CreationModel> map = {};
      for (var c in localCreations) {
        map[c.id] = c;
      }
      for (var c in serverCreations) {
        map[c.id] = c;
      }

      _creations = map.values.where((c) => !c.isExpired).toList()
        ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
    } catch (e) {
      debugPrint('Error loading creations: $e');
    } finally {
      _isLoadingCreations = false;
      notifyListeners();
    }
  }

  Future<bool> downloadToDevice() async {
    final url = _renderedVideoUrl ??
        _renderedLocalPath ??
        'assets/templates/template_01_sample_result.mp4';
    return await DownloadService.download(url);
  }

  Future<void> shareRenderedVideo({String? title}) async {
    final videoPath = _renderedLocalPath ??
        _renderedVideoUrl ??
        'assets/templates/template_01_sample_result.mp4';
    debugPrint('Sharing invitation video: $videoPath');
    await StorageService.instance.shareVideo(
      videoSource: videoPath,
      coupleTitle: title ?? (_data.coupleTitle.isNotEmpty ? _data.coupleTitle : 'Wedding Invitation'),
      isAsset: videoPath.startsWith('assets/'),
    );
  }

  void reset() {
    _data = PersonalizationData();
    _isRendering = false;
    _renderProgress = 0.01;
    _renderStep = 'Preparing your invitation...';
    _renderedVideoUrl = null;
    _renderedLocalPath = null;
    _creationId = null;
    _renderError = null;
    notifyListeners();
  }
}
