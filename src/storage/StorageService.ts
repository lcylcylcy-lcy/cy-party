import { normalizeAudioSettings } from '../settings/AudioSettings';
import {
  normalizeCameraShake,
  normalizeQualityTier,
} from '../settings/GraphicsSettings';
import type { GameRecordEntry, GameSettings } from '../core/types';
import { DEFAULT_SETTINGS } from '../core/constants';
import type { PartyGameRules } from '../match/MatchData';
import { DEFAULT_PARTY_RULES, PartyModeManager } from '../party/PartyModeManager';
import type { PlayerConfig } from '../players/types';
import { createDefaultPlayers, normalizePlayerConfig } from '../players/PlayerManager';

const STORAGE_KEYS = {
  SETTINGS: 'dream_party_island_settings_v1',
  PLAYERS: 'dream_party_island_players_v1',
  RECORDS: 'dream_party_island_records_v1',
  PARTY_RULES: 'dream_party_island_party_rules_v1',
} as const;

export class StorageService {
  static loadSettings(): GameSettings {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw) as Partial<GameSettings> & { graphicsQuality?: string; effectsQuality?: string; cameraShake?: string };
      const audio = normalizeAudioSettings(parsed);
      const graphicsQuality = normalizeQualityTier(parsed.graphicsQuality, DEFAULT_SETTINGS.graphicsQuality);
      return {
        ...DEFAULT_SETTINGS,
        ...audio,
        graphicsQuality,
        effectsQuality: normalizeQualityTier(parsed.effectsQuality, graphicsQuality),
        cameraShake: normalizeCameraShake(parsed.cameraShake, DEFAULT_SETTINGS.cameraShake),
        showControlHints:
          typeof parsed.showControlHints === 'boolean'
            ? parsed.showControlHints
            : DEFAULT_SETTINGS.showControlHints,
        hapticsEnabled:
          typeof parsed.hapticsEnabled === 'boolean'
            ? parsed.hapticsEnabled
            : DEFAULT_SETTINGS.hapticsEnabled,
        autoRotateStage:
          typeof parsed.autoRotateStage === 'boolean'
            ? parsed.autoRotateStage
            : DEFAULT_SETTINGS.autoRotateStage,
        defaultCameraMode:
          parsed.defaultCameraMode === 'overview' ||
          parsed.defaultCameraMode === 'follow-player' ||
          parsed.defaultCameraMode === 'free-orbit'
            ? parsed.defaultCameraMode
            : DEFAULT_SETTINGS.defaultCameraMode,
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  static saveSettings(settings: GameSettings): void {
    try {
      localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  static loadPartyRules(): PartyGameRules {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.PARTY_RULES);
      if (!raw) return { ...DEFAULT_PARTY_RULES };
      const parsed = JSON.parse(raw) as Partial<PartyGameRules>;
      return PartyModeManager.normalizeRules(parsed);
    } catch {
      return { ...DEFAULT_PARTY_RULES };
    }
  }

  static savePartyRules(rules: PartyGameRules): void {
    try {
      localStorage.setItem(STORAGE_KEYS.PARTY_RULES, JSON.stringify(rules));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  static loadPlayers(): PlayerConfig[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.PLAYERS);
      if (!raw) return createDefaultPlayers();
      const parsed = JSON.parse(raw) as Partial<PlayerConfig>[];
      if (!Array.isArray(parsed) || parsed.length < 1 || parsed.length > 4) {
        return createDefaultPlayers();
      }
      return parsed.map((p, idx) => normalizePlayerConfig(p, idx));
    } catch {
      return createDefaultPlayers();
    }
  }

  static saveRecords(records: GameRecordEntry[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(records));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  static savePlayers(players: PlayerConfig[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.PLAYERS, JSON.stringify(players));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  static loadRecords(): GameRecordEntry[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.RECORDS);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as GameRecordEntry[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  static clearAll(): void {
    try {
      localStorage.removeItem(STORAGE_KEYS.SETTINGS);
      localStorage.removeItem(STORAGE_KEYS.PLAYERS);
      localStorage.removeItem(STORAGE_KEYS.RECORDS);
      localStorage.removeItem(STORAGE_KEYS.PARTY_RULES);
    } catch {
      // Ignore storage errors
    }
  }
}
