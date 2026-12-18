import { BOARD_CONFIGS, BOARD_ORDER } from './BoardConfig';
import { DREAMY_CLOUD_KINGDOM } from './maps/DreamyCloudKingdom';
import { MOONLIGHT_CARNIVAL } from './maps/MoonlightCarnival';
import { MYSTERY_CANDY_FACTORY } from './maps/MysteryCandyFactory';
import { SUNNY_CANDY_ISLAND } from './maps/SunnyCandyIsland';
import { UNDERSEA_PEARL_KINGDOM } from './maps/UnderseaPearlKingdom';
import type {
  BoardDefinition,
  BoardEnvironmentConfig,
  BoardThemeDefinition,
} from './types';

export interface RegisteredBoardEntry {
  config: BoardEnvironmentConfig;
  definition: BoardDefinition;
}

const REGISTRY_ENTRIES: RegisteredBoardEntry[] = [
  {
    config: BOARD_CONFIGS['sunny-candy-island'],
    definition: SUNNY_CANDY_ISLAND,
  },
  {
    config: BOARD_CONFIGS['dreamy-cloud-kingdom'],
    definition: DREAMY_CLOUD_KINGDOM,
  },
  {
    config: BOARD_CONFIGS['mystery-candy-factory'],
    definition: MYSTERY_CANDY_FACTORY,
  },
  {
    config: BOARD_CONFIGS['undersea-pearl-kingdom'],
    definition: UNDERSEA_PEARL_KINGDOM,
  },
  {
    config: BOARD_CONFIGS['moonlight-carnival'],
    definition: MOONLIGHT_CARNIVAL,
  },
];

const ENTRY_BY_ID = new Map<string, RegisteredBoardEntry>(
  REGISTRY_ENTRIES.map((entry) => [entry.definition.id, entry]),
);

export class BoardRegistry {
  static getAllEntries(): RegisteredBoardEntry[] {
    return BOARD_ORDER.map((id) => ENTRY_BY_ID.get(id)).filter(
      (e): e is RegisteredBoardEntry => Boolean(e),
    );
  }

  static getAllBoards(): BoardDefinition[] {
    return BoardRegistry.getAllEntries().map((e) => e.definition);
  }

  static getAllConfigs(): BoardEnvironmentConfig[] {
    return BoardRegistry.getAllEntries().map((e) => e.config);
  }

  static hasBoard(boardId: string): boolean {
    return ENTRY_BY_ID.has(boardId);
  }

  static getBoard(boardId = 'sunny-candy-island'): BoardDefinition {
    return ENTRY_BY_ID.get(boardId)?.definition ?? SUNNY_CANDY_ISLAND;
  }

  static getConfig(boardId = 'sunny-candy-island'): BoardEnvironmentConfig {
    return ENTRY_BY_ID.get(boardId)?.config ?? BOARD_CONFIGS['sunny-candy-island'];
  }

  static getThemeSummaries(): BoardThemeDefinition[] {
    return BoardRegistry.getAllEntries().map(({ config, definition }) => ({
      id: definition.id,
      name: config.name,
      subtitle: config.subtitle,
      themeColor: config.themeColor,
      plannedTiles: definition.tiles.length,
      status: 'playable',
      description: config.description,
      difficulty: config.difficulty,
      difficultyLabel: config.difficultyLabel,
      mechanicHints: [...config.mechanicHints],
      features: [...config.features],
    }));
  }
}
