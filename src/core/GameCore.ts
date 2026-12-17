import type { CharacterAnimationId, GameSettings, ScreenId } from './types';
import { DEFAULT_SETTINGS } from './constants';

export interface GameCoreState {
  currentScreen: ScreenId;
  activeAnimation: CharacterAnimationId;
  settings: GameSettings;
}

export class GameCore {
  private state: GameCoreState;

  constructor(initialSettings?: Partial<GameSettings>) {
    this.state = {
      currentScreen: 'main-menu',
      activeAnimation: 'idle',
      settings: {
        ...DEFAULT_SETTINGS,
        ...initialSettings,
      },
    };
  }

  getState(): GameCoreState {
    return this.state;
  }

  setScreen(screen: ScreenId): void {
    this.state.currentScreen = screen;
  }

  setAnimation(animation: CharacterAnimationId): void {
    this.state.activeAnimation = animation;
  }

  updateSettings(partial: Partial<GameSettings>): GameSettings {
    this.state.settings = {
      ...this.state.settings,
      ...partial,
    };
    return this.state.settings;
  }
}
