import type { BallType } from "./ball" // Assuming BallType is declared in ball.ts

export type GameAction = {
  type: "ADD_BALL"
  ballType?: BallType
  canvasWidth: number
  canvasHeight: number
}
