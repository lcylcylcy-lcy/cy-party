import type { CharacterAnimationId, GameSettings, ScreenId } from '../core/types';
import type { PlayerConfig, PlayerCosmetics } from '../players/types';
import { PartyStageScene } from './PartyStageScene';
import type { RoomInteractionKind, RoomPick } from './OnlineRoomScene';

export class SceneManager {
  private stage: PartyStageScene | null = null;

  mount(
    container: HTMLElement,
    initialSettings: GameSettings,
    callbacks?: { onContextLost?: () => void; onContextRestored?: () => void },
  ): PartyStageScene {
    if (this.stage) {
      this.stage.dispose();
    }
    this.stage = new PartyStageScene({
      container,
      initialSettings,
      onContextLost: callbacks?.onContextLost,
      onContextRestored: callbacks?.onContextRestored,
    });
    return this.stage;
  }

  setScreen(screen: ScreenId): void {
    this.stage?.setScreen(screen);
  }

  setAnimation(animation: CharacterAnimationId): void {
    this.stage?.setAnimation(animation);
  }

  setHighlightColor(hex: string): void {
    this.stage?.setHighlightColor(hex);
  }

  setWardrobeScarfColor(hex: string | null): void {
    this.stage?.setWardrobeScarfColor(hex);
  }

  setPlayerOutfit(cosmetics: PlayerCosmetics, accentHex: string): void {
    this.stage?.setPlayerOutfit(cosmetics, accentHex);
  }

  setLobbyPlayers(players: PlayerConfig[], selectedIndex: number): void {
    this.stage?.setLobbyPlayers(players, selectedIndex);
  }

  setOnlineRoomPlayers(players: PlayerConfig[], readySlots: boolean[] = []): void {
    this.stage?.setOnlineRoomPlayers(players, readySlots);
  }

  playOnlineRoomInteraction(slot: number, kind: RoomInteractionKind, targetSlot?: number): void {
    this.stage?.playOnlineRoomInteraction(slot, kind, targetSlot);
  }

  pickOnlineRoom(clientX: number, clientY: number): RoomPick | null {
    return this.stage?.pickOnlineRoom(clientX, clientY) ?? null;
  }

  setOnSelectLobbyPlayer(cb: ((slotIndex: number) => void) | null): void {
    this.stage?.setOnSelectLobbyPlayer(cb);
  }

  updateSettings(settings: GameSettings): void {
    this.stage?.updateSettings(settings);
  }

  resetCamera(): void {
    this.stage?.resetCamera();
  }

  unmount(): void {
    this.stage?.dispose();
    this.stage = null;
  }
}
