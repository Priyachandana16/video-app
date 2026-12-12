import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';
import '../../core/theme/app_colors.dart';
import '../../providers/auth_provider.dart';
import '../../providers/template_provider.dart';
import '../../providers/personalization_provider.dart';
import '../../models/template_model.dart';
import '../customization/personalization_form_screen.dart';
import '../auth/sign_in_screen.dart';
import '../userhub/profile_screen.dart';
import 'wedding_preferences_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  int _selectedLanguageTab = 0; // 0 = All / Telugu, 1 = English Invitation

  final List<Map<String, dynamic>> _occasions = [
    {
      'title': 'Half Saree Ceremony',
      'count': '35+ designs',
      'icon': Icons.temple_hindu_rounded,
      'gradientColors': [const Color(0xFF4B2810), const Color(0xFF8B4F19), const Color(0xFF5A2A0C)],
      'accentColor': const Color(0xFFFBBF24),
      'borderColor': const Color(0xFFE8C169),
      'badgeImage': 'assets/images/religion_hindu.png',
    },
    {
      'title': 'Wedding',
      'count': '100+ designs',
      'icon': Icons.favorite_rounded,
      'gradientColors': [const Color(0xFF5A0E1B), const Color(0xFF8E162B), const Color(0xFF420A14)],
      'accentColor': const Color(0xFFFF6B8B),
      'borderColor': const Color(0xFFE8C169),
      'badgeImage': 'assets/images/photo_couple_frame.png',
    },
    {
      'title': 'Birthday',
      'count': '45+ designs',
      'icon': Icons.cake_rounded,
      'gradientColors': [const Color(0xFF0E3A6A), const Color(0xFF1E66A8), const Color(0xFF102B52)],
      'accentColor': const Color(0xFF60A5FA),
      'borderColor': const Color(0xFF93C5FD),
      'badgeImage': null,
    },
    {
      'title': 'Housewarming',
      'count': '30+ designs',
      'icon': Icons.villa_rounded,
      'gradientColors': [const Color(0xFF3E3019), const Color(0xFF8A672C), const Color(0xFF2E2110)],
      'accentColor': const Color(0xFFFCD34D),
      'borderColor': const Color(0xFFE8C169),
      'badgeImage': null,
    },
    {
      'title': 'Engagement',
      'count': '40+ designs',
      'icon': Icons.diamond_rounded,
      'gradientColors': [const Color(0xFF4A2512), const Color(0xFF7D451B), const Color(0xFF33180B)],
      'accentColor': const Color(0xFFF59E0B),
      'borderColor': const Color(0xFFE8C169),
      'badgeImage': null,
    },
    {
      'title': 'AI-Generated Invitations',
      'count': 'AI Magic',
      'icon': Icons.memory_rounded,
      'gradientColors': [const Color(0xFF1E1348), const Color(0xFF4C1D95), const Color(0xFF1B103D)],
      'accentColor': const Color(0xFFA78BFA),
      'borderColor': const Color(0xFFC084FC),
      'badgeImage': null,
    },
  ];

  void _navigateToCustomize(TemplateModel template) {
    context.read<TemplateProvider>().selectTemplate(template);
    final pref = context.read<PersonalizationProvider>().userPhotoPreference;
    context.read<PersonalizationProvider>().updateTemplate(template, hasPhoto: pref);
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => PersonalizationFormScreen(
          template: template,
          hasPhotoPreference: pref,
        ),
      ),
    );
  }

  void _navigateToWeddingCategory() {
    _navigateToOccasionPreferences('Wedding');
  }

  void _navigateToOccasionPreferences(String occasion) {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => WeddingPreferencesScreen(occasion: occasion),
      ),
    );
  }

  ImageProvider _resolveImage(String url) {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      return NetworkImage(url);
    }
    if (url.startsWith('/assets/')) {
      return NetworkImage('http://localhost:5000$url');
    }
    return AssetImage(url);
  }

  Widget _buildOccasionGridCard(Map<String, dynamic> occ) {
    final occasionTitle = occ['title'] as String;
    final List<Color> gradientColors = occ['gradientColors'] as List<Color>;
    final Color accentColor = occ['accentColor'] as Color;
    final Color borderColor = occ['borderColor'] as Color;
    final String? badgeImage = occ['badgeImage'] as String?;
    final bool isAI = occasionTitle.contains('AI');

    return GestureDetector(
      onTap: () => _navigateToOccasionPreferences(occasionTitle),
      child: Container(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            colors: gradientColors,
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
          ),
          borderRadius: BorderRadius.circular(16),
          border: Border.all(
            color: borderColor.withValues(alpha: 0.8),
            width: 1.3,
          ),
          boxShadow: [
            BoxShadow(
              color: accentColor.withValues(alpha: 0.22),
              blurRadius: 10,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        clipBehavior: Clip.antiAlias,
        child: Stack(
          children: [
            if (badgeImage != null)
              Positioned(
                left: 0,
                top: 0,
                bottom: 0,
                width: 82,
                child: Opacity(
                  opacity: 0.72,
                  child: Image.asset(
                    badgeImage,
                    fit: BoxFit.cover,
                    errorBuilder: (_, _, _) => const SizedBox.shrink(),
                  ),
                ),
              ),
            Positioned.fill(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    colors: [
                      Colors.black.withValues(alpha: 0.10),
                      Colors.black.withValues(alpha: 0.45),
                      Colors.black.withValues(alpha: 0.72),
                    ],
                    begin: Alignment.centerLeft,
                    end: Alignment.centerRight,
                  ),
                ),
              ),
            ),
            if (badgeImage == null)
              Positioned(
                left: 10,
                top: 0,
                bottom: 0,
                child: Center(
                  child: Container(
                    width: 48,
                    height: 48,
                    decoration: BoxDecoration(
                      color: isAI
                          ? const Color(0xFF4F46E5).withValues(alpha: 0.35)
                          : accentColor.withValues(alpha: 0.22),
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(
                        color: accentColor.withValues(alpha: 0.7),
                        width: 1.4,
                      ),
                      boxShadow: [
                        BoxShadow(
                          color: accentColor.withValues(alpha: 0.35),
                          blurRadius: 12,
                        ),
                      ],
                    ),
                    child: isAI
                        ? Center(
                            child: Text(
                              'AI',
                              style: GoogleFonts.plusJakartaSans(
                                color: Colors.white,
                                fontSize: 18,
                                fontWeight: FontWeight.w800,
                                letterSpacing: 1,
                              ),
                            ),
                          )
                        : Icon(
                            occ['icon'] as IconData,
                            color: Colors.white,
                            size: 26,
                          ),
                  ),
                ),
              ),
            Positioned(
              right: 10,
              top: 8,
              bottom: 8,
              left: badgeImage != null ? 72 : 66,
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  Text(
                    occasionTitle,
                    textAlign: TextAlign.center,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: GoogleFonts.playfairDisplay(
                      color: Colors.white,
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      height: 1.15,
                    ),
                  ),
                  const SizedBox(height: 5),
                  Text(
                    occ['count'] as String,
                    textAlign: TextAlign.center,
                    style: GoogleFonts.plusJakartaSans(
                      color: Colors.white.withValues(alpha: 0.92),
                      fontSize: 11.5,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }


  Widget _buildTemplateGridCard(TemplateModel tmpl) {
    final isChroma = tmpl.id.contains('chroma');
    final isGold = tmpl.id.contains('gold');

    return GestureDetector(
      onTap: () => _navigateToCustomize(tmpl),
      child: Container(
        decoration: BoxDecoration(
          color: const Color(0xFF16161C),
          borderRadius: BorderRadius.circular(18),
          border: Border.all(
            color: isChroma
                ? const Color(0xFF10B981)
                : (isGold ? const Color(0xFFEAB308) : Colors.white.withValues(alpha: 0.1)),
            width: (isChroma || isGold) ? 1.4 : 1,
          ),
          boxShadow: [
            BoxShadow(
              color: isChroma
                  ? const Color(0x3310B981)
                  : (isGold ? const Color(0x33EAB308) : Colors.black.withValues(alpha: 0.4)),
              blurRadius: 10,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        clipBehavior: Clip.antiAlias,
        child: Stack(
          children: [
            // Background Thumbnail Poster
            Positioned.fill(
              child: Image(
                image: _resolveImage(tmpl.thumbnailUrl),
                fit: BoxFit.cover,
                errorBuilder: (ctx, err, stack) => Container(
                  color: const Color(0xFF1F1F28),
                  child: const Center(
                    child: Icon(Icons.videocam, color: Colors.white38, size: 40),
                  ),
                ),
              ),
            ),

            // Clean Minimal Corner Badges (Matches Page 8 clean visual cards - no bottom title/subtitle clutter)
            if (tmpl.hasPhoto || isGold)
              Positioned(
                top: 10,
                left: 10,
                right: 10,
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    if (tmpl.hasPhoto)
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                        decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: 0.62),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: Text(
                          '${tmpl.photoSlotsCount} ${tmpl.photoSlotsCount == 1 ? 'photo' : 'photos'}',
                          style: GoogleFonts.plusJakartaSans(
                            color: Colors.white,
                            fontSize: 10,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      )
                    else
                      const SizedBox.shrink(),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                      decoration: BoxDecoration(
                        gradient: isGold
                            ? const LinearGradient(colors: [Color(0xFFF59E0B), Color(0xFFD97706)])
                            : const LinearGradient(colors: [Color(0xFF8B5CF6), Color(0xFF6D28D9)]),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        isGold ? 'PRO' : 'AI',
                        style: GoogleFonts.plusJakartaSans(
                          color: Colors.white,
                          fontSize: 9.5,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final templateProvider = context.watch<TemplateProvider>();
    final templates = templateProvider.templates;

    return Scaffold(
      backgroundColor: const Color(0xFF0E0E12),
      body: SafeArea(
        child: CustomScrollView(
          slivers: [
            // Top Header Bar with Official My Invitation Logo
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    // Official Logo with Telugu Tagline intact
                    Container(
                      height: 48,
                      constraints: const BoxConstraints(maxWidth: 190),
                      child: Image.asset(
                        'assets/official_logo.png',
                        fit: BoxFit.contain,
                        alignment: Alignment.centerLeft,
                      ),
                    ),

                    // Auth State: Show User Profile Chip when authenticated, otherwise Sign In Pill
                    if (auth.isAuthenticated)
                      GestureDetector(
                        onTap: () {
                          Navigator.of(context).push(
                            MaterialPageRoute(builder: (_) => const ProfileScreen()),
                          );
                        },
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                          decoration: BoxDecoration(
                            color: const Color(0xFF1E1E26),
                            borderRadius: BorderRadius.circular(20),
                            border: Border.all(
                              color: AppColors.primaryGold.withValues(alpha: 0.5),
                              width: 1,
                            ),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Container(
                                width: 22,
                                height: 22,
                                decoration: const BoxDecoration(
                                  shape: BoxShape.circle,
                                  color: AppColors.primaryGold,
                                ),
                                child: Center(
                                  child: Text(
                                    (auth.currentUser?.fullName.isNotEmpty == true
                                            ? auth.currentUser!.fullName[0]
                                            : auth.currentUser?.username.isNotEmpty == true
                                                ? auth.currentUser!.username[0]
                                                : 'U')
                                        .toUpperCase(),
                                    style: GoogleFonts.plusJakartaSans(
                                      color: Colors.black,
                                      fontSize: 11,
                                      fontWeight: FontWeight.bold,
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              ConstrainedBox(
                                constraints: const BoxConstraints(maxWidth: 95),
                                child: Text(
                                  auth.currentUser?.fullName.isNotEmpty == true
                                      ? auth.currentUser!.fullName
                                      : (auth.currentUser?.username ?? 'Account'),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: GoogleFonts.plusJakartaSans(
                                    color: Colors.white,
                                    fontSize: 12,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      )
                    else
                      GestureDetector(
                        onTap: () {
                          Navigator.of(context).push(
                            MaterialPageRoute(builder: (_) => const SignInScreen()),
                          );
                        },
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
                          decoration: BoxDecoration(
                            color: const Color(0xFF1E1E26),
                            borderRadius: BorderRadius.circular(20),
                            border: Border.all(
                              color: AppColors.primaryGold.withValues(alpha: 0.35),
                              width: 1,
                            ),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(
                                Icons.person_outline_rounded,
                                size: 14,
                                color: AppColors.primaryGold,
                              ),
                              const SizedBox(width: 6),
                              Text(
                                'Sign in',
                                style: GoogleFonts.plusJakartaSans(
                                  color: Colors.white,
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ),

            // Telugu Invitations Royal Parchment Banner (Matching Client Reference Page 2)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
                child: GestureDetector(
                  onTap: _navigateToWeddingCategory,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
                    decoration: BoxDecoration(
                      gradient: const LinearGradient(
                        colors: [
                          Color(0xFFF6E3AE),
                          Color(0xFFFCF4DF),
                          Color(0xFFEDD08A),
                        ],
                        begin: Alignment.centerLeft,
                        end: Alignment.centerRight,
                      ),
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: const Color(0xFFD4A037), width: 1.5),
                      boxShadow: [
                        BoxShadow(
                          color: const Color(0xFFEAB308).withValues(alpha: 0.25),
                          blurRadius: 12,
                          offset: const Offset(0, 4),
                        ),
                      ],
                    ),
                    child: Row(
                      children: [
                        Container(
                          width: 44,
                          height: 44,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: const Color(0xFF8B1E2E).withValues(alpha: 0.12),
                            border: Border.all(color: const Color(0xFFB45309), width: 1.2),
                          ),
                          child: const Icon(
                            Icons.auto_awesome_rounded,
                            color: Color(0xFF7C2D12),
                            size: 22,
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'తెలుగు ఆహ్వానాలు',
                                style: GoogleFonts.notoSansTelugu(
                                  color: const Color(0xFF4A180D),
                                  fontSize: 19,
                                  fontWeight: FontWeight.w800,
                                  height: 1.15,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                'తెలుగులో అందమైన ఆహ్వాన పత్రికలను సృష్టించండి',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: GoogleFonts.notoSansTelugu(
                                  color: const Color(0xFF6B2F1B),
                                  fontSize: 11,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                          decoration: BoxDecoration(
                            gradient: const LinearGradient(
                              colors: [Color(0xFFDFB85A), Color(0xFFBA8623)],
                            ),
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: const Color(0xFF78350F), width: 0.8),
                          ),
                          child: Text(
                            'ఇప్పుడే చూడండి >',
                            style: GoogleFonts.notoSansTelugu(
                              color: const Color(0xFF2B1105),
                              fontSize: 10,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),

            // Browse by occasion & Telugu / English Invitation Switcher
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          'Browse by occasion',
                          style: GoogleFonts.playfairDisplay(
                            color: Colors.white,
                            fontSize: 19,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                          decoration: BoxDecoration(
                            color: const Color(0xFF1A1624),
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: AppColors.primaryGold.withValues(alpha: 0.35)),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              GestureDetector(
                                onTap: () => setState(() => _selectedLanguageTab = 0),
                                child: Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                  decoration: BoxDecoration(
                                    color: _selectedLanguageTab == 0 ? AppColors.primaryGold : Colors.transparent,
                                    borderRadius: BorderRadius.circular(7),
                                  ),
                                  child: Text(
                                    'Telugu',
                                    style: GoogleFonts.plusJakartaSans(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w700,
                                      color: _selectedLanguageTab == 0 ? Colors.black : Colors.white70,
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(width: 4),
                              GestureDetector(
                                onTap: () {
                                  setState(() => _selectedLanguageTab = 1);
                                  _navigateToOccasionPreferences('English Invitation');
                                },
                                child: Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                  decoration: BoxDecoration(
                                    color: _selectedLanguageTab == 1 ? AppColors.primaryGold : Colors.transparent,
                                    borderRadius: BorderRadius.circular(7),
                                  ),
                                  child: Text(
                                    'English',
                                    style: GoogleFonts.plusJakartaSans(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w700,
                                      color: _selectedLanguageTab == 1 ? Colors.black : AppColors.champagne,
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text(
                      'Pick an occasion to discover handcrafted invitations',
                      style: GoogleFonts.plusJakartaSans(
                        color: const Color(0xFF94A3B8),
                        fontSize: 12,
                      ),
                    ),
                  ],
                ),
              ),
            ),

            // 2-Column Grid of 6 Occasions
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
              sliver: SliverGrid(
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 2,
                  childAspectRatio: 1.58,
                  crossAxisSpacing: 12,
                  mainAxisSpacing: 12,
                ),
                delegate: SliverChildBuilderDelegate(
                  (context, index) => _buildOccasionGridCard(_occasions[index]),
                  childCount: _occasions.length,
                ),
              ),
            ),

            // Decorative English Invitations Divider + Royal Floral Banner Card (Matching Page 2)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 14),
                child: Column(
                  children: [
                    Row(
                      children: [
                        const Icon(Icons.eco_rounded, color: AppColors.primaryGold, size: 15),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Container(
                            height: 1,
                            color: AppColors.primaryGold.withValues(alpha: 0.45),
                          ),
                        ),
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 10),
                          child: Column(
                            children: [
                              Text(
                                'English Invitations',
                                style: GoogleFonts.playfairDisplay(
                                  color: AppColors.champagne,
                                  fontSize: 17,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              Text(
                                'Elegant • Stylish • Timeless',
                                style: GoogleFonts.plusJakartaSans(
                                  color: Colors.white60,
                                  fontSize: 10.5,
                                  letterSpacing: 0.4,
                                ),
                              ),
                            ],
                          ),
                        ),
                        Expanded(
                          child: Container(
                            height: 1,
                            color: AppColors.primaryGold.withValues(alpha: 0.45),
                          ),
                        ),
                        const SizedBox(width: 6),
                        const Icon(Icons.eco_rounded, color: AppColors.primaryGold, size: 15),
                      ],
                    ),
                    const SizedBox(height: 10),
                    GestureDetector(
                      onTap: () => _navigateToOccasionPreferences('English Invitation'),
                      child: Container(
                        width: double.infinity,
                        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 18),
                        decoration: BoxDecoration(
                          gradient: const LinearGradient(
                            colors: [
                              Color(0xFFF6E3AE),
                              Color(0xFFFCF4DF),
                              Color(0xFFEDD08A),
                            ],
                            begin: Alignment.centerLeft,
                            end: Alignment.centerRight,
                          ),
                          borderRadius: BorderRadius.circular(18),
                          border: Border.all(color: const Color(0xFFD4A037), width: 1.6),
                          boxShadow: [
                            BoxShadow(
                              color: const Color(0xFFEAB308).withValues(alpha: 0.28),
                              blurRadius: 14,
                              offset: const Offset(0, 4),
                            ),
                          ],
                        ),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Container(
                              width: 42,
                              height: 42,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: const Color(0xFF9F1239).withValues(alpha: 0.12),
                                border: Border.all(color: const Color(0xFFD97706)),
                              ),
                              child: const Icon(
                                Icons.local_florist_rounded,
                                color: Color(0xFF881337),
                                size: 22,
                              ),
                            ),
                            Expanded(
                              child: Column(
                                children: [
                                  Text(
                                    'English Invitations',
                                    textAlign: TextAlign.center,
                                    style: GoogleFonts.playfairDisplay(
                                      color: const Color(0xFF4A180D),
                                      fontSize: 21,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    'Horizontal & Vertical • Hindu, Muslim & Christian',
                                    textAlign: TextAlign.center,
                                    style: GoogleFonts.plusJakartaSans(
                                      color: const Color(0xFF6B2F1B),
                                      fontSize: 11,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const Icon(
                              Icons.arrow_forward_ios_rounded,
                              color: Color(0xFF7C2D12),
                              size: 16,
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),

            // Section Header: Royal Wedding Invitations
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(18, 10, 18, 12),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'Royal Wedding Invitations',
                      style: GoogleFonts.playfairDisplay(
                        color: Colors.white,
                        fontSize: 18,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    GestureDetector(
                      onTap: _navigateToWeddingCategory,
                      child: Row(
                        children: [
                          Text(
                            'View All',
                            style: GoogleFonts.plusJakartaSans(
                              color: const Color(0xFFEAB308),
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          const SizedBox(width: 4),
                          const Icon(Icons.chevron_right_rounded, color: Color(0xFFEAB308), size: 16),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),

            // 2-Column Vertical 9:16 Clean Invitation Cards Grid (No title clutter, like Page 8 reference)
            SliverPadding(
              padding: const EdgeInsets.symmetric(horizontal: 18),
              sliver: SliverGrid(
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 2,
                  childAspectRatio: 0.65,
                  crossAxisSpacing: 14,
                  mainAxisSpacing: 14,
                ),
                delegate: SliverChildBuilderDelegate(
                  (context, index) {
                    final tmpl = templates[index];
                    return _buildTemplateGridCard(tmpl);
                  },
                  childCount: templates.length,
                ),
              ),
            ),

            const SliverToBoxAdapter(
              child: SizedBox(height: 40),
            ),
          ],
        ),
      ),
    );
  }
}
