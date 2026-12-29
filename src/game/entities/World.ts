import type * as THREE from "three";
import type { Obstacle } from "../world/Environment";
import type { Effects } from "../systems/Effects";
import type { AudioManager } from "../systems/AudioManager";
import type { EnemyKind } from "../models/humans";
import type { Enemy } from "./EnemyAI";
import type { CharacterController } from "./CharacterController";

/** What characters are allowed to know about the running game. */
export interface World {
  effects: Effects;
  audio: AudioManager;
  obstacles: Obstacle[];
  enemies: Enemy[];
  player: CharacterController;
  damagePlayer(amount: number, from: THREE.Vector3, attacker: Enemy | null): void;
  damageKing(amount: number): void;
  shoot(from: THREE.Vector3, target: THREE.Vector3, damage: number): void;
  summon(kind: EnemyKind, at: THREE.Vector3): void;
  onEnemyKilled(enemy: Enemy): void;
  shake(amount: number): void;
}
