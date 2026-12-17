import type { BoardEventCategory, EventVisualCue } from '../types/eventTypes';

export class EventVisualCues {
  static getCue(
    category: BoardEventCategory,
    tone: 'positive' | 'negative' | 'info' | 'star',
    isMajor = false,
  ): EventVisualCue {
    if (tone === 'negative') {
      return {
        animationHint: 'fall',
        burstHex: '#7C3AED',
        isMajor,
      };
    }
    if (category === 'warp') {
      return {
        animationHint: 'jump',
        burstHex: '#06B6D4',
        isMajor,
      };
    }
    if (category === 'interaction') {
      return {
        animationHint: 'wave',
        burstHex: '#EC4899',
        isMajor: true,
      };
    }
    if (tone === 'star' || category === 'challenge' || category === 'chain') {
      return {
        animationHint: 'celebrate',
        burstHex: '#FFD21F',
        isMajor: true,
      };
    }
    return {
      animationHint: 'celebrate',
      burstHex: '#10B981',
      isMajor,
    };
  }
}
