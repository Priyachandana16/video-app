class CreationModel {
  final String id;
  final String title;
  final String coupleNames;
  final String eventDate;
  final String venue;
  final String videoUrl;
  final String? localFilePath;
  final String thumbnailUrl;
  final DateTime createdAt;

  CreationModel({
    required this.id,
    required this.title,
    required this.coupleNames,
    required this.eventDate,
    required this.venue,
    required this.videoUrl,
    this.localFilePath,
    required this.thumbnailUrl,
    required this.createdAt,
  });

  bool get isExpired => DateTime.now().difference(createdAt).inHours >= 48;

  int get hoursRemaining {
    final rem = 48 - DateTime.now().difference(createdAt).inHours;
    return rem < 0 ? 0 : rem;
  }

  factory CreationModel.fromJson(Map<String, dynamic> json) {
    final rawTitle = (json['title'] ?? '').toString().trim();
    final rawCouple = (json['coupleNames'] ?? json['couple_names'] ?? '').toString().trim();
    final userData = json['userData'] is Map ? json['userData'] as Map : (json['user_data'] is Map ? json['user_data'] as Map : {});
    final rawEventDate = (json['eventDate'] ?? json['event_date'] ?? userData['eventDate'] ?? '').toString().trim();
    final rawVenue = (json['venue'] ?? userData['venue'] ?? '').toString().trim();

    final resolvedTitle = rawTitle.isNotEmpty
        ? rawTitle
        : (rawCouple.isNotEmpty ? rawCouple : 'Royal Invitation');
    final resolvedCouple = rawCouple.isNotEmpty ? rawCouple : resolvedTitle;

    return CreationModel(
      id: json['id'] ?? '',
      title: resolvedTitle,
      coupleNames: resolvedCouple,
      eventDate: rawEventDate.isNotEmpty ? rawEventDate : 'Royal Celebration',
      venue: rawVenue,
      videoUrl: json['videoUrl'] ?? json['output_video_url'] ?? '',
      localFilePath: json['localFilePath'] ?? json['downloadPath'],
      thumbnailUrl: json['thumbnailUrl'] ?? json['thumbnail_url'] ?? '',
      createdAt: (json['createdAt'] ?? json['created_at']) != null
          ? DateTime.tryParse((json['createdAt'] ?? json['created_at']).toString()) ?? DateTime.now()
          : DateTime.now(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'title': title,
      'coupleNames': coupleNames,
      'eventDate': eventDate,
      'venue': venue,
      'videoUrl': videoUrl,
      'localFilePath': localFilePath,
      'thumbnailUrl': thumbnailUrl,
      'createdAt': createdAt.toIso8601String(),
    };
  }
}
