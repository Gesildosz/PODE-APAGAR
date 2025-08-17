"use client"

import { useEffect, useRef } from "react"
import { motion } from "framer-motion"
import { useGame } from "@/contexts/game-context"
import { ArrowLeft, Heart } from "lucide-react"

export function BossFight() {
  const { state, dispatch } = useGame()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationRef = useRef<number>()
  const boss = state.currentBoss

  const handleExitFight = () => {
    dispatch({ type: "END_BOSS_FIGHT", victory: false })
  }

  useEffect(() => {
    if (!boss) return

    const updateBossFight = () => {
      const canvas = canvasRef.current
      if (!canvas) return

      const ctx = canvas.getContext("2d")
      if (!ctx) return

      if (boss.health <= 0) {
        dispatch({ type: "END_BOSS_FIGHT", victory: true })
        return
      }

      // Clear canvas
      ctx.fillStyle = "rgba(0, 0, 0, 0.1)"
      ctx.fillRect(0, 0, canvas.width, canvas.height)

      // Draw boss
      ctx.fillStyle = boss.color
      ctx.fillRect(boss.x - boss.width / 2, boss.y - boss.height / 2, boss.width, boss.height)

      // Draw boss border
      ctx.strokeStyle = "#FFFFFF"
      ctx.lineWidth = 3
      ctx.strokeRect(boss.x - boss.width / 2, boss.y - boss.height / 2, boss.width, boss.height)

      const currentBalls = state.balls.map((ball) => {
        // Move ball
        const newBall = { ...ball }
        newBall.x += newBall.vx
        newBall.y += newBall.vy

        // Bounce off walls
        if (newBall.x <= 6 || newBall.x >= canvas.width - 6) {
          newBall.vx = -newBall.vx
        }
        if (newBall.y <= 6) {
          newBall.vy = -newBall.vy
        }
        if (newBall.y >= canvas.height - 6) {
          newBall.vy = -newBall.vy
        }

        // Check collision with boss
        if (
          newBall.x + 6 > boss.x - boss.width / 2 &&
          newBall.x - 6 < boss.x + boss.width / 2 &&
          newBall.y + 6 > boss.y - boss.height / 2 &&
          newBall.y - 6 < boss.y + boss.height / 2
        ) {
          // Damage boss
          dispatch({ type: "UPDATE_BOSS_HEALTH", damage: newBall.power })

          // Bounce ball
          const centerX = boss.x
          const centerY = boss.y
          const dx = newBall.x - centerX
          const dy = newBall.y - centerY

          if (Math.abs(dx) > Math.abs(dy)) {
            newBall.vx = -newBall.vx
          } else {
            newBall.vy = -newBall.vy
          }
        }

        // Draw ball
        ctx.fillStyle =
          newBall.type === "normal"
            ? "#FFFFFF"
            : newBall.type === "plasma"
              ? "#FF6B35"
              : newBall.type === "sniper"
                ? "#4A90E2"
                : "#7ED321"
        ctx.beginPath()
        ctx.arc(newBall.x, newBall.y, 6, 0, Math.PI * 2)
        ctx.fill()

        return newBall
      })

      const ballsChanged = currentBalls.some((ball, index) => {
        const originalBall = state.balls[index]
        return (
          ball.x !== originalBall.x ||
          ball.y !== originalBall.y ||
          ball.vx !== originalBall.vx ||
          ball.vy !== originalBall.vy
        )
      })

      if (ballsChanged) {
        dispatch({ type: "UPDATE_BALLS", balls: currentBalls })
      }

      animationRef.current = requestAnimationFrame(updateBossFight)
    }

    updateBossFight()

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [boss, dispatch])

  const healthPercentage = boss ? (boss.health / boss.maxHealth) * 100 : 0

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 bg-gradient-to-br from-black via-red-900 to-black z-50"
    >
      <div className="h-full flex flex-col">
        {/* Header */}
        <div className="p-4 bg-black/50">
          <div className="flex items-center justify-between">
            <button
              onClick={handleExitFight}
              className="flex items-center space-x-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5 text-white" />
              <span className="text-white font-medium">Fugir</span>
            </button>

            <div className="text-center">
              {boss && (
                <>
                  <h1 className="text-2xl font-bold text-white">{boss.name}</h1>
                  <div className="flex items-center space-x-2 mt-2">
                    <Heart className="w-5 h-5 text-red-500" />
                    <div className="w-64 h-4 bg-gray-700 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-red-600 to-red-400 transition-all duration-300"
                        style={{ width: `${healthPercentage}%` }}
                      />
                    </div>
                    <span className="text-white font-bold">
                      {boss.health.toLocaleString()} / {boss.maxHealth.toLocaleString()}
                    </span>
                  </div>
                </>
              )}
            </div>

            <div className="w-24"></div>
          </div>
        </div>

        {/* Game Canvas */}
        <div className="flex-1 flex items-center justify-center p-4">
          <canvas
            ref={canvasRef}
            width={800}
            height={600}
            className="border-2 border-gray-600 rounded-lg bg-black"
            style={{ maxWidth: "100%", maxHeight: "100%" }}
          />
        </div>
      </div>
    </motion.div>
  )
}
