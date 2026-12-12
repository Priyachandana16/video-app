import 'dart:async';
import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';
import '../../core/theme/app_colors.dart';
import '../../models/template_model.dart';
import '../../providers/personalization_provider.dart';
import 'video_preview_screen.dart';

class VideoProcessingScreen extends StatefulWidget {
  final TemplateModel template;

  const VideoProcessingScreen({
    super.key,
    required this.template,
  });

  @override
  State<VideoProcessingScreen> createState() => _VideoProcessingScreenState();
}

class _VideoProcessingScreenState extends State<VideoProcessingScreen> {
  double _displayedProgress = 0.05;
  bool _hasStarted = false;
  bool _hasError = false;
  String? _errorMessage;
  Timer? _progressTicker;

  @override
  void initState() {
    super.initState();
    _startRenderProcess();
    _progressTicker = Timer.periodic(const Duration(milliseconds: 120), (timer) {
      if (!mounted) {
        timer.cancel();
        return;
      }
      final provider = context.read<PersonalizationProvider>();
      final target = provider.renderProgress;
      if (target > _displayedProgress) {
        final step = (target - _displayedProgress) * 0.25;
        setState(() {
          _displayedProgress = (_displayedProgress + math.max(0.005, step)).clamp(0.02, target);
        });
      }
    });
  }

  @override
  void dispose() {
    _progressTicker?.cancel();
    super.dispose();
  }

  void _startRenderProcess() async {
    if (_hasStarted && !_hasError) return;
    setState(() {
      _hasStarted = true;
      _hasError = false;
      _errorMessage = null;
      _displayedProgress = 0.01;
    });

    final provider = context.read<PersonalizationProvider>();
    final success = await provider.startRendering(template: widget.template);

    if (mounted) {
      if (success) {
        setState(() => _displayedProgress = 1.0);
        // Allow brief visual confirmation of 100% completion
        await Future.delayed(const Duration(milliseconds: 500));
        if (mounted) {
          Navigator.of(context).pushReplacement(
            MaterialPageRoute(
              builder: (_) => VideoPreviewScreen(template: widget.template),
            ),
          );
        }
      } else {
        setState(() {
          _hasError = true;
          _hasStarted = false;
          _errorMessage = provider.renderError ??
              'Video generation encountered an issue. Please try again.';
        });
      }
    }
  }

  String _getStepLabel(PersonalizationProvider provider, double progress) {
    if (provider.renderStep.isNotEmpty &&
        provider.renderStep != 'Preparing your invitation...') {
      return provider.renderStep;
    }
    if (progress < 0.15) return 'Preparing your invitation...';
    if (progress < 0.35) return 'Processing wedding details...';
    if (progress < 0.55) {
      return provider.data.hasPhoto
          ? 'Preparing uploaded photos...'
          : 'Composing sacred typography & animations...';
    }
    if (progress < 0.75) return 'Creating invitation scenes...';
    if (progress < 0.95) return 'Rendering your invitation video...';
    if (progress < 1.0) return 'Finalizing video...';
    return 'Video ready!';
  }

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<PersonalizationProvider>();
    final rawTarget = provider.renderProgress;

    // Enforce monotonic forward progress starting from 0.01 up to 1.0
    final targetProgress = _hasError
        ? _displayedProgress
        : rawTarget.clamp(_displayedProgress, 1.0);

    return PopScope(
      canPop: _hasError,
      child: Scaffold(
        backgroundColor: const Color(0xFF0E0E12),
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 24),
              child: _hasError
                  ? _buildErrorView()
                  : TweenAnimationBuilder<double>(
                      tween: Tween<double>(
                        begin: _displayedProgress,
                        end: targetProgress,
                      ),
                      duration: const Duration(milliseconds: 500),
                      curve: Curves.easeOutCubic,
                      onEnd: () {
                        if (targetProgress > _displayedProgress) {
                          _displayedProgress = targetProgress;
                        }
                      },
                      builder: (context, animValue, _) {
                        final currentVal = animValue.clamp(0.01, 1.0);
                        final displayPercent = (currentVal * 100).toInt().clamp(1, 100);

                        return Column(
                          mainAxisSize: MainAxisSize.min,
                          crossAxisAlignment: CrossAxisAlignment.center,
                          children: [
                            // Google Ads Monetization Slot + Live Video Generation Counter (Page 11)
                            Container(
                              width: double.infinity,
                              margin: const EdgeInsets.only(bottom: 24),
                              padding: const EdgeInsets.all(14),
                              decoration: BoxDecoration(
                                gradient: const LinearGradient(
                                  colors: [Color(0xFF191624), Color(0xFF13111C)],
                                  begin: Alignment.topLeft,
                                  end: Alignment.bottomRight,
                                ),
                                borderRadius: BorderRadius.circular(16),
                                border: Border.all(
                                  color: AppColors.primaryGold.withValues(alpha: 0.35),
                                  width: 1.1,
                                ),
                                boxShadow: [
                                  BoxShadow(
                                    color: Colors.black.withValues(alpha: 0.4),
                                    blurRadius: 12,
                                    offset: const Offset(0, 4),
                                  ),
                                ],
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                    children: [
                                      Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                                        decoration: BoxDecoration(
                                          color: AppColors.primaryGold.withValues(alpha: 0.16),
                                          borderRadius: BorderRadius.circular(6),
                                        ),
                                        child: Text(
                                          'Ad • Sponsored',
                                          style: GoogleFonts.plusJakartaSans(
                                            color: AppColors.primaryGold,
                                            fontSize: 10,
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                      ),
                                      Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                        decoration: BoxDecoration(
                                          color: const Color(0xFF231F33),
                                          borderRadius: BorderRadius.circular(10),
                                          border: Border.all(color: Colors.white12),
                                        ),
                                        child: Row(
                                          mainAxisSize: MainAxisSize.min,
                                          children: [
                                            const Icon(Icons.movie_filter_rounded, size: 12, color: AppColors.champagne),
                                            const SizedBox(width: 5),
                                            Text(
                                              'Generated #${provider.creations.length + 1} • $displayPercent%',
                                              style: GoogleFonts.plusJakartaSans(
                                                color: Colors.white70,
                                                fontSize: 10,
                                                fontWeight: FontWeight.w600,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 10),
                                  Row(
                                    children: [
                                      Container(
                                        width: 44,
                                        height: 44,
                                        decoration: BoxDecoration(
                                          gradient: AppColors.goldGradient,
                                          borderRadius: BorderRadius.circular(10),
                                        ),
                                        child: const Icon(
                                          Icons.campaign_rounded,
                                          color: Color(0xFF160D27),
                                          size: 24,
                                        ),
                                      ),
                                      const SizedBox(width: 12),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Text(
                                              'Google Ads Monetization Slot',
                                              style: GoogleFonts.plusJakartaSans(
                                                color: Colors.white,
                                                fontSize: 13,
                                                fontWeight: FontWeight.w700,
                                              ),
                                            ),
                                            const SizedBox(height: 2),
                                            Text(
                                              'Banner / Video Ad displays here while your HD invitation renders.',
                                              style: GoogleFonts.plusJakartaSans(
                                                color: const Color(0xFF94A3B8),
                                                fontSize: 11,
                                                height: 1.3,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),

                            // Circular Progress Indicator
                            Stack(
                              alignment: Alignment.center,
                              children: [
                                // Subtle gold circular track border
                                Container(
                                  width: 130,
                                  height: 130,
                                  decoration: BoxDecoration(
                                    shape: BoxShape.circle,
                                    border: Border.all(
                                      color: AppColors.primaryGold
                                          .withValues(alpha: 0.15),
                                      width: 1.5,
                                    ),
                                  ),
                                ),
                                // Animated Circular Progress Indicator
                                SizedBox(
                                  width: 116,
                                  height: 116,
                                  child: CircularProgressIndicator(
                                    value: currentVal,
                                    strokeWidth: 4.5,
                                    strokeCap: StrokeCap.round,
                                    backgroundColor: const Color(0xFF1E1E28),
                                    valueColor:
                                        const AlwaysStoppedAnimation<Color>(
                                      AppColors.primaryGold,
                                    ),
                                  ),
                                ),
                                // Centered Percentage Display
                                Text(
                                  '$displayPercent%',
                                  style: GoogleFonts.plusJakartaSans(
                                    fontSize: 24,
                                    fontWeight: FontWeight.bold,
                                    color: AppColors.primaryGold,
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 24),

                            // Live Generation Counter Pill
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                              margin: const EdgeInsets.only(bottom: 12),
                              decoration: BoxDecoration(
                                color: AppColors.primaryGold.withValues(alpha: 0.12),
                                borderRadius: BorderRadius.circular(16),
                                border: Border.all(
                                  color: AppColors.primaryGold.withValues(alpha: 0.35),
                                ),
                              ),
                              child: Text(
                                'Rendering Progress: $displayPercent / 100',
                                style: GoogleFonts.plusJakartaSans(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.primaryGold,
                                ),
                              ),
                            ),

                            // Heading
                            Text(
                              'Crafting Royal Invitation',
                              textAlign: TextAlign.center,
                              style: GoogleFonts.playfairDisplay(
                                fontSize: 22,
                                fontWeight: FontWeight.bold,
                                color: Colors.white,
                              ),
                            ),
                            const SizedBox(height: 10),

                            // Dynamic Stage Label
                            AnimatedSwitcher(
                              duration: const Duration(milliseconds: 250),
                              child: Text(
                                _getStepLabel(provider, currentVal),
                                key: ValueKey(provider.renderStep),
                                textAlign: TextAlign.center,
                                style: GoogleFonts.plusJakartaSans(
                                  fontSize: 13,
                                  color: AppColors.champagne,
                                  height: 1.3,
                                ),
                              ),
                            ),
                          ],
                        );
                      },
                    ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildErrorView() {
    return Container(
      padding: const EdgeInsets.all(22),
      decoration: BoxDecoration(
        color: const Color(0xFF18151A),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(
          color: const Color(0xFFE11D48).withValues(alpha: 0.4),
          width: 1.2,
        ),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: const Color(0xFFE11D48).withValues(alpha: 0.15),
              shape: BoxShape.circle,
            ),
            child: const Icon(
              Icons.error_outline_rounded,
              color: Color(0xFFFB7185),
              size: 36,
            ),
          ),
          const SizedBox(height: 16),
          Text(
            'Generation Interrupted',
            textAlign: TextAlign.center,
            style: GoogleFonts.playfairDisplay(
              fontSize: 20,
              fontWeight: FontWeight.bold,
              color: Colors.white,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            _errorMessage ??
                'We could not finalize the video. Your custom details and photos are safely preserved.',
            textAlign: TextAlign.center,
            style: GoogleFonts.plusJakartaSans(
              fontSize: 12,
              color: const Color(0xFFCBD5E1),
              height: 1.4,
            ),
          ),
          const SizedBox(height: 24),
          Row(
            children: [
              Expanded(
                child: OutlinedButton(
                  onPressed: () => Navigator.pop(context),
                  style: OutlinedButton.styleFrom(
                    foregroundColor: Colors.white70,
                    side: BorderSide(
                      color: Colors.white.withValues(alpha: 0.2),
                    ),
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                  child: Text(
                    'Back to Edit',
                    style: GoogleFonts.plusJakartaSans(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: ElevatedButton(
                  onPressed: _startRenderProcess,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primaryGold,
                    foregroundColor: Colors.black,
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(10),
                    ),
                  ),
                  child: Text(
                    'Retry Generation',
                    style: GoogleFonts.plusJakartaSans(
                      fontSize: 13,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
