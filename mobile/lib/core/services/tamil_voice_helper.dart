import 'package:flutter_tts/flutter_tts.dart';

/// Optional spoken Tamil helper for low-literacy users.
/// Gracefully no-ops if the device does not have a Tamil TTS voice installed.
class TamilVoiceHelper {
  final FlutterTts _tts = FlutterTts();
  bool _initialized = false;

  Future<void> _ensureInit() async {
    if (_initialized) return;
    try {
      await _tts.setLanguage('ta-IN');
      await _tts.setSpeechRate(0.45); // Slightly slower for clarity
      await _tts.setPitch(1.0);
      _initialized = true;
    } catch (_) {
      // Safe fallback when TTS engine isn't available (e.g., emulator)
    }
  }

  Future<void> speak(String text) async {
    try {
      await _ensureInit();
      await _tts.stop();
      await _tts.speak(text);
    } catch (_) {
      // Never block user workflow on audio errors
    }
  }

  Future<void> stop() async {
    try {
      await _tts.stop();
    } catch (_) {}
  }
}
