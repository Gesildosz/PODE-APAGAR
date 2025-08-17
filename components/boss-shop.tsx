"use client"

import { motion, AnimatePresence } from "framer-motion"
import { useGame } from "@/contexts/game-context"
import { ArrowLeft, Skull, Flame, Snowflake, Moon, Zap } from "lucide-react"

export function BossShop() {
  const { state, dispatch } = useGame()

  const handleBack = () => {
    dispatch({ type: "TOGGLE_BOSS_SHOP" })
  }

  const handleStartBossFight = (bossType: "fire" | "ice" | "shadow") => {
    const costs = { fire: 50, ice: 75, shadow: 100 }
    const cost = costs[bossType]

    if (state.blackBricks >= cost) {
      dispatch({ type: "START_BOSS_FIGHT", bossType })
    }
  }

  const handleBuyBuff = (buffId: string) => {
    dispatch({ type: "BUY_KILL_POINT_BUFF", buffId })
  }

  const bosses = [
    {
      type: "fire" as const,
      name: "Boss de Fogo",
      health: 5000,
      cost: 50,
      color: "#FF4500",
      icon: Flame,
      description: "Um boss ardente com 5.000 de vida",
    },
    {
      type: "ice" as const,
      name: "Boss de Gelo",
      health: 7500,
      cost: 75,
      color: "#87CEEB",
      icon: Snowflake,
      description: "Um boss congelante com 7.500 de vida",
    },
    {
      type: "shadow" as const,
      name: "Boss das Sombras",
      health: 10000,
      cost: 100,
      color: "#2F2F2F",
      icon: Moon,
      description: "Um boss sombrio com 10.000 de vida",
    },
  ]

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, x: "100%" }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: "100%" }}
        transition={{ type: "spring", damping: 25, stiffness: 200 }}
        className="fixed inset-0 bg-gradient-to-br from-black via-slate-900 to-red-900 z-50 overflow-y-auto"
      >
        <div className="container mx-auto px-4 py-6 max-w-4xl">
          {/* Header */}
          <div className="flex items-center justify-between mb-8">
            <button
              onClick={handleBack}
              className="flex items-center space-x-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5 text-white" />
              <span className="text-white font-medium">Voltar</span>
            </button>

            <div className="text-center">
              <h1 className="text-3xl font-bold text-white mb-2 flex items-center justify-center space-x-2">
                <Skull className="w-8 h-8 text-red-500" />
                <span>BOSS</span>
              </h1>
              <div className="flex items-center space-x-6 text-lg">
                <div className="flex items-center space-x-2">
                  <div className="w-4 h-4 bg-black rounded border border-gray-400"></div>
                  <span className="text-white font-bold">{state.blackBricks}</span>
                  <span className="text-gray-300">Black Bricks</span>
                </div>
                <div className="flex items-center space-x-2">
                  <Zap className="w-4 h-4 text-yellow-500" />
                  <span className="text-yellow-500 font-bold">{state.killPoints}</span>
                  <span className="text-gray-300">Kill Points</span>
                </div>
              </div>
            </div>

            <div className="w-24"></div>
          </div>

          {/* Boss Selection */}
          <div className="mb-8">
            <h2 className="text-2xl font-bold text-white mb-4">Escolha seu Boss</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {bosses.map((boss) => {
                const canAfford = state.blackBricks >= boss.cost
                const Icon = boss.icon

                return (
                  <motion.div
                    key={boss.type}
                    whileHover={{ scale: canAfford ? 1.02 : 1 }}
                    className={`p-6 rounded-xl border-2 transition-all ${
                      canAfford
                        ? "bg-gray-800 border-gray-600 hover:border-gray-500 cursor-pointer"
                        : "bg-gray-900 border-gray-700 opacity-60 cursor-not-allowed"
                    }`}
                    onClick={() => canAfford && handleStartBossFight(boss.type)}
                  >
                    <div className="text-center">
                      <Icon className="w-12 h-12 mx-auto mb-3" style={{ color: boss.color }} />
                      <h3 className="text-xl font-bold text-white mb-2">{boss.name}</h3>
                      <p className="text-gray-300 text-sm mb-4">{boss.description}</p>

                      <div className="flex items-center justify-center space-x-2 mb-4">
                        <div className="w-4 h-4 bg-black rounded border border-gray-400"></div>
                        <span className={`font-bold ${canAfford ? "text-white" : "text-red-400"}`}>{boss.cost}</span>
                      </div>

                      {canAfford ? (
                        <div className="px-4 py-2 bg-red-600 hover:bg-red-500 rounded-lg text-white font-medium transition-colors">
                          Enfrentar Boss
                        </div>
                      ) : (
                        <div className="px-4 py-2 bg-gray-700 rounded-lg text-gray-400 font-medium">Insuficiente</div>
                      )}
                    </div>
                  </motion.div>
                )
              })}
            </div>
          </div>

          {/* Kill Point Buffs */}
          <div>
            <h2 className="text-2xl font-bold text-white mb-4">Buffs com Kill Points</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {state.killPointBuffs.map((buff) => {
                const canAfford = state.killPoints >= buff.cost && !buff.purchased

                return (
                  <motion.div
                    key={buff.id}
                    whileHover={{ scale: canAfford ? 1.02 : 1 }}
                    className={`p-6 rounded-xl border-2 transition-all ${
                      buff.purchased
                        ? "bg-green-900 border-green-600"
                        : canAfford
                          ? "bg-gray-800 border-gray-600 hover:border-gray-500 cursor-pointer"
                          : "bg-gray-900 border-gray-700 opacity-60 cursor-not-allowed"
                    }`}
                    onClick={() => canAfford && handleBuyBuff(buff.id)}
                  >
                    <div className="text-center">
                      <h3 className="text-lg font-bold text-white mb-2">{buff.name}</h3>
                      <p className="text-gray-300 text-sm mb-4">{buff.description}</p>

                      {buff.purchased ? (
                        <div className="px-4 py-2 bg-green-600 rounded-lg text-white font-medium">✓ Comprado</div>
                      ) : (
                        <div className="flex items-center justify-center space-x-2 mb-4">
                          <Zap className="w-4 h-4 text-yellow-500" />
                          <span className={`font-bold ${canAfford ? "text-white" : "text-red-400"}`}>{buff.cost}</span>
                          {canAfford && (
                            <div className="px-4 py-2 bg-yellow-600 hover:bg-yellow-500 rounded-lg text-white font-medium transition-colors">
                              Comprar
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )
              })}
            </div>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  )
}
