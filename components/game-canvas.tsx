"use client"

import { useEffect, useRef, useCallback, useState } from "react"
import { useGame } from "@/contexts/game-context"
import BallShop from "@/components/ball-shop"

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  color: string
  size: number
}

interface PositionHistory {
  x: number
  y: number
  timestamp: number
}

interface Block {
  type: string
}

export default function GameCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const animationRef = useRef<number>()
  const particlesRef = useRef<Particle[]>([])
  const levelCompletionRef = useRef<boolean>(false)
  const ballPositionHistoryRef = useRef<Map<string, PositionHistory[]>>(new Map())
  const ballDirectionCooldownRef = useRef<Map<string, number>>(new Map())
  const audioContextRef = useRef<AudioContext | null>(null)
  const { state, dispatch } = useGame()

  const [canvasDimensions, setCanvasDimensions] = useState({ width: 400, height: 500 })

  const stateRef = useRef(state)
  stateRef.current = state

  const MAX_PARTICLES = 150 // Limite máximo de partículas ativas
  const PARTICLE_POOL_SIZE = 200 // Pool de partículas reutilizáveis
  const REDUCED_PARTICLE_COUNT = 0.6 // Multiplicador para reduzir partículas

  // Pool de partículas para reutilização
  const particlePool: Particle[] = []
  const activeParticles: Particle[] = []

  // Inicializar pool de partículas
  const initParticlePool = () => {
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      particlePool.push({
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 0,
        color: "#FFFFFF",
        size: 1,
      })
    }
  }

  // Função otimizada para adicionar partículas
  const addParticles = useCallback((x: number, y: number, color: string, count = 5) => {
    const reducedCount = Math.max(1, Math.floor(count * REDUCED_PARTICLE_COUNT))

    // Limitar partículas ativas
    if (activeParticles.length >= MAX_PARTICLES) {
      return
    }

    for (let i = 0; i < reducedCount && activeParticles.length < MAX_PARTICLES; i++) {
      let particle = particlePool.pop()

      if (!particle) {
        // Se pool vazio, criar nova partícula
        particle = {
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          life: 0,
          maxLife: 0,
          color: "#FFFFFF",
          size: 1,
        }
      }

      // Configurar partícula
      particle.x = x
      particle.y = y
      particle.vx = (Math.random() - 0.5) * 6 // Reduzido de 8 para 6
      particle.vy = (Math.random() - 0.5) * 6
      particle.life = color === "#FFFF00" || color === "#FFD700" ? 40 : 20 // Partículas elétricas duram mais
      particle.maxLife = color === "#FFFF00" || color === "#FFD700" ? 40 : 20
      particle.color = color
      particle.size = Math.random() * 2 + 1 // Reduzido de 3 para 2

      activeParticles.push(particle)
    }
  }, [])

  const updateCanvasDimensions = useCallback(() => {
    if (containerRef.current) {
      const container = containerRef.current
      const containerWidth = container.clientWidth - 32
      const containerHeight = container.clientHeight - 32

      const isDesktop = window.innerWidth >= 1024
      const aspectRatio = isDesktop ? 4 / 5 : 7 / 8

      let width, height

      if (isDesktop) {
        // Para desktop (1920x1080), usar dimensões maiores
        width = Math.min(containerWidth, 600)
        height = Math.min(containerHeight, 750)

        // Manter proporção
        if (width / height > aspectRatio) {
          width = height * aspectRatio
        } else {
          height = width / aspectRatio
        }
      } else {
        width = Math.min(containerWidth, 380) // Reduced from 400 to 380
        height = width / aspectRatio

        if (height > containerHeight) {
          height = Math.min(containerHeight, 480) // Reduced from 500 to 480
          width = height * aspectRatio
        }
      }

      width = Math.max(width, isDesktop ? 400 : 320) // Increased mobile min from 280 to 320
      height = Math.max(height, isDesktop ? 500 : 400) // Increased mobile min from 350 to 400

      setCanvasDimensions({ width: Math.floor(width), height: Math.floor(height) })
    }
  }, [])

  useEffect(() => {
    initParticlePool()
    updateCanvasDimensions()

    const handleResize = () => {
      updateCanvasDimensions()
    }

    window.addEventListener("resize", handleResize)
    return () => window.removeEventListener("resize", handleResize)
  }, [updateCanvasDimensions])

  const getClickDamage = useCallback(() => {
    return Math.max(
      1,
      Math.floor(stateRef.current.upgrades.clickPower * stateRef.current.prestige.multipliers.clickPower),
    )
  }, [])

  const detectBallLoop = useCallback((ballId: string, x: number, y: number, vx: number, vy: number) => {
    const history = ballPositionHistoryRef.current.get(ballId) || []
    const currentTime = Date.now()

    const lastDirectionChange = ballDirectionCooldownRef.current.get(ballId) || 0
    if (currentTime - lastDirectionChange < 1500) {
      return false
    }

    history.push({ x, y, timestamp: currentTime })
    const filteredHistory = history.filter((pos) => currentTime - pos.timestamp < 3000)

    const canvas = canvasRef.current
    if (canvas) {
      const cornerThreshold = Math.min(60, canvas.width * 0.15) // Dynamic corner threshold
      const edgeThreshold = Math.min(40, canvas.width * 0.1) // Dynamic edge threshold

      const isNearCorner =
        (x < cornerThreshold || x > canvas.width - cornerThreshold) &&
        (y < cornerThreshold || y > canvas.height - cornerThreshold)
      const isNearEdge =
        x < edgeThreshold || x > canvas.width - edgeThreshold || y < edgeThreshold || y > canvas.height - edgeThreshold

      if (isNearCorner || isNearEdge) {
        if (filteredHistory.length >= 4) {
          // Reduced from 5 to 4 for faster detection
          let similarPositions = 0
          const tolerance = isNearCorner ? Math.min(30, canvas.width * 0.08) : Math.min(20, canvas.width * 0.05)

          for (let i = filteredHistory.length - 1; i >= Math.max(0, filteredHistory.length - 6); i--) {
            const pos = filteredHistory[i]
            const distance = Math.sqrt((x - pos.x) ** 2 + (y - pos.y) ** 2)

            if (distance < tolerance) {
              similarPositions++
            }
          }

          if (similarPositions >= 3) {
            // Reduced from 4 to 3 for faster detection
            ballPositionHistoryRef.current.set(ballId, [])
            ballDirectionCooldownRef.current.set(ballId, currentTime)
            return true
          }
        }
      }
    }

    if (filteredHistory.length >= 5) {
      // Reduced from 6 to 5
      let similarPositions = 0
      const tolerance = canvas ? Math.min(15, canvas.width * 0.04) : 12

      for (let i = filteredHistory.length - 1; i >= Math.max(0, filteredHistory.length - 8); i--) {
        const pos = filteredHistory[i]
        const distance = Math.sqrt((x - pos.x) ** 2 + (y - pos.y) ** 2)

        if (distance < tolerance) {
          similarPositions++
        }
      }

      if (similarPositions >= 4) {
        // Reduced from 5 to 4
        ballPositionHistoryRef.current.set(ballId, [])
        ballDirectionCooldownRef.current.set(ballId, currentTime)
        return true
      }
    }

    ballPositionHistoryRef.current.set(ballId, filteredHistory.slice(-12)) // Reduced from 15 to 12
    return false
  }, [])

  const randomizeBallDirection = useCallback(
    (ball: any) => {
      const currentAngle = Math.atan2(ball.vy, ball.vx)
      let newAngle

      const canvas = canvasRef.current
      if (canvas) {
        const isNearLeftEdge = ball.x < canvas.width * 0.2
        const isNearRightEdge = ball.x > canvas.width * 0.8
        const isNearTopEdge = ball.y < canvas.height * 0.2
        const isNearBottomEdge = ball.y > canvas.height * 0.8

        // Bias direction away from edges
        if (isNearLeftEdge && isNearTopEdge) {
          newAngle = (Math.random() * Math.PI) / 2 + Math.PI / 4 // Southeast quadrant
        } else if (isNearRightEdge && isNearTopEdge) {
          newAngle = (Math.random() * Math.PI) / 2 + (3 * Math.PI) / 4 // Southwest quadrant
        } else if (isNearLeftEdge && isNearBottomEdge) {
          newAngle = (Math.random() * Math.PI) / 2 - Math.PI / 4 // Northeast quadrant
        } else if (isNearRightEdge && isNearBottomEdge) {
          newAngle = (Math.random() * Math.PI) / 2 + Math.PI + Math.PI / 4 // Northwest quadrant
        } else {
          // Normal randomization for center area
          do {
            newAngle = Math.random() * Math.PI * 2
          } while (Math.abs(newAngle - currentAngle) < Math.PI / 3)
        }
      } else {
        do {
          newAngle = Math.random() * Math.PI * 2
        } while (Math.abs(newAngle - currentAngle) < Math.PI / 3)
      }

      const speed = Math.sqrt(ball.vx ** 2 + ball.vy ** 2)

      ball.vx = Math.cos(newAngle) * speed
      ball.vy = Math.sin(newAngle) * speed

      addParticles(ball.x, ball.y, "#FF00FF", 8)
    },
    [addParticles],
  )

  const completeLevel = useCallback(() => {
    if (levelCompletionRef.current) {
      return
    }

    levelCompletionRef.current = true

    dispatch({ type: "NEXT_LEVEL" })

    setTimeout(() => {
      levelCompletionRef.current = false
    }, 100)
  }, [dispatch])

  const handleCanvasInteraction = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current
      if (!canvas) return

      const rect = canvas.getBoundingClientRect()
      const clickX = clientX - rect.left
      const clickY = clientY - rect.top

      const currentState = stateRef.current
      const updatedBlocks = [...currentState.blocks]
      let coinsEarned = 0
      let goldCollected = false
      let blockHit = false

      const blockWidth = Math.max(30, Math.min(45, canvas.width / 10))
      const blockHeight = Math.max(10, Math.min(15, canvas.height / 35))

      const hitboxMargin = 8

      updatedBlocks.forEach((block, index) => {
        const currentBlockWidth = block.isSpecialGold ? block.width : blockWidth
        const currentBlockHeight = block.isSpecialGold ? block.height : blockHeight

        if (
          clickX >= block.x - currentBlockWidth / 2 - hitboxMargin &&
          clickX <= block.x + currentBlockWidth / 2 + hitboxMargin &&
          clickY >= block.y - currentBlockHeight / 2 - hitboxMargin &&
          clickY <= block.y + currentBlockHeight / 2 + hitboxMargin
        ) {
          blockHit = true
          const clickDamage = getClickDamage()

          block.health -= clickDamage

          addParticles(clickX, clickY, "#FFD700", 6) // Reduzido de 12 para 6
          addParticles(clickX, clickY, "#FFFFFF", 4) // Reduzido de 8 para 4

          if (block.health <= 0) {
            coinsEarned += block.value
            if (block.type === "gold" || block.isSpecialGold) {
              goldCollected = true
              addParticles(block.x, block.y, "#FFD700", block.isSpecialGold ? 25 : 15) // Reduzido de 50/30 para 25/15
            } else {
              addParticles(block.x, block.y, "#FFD700", 8) // Reduzido de 15 para 8
            }

            addParticles(block.x, block.y, block.color, block.isSpecialGold ? 12 : 8) // Reduzido de 25/15 para 12/8
            updatedBlocks.splice(index, 1)
          }
        }
      })

      if (blockHit) {
        dispatch({ type: "UPDATE_BLOCKS", blocks: updatedBlocks })

        if (coinsEarned > 0) {
          dispatch({ type: "ADD_COINS", amount: coinsEarned })
        }

        if (goldCollected) {
          dispatch({ type: "ADD_GOLD" })
        }

        if (updatedBlocks.length === 0) {
          completeLevel()
        }
      }
    },
    [getClickDamage, dispatch, completeLevel, addParticles],
  )

  const handleCanvasClick = useCallback(
    (event: MouseEvent) => {
      handleCanvasInteraction(event.clientX, event.clientY)
    },
    [handleCanvasInteraction],
  )

  const handleCanvasTouch = useCallback(
    (event: TouchEvent) => {
      event.preventDefault()
      if (event.touches.length > 0) {
        const touch = event.touches[0]
        handleCanvasInteraction(touch.clientX, touch.clientY)
      }
    },
    [handleCanvasInteraction],
  )

  const createBlock = useCallback((x: number, y: number, type: string, isSpecialGold = false) => {
    const blockTypes = {
      // Básicos (1-10)
      common: { health: 1, value: 1, color: "#0080FF" },
      reinforced: { health: 3, value: 3, color: "#00FF00" },
      resistant: { health: 5, value: 8, color: "#FF0000" },
      armored: { health: 10, value: 20, color: "#808080" },
      crystal: { health: 7, value: 15, color: "#FF00FF" },
      neon: { health: 4, value: 12, color: "#00FFFF" },
      gold: { health: 15, value: 50, color: "#FFD700" },
      specialGold: { health: 50, value: 100, color: "#FFD700" },
      diamond: { health: 25, value: 75, color: "#B9F2FF" },
      ruby: { health: 20, value: 60, color: "#E0115F" },

      // Metálicos (11-20)
      copper: { health: 8, value: 18, color: "#B87333" },
      bronze: { health: 12, value: 25, color: "#CD7F32" },
      silver: { health: 18, value: 45, color: "#C0C0C0" },
      platinum: { health: 30, value: 90, color: "#E5E4E2" },
      titanium: { health: 35, value: 105, color: "#878681" },
      steel: { health: 22, value: 55, color: "#71797E" },
      iron: { health: 15, value: 35, color: "#A19D94" },
      aluminum: { health: 6, value: 14, color: "#A8A8A8" },
      zinc: { health: 9, value: 20, color: "#7A7A7A" },
      lead: { health: 13, value: 28, color: "#2F4F4F" },

      // Elementais (21-30)
      fire: { health: 16, value: 40, color: "#FF4500" },
      ice: { health: 14, value: 35, color: "#87CEEB" },
      earth: { health: 24, value: 65, color: "#8B4513" },
      wind: { health: 11, value: 30, color: "#E6E6FA" },
      lightning: { health: 19, value: 50, color: "#FFFF00" },
      water: { health: 13, value: 32, color: "#0077BE" },
      shadow: { health: 21, value: 58, color: "#2F2F2F" },
      light: { health: 17, value: 42, color: "#FFFACD" },
      poison: { health: 15, value: 38, color: "#32CD32" },
      plasma: { health: 28, value: 80, color: "#FF69B4" },

      // Cores Vibrantes (31-40)
      crimson: { health: 18, value: 45, color: "#DC143C" },
      azure: { health: 16, value: 40, color: "#007FFF" },
      emerald: { health: 22, value: 60, color: "#50C878" },
      violet: { health: 20, value: 52, color: "#8A2BE2" },
      orange: { health: 14, value: 36, color: "#FF8C00" },
      turquoise: { health: 17, value: 43, color: "#40E0D0" },
      coral: { health: 15, value: 38, color: "#FF7F50" },
      lime: { health: 12, value: 30, color: "#32CD32" },
      indigo: { health: 19, value: 48, color: "#4B0082" },
      magenta: { health: 16, value: 41, color: "#FF00FF" },

      // Pastéis (41-50)
      pastelPink: { health: 10, value: 25, color: "#FFB6C1" },
      pastelBlue: { health: 11, value: 28, color: "#B0E0E6" },
      pastelGreen: { health: 12, value: 30, color: "#98FB98" },
      pastelYellow: { health: 9, value: 22, color: "#FFFFE0" },
      pastelPurple: { health: 13, value: 32, color: "#DDA0DD" },
      pastelOrange: { health: 10, value: 26, color: "#FFDAB9" },
      pastelRed: { health: 14, value: 35, color: "#FFA07A" },
      pastelCyan: { health: 11, value: 27, color: "#E0FFFF" },
      pastelLavender: { health: 12, value: 29, color: "#E6E6FA" },
      pastelMint: { health: 10, value: 24, color: "#F0FFFF" },

      // Neon (51-60)
      neonPink: { health: 15, value: 38, color: "#FF1493" },
      neonGreen: { health: 16, value: 40, color: "#39FF14" },
      neonBlue: { health: 17, value: 42, color: "#1B03A3" },
      neonYellow: { health: 14, value: 36, color: "#FFFF33" },
      neonOrange: { health: 15, value: 38, color: "#FF6600" },
      neonPurple: { health: 18, value: 45, color: "#BF00FF" },
      neonRed: { health: 16, value: 40, color: "#FF073A" },
      neonCyan: { health: 17, value: 43, color: "#00FFFF" },
      neonLime: { health: 15, value: 37, color: "#CCFF00" },
      neonMagenta: { health: 16, value: 41, color: "#FF00CC" },

      // Escuros (61-70)
      darkRed: { health: 25, value: 70, color: "#8B0000" },
      darkBlue: { health: 26, value: 72, color: "#00008B" },
      darkGreen: { health: 24, value: 68, color: "#006400" },
      darkPurple: { health: 27, value: 75, color: "#301934" },
      darkOrange: { health: 23, value: 65, color: "#FF8C00" },
      darkCyan: { health: 25, value: 70, color: "#008B8B" },
      darkYellow: { health: 22, value: 62, color: "#B8860B" },
      darkPink: { health: 24, value: 67, color: "#C71585" },
      darkGray: { health: 28, value: 78, color: "#2F2F2F" },
      darkBrown: { health: 26, value: 73, color: "#654321" },

      // Cristais (71-80)
      quartzCrystal: { health: 30, value: 85, color: "#E6E6FA" },
      amethystCrystal: { health: 32, value: 90, color: "#9966CC" },
      topazCrystal: { health: 28, value: 80, color: "#FFC87C" },
      sapphireCrystal: { health: 35, value: 100, color: "#0F52BA" },
      emeraldCrystal: { health: 33, value: 95, color: "#50C878" },
      rubyCrystal: { health: 34, value: 98, color: "#E0115F" },
      diamondCrystal: { health: 40, value: 120, color: "#B9F2FF" },
      opalCrystal: { health: 29, value: 82, color: "#A8C3BC" },
      peridotCrystal: { health: 27, value: 78, color: "#E6E200" },
      garnetCrystal: { health: 31, value: 88, color: "#733635" },

      // Especiais (81-90)
      rainbow: { health: 45, value: 150, color: "#FF69B4" },
      holographic: { health: 38, value: 125, color: "#C0C0C0" },
      cosmic: { health: 50, value: 180, color: "#483D8B" },
      ethereal: { health: 42, value: 140, color: "#F0F8FF" },
      mystic: { health: 46, value: 160, color: "#8A2BE2" },
      ancient: { health: 55, value: 200, color: "#8B4513" },
      divine: { health: 60, value: 220, color: "#FFD700" },
      infernal: { health: 48, value: 170, color: "#DC143C" },
      celestial: { health: 52, value: 190, color: "#87CEEB" },
      void: { health: 65, value: 250, color: "#000000" },

      // Lendários (91-100)
      legendary1: { health: 70, value: 300, color: "#FF6347" },
      legendary2: { health: 72, value: 310, color: "#4169E1" },
      legendary3: { health: 75, value: 320, color: "#32CD32" },
      legendary4: { health: 78, value: 330, color: "#FF1493" },
      legendary5: { health: 80, value: 340, color: "#FF8C00" },
      legendary6: { health: 82, value: 350, color: "#9370DB" },
      legendary7: { health: 85, value: 360, color: "#00CED1" },
      legendary8: { health: 88, value: 370, color: "#FFD700" },
      legendary9: { health: 90, value: 380, color: "#DC143C" },
      legendary10: { health: 95, value: 400, color: "#8A2BE2" },

      // Míticos (101+)
      mythic1: { health: 100, value: 450, color: "#FF0000" },
      mythic2: { health: 105, value: 475, color: "#0000FF" },
      mythic3: { health: 110, value: 500, color: "#00FF00" },
      mythic4: { health: 115, value: 525, color: "#FFFF00" },
      mythic5: { health: 120, value: 550, color: "#FF00FF" },
      mythic6: { health: 125, value: 575, color: "#00FFFF" },
      mythic7: { health: 130, value: 600, color: "#FFA500" },
      mythic8: { health: 135, value: 625, color: "#800080" },
      mythic9: { health: 140, value: 650, color: "#008000" },
      mythic10: { health: 150, value: 700, color: "#000000" },

      // Adicionando Black Brick
      blackBrick: { health: 120, value: 10, color: "#1a1a1a" },
    }

    const blockData = blockTypes[type as keyof typeof blockTypes] || blockTypes.common
    const currentLevel = stateRef.current.level

    // Also added a cap at level 100 to prevent excessive scaling
    const baseMultiplier = Math.min(currentLevel, 100)
    const healthMultiplier = Math.pow(1.03, Math.max(0, baseMultiplier - 1))

    const extraLevels = Math.max(0, currentLevel - 100)
    const linearMultiplier = 1 + extraLevels * 0.1 // 10% increase per level after 100

    const finalMultiplier = healthMultiplier * linearMultiplier
    const finalHealth = Math.max(1, Math.floor(blockData.health * finalMultiplier))

    const blockWidth = Math.max(30, Math.min(45, canvasRef.current?.width / 10))
    const blockHeight = Math.max(10, Math.min(15, canvasRef.current?.height / 35))

    return {
      id: Math.random().toString(36),
      x,
      y,
      health: finalHealth,
      maxHealth: finalHealth,
      type: type as any,
      value: blockData.value,
      color: blockData.color,
      isSpecialGold: isSpecialGold,
      width: blockData.width || blockWidth,
      height: blockData.height || blockHeight,
    }
  }, [])

  const generateLevel = useCallback(() => {
    const blocks = []
    const currentLevel = stateRef.current.level
    const canvas = canvasRef.current

    if (!canvas) return

    console.log("[v0] Generating level:", currentLevel, "Canvas dimensions:", canvas.width, canvas.height)

    const isDesktop = canvas.width >= 400
    const blockWidth = isDesktop
      ? Math.max(40, Math.min(60, canvas.width / 12))
      : Math.max(30, Math.min(45, canvas.width / 10))
    const blockHeight = isDesktop
      ? Math.max(15, Math.min(20, canvas.height / 30))
      : Math.max(10, Math.min(15, canvas.height / 35))

    const marginX = blockWidth / 2 + (isDesktop ? 12 : 8)
    const marginY = blockHeight / 2 + (isDesktop ? 20 : 15)

    const usableWidth = canvas.width - marginX * 2
    const usableHeight = canvas.height - marginY - (isDesktop ? 60 : 40)

    const baseRows = Math.max(isDesktop ? 8 : 6, Math.floor(usableHeight / (blockHeight + (isDesktop ? 8 : 6))))
    const additionalRows = Math.floor((currentLevel - 1) / 3)
    const rows = Math.min(baseRows + additionalRows, Math.floor(usableHeight / (blockHeight + (isDesktop ? 6 : 4))))
    const cols = Math.max(isDesktop ? 8 : 6, Math.floor(usableWidth / (blockWidth + (isDesktop ? 8 : 6))))

    const finalRows = Math.max(3, rows)
    const finalCols = Math.max(4, cols)

    console.log("[v0] Block layout:", { finalRows, finalCols, blockWidth, blockHeight })

    const isLevel20 = currentLevel === 20
    const isSpecialGoldLevel = currentLevel % 20 === 0 && currentLevel >= 20

    const blockSpacingX = usableWidth / finalCols
    const blockSpacingY = Math.min(blockHeight + 6, usableHeight / finalRows)

    const getRandomBlockType = (level: number) => {
      const allTypes = [
        // Básicos (levels 1-10)
        "common",
        "reinforced",
        "resistant",
        "armored",
        "crystal",
        "neon",
        "diamond",
        "ruby",
        // Metálicos (levels 11-20)
        "copper",
        "bronze",
        "silver",
        "platinum",
        "titanium",
        "steel",
        "iron",
        "aluminum",
        "zinc",
        "lead",
        // Elementais (levels 21-30)
        "fire",
        "ice",
        "earth",
        "wind",
        "lightning",
        "water",
        "shadow",
        "light",
        "poison",
        "plasma",
        // Cores Vibrantes (levels 31-40)
        "crimson",
        "azure",
        "emerald",
        "violet",
        "orange",
        "turquoise",
        "coral",
        "lime",
        "indigo",
        "magenta",
        // Pastéis (levels 41-50)
        "pastelPink",
        "pastelBlue",
        "pastelGreen",
        "pastelYellow",
        "pastelPurple",
        "pastelOrange",
        "pastelRed",
        "pastelCyan",
        "pastelLavender",
        "pastelMint",
        // Neon (levels 51-60)
        "neonPink",
        "neonGreen",
        "neonBlue",
        "neonYellow",
        "neonOrange",
        "neonPurple",
        "neonRed",
        "neonCyan",
        "neonLime",
        "neonMagenta",
        // Escuros (levels 61-70)
        "darkRed",
        "darkBlue",
        "darkGreen",
        "darkPurple",
        "darkOrange",
        "darkCyan",
        "darkYellow",
        "darkPink",
        "darkGray",
        "darkBrown",
        // Cristais (levels 71-80)
        "quartzCrystal",
        "amethystCrystal",
        "topazCrystal",
        "sapphireCrystal",
        "emeraldCrystal",
        "rubyCrystal",
        "diamondCrystal",
        "opalCrystal",
        "peridotCrystal",
        "garnetCrystal",
        // Especiais (levels 81-90)
        "rainbow",
        "holographic",
        "cosmic",
        "ethereal",
        "mystic",
        "ancient",
        "divine",
        "infernal",
        "celestial",
        "void",
        // Lendários (levels 91-100)
        "legendary1",
        "legendary2",
        "legendary3",
        "legendary4",
        "legendary5",
        "legendary6",
        "legendary7",
        "legendary8",
        "legendary9",
        "legendary10",
        // Míticos (levels 101+)
        "mythic1",
        "mythic2",
        "mythic3",
        "mythic4",
        "mythic5",
        "mythic6",
        "mythic7",
        "mythic8",
        "mythic9",
        "mythic10",
      ]

      // Determinar quais tipos estão disponíveis baseado no level
      const availableTypes = ["common"]

      if (level >= 5) availableTypes.push("reinforced", "resistant")
      if (level >= 10) availableTypes.push("armored", "crystal", "neon", "diamond", "ruby")
      if (level >= 15) availableTypes.push(...allTypes.slice(8, 18)) // Metálicos
      if (level >= 25) availableTypes.push(...allTypes.slice(18, 28)) // Elementais
      if (level >= 35) availableTypes.push(...allTypes.slice(28, 38)) // Cores Vibrantes
      if (level >= 45) availableTypes.push(...allTypes.slice(38, 48)) // Pastéis
      if (level >= 55) availableTypes.push(...allTypes.slice(48, 58)) // Neon
      if (level >= 65) availableTypes.push(...allTypes.slice(58, 68)) // Escuros
      if (level >= 75) availableTypes.push(...allTypes.slice(68, 78)) // Cristais
      if (level >= 85) availableTypes.push(...allTypes.slice(78, 88)) // Especiais
      if (level >= 95) availableTypes.push(...allTypes.slice(88, 98)) // Lendários
      if (level >= 105) availableTypes.push(...allTypes.slice(98, 108)) // Míticos

      return availableTypes[Math.floor(Math.random() * availableTypes.length)]
    }

    if (isSpecialGoldLevel) {
      const centerX = canvas.width / 2
      const centerY = canvas.height / 2

      // Criar um retângulo maior (3x2 blocos)
      const specialWidth = blockWidth * 3
      const specialHeight = blockHeight * 2

      blocks.push({
        id: Math.random().toString(36),
        x: centerX,
        y: centerY,
        health: 100 + (currentLevel / 20) * 50, // Vida aumenta com o level
        maxHealth: 100 + (currentLevel / 20) * 50,
        type: "specialGold",
        value: 100,
        color: "#FFD700",
        isSpecialGold: true,
        width: specialWidth,
        height: specialHeight,
      })
    } else {
      // Geração normal de blocos para outros levels
      for (let row = 0; row < finalRows; row++) {
        for (let col = 0; col < finalCols; col++) {
          const x = marginX + col * blockSpacingX + blockSpacingX / 2
          const y = marginY + row * blockSpacingY + blockSpacingY / 2

          let blockType = getRandomBlockType(currentLevel)

          if (currentLevel % 20 === 0 && currentLevel >= 20 && Math.random() < 0.05) {
            blockType = "gold"
          }

          if (currentLevel >= 100 && Math.random() < 0.02) {
            blockType = "blackBrick"
          }

          const block = createBlock(x, y, blockType, blockType === "specialGold")
          blocks.push(block)
        }
      }
    }

    console.log("[v0] Created", blocks.length, "blocks for level", currentLevel)

    dispatch({ type: "UPDATE_BLOCKS", blocks })
  }, [createBlock, dispatch])

  const checkCollision = useCallback((ball: any, block: any) => {
    const canvas = canvasRef.current
    if (!canvas) return false

    const ballRadius = 6 // Reduzindo raio da bola de 8 para 6
    const blockWidth = Math.max(30, Math.min(45, canvas.width / 10))
    const blockHeight = Math.max(10, Math.min(15, canvas.height / 35))

    return (
      ball.x + ballRadius > block.x - block.width / 2 &&
      ball.x - ballRadius < block.x + block.width / 2 &&
      ball.y + ballRadius > block.y - block.height / 2 &&
      ball.y - ballRadius < block.y + block.height / 2
    )
  }, [])

  const playHitSound = useCallback(() => {
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)()
      }

      const audioContext = audioContextRef.current
      const oscillator = audioContext.createOscillator()
      const gainNode = audioContext.createGain()

      oscillator.connect(gainNode)
      gainNode.connect(audioContext.destination)

      oscillator.frequency.setValueAtTime(800, audioContext.currentTime)
      oscillator.frequency.exponentialRampToValueAtTime(200, audioContext.currentTime + 0.1)

      const volume = (stateRef.current.volume / 100) * 0.3
      gainNode.gain.setValueAtTime(volume, audioContext.currentTime)
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.1)

      oscillator.type = "square"
      oscillator.start(audioContext.currentTime)
      oscillator.stop(audioContext.currentTime + 0.1)
    } catch (error) {
      console.log("[v0] Audio not supported or blocked")
    }
  }, [])

  const applyBallSpecialEffect = useCallback(
    (ball: any, block: any, updatedBlocks: any[], ballIndex: number, blockIndex: number) => {
      const canvas = canvasRef.current
      if (!canvas) return { coinsEarned: 0, goldCollected: false, blocksDestroyed: false }

      let coinsEarned = 0
      let goldCollected = false
      let blocksDestroyed = false

      switch (ball.type) {
        case "plasma":
          // Bola de Plasma: explode em área pequena
          const explosionRadius = 80
          addParticles(block.x, block.y, "#FF6B35", 12) // Reduzido de 25 para 12

          updatedBlocks.forEach((nearBlock, nearIndex) => {
            if (nearIndex !== blockIndex) {
              const distance = Math.sqrt((block.x - nearBlock.x) ** 2 + (block.y - nearBlock.y) ** 2)
              if (distance <= explosionRadius) {
                nearBlock.health -= ball.power * 0.7
                addParticles(nearBlock.x, nearBlock.y, "#FF6B35", 4) // Reduzido de 8 para 4

                if (nearBlock.health <= 0) {
                  coinsEarned += nearBlock.value
                  blocksDestroyed = true
                  if (nearBlock.type === "gold" || nearBlock.isSpecialGold) {
                    goldCollected = true
                    addParticles(nearBlock.x, nearBlock.y, "#FFD700", 10) // Reduzido de 20 para 10
                  }
                  addParticles(nearBlock.x, nearBlock.y, nearBlock.color, 6) // Reduzido de 12 para 6
                  updatedBlocks.splice(nearIndex, 1)
                }
              }
            }
          })
          break

        case "ice":
          // Bola de Gelo: congela blocos próximos
          const freezeRadius = ball.freezeRadius || 60
          addParticles(block.x, block.y, "#87CEEB", 15) // Partículas azuis de gelo

          updatedBlocks.forEach((nearBlock, nearIndex) => {
            if (nearIndex !== blockIndex) {
              const distance = Math.sqrt((block.x - nearBlock.x) ** 2 + (block.y - nearBlock.y) ** 2)
              if (distance <= freezeRadius) {
                // Congelar o bloco
                if (!nearBlock.frozen) {
                  nearBlock.frozen = true
                  nearBlock.freezeTimeLeft = ball.freezeDuration || 180
                  nearBlock.originalHealth = nearBlock.health
                  // Reduzir resistência do bloco congelado
                  nearBlock.health = Math.max(1, Math.floor(nearBlock.health * 0.7))
                  addParticles(nearBlock.x, nearBlock.y, "#B0E0E6", 8) // Cristais de gelo
                }
              }
            }
          })
          break

        case "electric":
          // Bola Elétrica: solta raios em direção aos blocos próximos
          const lightningRadius = ball.chainRadius || 120
          const maxLightningTargets = 2

          addParticles(ball.x, ball.y, "#FFD700", 15) // Partículas douradas na bola

          // Encontrar blocos próximos para atingir com raios
          const lightningTargets = []
          updatedBlocks.forEach((nearBlock, nearIndex) => {
            if (nearIndex !== blockIndex) {
              const distance = Math.sqrt((ball.x - nearBlock.x) ** 2 + (ball.y - nearBlock.y) ** 2)
              if (distance <= lightningRadius && lightningTargets.length < maxLightningTargets) {
                lightningTargets.push({ block: nearBlock, distance, index: nearIndex })
              }
            }
          })

          // Ordenar por distância (mais próximos primeiro)
          lightningTargets.sort((a, b) => a.distance - b.distance)

          // Soltar raios nos blocos próximos
          lightningTargets.forEach((target) => {
            const { block: targetBlock } = target

            const steps = 15 // Aumentado de 8 para 15
            for (let i = 0; i <= steps; i++) {
              const t = i / steps
              const rayX = ball.x + (targetBlock.x - ball.x) * t
              const rayY = ball.y + (targetBlock.y - ball.y) * t
              addParticles(rayX, rayY, "#FFFF00", 5) // Aumentado de 3 para 5
            }

            // Causar dano elétrico ao bloco
            const lightningDamage = ball.power * 0.6
            targetBlock.health -= lightningDamage
            addParticles(targetBlock.x, targetBlock.y, "#FFD700", 10)

            if (targetBlock.health <= 0) {
              coinsEarned += targetBlock.value
              blocksDestroyed = true
              if (targetBlock.type === "gold" || targetBlock.isSpecialGold) {
                goldCollected = true
                addParticles(targetBlock.x, targetBlock.y, "#FFD700", 15)
              }
              addParticles(targetBlock.x, targetBlock.y, targetBlock.color, 8)

              // Remover bloco destruído
              const targetIndex = updatedBlocks.findIndex((b) => b.id === targetBlock.id)
              if (targetIndex !== -1) {
                updatedBlocks.splice(targetIndex, 1)
              }
            }
          })
          break

        case "sniper":
          // Estados: "tracking" (rastreando tijolo), "to_wall" (indo para parede), "to_target" (voltando para tijolo)
          if (!ball.sniperState) {
            ball.sniperState = "tracking"
          }

          if (ball.sniperState === "tracking") {
            // Encontrar novo alvo se não tiver ou se o alvo foi destruído
            if (!ball.target || !updatedBlocks.find((b) => b.id === ball.target)) {
              let closestBlock = null
              let closestDistance = Number.POSITIVE_INFINITY

              updatedBlocks.forEach((targetBlock) => {
                const distance = Math.sqrt((ball.x - targetBlock.x) ** 2 + (ball.y - targetBlock.y) ** 2)
                if (distance < closestDistance) {
                  closestDistance = distance
                  closestBlock = targetBlock
                }
              })

              if (closestBlock) {
                ball.target = closestBlock.id
                ball.targetX = closestBlock.x
                ball.targetY = closestBlock.y
              }
            }

            // Após colidir com o tijolo alvo, ir para a parede
            if (ball.target === block.id) {
              ball.sniperState = "to_wall"

              // Determinar parede mais próxima
              const distToTop = ball.y
              const distToBottom = canvas.height - ball.y
              const distToLeft = ball.x
              const distToRight = canvas.width - ball.x

              const minDist = Math.min(distToTop, distToBottom, distToLeft, distToRight)

              if (minDist === distToTop) {
                ball.wallTarget = { x: ball.x, y: 20 }
              } else if (minDist === distToBottom) {
                ball.wallTarget = { x: ball.x, y: canvas.height - 20 }
              } else if (minDist === distToLeft) {
                ball.wallTarget = { x: 20, y: ball.y }
              } else {
                ball.wallTarget = { x: canvas.width - 20, y: ball.y }
              }

              addParticles(ball.x, ball.y, "#4A90E2", 20)
            }
          }
          if (Math.random() < 0.3) {
            // Apenas 30% das vezes
            addParticles(ball.x, ball.y, "#4A90E2", 1) // Reduzido de 2 para 1
          }
          break

        case "poison":
          // Bola de Veneno: atravessa blocos e aplica veneno fraco
          if (!block.poisoned) {
            block.poisoned = true
            // Dano muito baixo: apenas 1-2 pontos por tick
            block.poisonDamage = Math.max(1, Math.min(2, Math.floor(ball.power * 0.05)))
            // Mais ticks mas com dano muito baixo
            block.poisonTicks = 20 // 20 ticks de veneno fraco
            addParticles(block.x, block.y, "#7ED321", 8) // Reduzido de 15 para 8
          }

          // Não alterar direção da bola
          break
      }

      return { coinsEarned, goldCollected, blocksDestroyed }
    },
    [addParticles],
  )

  const applyFreezeEffect = useCallback(
    (updatedBlocks: any[]) => {
      const coinsEarned = 0
      const goldCollected = false
      const blocksDestroyed = false

      updatedBlocks.forEach((block, index) => {
        if (block.frozen && block.freezeTimeLeft > 0) {
          block.freezeTimeLeft--

          // Efeito visual de cristais de gelo
          if (block.freezeTimeLeft % 10 === 0) {
            addParticles(block.x, block.y, "#B0E0E6", 2)
          }

          // Quando o congelamento acaba
          if (block.freezeTimeLeft <= 0) {
            block.frozen = false
            // Restaurar saúde original (mas não mais que a atual)
            if (block.originalHealth) {
              block.health = Math.min(block.health, block.originalHealth)
              delete block.originalHealth
            }
            delete block.freezeTimeLeft
            addParticles(block.x, block.y, "#87CEEB", 5) // Efeito de descongelamento
          }
        }
      })

      return { coinsEarned, goldCollected, blocksDestroyed }
    },
    [addParticles],
  )

  const applyPoisonDamage = useCallback(
    (updatedBlocks: any[]) => {
      let coinsEarned = 0
      let goldCollected = false
      let blocksDestroyed = false

      updatedBlocks.forEach((block, index) => {
        if (block.poisoned && block.poisonTicks > 0) {
          // Aplicar dano apenas a cada 3 frames para tornar mais lento
          if (block.poisonTicks % 3 === 0) {
            block.health -= block.poisonDamage
          }
          block.poisonTicks--

          // Efeito visual do veneno mais sutil
          if (block.poisonTicks % 5 === 0) {
            addParticles(block.x, block.y, "#7ED321", 1)
          }

          if (block.health <= 0) {
            coinsEarned += block.value
            blocksDestroyed = true
            if (block.type === "gold" || block.isSpecialGold) {
              goldCollected = true
              addParticles(block.x, block.y, "#FFD700", block.isSpecialGold ? 50 : 30)
            }
            addParticles(block.x, block.y, block.color, 12)
            updatedBlocks.splice(index, 1)
          } else if (block.poisonTicks <= 0) {
            block.poisoned = false
            delete block.poisonDamage
            delete block.poisonTicks
          }
        }
      })

      return { coinsEarned, goldCollected, blocksDestroyed }
    },
    [addParticles],
  )

  const updateGame = useCallback(() => {
    const currentState = stateRef.current
    if (!currentState.gameRunning) return

    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    ctx.fillStyle = "rgba(0, 0, 0, 0.15)" // Aumentado de 0.1 para 0.15 para melhor limpeza
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    const particlesToRemove: number[] = []

    activeParticles.forEach((particle, index) => {
      particle.x += particle.vx
      particle.y += particle.vy
      particle.life--
      particle.vx *= 0.95 // Aumentado de 0.98 para 0.95 para desacelerar mais rápido
      particle.vy *= 0.95

      if (particle.life > 0) {
        const alpha = particle.life / particle.maxLife
        ctx.save()
        ctx.globalAlpha = alpha * 0.8 // Reduzir opacidade para menos impacto visual
        ctx.fillStyle = particle.color
        ctx.beginPath()
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      } else {
        particlesToRemove.push(index)
      }
    })

    // Remover partículas mortas e devolver ao pool
    for (let i = particlesToRemove.length - 1; i >= 0; i--) {
      const index = particlesToRemove[i]
      const particle = activeParticles.splice(index, 1)[0]
      particlePool.push(particle)
    }

    const updatedBalls = currentState.balls.map((ball, ballIndex) => {
      const baseSpeed = 2 * currentState.upgrades.ballSpeed * currentState.prestige.multipliers.speed
      const maxSpeed = baseSpeed * 2.5 // Maximum speed cap

      if (ball.type === "sniper") {
        if (ball.sniperState === "tracking" && ball.target) {
          // Rastreando tijolo alvo
          const targetBlock = currentState.blocks.find((b) => b.id === ball.target)
          if (targetBlock) {
            const dx = targetBlock.x - ball.x
            const dy = targetBlock.y - ball.y
            const distance = Math.sqrt(dx * dx + dy * dy)

            if (distance > 0) {
              const speedMultiplier = Math.min(1.5, Math.max(0.8, distance / 150)) // Better speed scaling
              ball.vx = (dx / distance) * baseSpeed * speedMultiplier
              ball.vy = (dy / distance) * baseSpeed * speedMultiplier

              const currentSpeed = Math.sqrt(ball.vx ** 2 + ball.vy ** 2)
              if (currentSpeed > maxSpeed) {
                ball.vx = (ball.vx / currentSpeed) * maxSpeed
                ball.vy = (ball.vy / currentSpeed) * maxSpeed
              }

              addParticles(ball.x, ball.y, "#4A90E2", 2)
            } else {
              ball.sniperState = "tracking"
              ball.target = null
              ball.targetX = null
              ball.targetY = null
            }
          }
        } else if (ball.sniperState === "to_wall" && ball.wallTarget) {
          // Indo para a parede
          const dx = ball.wallTarget.x - ball.x
          const dy = ball.wallTarget.y - ball.y
          const distance = Math.sqrt(dx * dx + dy * dy)

          if (distance < 50) {
            // Chegou na parede, agora voltar para o tijolo alvo
            ball.sniperState = "to_target"
            addParticles(ball.x, ball.y, "#4A90E2", 15)
          } else if (distance > 0) {
            ball.vx = (dx / distance) * baseSpeed * 1.2
            ball.vy = (dy / distance) * baseSpeed * 1.2

            const currentSpeed = Math.sqrt(ball.vx ** 2 + ball.vy ** 2)
            if (currentSpeed > maxSpeed) {
              ball.vx = (ball.vx / currentSpeed) * maxSpeed
              ball.vy = (ball.vy / currentSpeed) * maxSpeed
            }
          }
        } else if (ball.sniperState === "to_target") {
          // Voltando para o tijolo alvo
          if (ball.targetX && ball.targetY) {
            const dx = ball.targetX - ball.x
            const dy = ball.targetY - ball.y
            const distance = Math.sqrt(dx * dx + dy * dy)

            if (distance > 0) {
              const speedMultiplier = Math.min(1.6, Math.max(0.9, distance / 120)) // Better speed control
              ball.vx = (dx / distance) * baseSpeed * speedMultiplier
              ball.vy = (dy / distance) * baseSpeed * speedMultiplier

              const currentSpeed = Math.sqrt(ball.vx ** 2 + ball.vy ** 2)
              if (currentSpeed > maxSpeed) {
                ball.vx = (ball.vx / currentSpeed) * maxSpeed
                ball.vy = (ball.vy / currentSpeed) * maxSpeed
              }

              addParticles(ball.x, ball.y, "#FFD700", 3)
            }

            if (distance < 60 || currentState.blocks.length === 0) {
              ball.sniperState = "tracking"
              ball.target = null
              ball.targetX = null
              ball.targetY = null
              ball.wallTarget = null
            }
          } else {
            // Sem alvo válido, voltar ao tracking
            ball.sniperState = "tracking"
            ball.target = null
          }
        } else {
          ball.sniperState = "tracking"

          // Find closest block immediately when in tracking state
          let closestBlock = null
          let closestDistance = Number.POSITIVE_INFINITY

          currentState.blocks.forEach((targetBlock) => {
            const distance = Math.sqrt((ball.x - targetBlock.x) ** 2 + (ball.y - targetBlock.y) ** 2)
            if (distance < closestDistance) {
              closestDistance = distance
              closestBlock = targetBlock
            }
          })

          if (closestBlock) {
            ball.target = closestBlock.id
            ball.targetX = closestBlock.x
            ball.targetY = closestBlock.y
          }
        }
      } else {
        const currentSpeed = Math.sqrt(ball.vx ** 2 + ball.vy ** 2)
        if (currentSpeed > 0) {
          ball.vx = (ball.vx / currentSpeed) * baseSpeed
          ball.vy = (ball.vy / currentSpeed) * baseSpeed
        }
      }

      const nextX = ball.x + ball.vx
      const nextY = ball.y + ball.vy

      if (nextX < 10 || nextX > canvas.width - 10) {
        ball.vx = -ball.vx * 0.9 // Slight damping on wall bounce
      }
      if (nextY < 10 || nextY > canvas.height - 10) {
        ball.vy = -ball.vy * 0.9 // Slight damping on wall bounce
      }

      ball.x += ball.vx
      ball.y += ball.vy

      const loopDetectionChance = ball.type === "sniper" ? 0.05 : 0.3
      if (Math.random() < loopDetectionChance && detectBallLoop(ball.id, ball.x, ball.y, ball.vx, ball.vy)) {
        randomizeBallDirection(ball)
      }

      // Update trail only a few times per second for performance
      if (ballIndex % 3 === 0) {
        ball.trail.push({ x: ball.x, y: ball.y, opacity: 1 })
        if (ball.trail.length > 6) {
          ball.trail.shift()
        }

        ball.trail.forEach((point, index) => {
          point.opacity = index / ball.trail.length
        })
      }

      const ballRadius = 6
      if (ball.x <= ballRadius) {
        ball.x = ballRadius
        ball.vx = Math.abs(ball.vx)
        addParticles(ball.x, ball.y, "#00FFFF", 3)
      }
      if (ball.x >= canvas.width - ballRadius) {
        ball.x = canvas.width - ballRadius
        ball.vx = -Math.abs(ball.vx)
        addParticles(ball.x, ball.y, "#00FFFF", 3)
      }
      if (ball.y <= ballRadius) {
        ball.y = ballRadius
        ball.vy = Math.abs(ball.vy)
        addParticles(ball.x, ball.y, "#00FFFF", 3)
      }
      if (ball.y >= canvas.height - ballRadius) {
        ball.y = canvas.height - ballRadius
        ball.vy = -Math.abs(ball.vy)
        addParticles(ball.x, ball.y, "#00FFFF", 3)
      }

      return ball
    })

    const updatedBlocks = [...currentState.blocks]
    let coinsEarned = 0
    let goldCollected = false
    let blocksDestroyed = false

    // Lógica especial para bola elétrica - executa continuamente, não apenas em colisões
    if (updatedBalls.find((ball) => ball.type === "electric")) {
      updatedBalls.forEach((ball) => {
        if (ball.type === "electric") {
          const lightningRadius = ball.chainRadius || 120
          const maxLightningTargets = 2

          // Adicionar partículas elétricas na bola
          if (Math.random() < 0.3) {
            addParticles(ball.x, ball.y, "#FFD700", 8)
          }

          // Encontrar blocos próximos para atingir com raios
          const lightningTargets = []
          updatedBlocks.forEach((nearBlock, nearIndex) => {
            const distance = Math.sqrt((ball.x - nearBlock.x) ** 2 + (ball.y - nearBlock.y) ** 2)
            if (distance <= lightningRadius && lightningTargets.length < maxLightningTargets) {
              lightningTargets.push({ block: nearBlock, distance, index: nearIndex })
            }
          })

          // Ordenar por distância (mais próximos primeiro)
          lightningTargets.sort((a, b) => a.distance - b.distance)

          // Soltar raios nos blocos próximos
          lightningTargets.forEach((target) => {
            const { block: targetBlock, index: targetIndex } = target

            const steps = 12 // Aumentado de 6 para 12
            for (let i = 0; i <= steps; i++) {
              const t = i / steps
              const rayX = ball.x + (targetBlock.x - ball.x) * t
              const rayY = ball.y + (targetBlock.y - ball.y) * t
              addParticles(rayX, rayY, "#FFFF00", 4) // Aumentado de 2 para 4
            }

            // Causar dano elétrico ao bloco
            const lightningDamage = ball.power * 0.4
            targetBlock.health -= lightningDamage
            addParticles(targetBlock.x, targetBlock.y, "#FFD700", 8)

            if (targetBlock.health <= 0) {
              coinsEarned += targetBlock.value
              blocksDestroyed = true
              if (targetBlock.type === "gold" || targetBlock.isSpecialGold) {
                goldCollected = true
              }
              updatedBlocks.splice(targetIndex, 1)
            }
          })
        }
      })
    }

    const freezeResult = applyFreezeEffect(updatedBlocks)
    coinsEarned += freezeResult.coinsEarned
    if (freezeResult.goldCollected) goldCollected = true
    if (freezeResult.blocksDestroyed) blocksDestroyed = true

    const poisonResult = applyPoisonDamage(updatedBlocks)
    coinsEarned += poisonResult.coinsEarned
    if (poisonResult.goldCollected) goldCollected = true
    if (poisonResult.blocksDestroyed) blocksDestroyed = true

    // Detectar colisões com blocos
    for (let blockIndex = updatedBlocks.length - 1; blockIndex >= 0; blockIndex--) {
      const block = updatedBlocks[blockIndex]
      if (!block) continue

      updatedBalls.forEach((ball) => {
        const distance = Math.sqrt((ball.x - block.x) ** 2 + (ball.y - block.y) ** 2)

        if (distance < 25) {
          const damage = ball.power

          switch (ball.type) {
            case "normal":
              // Bola normal - dano padrão
              break

            case "plasma":
              // Bola de Plasma: explode em área pequena
              const explosionRadius = 80
              addParticles(block.x, block.y, "#FF6B35", 12) // Reduzido de 25 para 12

              updatedBlocks.forEach((nearBlock, nearIndex) => {
                if (!nearBlock || nearIndex === blockIndex) return

                const distance = Math.sqrt((block.x - nearBlock.x) ** 2 + (block.y - nearBlock.y) ** 2)
                if (distance <= explosionRadius) {
                  nearBlock.health -= ball.power * 0.7
                  addParticles(nearBlock.x, nearBlock.y, "#FF6B35", 4) // Reduzido de 8 para 4

                  if (nearBlock.health <= 0) {
                    coinsEarned += nearBlock.value
                    blocksDestroyed = true
                    if (nearBlock.type === "gold" || nearBlock.isSpecialGold) {
                      goldCollected = true
                      addParticles(nearBlock.x, nearBlock.y, "#FFD700", 10) // Reduzido de 20 para 10
                    }
                    addParticles(nearBlock.x, nearBlock.y, nearBlock.color, 6) // Reduzido de 12 para 6
                    updatedBlocks.splice(nearIndex, 1)
                  }
                }
              })
              break

            case "electric":
              // Bola Elétrica: cria raios entre blocos próximos
              const maxLightningTargets = 2 // Limitado a 2 tijolos
              const lightningRange = 120
              const hitBlocks = new Set()
              hitBlocks.add(blockIndex)

              const findNearbyBlocks = (centerX: number, centerY: number, remainingTargets: number) => {
                if (remainingTargets <= 0) return

                let closestBlock = null
                let closestDistance = Number.POSITIVE_INFINITY

                updatedBlocks.forEach((nearBlock, nearIndex) => {
                  if (!nearBlock || hitBlocks.has(nearIndex)) return

                  const distance = Math.sqrt((centerX - nearBlock.x) ** 2 + (centerY - nearBlock.y) ** 2)
                  if (distance <= lightningRange && distance < closestDistance) {
                    closestDistance = distance
                    closestBlock = { block: nearBlock, index: nearIndex }
                  }
                })

                if (closestBlock) {
                  hitBlocks.add(closestBlock.index)
                  closestBlock.block.health -= ball.power * 0.8

                  // Criar efeito visual do raio mais lento
                  const steps = 15 // Aumentado para tornar o raio mais visível
                  for (let i = 0; i <= steps; i++) {
                    const t = i / steps
                    const x = centerX + (closestBlock.block.x - centerX) * t
                    const y = centerY + (closestBlock.block.y - centerY) * t

                    // Mais partículas por ponto para raio mais visível
                    addParticles(x, y, "#FFFF00", 3)
                    addParticles(x, y, "#FFD700", 2)
                  }

                  if (closestBlock.block.health <= 0) {
                    coinsEarned += closestBlock.block.value
                    blocksDestroyed = true
                    if (closestBlock.block.type === "gold" || closestBlock.block.isSpecialGold) {
                      goldCollected = true
                      addParticles(closestBlock.block.x, closestBlock.block.y, "#FFD700", 10)
                    }
                    addParticles(closestBlock.block.x, closestBlock.block.y, closestBlock.block.color, 6)
                    updatedBlocks.splice(closestBlock.index, 1)
                  }

                  findNearbyBlocks(closestBlock.block.x, closestBlock.block.y, remainingTargets - 1)
                }
              }

              findNearbyBlocks(block.x, block.y, maxLightningTargets - 1)
              break

            case "sniper":
              // Estados: "tracking" (rastreando tijolo), "to_wall" (indo para parede), "to_target" (voltando para tijolo)
              if (ball.sniperState === "tracking") {
                // Encontrar novo alvo se não tiver ou se o alvo foi destruído
                if (!ball.target || !updatedBlocks.find((b) => b.id === ball.target)) {
                  let closestBlock = null
                  let closestDistance = Number.POSITIVE_INFINITY

                  updatedBlocks.forEach((targetBlock) => {
                    const distance = Math.sqrt((ball.x - targetBlock.x) ** 2 + (ball.y - targetBlock.y) ** 2)
                    if (distance < closestDistance) {
                      closestDistance = distance
                      closestBlock = targetBlock
                    }
                  })

                  if (closestBlock) {
                    ball.target = closestBlock.id
                    ball.targetX = closestBlock.x
                    ball.targetY = closestBlock.y
                  }
                }

                // Após colidir com o tijolo alvo, ir para a parede
                if (ball.target === block.id) {
                  ball.sniperState = "to_wall"

                  // Determinar parede mais próxima
                  const distToTop = ball.y
                  const distToBottom = canvas.height - ball.y
                  const distToLeft = ball.x
                  const distToRight = canvas.width - ball.x

                  const minDist = Math.min(distToTop, distToBottom, distToLeft, distToRight)

                  if (minDist === distToTop) {
                    ball.wallTarget = { x: ball.x, y: 20 }
                  } else if (minDist === distToBottom) {
                    ball.wallTarget = { x: ball.x, y: canvas.height - 20 }
                  } else if (minDist === distToLeft) {
                    ball.wallTarget = { x: 20, y: ball.y }
                  } else {
                    ball.wallTarget = { x: canvas.width - 20, y: ball.y }
                  }

                  addParticles(ball.x, ball.y, "#4A90E2", 20)
                }
              }
              if (Math.random() < 0.3) {
                // Apenas 30% das vezes
                addParticles(ball.x, ball.y, "#4A90E2", 1) // Reduzido de 2 para 1
              }
              break

            case "poison":
              // Bola de Veneno: atravessa blocos e aplica veneno fraco
              if (!block.poisoned) {
                block.poisoned = true
                // Dano muito baixo: apenas 1-2 pontos por tick
                block.poisonDamage = Math.max(1, Math.min(2, Math.floor(ball.power * 0.05)))
                // Mais ticks mas com dano muito baixo
                block.poisonTicks = 20 // 20 ticks de veneno fraco
                addParticles(block.x, block.y, "#7ED321", 8) // Reduzido de 15 para 8
              }

              // Não alterar direção da bola
              break

            case "ice":
              // Bola de Gelo: congela blocos próximos
              const freezeRadius = ball.freezeRadius || 60
              addParticles(block.x, block.y, "#87CEEB", 15) // Partículas azuis de gelo

              updatedBlocks.forEach((nearBlock, nearIndex) => {
                if (nearIndex !== blockIndex) {
                  const distance = Math.sqrt((block.x - nearBlock.x) ** 2 + (block.y - nearBlock.y) ** 2)
                  if (distance <= freezeRadius) {
                    // Congelar o bloco
                    if (!nearBlock.frozen) {
                      nearBlock.frozen = true
                      nearBlock.freezeTimeLeft = ball.freezeDuration || 180
                      nearBlock.originalHealth = nearBlock.health
                      // Reduzir resistência do bloco congelado
                      nearBlock.health = Math.max(1, Math.floor(nearBlock.health * 0.7))
                      addParticles(nearBlock.x, nearBlock.y, "#B0E0E6", 8) // Cristais de gelo
                    }
                  }
                }
              })
              break

            case "electric":
              // Lógica movida para execução contínua acima
              break

            default:
              break
          }

          playHitSound()

          if (block.type === "blackBrick") {
            const sniperBuffPurchased = stateRef.current.killPointBuffs.find(
              (buff) => buff.id === "sniper_break_black",
            )?.purchased

            if (ball.type !== "sniper" || !sniperBuffPurchased) {
              return // Substituído continue por return para funcionar com forEach
            }
          }

          block.health -= damage

          addParticles(block.x, block.y, block.color, 8)

          if (ball.type !== "poison") {
            const dx = ball.x - block.x
            const dy = ball.y - block.y
            const distance = Math.sqrt(dx * dx + dy * dy)

            if (distance > 0) {
              const baseSpeed = 2 * currentState.upgrades.ballSpeed * currentState.prestige.multipliers.speed
              ball.vx = (dx / distance) * baseSpeed
              ball.vy = (dy / distance) * baseSpeed
            }
          }

          if (block.health <= 0) {
            coinsEarned += block.value
            blocksDestroyed = true

            if (block.type === "gold" || block.isSpecialGold) {
              goldCollected = true
              addParticles(block.x, block.y, "#FFD700", block.isSpecialGold ? 50 : 30)
            } else {
              addParticles(block.x, block.y, "#FFD700", 15)
            }

            addParticles(block.x, block.y, block.color, block.isSpecialGold ? 25 : 15)
            updatedBlocks.splice(blockIndex, 1)
          }
        }
      })
    }

    if (coinsEarned > 0 || goldCollected || blocksDestroyed) {
      if (coinsEarned > 0) {
        dispatch({ type: "ADD_COINS", amount: coinsEarned })
      }

      if (goldCollected) {
        dispatch({ type: "ADD_GOLD" })
      }

      dispatch({ type: "UPDATE_BLOCKS", blocks: updatedBlocks })

      if (updatedBlocks.length === 0) {
        completeLevel()
      }
    }

    if (updatedBalls !== currentState.balls) {
      dispatch({ type: "UPDATE_BALLS", balls: updatedBalls })
    }

    const isDesktop = canvas.width >= 400
    const blockWidth = isDesktop
      ? Math.max(40, Math.min(60, canvas.width / 12))
      : Math.max(30, Math.min(45, canvas.width / 10))
    const blockHeight = isDesktop
      ? Math.max(15, Math.min(20, canvas.height / 30))
      : Math.max(10, Math.min(15, canvas.height / 35))

    updatedBlocks.forEach((block) => {
      const healthPercent = block.health / block.maxHealth

      const currentBlockWidth = block.isSpecialGold ? block.width : blockWidth
      const currentBlockHeight = block.isSpecialGold ? block.height : blockHeight

      ctx.save()
      ctx.shadowColor = block.color
      ctx.shadowBlur = block.type === "gold" || block.isSpecialGold ? 15 : 8

      if (block.poisoned) {
        ctx.shadowColor = "#7ED321"
        ctx.shadowBlur = 12
        const poisonPulse = Math.sin(Date.now() * 0.02) * 0.3 + 0.7
        ctx.globalAlpha = poisonPulse
      } else {
        ctx.globalAlpha = 0.8
      }

      ctx.fillStyle = block.color
      ctx.fillRect(
        block.x - currentBlockWidth / 2,
        block.y - currentBlockHeight / 2,
        currentBlockWidth,
        currentBlockHeight,
      )

      if (block.type === "gold" || block.isSpecialGold) {
        const pulse = Math.sin(Date.now() * 0.01) * 0.2 + 0.8
        ctx.globalAlpha = pulse
        ctx.fillStyle = "#FFFFFF"
        ctx.fillRect(
          block.x - currentBlockWidth / 2 + 3,
          block.y - currentBlockHeight / 2 + 3,
          currentBlockWidth - 6,
          currentBlockHeight - 6,
        )

        // Efeito extra para retângulo especial
        if (block.isSpecialGold) {
          ctx.fillStyle = "#FFF700"
          ctx.fillRect(
            block.x - currentBlockWidth / 2 + 6,
            block.y - currentBlockHeight / 2 + 6,
            currentBlockWidth - 12,
            currentBlockHeight - 12,
          )
        }
      }

      ctx.fillStyle = "#FF0000"
      ctx.globalAlpha = 0.3
      ctx.fillRect(
        block.x - currentBlockWidth / 2,
        block.y - currentBlockHeight / 2,
        currentBlockWidth * (1 - healthPercent),
        currentBlockHeight,
      )

      ctx.globalAlpha = 0.5
      ctx.strokeStyle = block.color
      ctx.lineWidth = block.type === "gold" || block.isSpecialGold ? 2 : 1
      ctx.strokeRect(
        block.x - currentBlockWidth / 2,
        block.y - currentBlockHeight / 2,
        currentBlockWidth,
        currentBlockHeight,
      )

      // Efeito visual para blocos congelados
      if (block.frozen) {
        ctx.save()
        ctx.globalAlpha = 0.4
        ctx.strokeStyle = "#87CEEB"
        ctx.lineWidth = 3
        ctx.setLineDash([5, 5])
        ctx.strokeRect(
          block.x - currentBlockWidth / 2 - 2,
          block.y - currentBlockHeight / 2 - 2,
          currentBlockWidth + 4,
          currentBlockHeight + 4,
        )
        ctx.setLineDash([])

        // Cristais de gelo nos cantos
        ctx.fillStyle = "#B0E0E6"
        ctx.globalAlpha = 0.8
        const crystalSize = 4
        ctx.fillRect(
          block.x - currentBlockWidth / 2 - crystalSize,
          block.y - currentBlockHeight / 2 - crystalSize,
          crystalSize,
          crystalSize,
        )
        ctx.fillRect(
          block.x + currentBlockWidth / 2,
          block.y - currentBlockHeight / 2 - crystalSize,
          crystalSize,
          crystalSize,
        )
        ctx.fillRect(block.x + currentBlockWidth / 2, block.y + currentBlockHeight / 2, crystalSize, crystalSize)
        ctx.restore()
      }

      ctx.restore()
    })

    updatedBalls.forEach((ball) => {
      const ballColor =
        ball.type === "plasma"
          ? "#FF6B35"
          : ball.type === "sniper"
            ? "#4A90E2"
            : ball.type === "poison"
              ? "#7ED321"
              : ball.type === "ice"
                ? "#87CEEB"
                : ball.type === "electric"
                  ? "#FFD700"
                  : "#FFFFFF"

      // Renderizar trilha da bola
      ball.trail.forEach((point, index) => {
        if (index > 0) {
          ctx.save()
          ctx.globalAlpha = point.opacity * 0.5
          ctx.strokeStyle = ballColor
          ctx.lineWidth = isDesktop ? 3 : 2
          ctx.beginPath()
          ctx.moveTo(ball.trail[index - 1].x, ball.trail[index - 1].y)
          ctx.lineTo(point.x, point.y)
          ctx.stroke()
          ctx.restore()
        }
      })

      // Renderizar bola com cor específica
      const ballRadius = isDesktop ? 8 : 6
      ctx.save()
      ctx.shadowColor = ballColor
      ctx.shadowBlur = isDesktop ? 15 : 10
      ctx.fillStyle = ballColor
      ctx.beginPath()
      ctx.arc(ball.x, ball.y, ballRadius, 0, Math.PI * 2)
      ctx.fill()

      // Centro da bola
      ctx.fillStyle = "#FFFFFF"
      ctx.globalAlpha = 0.6
      ctx.beginPath()
      ctx.arc(ball.x, ball.y, ballRadius / 2, 0, Math.PI * 2)
      ctx.fill()

      ctx.restore()
    })
  }, [
    checkCollision,
    addParticles,
    dispatch,
    completeLevel,
    detectBallLoop,
    randomizeBallDirection,
    playHitSound,
    applyBallSpecialEffect,
    applyPoisonDamage,
    applyFreezeEffect,
  ])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    canvas.addEventListener("click", handleCanvasClick)
    canvas.addEventListener("touchstart", handleCanvasTouch, { passive: false })
    canvas.style.cursor = "crosshair"
    canvas.style.touchAction = "none" // Prevenir scroll no mobile

    return () => {
      canvas.removeEventListener("click", handleCanvasClick)
      canvas.removeEventListener("touchstart", handleCanvasTouch)
    }
  }, [handleCanvasClick, handleCanvasTouch])

  useEffect(() => {
    const handleKeyPress = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "m") {
        dispatch({ type: "TOGGLE_INFINITE_MONEY" })
      }
    }

    window.addEventListener("keydown", handleKeyPress)
    return () => {
      window.removeEventListener("keydown", handleKeyPress)
    }
  }, [dispatch])

  useEffect(() => {
    const gameLoop = () => {
      updateGame()
      animationRef.current = requestAnimationFrame(gameLoop)
    }

    if (stateRef.current.gameRunning && !animationRef.current) {
      console.log("[v0] Starting game loop")
      gameLoop()
    }

    return () => {
      if (animationRef.current) {
        console.log("[v0] Stopping game loop")
        cancelAnimationFrame(animationRef.current)
        animationRef.current = null
      }
    }
  }, [state.gameRunning]) // Mudando dependência para state.gameRunning apenas

  useEffect(() => {
    console.log("[v0] Game state updated - Running:", state.gameRunning, "Balls:", state.balls.length)

    // Se o jogo está rodando mas não há loop ativo, iniciar o loop
    if (state.gameRunning && !animationRef.current) {
      console.log("[v0] Game running but no loop active, starting loop")
      const gameLoop = () => {
        updateGame()
        animationRef.current = requestAnimationFrame(gameLoop)
      }
      gameLoop()
    }

    // Se o jogo não está rodando mas há loop ativo, parar o loop
    if (!state.gameRunning && animationRef.current) {
      console.log("[v0] Game not running but loop active, stopping loop")
      cancelAnimationFrame(animationRef.current)
      animationRef.current = null
    }
  }, [state.gameRunning, state.balls.length, updateGame])

  useEffect(() => {
    if (state.blocks.length === 0 && state.level >= 1) {
      console.log("[v0] No blocks found, initializing level:", state.level)
      console.log(
        "[v0] Current game state - Level:",
        state.level,
        "Balls:",
        state.balls.length,
        "Blocks:",
        state.blocks.length,
      )
      setTimeout(() => {
        generateLevel()
      }, 100)
    }
  }, [state.blocks.length, state.level, generateLevel])

  return (
    <div ref={containerRef} className="relative w-full h-full flex items-center justify-center p-4">
      <canvas
        ref={canvasRef}
        width={canvasDimensions.width}
        height={canvasDimensions.height}
        className="border-2 border-cyan-400 rounded-lg shadow-2xl shadow-cyan-400/20 bg-black/50 backdrop-blur-sm max-w-full max-h-full"
      />
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute inset-0 bg-gradient-to-t from-transparent via-transparent to-cyan-400/5" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_60%,rgba(0,255,255,0.1))]" />
      </div>
      <div className="absolute top-1 left-1 text-cyan-400 text-xs font-mono opacity-75 pointer-events-none">
        {state.balls.length === 0 ? "Compre uma bola!" : "Toque nos blocos!"}
      </div>
      {state.balls.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none p-2">
          <div className="bg-black/80 backdrop-blur-sm rounded-lg p-3 border border-cyan-400/50 max-w-xs">
            <div className="text-center">
              <div className="text-cyan-400 text-base font-bold mb-2">Idle Breakout!</div>
              <div className="text-gray-300 text-xs">Compre sua primeira bola na loja</div>
            </div>
          </div>
        </div>
      )}
      {state.showBallShop && <BallShop canvasWidth={canvasDimensions.width} canvasHeight={canvasDimensions.height} />}
    </div>
  )
}
