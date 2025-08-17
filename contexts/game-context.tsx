"use client"

import type React from "react"
import { createContext, useContext, useReducer, useEffect } from "react"
import { saveGameProgress, type GameProgress } from "@/lib/supabase/client"

interface Ball {
  id: string
  x: number
  y: number
  vx: number
  vy: number
  power: number
  type: "normal" | "plasma" | "sniper" | "poison" | "ice" | "electric"
  trail: Array<{ x: number; y: number; opacity: number }>
  targetBlockId?: string // For sniper balls
  poisonDamage?: number // For poison balls
  explosionRadius?: number // For plasma balls
  freezeRadius?: number // For ice balls
  freezeDuration?: number // For ice balls
  chainCount?: number // For electric balls - how many jumps left
  chainRadius?: number // For electric balls - jump distance
  lastHitBlockId?: string // For electric balls - prevent hitting same block twice
}

interface Block {
  id: string
  x: number
  y: number
  health: number
  maxHealth: number
  type:
    | "common"
    | "reinforced"
    | "resistant"
    | "armored"
    | "crystal"
    | "neon"
    | "boss"
    | "mystery"
    | "gold"
    | "blackBrick"
  value: number
  color: string
  poisonStacks?: number
  poisonDamagePerSecond?: number
  frozen?: boolean
  freezeTimeLeft?: number
  originalHealth?: number
}

interface Boss {
  id: string
  name: string
  health: number
  maxHealth: number
  type: "fire" | "ice" | "shadow"
  x: number
  y: number
  width: number
  height: number
  color: string
  cost: number
}

interface KillPointBuff {
  id: string
  name: string
  description: string
  cost: number
  purchased: boolean
}

interface SpecialBallType {
  id: string
  name: string
  description: string
  cost: number
  stock: number
  maxStock: number
  upgradeLevel: number
  maxUpgradeLevel: number
  purchased: number
}

interface PrestigeUpgrade {
  id: string
  name: string
  description: string
  cost: number
  currentLevel: number
  maxLevel: number
  effect: (level: number) => number
}

interface GameState {
  coins: number
  level: number
  golds: number
  blackBricks: number
  killPoints: number
  balls: Ball[]
  blocks: Block[]
  currentBoss: Boss | null
  inBossFight: boolean
  killPointBuffs: KillPointBuff[]
  specialBalls: {
    plasma: SpecialBallType
    sniper: SpecialBallType
    poison: SpecialBallType
    ice: SpecialBallType
    electric: SpecialBallType
  }
  upgrades: {
    ballCount: number
    ballSpeed: number
    ballPower: number
    clickPower: number
    coinMultiplier: number
    autoClicker: number
    offlineEarnings: number
  }
  prestige: {
    level: number
    points: number
    multipliers: {
      damage: number
      coins: number
      speed: number
      clickPower: number
    }
  }
  prestigeUpgrades: PrestigeUpgrade[]
  achievements: string[]
  gameRunning: boolean
  showAchievement: string | null
  showPrestige: boolean
  showSettings: boolean
  showUpgrades: boolean
  showBossShop: boolean
  volume: number
  levelReward: {
    show: boolean
    amount: number
  }
  showMainMenu: boolean
  showBallShop: boolean
  showPrestigeShop: boolean
  infiniteMoney: boolean
}

type GameAction =
  | { type: "ADD_COINS"; amount: number }
  | { type: "ADD_GOLD" }
  | { type: "ADD_BLACK_BRICKS"; amount: number }
  | { type: "ADD_KILL_POINTS"; amount: number }
  | { type: "START_BOSS_FIGHT"; bossType: "fire" | "ice" | "shadow" }
  | { type: "END_BOSS_FIGHT"; victory: boolean }
  | { type: "UPDATE_BOSS_HEALTH"; damage: number }
  | { type: "BUY_KILL_POINT_BUFF"; buffId: string }
  | { type: "TOGGLE_BOSS_SHOP" }
  | { type: "UPGRADE"; upgrade: keyof GameState["upgrades"]; cost: number }
  | { type: "ADD_BALL"; ballType?: Ball["type"]; canvasWidth?: number; canvasHeight?: number }
  | { type: "UPDATE_BALLS"; balls: Ball[] }
  | { type: "UPDATE_BLOCKS"; blocks: Block[] }
  | { type: "NEXT_LEVEL" }
  | { type: "PRESTIGE" }
  | { type: "UNLOCK_ACHIEVEMENT"; achievement: string }
  | { type: "SHOW_ACHIEVEMENT"; achievement: string | null }
  | { type: "SHOW_PRESTIGE"; show: boolean }
  | { type: "TOGGLE_GAME" }
  | { type: "SHOW_LEVEL_REWARD"; amount: number }
  | { type: "HIDE_LEVEL_REWARD" }
  | { type: "SHOW_SETTINGS"; show: boolean }
  | { type: "TOGGLE_UPGRADES" }
  | { type: "SET_VOLUME"; volume: number }
  | { type: "START_GAME" }
  | { type: "EXIT_GAME" }
  | { type: "RESET_GAME" }
  | { type: "TOGGLE_BALL_SHOP" }
  | { type: "BUY_SPECIAL_BALL"; ballType: "plasma" | "sniper" | "poison" | "ice" | "electric"; cost: number }
  | { type: "UPGRADE_SPECIAL_BALL"; ballType: "plasma" | "sniper" | "poison" | "ice" | "electric"; cost: number }
  | {
      type: "USE_SPECIAL_BALL"
      ballType: "plasma" | "sniper" | "poison" | "ice" | "electric"
      canvasWidth?: number
      canvasHeight?: number
    }
  | { type: "TOGGLE_PRESTIGE_SHOP" }
  | { type: "BUY_PRESTIGE_UPGRADE"; upgradeId: string }
  | { type: "TOGGLE_INFINITE_MONEY" }

const initialState: GameState = {
  coins: 100,
  level: 1,
  golds: 0,
  blackBricks: 0,
  killPoints: 0,
  balls: [],
  blocks: [],
  currentBoss: null,
  inBossFight: false,
  killPointBuffs: [
    {
      id: "normal_break_black",
      name: "Bola Normal vs Black Bricks",
      description: "Permite que bolas normais quebrem Black Bricks",
      cost: 10,
      purchased: false,
    },
    {
      id: "plasma_break_black",
      name: "Bola de Plasma vs Black Bricks",
      description: "Permite que bolas de plasma quebrem Black Bricks",
      cost: 15,
      purchased: false,
    },
    {
      id: "poison_break_black",
      name: "Bola de Veneno vs Black Bricks",
      description: "Permite que bolas de veneno quebrem Black Bricks",
      cost: 20,
      purchased: false,
    },
    {
      id: "sniper_break_black",
      name: "Bola Sniper vs Black Bricks",
      description: "Permite que bolas sniper quebrem Black Bricks",
      cost: 25,
      purchased: false,
    },
    {
      id: "ice_break_black",
      name: "Bola de Gelo vs Black Bricks",
      description: "Permite que bolas de gelo quebrem Black Bricks",
      cost: 30,
      purchased: false,
    },
    {
      id: "electric_break_black",
      name: "Bola Elétrica vs Black Bricks",
      description: "Permite que bolas elétricas quebrem Black Bricks",
      cost: 35,
      purchased: false,
    },
  ],
  specialBalls: {
    plasma: {
      id: "plasma",
      name: "Bola de Plasma",
      description: "Explode em uma pequena área causando dano ao redor",
      cost: 500,
      stock: 0,
      maxStock: 10,
      upgradeLevel: 1,
      maxUpgradeLevel: 5,
      purchased: 0,
    },
    sniper: {
      id: "sniper",
      name: "Bola Sniper",
      description: "Segue o tijolo e volta diretamente para ele após bater na parede",
      cost: 750,
      stock: 0,
      maxStock: 8,
      upgradeLevel: 1,
      maxUpgradeLevel: 5,
      purchased: 0,
    },
    poison: {
      id: "poison",
      name: "Bola de Veneno",
      description: "Atravessa tijolos causando dano de veneno contínuo",
      cost: 1000,
      stock: 0,
      maxStock: 6,
      upgradeLevel: 1,
      maxUpgradeLevel: 5,
      purchased: 0,
    },
    ice: {
      id: "ice",
      name: "Bola de Gelo",
      description: "Congela blocos próximos, reduzindo sua resistência e aumentando dano recebido",
      cost: 600,
      stock: 0,
      maxStock: 8,
      upgradeLevel: 1,
      maxUpgradeLevel: 5,
      purchased: 0,
    },
    electric: {
      id: "electric",
      name: "Bola Elétrica",
      description: "Salta entre blocos próximos como um raio, causando dano em cadeia",
      cost: 800,
      stock: 0,
      maxStock: 7,
      upgradeLevel: 1,
      maxUpgradeLevel: 5,
      purchased: 0,
    },
  },
  upgrades: {
    ballCount: 0,
    ballSpeed: 1,
    ballPower: 1,
    clickPower: 1,
    coinMultiplier: 1,
    autoClicker: 0,
    offlineEarnings: 0,
  },
  prestige: {
    level: 0,
    points: 0,
    multipliers: {
      damage: 1,
      coins: 1,
      speed: 1,
      clickPower: 1,
    },
  },
  prestigeUpgrades: [
    {
      id: "money_per_level",
      name: "Dinheiro por Level",
      description: "Aumenta o dinheiro ganho ao completar cada level",
      cost: 5,
      currentLevel: 0,
      maxLevel: 10,
      effect: (level) => 100 + level * 50,
    },
    {
      id: "laser_power",
      name: "Poder do Laser",
      description: "Adiciona um laser que destrói blocos automaticamente",
      cost: 10,
      currentLevel: 0,
      maxLevel: 5,
      effect: (level) => level * 2,
    },
    {
      id: "gold_multiplier",
      name: "Multiplicador de Golds",
      description: "Aumenta a chance de ganhar golds dos blocos dourados",
      cost: 15,
      currentLevel: 0,
      maxLevel: 8,
      effect: (level) => 1 + level * 0.5,
    },
    {
      id: "ball_damage",
      name: "Dano das Bolas",
      description: "Aumenta permanentemente o dano de todas as bolas",
      cost: 8,
      currentLevel: 0,
      maxLevel: 15,
      effect: (level) => 1 + level * 0.3,
    },
  ],
  achievements: [],
  gameRunning: true,
  showAchievement: null,
  showPrestige: false,
  showSettings: false,
  showUpgrades: false,
  showBossShop: false,
  volume: 50,
  levelReward: {
    show: false,
    amount: 0,
  },
  showMainMenu: true,
  showBallShop: false,
  showPrestigeShop: false,
  infiniteMoney: false,
}

function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case "ADD_COINS":
      let coinsToAdd: number
      if (state.infiniteMoney) {
        coinsToAdd = 1000000 // 1 million coins in infinite mode
      } else {
        coinsToAdd = action.amount * state.upgrades.coinMultiplier * state.prestige.multipliers.coins
      }

      return {
        ...state,
        coins: state.coins + coinsToAdd,
      }

    case "ADD_GOLD":
      return {
        ...state,
        golds: state.golds + 1,
      }

    case "ADD_BLACK_BRICKS":
      return {
        ...state,
        blackBricks: state.blackBricks + action.amount,
      }

    case "ADD_KILL_POINTS":
      return {
        ...state,
        killPoints: state.killPoints + action.amount,
      }

    case "START_BOSS_FIGHT":
      const bossTypes = {
        fire: {
          name: "Boss de Fogo",
          health: 50000 + state.level * 1000,
          color: "#FF4500",
          cost: 50,
        },
        ice: {
          name: "Boss de Gelo",
          health: 75000 + state.level * 1500,
          color: "#87CEEB",
          cost: 75,
        },
        shadow: {
          name: "Boss das Sombras",
          health: 100000 + state.level * 2000,
          color: "#2F2F2F",
          cost: 100,
        },
      }

      const bossData = bossTypes[action.bossType]

      if (state.blackBricks < bossData.cost) {
        return state
      }

      const newBoss: Boss = {
        id: Math.random().toString(36),
        name: bossData.name,
        health: bossData.health,
        maxHealth: bossData.health,
        type: action.bossType,
        x: 400,
        y: 200,
        width: 200,
        height: 100,
        color: bossData.color,
        cost: bossData.cost,
      }

      return {
        ...state,
        blackBricks: state.blackBricks - bossData.cost,
        currentBoss: newBoss,
        inBossFight: true,
        showBossShop: false,
      }

    case "UPDATE_BOSS_HEALTH":
      if (!state.currentBoss) {
        return state
      }

      const newHealth = Math.max(0, state.currentBoss.health - action.damage)

      const updatedBoss = {
        ...state.currentBoss,
        health: newHealth,
      }

      return {
        ...state,
        currentBoss: updatedBoss,
      }

    case "END_BOSS_FIGHT":
      if (!state.currentBoss) {
        return state
      }

      const killPointsEarned = action.victory ? Math.floor(state.currentBoss.maxHealth / 500) : 0

      return {
        ...state,
        currentBoss: null,
        inBossFight: false,
        killPoints: state.killPoints + killPointsEarned,
      }

    case "BUY_KILL_POINT_BUFF":
      const buff = state.killPointBuffs.find((b) => b.id === action.buffId)
      if (!buff || buff.purchased || state.killPoints < buff.cost) {
        return state
      }

      return {
        ...state,
        killPoints: state.killPoints - buff.cost,
        killPointBuffs: state.killPointBuffs.map((b) => (b.id === action.buffId ? { ...b, purchased: true } : b)),
      }

    case "TOGGLE_BOSS_SHOP":
      return { ...state, showBossShop: !state.showBossShop }

    case "UPGRADE":
      return {
        ...state,
        coins: state.coins - action.cost,
        upgrades: {
          ...state.upgrades,
          [action.upgrade]: state.upgrades[action.upgrade] + 1,
        },
      }

    case "ADD_BALL":
      const ballType = action.ballType || "normal"

      const centerX = action.canvasWidth ? action.canvasWidth / 2 : 400
      const centerY = action.canvasHeight ? action.canvasHeight / 2 : 300

      const newBall: Ball = {
        id: Math.random().toString(36),
        x: centerX,
        y: centerY,
        vx: (Math.random() - 0.5) * 4,
        vy: -3,
        power: state.upgrades.ballPower * state.prestige.multipliers.damage,
        type: ballType,
        trail: [],
      }

      if (ballType === "plasma") {
        newBall.explosionRadius = 50 + state.specialBalls.plasma.upgradeLevel * 10
      } else if (ballType === "poison") {
        newBall.poisonDamage = 2 + state.specialBalls.poison.upgradeLevel * 1
      } else if (ballType === "ice") {
        newBall.freezeRadius = 60 + state.specialBalls.ice.upgradeLevel * 15
        newBall.freezeDuration = 180 + state.specialBalls.ice.upgradeLevel * 60 // frames
      } else if (ballType === "electric") {
        newBall.chainCount = 2 + state.specialBalls.electric.upgradeLevel * 1 // 3-7 jumps
        newBall.chainRadius = 80 + state.specialBalls.electric.upgradeLevel * 20 // 100-160px radius
      }

      return {
        ...state,
        balls: [...state.balls, newBall],
      }

    case "BUY_SPECIAL_BALL":
      return {
        ...state,
        coins: state.coins - action.cost,
        specialBalls: {
          ...state.specialBalls,
          [action.ballType]: {
            ...state.specialBalls[action.ballType],
            stock: state.specialBalls[action.ballType].stock + 1,
            purchased: state.specialBalls[action.ballType].purchased + 1,
          },
        },
      }

    case "USE_SPECIAL_BALL":
      if (state.specialBalls[action.ballType].stock > 0) {
        const centerX = action.canvasWidth ? action.canvasWidth / 2 : 400
        const centerY = action.canvasHeight ? action.canvasHeight / 2 : 300

        const newBall: Ball = {
          id: Math.random().toString(36),
          x: centerX,
          y: centerY,
          vx: (Math.random() - 0.5) * 4,
          vy: -3,
          power: state.upgrades.ballPower * state.prestige.multipliers.damage,
          type: action.ballType,
          trail: [],
        }

        if (action.ballType === "plasma") {
          newBall.explosionRadius = 50 + state.specialBalls.plasma.upgradeLevel * 10
        } else if (action.ballType === "poison") {
          newBall.poisonDamage = 2 + state.specialBalls.poison.upgradeLevel * 1
        } else if (action.ballType === "ice") {
          newBall.freezeRadius = 60 + state.specialBalls.ice.upgradeLevel * 15
          newBall.freezeDuration = 180 + state.specialBalls.ice.upgradeLevel * 60
        } else if (action.ballType === "electric") {
          newBall.chainCount = 2 + state.specialBalls.electric.upgradeLevel * 1
          newBall.chainRadius = 80 + state.specialBalls.electric.upgradeLevel * 20
        }

        return {
          ...state,
          balls: [...state.balls, newBall],
          specialBalls: {
            ...state.specialBalls,
            [action.ballType]: {
              ...state.specialBalls[action.ballType],
              stock: state.specialBalls[action.ballType].stock - 1,
            },
          },
        }
      }
      return state

    case "UPDATE_BALLS":
      return { ...state, balls: action.balls }

    case "UPDATE_BLOCKS":
      return { ...state, blocks: action.blocks }

    case "NEXT_LEVEL":
      const baseReward = 100
      const levelMultiplier = Math.pow(1.05, state.level - 1)
      const rewardAmount = Math.floor(baseReward * levelMultiplier)

      const blackBricksEarned = state.level >= 100 ? Math.floor((state.level - 99) / 5) + 1 : 0

      return {
        ...state,
        level: state.level + 1,
        coins: state.coins + rewardAmount,
        blackBricks: state.blackBricks + blackBricksEarned,
        levelReward: {
          show: true,
          amount: rewardAmount,
        },
      }

    case "PRESTIGE":
      return {
        ...state,
        coins: 100,
        level: 1,
        balls: [],
        blocks: [],
        upgrades: initialState.upgrades,
        specialBalls: initialState.specialBalls,
        prestige: {
          ...state.prestige,
          level: state.prestige.level + 1,
          points: state.prestige.points + Math.floor(state.level / 10),
          multipliers: {
            damage: state.prestige.multipliers.damage * 1.5,
            coins: state.prestige.multipliers.coins * 1.3,
            speed: state.prestige.multipliers.speed * 1.2,
            clickPower: state.prestige.multipliers.clickPower * 1.4,
          },
        },
        levelReward: {
          show: false,
          amount: 0,
        },
      }

    case "UNLOCK_ACHIEVEMENT":
      if (!state.achievements.includes(action.achievement)) {
        return {
          ...state,
          achievements: [...state.achievements, action.achievement],
          showAchievement: action.achievement,
        }
      }
      return state

    case "SHOW_ACHIEVEMENT":
      return { ...state, showAchievement: action.achievement }

    case "SHOW_PRESTIGE":
      return { ...state, showPrestige: action.show }

    case "TOGGLE_GAME":
      return { ...state, gameRunning: !state.gameRunning }

    case "SHOW_LEVEL_REWARD":
      return {
        ...state,
        levelReward: {
          show: true,
          amount: action.amount,
        },
      }

    case "HIDE_LEVEL_REWARD":
      return {
        ...state,
        levelReward: {
          show: false,
          amount: 0,
        },
      }

    case "SHOW_SETTINGS":
      return { ...state, showSettings: action.show }

    case "TOGGLE_UPGRADES":
      return { ...state, showUpgrades: !state.showUpgrades }

    case "SET_VOLUME":
      return { ...state, volume: Math.max(0, Math.min(100, action.volume)) }

    case "START_GAME":
      return { ...state, showMainMenu: false, gameRunning: true }

    case "EXIT_GAME":
      return { ...state, showMainMenu: true, gameRunning: false }

    case "RESET_GAME":
      console.log("[v0] GAME RESET - All progress lost!")
      return {
        ...initialState,
        volume: state.volume,
        showMainMenu: true,
      }

    case "TOGGLE_BALL_SHOP":
      return { ...state, showBallShop: !state.showBallShop }

    case "TOGGLE_PRESTIGE_SHOP":
      return { ...state, showPrestigeShop: !state.showPrestigeShop }

    case "BUY_PRESTIGE_UPGRADE":
      const upgrade = state.prestigeUpgrades.find((u) => u.id === action.upgradeId)
      if (!upgrade || upgrade.currentLevel >= upgrade.maxLevel) {
        return state
      }

      const updatedUpgrades = state.prestigeUpgrades.map((u) =>
        u.id === action.upgradeId ? { ...u, currentLevel: u.currentLevel + 1, cost: Math.floor(u.cost * 1.5) } : u,
      )

      return {
        ...state,
        golds: state.golds - upgrade.cost,
        prestigeUpgrades: updatedUpgrades,
      }

    case "TOGGLE_INFINITE_MONEY":
      console.log("[v0] Infinite money mode:", !state.infiniteMoney ? "ENABLED" : "DISABLED")
      return {
        ...state,
        infiniteMoney: !state.infiniteMoney,
        // Give immediate coins when enabling infinite money
        coins: !state.infiniteMoney ? state.coins + 1000000 : state.coins,
      }

    default:
      console.log("[v0] Unknown action type:", (action as any).type)
      return state
  }
}

const GameContext = createContext<{
  state: GameState
  dispatch: React.Dispatch<GameAction>
} | null>(null)

export function GameProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(gameReducer, initialState)

  useEffect(() => {
    const saveGame = async () => {
      const saveData: GameProgress = {
        level: state.level,
        coins: state.coins,
        balls: state.balls.length,
        upgrades: {
          ballSpeed: state.upgrades.ballSpeed,
          ballPower: state.upgrades.ballPower,
          coinMultiplier: state.upgrades.coinMultiplier,
        },
        prestige: state.prestige,
        settings: {
          volume: state.volume,
        },
      }

      await saveGameProgress(saveData)
    }

    const interval = setInterval(saveGame, 10000)
    return () => clearInterval(interval)
  }, [state])

  useEffect(() => {
    if (state.inBossFight && !state.currentBoss) {
      console.log("[v0] ERROR: In boss fight but no boss exists!")
    }
  }, [state.level, state.blackBricks, state.inBossFight, state.currentBoss, state.killPoints, state.killPointBuffs])

  return <GameContext.Provider value={{ state, dispatch }}>{children}</GameContext.Provider>
}

export function useGame() {
  const context = useContext(GameContext)
  if (!context) {
    throw new Error("useGame must be used within GameProvider")
  }
  return context
}
