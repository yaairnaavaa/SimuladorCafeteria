"use client"

import type React from "react"
import { useState, useEffect, useRef } from "react"

// Emojis de estudiantes disponibles para representar las entidades
const STUDENT_EMOJIS = ["🧑‍🎓", "👩‍🎓", "👨‍🎓", "👩‍💻", "👨‍💻", "🧑‍🔬", "👩‍🎨", "👨‍🎨"]

// Función generadora de números aleatorios exponenciales (Modelo de colas M/M/c)
const getExponentialRandom = (mean: number) => {
  return -mean * Math.log(1 - Math.random())
}

// Formateador para el reloj lógico de simulación
const formatSimulationTime = (seconds: number) => {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  const tenths = Math.floor((seconds % 1) * 10)
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}.${tenths}`
}

type Client = {
  id: number
  name: string
  shortName: string
  emoji: string
  arrivalTime: number
  waitTime: number
  x: number
  y: number
  exiting?: boolean
}

type Cashier = {
  id: number
  name: string
  status: "idle" | "busy"
  currentClient: Client | null
  nextServiceEndTime: number
  totalBusyTime: number
}

type LogEntry = {
  id: string | number
  time: string
  message: string
  type: "info" | "system" | "llegada" | "servicio" | "salida"
}

export default function CafeteriaSimulator() {
  // --- ESTADO DE CONFIGURACIÓN Y PARÁMETROS ---
  const [isRunning, setIsRunning] = useState(false)
  const [speedMultiplier, setSpeedMultiplier] = useState(1.0)
  const [meanArrivalTime, setMeanArrivalTime] = useState(4.0)
  const [meanServiceTime, setMeanServiceTime] = useState(3.5)
  const [numCashiers, setNumCashiers] = useState(2)

  // --- ESTADO DE RENDERIZADO DE LA INTERFAZ ---
  const [simClock, setSimClock] = useState(0)
  const [queue, setQueue] = useState<Client[]>([])
  const [cashiers, setCashiers] = useState<Cashier[]>([])
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [totalServedCount, setTotalServedCount] = useState(0)
  const [avgWaitTime, setAvgWaitTime] = useState(0)
  const [occupancy, setOccupancy] = useState(0)

  // Resaltador interactivo para conectar la teoría con el Canvas
  const [highlightedId, setHighlightedId] = useState<string | null>(null)
  const [showModal, setShowModal] = useState(true)

  // --- REFS PARA EL MOTOR DE SIMULACIÓN EN TIEMPO REAL ---
  const simStateRef = useRef({
    simClock: 0,
    lastRealTime: 0,
    nextArrivalTimer: 0,
    queue: [] as Client[],
    cashiers: [] as Cashier[],
    clientCounter: 0,
    totalWaitTime: 0,
    totalServedCount: 0,
    accumulatedBusyTime: 0,
  })

  // Sincronizar cambios de controles interactivos que no detienen la simulación
  const speedRef = useRef(speedMultiplier)
  const arrivalRef = useRef(meanArrivalTime)
  const serviceRef = useRef(meanServiceTime)

  useEffect(() => {
    speedRef.current = speedMultiplier
  }, [speedMultiplier])
  useEffect(() => {
    arrivalRef.current = meanArrivalTime
  }, [meanArrivalTime])
  useEffect(() => {
    serviceRef.current = meanServiceTime
  }, [meanServiceTime])

  // Inicialización de cajeros al cambiar su número o restablecer
  useEffect(() => {
    resetSimulation()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numCashiers])

  // --- LÓGICA DE EVENTOS DE SIMULACIÓN ---

  // Agregar entrada en la bitácora
  const addLog = (message: string, type: LogEntry["type"] = "info") => {
    const timeStr = formatSimulationTime(simStateRef.current.simClock)
    const newLog: LogEntry = {
      id: Math.random(),
      time: timeStr,
      message,
      type,
    }
    setLogs((prev) => [newLog, ...prev].slice(0, 50))
  }

  // Restablecer por completo el modelo
  const resetSimulation = () => {
    setIsRunning(false)

    // Inicializar cajeros según la variable configurada
    const initialCashiers: Cashier[] = []
    for (let i = 1; i <= numCashiers; i++) {
      initialCashiers.push({
        id: i,
        name: `Cajero ${i}`,
        status: "idle",
        currentClient: null,
        nextServiceEndTime: 0,
        totalBusyTime: 0,
      })
    }

    simStateRef.current = {
      simClock: 0,
      lastRealTime: 0,
      nextArrivalTimer: getExponentialRandom(meanArrivalTime),
      queue: [],
      cashiers: initialCashiers,
      clientCounter: 0,
      totalWaitTime: 0,
      totalServedCount: 0,
      accumulatedBusyTime: 0,
    }

    setSimClock(0)
    setQueue([])
    setCashiers(initialCashiers)
    setTotalServedCount(0)
    setAvgWaitTime(0)
    setOccupancy(0)
    setLogs([
      {
        id: "init",
        time: "00:00.0",
        message: `Simulador M/M/${numCashiers} inicializado correctamente.`,
        type: "system",
      },
    ])
  }

  // Procesar llegada de un nuevo cliente
  const handleClientArrival = () => {
    const s = simStateRef.current
    s.clientCounter++

    const randomEmoji = STUDENT_EMOJIS[Math.floor(Math.random() * STUDENT_EMOJIS.length)]
    const newClient: Client = {
      id: s.clientCounter,
      name: `Estudiante #${s.clientCounter}`,
      shortName: `E-${s.clientCounter}`,
      emoji: randomEmoji,
      arrivalTime: s.simClock,
      waitTime: 0,
      x: 5,
      y: 50,
    }

    s.queue.push(newClient)
    addLog(`Estudiante ${newClient.shortName} ingresó a la fila de la cafetería`, "llegada")

    updateQueuePositions()

    s.nextArrivalTimer = getExponentialRandom(arrivalRef.current)

    checkAndAssignService()
  }

  // Reacomodar espacialmente a los clientes en la fila única
  const updateQueuePositions = () => {
    const s = simStateRef.current
    const startX = 22
    const endX = 54

    s.queue.forEach((client, idx) => {
      client.x = Math.max(startX, endX - idx * 6.5)
      client.y = 50
    })

    setQueue([...s.queue])
  }

  // Vincular clientes esperando con recursos de atención disponibles
  const checkAndAssignService = () => {
    const s = simStateRef.current
    if (s.queue.length === 0) return

    const freeCashier = s.cashiers.find((c) => c.status === "idle")
    if (freeCashier) {
      const client = s.queue.shift()!
      client.waitTime = s.simClock - client.arrivalTime
      s.totalWaitTime += client.waitTime

      freeCashier.status = "busy"
      freeCashier.currentClient = client
      freeCashier.nextServiceEndTime = getExponentialRandom(serviceRef.current)

      addLog(
        `${client.shortName} es atendido en el ${freeCashier.name} (Espera: ${client.waitTime.toFixed(1)}s en fila)`,
        "servicio",
      )

      const step = 100 / (numCashiers + 1)
      client.x = 64
      client.y = step * freeCashier.id

      updateQueuePositions()
      setCashiers([...s.cashiers])
    }
  }

  // Concluir servicio en un cajero específico
  const handleEndService = (cashier: Cashier) => {
    const s = simStateRef.current
    const client = cashier.currentClient
    if (!client) return

    s.totalServedCount++
    addLog(`${client.shortName} pagó en ${cashier.name} y sale de la cafetería`, "salida")

    client.x = 92
    client.y = 30
    client.exiting = true
    setQueue([...s.queue])

    setTimeout(() => {
      setQueue((prev) => prev.filter((c) => c.id !== client.id))
    }, 600)

    cashier.status = "idle"
    cashier.currentClient = null

    setCashiers([...s.cashiers])
    setTotalServedCount(s.totalServedCount)

    checkAndAssignService()
  }

  // --- ANIMATION LOOP (TICK DETALLADO) ---
  useEffect(() => {
    if (!isRunning) return

    let animFrameId: number
    const s = simStateRef.current
    s.lastRealTime = performance.now()

    const tick = (timestamp: number) => {
      const realDeltaTime = (timestamp - s.lastRealTime) / 1000
      s.lastRealTime = timestamp

      const simDeltaTime = realDeltaTime * speedRef.current
      s.simClock += simDeltaTime
      setSimClock(s.simClock)

      s.nextArrivalTimer -= simDeltaTime
      if (s.nextArrivalTimer <= 0) {
        handleClientArrival()
      }

      let isAnyCashierBusy = false
      s.cashiers.forEach((cashier) => {
        if (cashier.status === "busy") {
          isAnyCashierBusy = true
          cashier.totalBusyTime += simDeltaTime
          cashier.nextServiceEndTime -= simDeltaTime

          if (cashier.nextServiceEndTime <= 0) {
            handleEndService(cashier)
          }
        }
      })

      if (isAnyCashierBusy) {
        s.accumulatedBusyTime += simDeltaTime
      }

      checkAndAssignService()

      const totalPossibleWork = s.simClock * numCashiers
      let sumBusyTimes = 0
      s.cashiers.forEach((c) => {
        sumBusyTimes += c.totalBusyTime
      })

      if (totalPossibleWork > 0) {
        setOccupancy(Math.min(100, (sumBusyTimes / totalPossibleWork) * 100))
      }

      if (s.totalServedCount > 0) {
        setAvgWaitTime(s.totalWaitTime / s.totalServedCount)
      }

      animFrameId = requestAnimationFrame(tick)
    }

    animFrameId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(animFrameId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning, numCashiers])

  return (
    <div className="text-slate-100 min-h-screen flex flex-col justify-between overflow-x-hidden bg-[#0b0f19] selection:bg-indigo-500 selection:text-white">
      {/* CABECERA */}
      <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur-md sticky top-0 z-40 px-4 py-4 md:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-600/20 text-indigo-400 rounded-xl border border-indigo-500/30">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-6 h-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M18 8h1a4 4 0 014 4 4 4 0 01-4 4h-1M2 8h16v9a4 4 0 01-4 4H6a4 4 0 01-4-4V8z"
                />
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 1v3M10 1v3M14 1v3" />
              </svg>
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
                Simulador React de Cafetería Universitaria
                <span className="text-xs font-semibold px-2.5 py-0.5 bg-indigo-500/10 text-indigo-400 rounded-full border border-indigo-500/20">
                  {numCashiers === 1 ? "M/M/1 Unipersonal" : `M/M/${numCashiers} Multiservidor`}
                </span>
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">Simulación interactiva de eventos discretos en tiempo real</p>
            </div>
          </div>

          <button
            onClick={() => setShowModal(true)}
            className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium px-3.5 py-2 rounded-lg border border-slate-700 flex items-center gap-1.5 transition-all"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-4 h-4 text-indigo-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            ¿Cómo funciona?
          </button>
        </div>
      </header>

      {/* ÁREA PRINCIPAL DE CONTENIDOS */}
      <main className="max-w-7xl w-full mx-auto p-4 md:p-6 lg:p-8 flex-grow grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* COLUMNA DE CONTROL Y ANIMACIÓN (ANCHO 2/3) */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          {/* PANEL DE CONTROL DE PARÁMETROS */}
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-5 backdrop-blur-sm shadow-xl flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-ping" />
                <h2 className="text-sm font-semibold tracking-wider uppercase text-slate-300">
                  Controles de Simulación
                </h2>
              </div>
              <div className="bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800 flex items-center gap-2">
                <span className="text-xs font-medium text-slate-400 uppercase">Tiempo Sim:</span>
                <span className="text-sm font-bold text-emerald-400 mono-font">{formatSimulationTime(simClock)}</span>
              </div>
            </div>

            {/* BOTONES DE EJECUCIÓN PRINCIPALES */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                onClick={() => setIsRunning(true)}
                disabled={isRunning}
                className={`w-full font-semibold py-2.5 px-4 rounded-xl transition-all flex items-center justify-center gap-2 border shadow-lg ${
                  isRunning
                    ? "bg-slate-800 text-slate-500 border-slate-700/40 cursor-not-allowed"
                    : "bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white border-transparent shadow-emerald-900/20"
                }`}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-5 h-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
                  />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{simClock > 0 ? "Reanudar" : "Iniciar Simulación"}</span>
              </button>

              <button
                onClick={() => setIsRunning(false)}
                disabled={!isRunning}
                className={`w-full font-semibold py-2.5 px-4 rounded-xl transition-all flex items-center justify-center gap-2 border ${
                  !isRunning
                    ? "bg-slate-800 text-slate-500 border-slate-700/40 cursor-not-allowed"
                    : "bg-amber-600 hover:bg-amber-500 active:bg-amber-700 text-white border-transparent shadow-amber-900/20"
                }`}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-5 h-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>Pausar</span>
              </button>

              <button
                onClick={resetSimulation}
                className="w-full bg-slate-900 hover:bg-slate-850 active:bg-slate-900 text-rose-400 font-semibold py-2.5 px-4 rounded-xl transition-all flex items-center justify-center gap-2 border border-rose-500/20 hover:border-rose-500/40"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-5 h-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 15.07M11.3 15.3l1.2-1.2"
                  />
                </svg>
                <span>Reiniciar</span>
              </button>
            </div>

            {/* CONTROLES DESLIZANTES (SLIDERS) */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-2 bg-slate-950/40 p-4 rounded-xl border border-slate-800/40">
              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-medium text-indigo-300">Cajeros (c)</span>
                  <span className="font-bold text-indigo-400">{numCashiers} Activos</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="3"
                  step="1"
                  value={numCashiers}
                  disabled={isRunning}
                  onChange={(e) => setNumCashiers(Number.parseInt(e.target.value))}
                  className={`w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-indigo-500 ${
                    isRunning ? "bg-slate-900 opacity-40 cursor-not-allowed" : "bg-slate-800"
                  }`}
                />
                <span className="text-[10px] text-slate-500">Ajustable en pausa</span>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-medium text-slate-400">Velocidad</span>
                  <span className="font-bold text-indigo-400">{speedMultiplier}x</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="5"
                  step="0.5"
                  value={speedMultiplier}
                  onChange={(e) => setSpeedMultiplier(Number.parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                />
                <span className="text-[10px] text-slate-500">Velocidad de simulación</span>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-medium text-slate-400 flex items-center gap-1">
                    Llegada (<span className="mono-font">λ</span>)
                  </span>
                  <span className="font-bold text-blue-400">{meanArrivalTime.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min="1.5"
                  max="10"
                  step="0.5"
                  value={meanArrivalTime}
                  onChange={(e) => setMeanArrivalTime(Number.parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
                />
                <span className="text-[10px] text-slate-500">Promedio entre clientes</span>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-medium text-slate-400 flex items-center gap-1">
                    Servicio (<span className="mono-font">μ</span>)
                  </span>
                  <span className="font-bold text-emerald-400">{meanServiceTime.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="8"
                  step="0.5"
                  value={meanServiceTime}
                  onChange={(e) => setMeanServiceTime(Number.parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                />
                <span className="text-[10px] text-slate-500">Atención promedio en caja</span>
              </div>
            </div>
          </div>

          {/* ESCENARIO VISUAL (EL CANVAS) */}
          <div
            id="sim-container"
            className={`bg-slate-900/60 border border-slate-800/80 rounded-2xl p-6 backdrop-blur-sm shadow-xl flex-grow flex flex-col justify-between relative overflow-hidden min-h-[420px] lg:min-h-[460px] transition-all duration-300 ${
              highlightedId === "sim-container" ? "outline-double outline-4 outline-indigo-500 shadow-indigo-900/20" : ""
            }`}
          >
            {/* Cabecera interna */}
            <div className="absolute top-4 left-4 z-10 flex items-center gap-2 pointer-events-none">
              <span className="px-2 py-1 bg-slate-950/80 text-slate-400 text-[10px] font-bold tracking-widest uppercase rounded-md border border-slate-800">
                Lienzo del Sistema
              </span>
            </div>

            {/* Marcador del estado de Cajeros */}
            <div className="absolute top-4 right-4 z-10 pointer-events-none">
              <span className="px-2.5 py-1 bg-amber-500/10 text-amber-400 text-[10px] font-bold tracking-widest uppercase rounded-md border border-amber-500/20 flex items-center gap-1">
                <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-pulse" />
                {numCashiers} Cajeros Activos
              </span>
            </div>

            {/* Mapa visual de fondo */}
            <div className="absolute inset-0 grid grid-cols-4 pointer-events-none opacity-[0.03]">
              <div className="border-r border-slate-400 flex items-center justify-center">
                <span className="rotate-90 text-[8px] tracking-widest uppercase">ARRIBO</span>
              </div>
              <div className="border-r border-slate-400 flex items-center justify-center">
                <span className="rotate-90 text-[8px] tracking-widest uppercase">COLA</span>
              </div>
              <div className="border-r border-slate-400 flex items-center justify-center">
                <span className="rotate-90 text-[8px] tracking-widest uppercase">RECURSOS</span>
              </div>
              <div className="flex items-center justify-center">
                <span className="rotate-90 text-[8px] tracking-widest uppercase">SALIDA</span>
              </div>
            </div>

            {/* TABLERO DE ELEMENTOS FLUIDOS */}
            <div id="simulation-board" className="relative w-full h-full flex-grow mt-6 min-h-[300px]">
              {/* ZONA DE ENTRADA */}
              <div className="absolute left-0 top-0 bottom-0 w-1/5 flex flex-col items-center justify-center border-r border-dashed border-slate-800/60 p-2">
                <div className="text-center">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Entrada</p>
                  <p className="text-[10px] text-blue-400/80 mt-1">Llegadas (λ)</p>
                </div>
              </div>

              {/* COLA DE ESPERA ÚNICA */}
              <div className="absolute left-[20%] right-[38%] top-0 bottom-0 flex flex-col justify-center px-4 border-r border-dashed border-slate-800/60">
                <div className="absolute top-2 left-4 text-center w-full pr-8">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center justify-center gap-1">
                    Cola de Espera (Lq)
                  </p>
                  <p className="text-[10px] text-amber-400 font-medium mt-0.5">
                    {queue.length > 0 ? `${queue.length} Esperando` : "Vacía"}
                  </p>
                </div>

                <div className="w-full h-12 border-y border-slate-800/80 bg-slate-950/30 rounded-xl relative flex items-center justify-end pr-2 gap-4">
                  <div className="absolute left-4 text-[9px] text-slate-600 font-bold uppercase tracking-widest">
                    Fila Única ➔
                  </div>
                  <div className="absolute right-4 text-[9px] text-slate-600 font-bold uppercase tracking-widest">
                    Próximo
                  </div>
                </div>
              </div>

              {/* SERVIDORES EN PARALELO */}
              <div
                id="cashiers-container"
                className={`absolute left-[62%] w-1/5 top-0 bottom-0 flex flex-col justify-around py-6 px-2 border-r border-dashed border-slate-800/60 transition-all duration-300 ${
                  highlightedId === "cashiers-container" ? "bg-indigo-500/10 rounded-lg" : ""
                }`}
              >
                {cashiers.map((cashier) => (
                  <div
                    key={cashier.id}
                    id={`cashier-station-${cashier.id}`}
                    className={`w-full flex items-center justify-between bg-slate-950/80 p-2 rounded-xl border transition-all duration-300 h-[68px] ${
                      cashier.status === "busy" ? "border-emerald-500/50 glowing-active" : "border-slate-850"
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <div className="w-6 h-6 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center text-slate-400">
                        <span className="text-[10px] font-bold font-mono">{cashier.id}</span>
                      </div>
                      <div>
                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Caja {cashier.id}</p>
                        <p
                          className={`text-[8px] font-medium ${
                            cashier.status === "busy" ? "text-emerald-400" : "text-amber-500"
                          }`}
                        >
                          {cashier.status === "busy" ? cashier.currentClient?.shortName : "Libre"}
                        </p>
                      </div>
                    </div>

                    {/* Ranura receptora visual */}
                    <div className="w-8 h-8 rounded-full border border-dashed border-slate-800 bg-slate-900/60 flex items-center justify-center transition-all">
                      {cashier.status === "busy" ? (
                        <span className="text-xs select-none">{cashier.currentClient?.emoji}</span>
                      ) : (
                        <span className="text-[7px] text-slate-600">Vacío</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* ZONA DE SALIDA */}
              <div className="absolute right-0 w-[15%] top-0 bottom-0 flex flex-col items-center justify-center p-2">
                <div className="text-center">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Salida</p>
                  <p className="text-[10px] text-rose-400/80 mt-1">Completado</p>
                </div>
              </div>

              {/* CLIENTES ANIMADOS (ENTIDADES ACTIVAS) */}
              {queue.map((client) => (
                <div
                  key={client.id}
                  className={`client-node absolute w-10 h-10 rounded-full bg-slate-900 border-2 flex flex-col items-center justify-center cursor-default z-20 shadow-lg ${
                    client.exiting
                      ? "border-rose-500 scale-50 opacity-0 transition-all duration-500"
                      : client.x === 64
                        ? "border-emerald-500 glowing-active scale-110"
                        : client.x > 22
                          ? "border-amber-500 glowing-idle"
                          : "border-blue-500 glowing-client animate-arrival"
                  }`}
                  style={{
                    left: `${client.x}%`,
                    top: `${client.y}%`,
                    transform: "translateY(-50%)",
                    transition: "all 0.6s cubic-bezier(0.25, 0.8, 0.25, 1)",
                  }}
                >
                  <span className="text-sm select-none">{client.emoji}</span>
                  <span
                    className={`text-[8px] font-bold -mt-1 select-none ${
                      client.x === 64 ? "text-emerald-400" : client.x > 22 ? "text-amber-500" : "text-blue-400"
                    }`}
                  >
                    {client.shortName}
                  </span>
                </div>
              ))}

              {/* Mostrar clientes que están siendo atendidos pero permanecen vinculados */}
              {cashiers.map(
                (c) =>
                  c.status === "busy" &&
                  c.currentClient && (
                    <div
                      key={`cashier-client-${c.currentClient.id}`}
                      className="client-node absolute w-10 h-10 rounded-full bg-slate-900 border-2 border-emerald-500 glowing-active flex flex-col items-center justify-center cursor-default z-20 shadow-lg"
                      style={{
                        left: "64%",
                        top: `${(100 / (numCashiers + 1)) * c.id}%`,
                        transform: "translateY(-50%) scale(1.1)",
                        transition: "all 0.6s cubic-bezier(0.25, 0.8, 0.25, 1)",
                      }}
                    >
                      <span className="text-sm select-none">{c.currentClient.emoji}</span>
                      <span className="text-[8px] font-bold -mt-1 text-emerald-400 select-none">
                        {c.currentClient.shortName}
                      </span>
                    </div>
                  ),
              )}
            </div>

            {/* Notas del Canvas */}
            <div className="border-t border-slate-800/60 pt-3 flex flex-wrap gap-4 text-xs text-slate-400 justify-between">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500" /> Arribo
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> En Espera
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Atendido
                </span>
              </div>
              <span className="text-[10px] text-indigo-400 italic">
                Pasa el cursor por las tarjetas teóricas de abajo para iluminar los elementos del modelo.
              </span>
            </div>
          </div>
        </div>

        {/* COLUMNA DERECHA: MÉTRICAS Y BITÁCORA */}
        <div className="flex flex-col gap-6">
          {/* VARIABLES DE ESTADO */}
          <div
            id="panel-metrics"
            className={`bg-slate-900/60 border border-slate-800/80 rounded-2xl p-5 backdrop-blur-sm shadow-xl flex flex-col gap-4 transition-all duration-300 ${
              highlightedId === "panel-metrics" ? "outline-double outline-4 outline-indigo-500 shadow-indigo-900/20" : ""
            }`}
          >
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-5 h-5 text-indigo-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                />
              </svg>
              <h2 className="text-sm font-semibold tracking-wider uppercase text-slate-300">
                Variables de Estado (Métricas)
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex flex-col justify-between">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Fila Única (Lq)
                </span>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-2xl font-black text-amber-500 tracking-tight mono-font">{queue.length}</span>
                  <span className="text-xs text-slate-400">alumnos</span>
                </div>
              </div>

              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex flex-col justify-between">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Atendidos (N)
                </span>
                <div className="flex items-baseline gap-2 mt-2">
                  <span className="text-2xl font-black text-emerald-400 tracking-tight mono-font">
                    {totalServedCount}
                  </span>
                  <span className="text-xs text-slate-400">alumnos</span>
                </div>
              </div>

              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 flex flex-col justify-between col-span-2">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Tiempo de Espera Promedio (Wq)
                </span>
                <div className="flex items-baseline justify-between mt-2">
                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-black text-indigo-400 tracking-tight mono-font">
                      {avgWaitTime.toFixed(2)}
                    </span>
                    <span className="text-xs text-slate-400">segundos</span>
                  </div>
                  <div className="text-[10px] text-slate-500 italic">Fila + Caja</div>
                </div>
              </div>
            </div>

            {/* Barra de utilización de los recursos */}
            <div className="bg-slate-950/50 p-3 rounded-xl border border-slate-800/80 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">
                  Tasa de Ocupación del Sistema
                </span>
                <span className="font-bold text-indigo-400 mono-font">U: {occupancy.toFixed(1)}%</span>
              </div>
              <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
                <div className="bg-indigo-500 h-full transition-all duration-300" style={{ width: `${occupancy}%` }} />
              </div>
            </div>
          </div>

          {/* BITÁCORA DE EVENTOS */}
          <div
            id="panel-log"
            className={`bg-slate-900/60 border border-slate-800/80 rounded-2xl p-5 backdrop-blur-sm shadow-xl flex-grow flex flex-col gap-3 min-h-[250px] transition-all duration-300 ${
              highlightedId === "panel-log" ? "outline-double outline-4 outline-indigo-500 shadow-indigo-900/20" : ""
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-5 h-5 text-indigo-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
                  />
                </svg>
                <h2 className="text-sm font-semibold tracking-wider uppercase text-slate-300">Bitácora de Eventos</h2>
              </div>
              <button
                onClick={() => setLogs([])}
                className="text-[10px] hover:text-rose-400 text-slate-500 font-semibold uppercase tracking-wider transition-all"
              >
                Limpiar
              </button>
            </div>

            <div className="flex-grow overflow-y-auto space-y-1.5 pr-1 text-xs max-h-[280px]">
              {logs.length === 0 ? (
                <div className="text-slate-500 italic text-center py-8">
                  No hay eventos registrados en la simulación. Presiona &quot;Iniciar Simulación&quot;.
                </div>
              ) : (
                logs.map((log) => (
                  <div
                    key={log.id}
                    className={`py-1 px-2.5 rounded text-[11px] font-medium border flex items-center justify-between animate-arrival ${
                      log.type === "llegada"
                        ? "border-blue-500/10 bg-blue-500/5 text-blue-300"
                        : log.type === "servicio"
                          ? "border-indigo-500/10 bg-indigo-500/5 text-indigo-300"
                          : log.type === "salida"
                            ? "border-emerald-500/10 bg-emerald-500/5 text-emerald-300"
                            : "border-slate-800 bg-slate-950/40 text-slate-300"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[9px] font-bold uppercase tracking-wider ${
                          log.type === "llegada"
                            ? "text-blue-400"
                            : log.type === "servicio"
                              ? "text-indigo-400"
                              : log.type === "salida"
                                ? "text-emerald-400"
                                : "text-slate-400"
                        }`}
                      >
                        [{log.type}]
                      </span>
                      <span>{log.message}</span>
                    </div>
                    <span className="mono-font text-[10px] text-slate-500">{log.time}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </main>

      {/* GUÍA TEÓRICA / METODOLÓGICA CONEXIÓN CON EL CANVAS */}
      <section className="max-w-7xl w-full mx-auto p-4 md:p-6 lg:p-8 border-t border-slate-900 bg-slate-950/40">
        <div className="mb-6">
          <h3 className="text-lg font-bold text-white">Guía Metodológica de Simulación</h3>
          <p className="text-xs text-slate-400 mt-1">
            Interacción teórico-práctica para comprender cómo se estructura el modelo computacional.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* SISTEMA */}
          <div
            onMouseEnter={() => setHighlightedId("sim-container")}
            onMouseLeave={() => setHighlightedId(null)}
            className="cursor-pointer bg-slate-900/40 hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/40 rounded-xl p-4 transition-all duration-300 flex gap-3"
          >
            <div className="text-indigo-400 mt-1">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-5 h-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
                />
              </svg>
            </div>
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                Sistema <span className="text-[10px] text-slate-500 font-mono">= Cafetería</span>
              </h4>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                El conjunto de componentes reales que colaboran de manera sinérgica. Aquí comprende las paredes de la
                cafetería, los cajeros laborando y los estudiantes demandando almuerzo.
              </p>
            </div>
          </div>

          {/* MODELO */}
          <div className="cursor-pointer bg-slate-900/40 hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/40 rounded-xl p-4 transition-all duration-300 flex gap-3">
            <div className="text-indigo-400 mt-1">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-5 h-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
              </svg>
            </div>
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                Modelo <span className="text-[10px] text-slate-500 font-mono">= Código React</span>
              </h4>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                La abstracción lógica y matemática simplificada del sistema real, escrita mediante ecuaciones de
                probabilidad exponencial en el motor lógico de esta aplicación de React.
              </p>
            </div>
          </div>

          {/* ENTIDAD */}
          <div
            onMouseEnter={() => setHighlightedId("simulation-board")}
            onMouseLeave={() => setHighlightedId(null)}
            className="cursor-pointer bg-slate-900/40 hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/40 rounded-xl p-4 transition-all duration-300 flex gap-3"
          >
            <div className="text-indigo-400 mt-1">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-5 h-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
            </div>
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                Entidad <span className="text-[10px] text-slate-500 font-mono">= Estudiante</span>
              </h4>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Objetos dinámicos que fluyen a través de la simulación. En la pantalla de visualización, son
                representados de forma individual como círculos con emojis de estudiantes universitarios.
              </p>
            </div>
          </div>

          {/* EVENTO */}
          <div
            onMouseEnter={() => setHighlightedId("panel-log")}
            onMouseLeave={() => setHighlightedId(null)}
            className="cursor-pointer bg-slate-900/40 hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/40 rounded-xl p-4 transition-all duration-300 flex gap-3"
          >
            <div className="text-indigo-400 mt-1">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-5 h-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                />
              </svg>
            </div>
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                Evento <span className="text-[10px] text-slate-500 font-mono">= Llegada / Fin de Servicio</span>
              </h4>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Sucesos instantáneos que cambian drásticamente las variables de estado. Los registramos de forma legible
                en la bitácora lateral y reubican la cola de atención automáticamente.
              </p>
            </div>
          </div>

          {/* RECURSO */}
          <div
            onMouseEnter={() => setHighlightedId("cashiers-container")}
            onMouseLeave={() => setHighlightedId(null)}
            className="cursor-pointer bg-slate-900/40 hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/40 rounded-xl p-4 transition-all duration-300 flex gap-3"
          >
            <div className="text-indigo-400 mt-1">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-5 h-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21 13a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"
                />
              </svg>
            </div>
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                Recurso <span className="text-[10px] text-slate-500 font-mono">= Cajero(s) (c)</span>
              </h4>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Elementos estáticos que prestan servicio a las entidades. Los cajeros actúan como múltiples recursos
                idénticos en paralelo para dar servicio a la fila común.
              </p>
            </div>
          </div>

          {/* VARIABLE DE ESTADO */}
          <div
            onMouseEnter={() => setHighlightedId("panel-metrics")}
            onMouseLeave={() => setHighlightedId(null)}
            className="cursor-pointer bg-slate-900/40 hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/40 rounded-xl p-4 transition-all duration-300 flex gap-3"
          >
            <div className="text-indigo-400 mt-1">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-5 h-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z"
                />
              </svg>
            </div>
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                Var. de Estado <span className="text-[10px] text-slate-500 font-mono">= Métricas (Lq)</span>
              </h4>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                Valores numéricos que definen el estado en el instante exacto del reloj. En el simulador, reflejan el
                total de estudiantes en cola, la utilización U, y el promedio de espera Wq.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* PIE DE PÁGINA */}
      <footer className="bg-slate-950 border-t border-slate-900 py-6 text-center text-xs text-slate-500">
        <p>© 2026 Simulador de Cafetería Universitaria. Desarrollado con fines educativos.</p>
      </footer>

      {/* MODAL DE INTRODUCCIÓN / TOUR */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 relative shadow-2xl">
            <button
              onClick={() => setShowModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white transition-all"
              aria-label="Cerrar"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-6 h-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <div className="flex items-center gap-2 mb-4">
              <span className="p-2 bg-indigo-500/10 text-indigo-400 rounded-lg">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-5 h-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
                  />
                </svg>
              </span>
              <h3 className="text-base font-bold text-white">Guía Rápida de Uso - Versión React</h3>
            </div>
            <div className="space-y-3.5 text-xs text-slate-300 leading-relaxed">
              <p>
                Bienvenido al simulador de cafeterías adaptado a React. Sigue estos pasos para interactuar con la
                plataforma:
              </p>
              <ol className="list-decimal pl-5 space-y-2 text-slate-400">
                <li>
                  <strong className="text-slate-200">Elige el número de Cajeros:</strong> Configura de 1 a 3 servidores
                  concurrentes utilizando el control deslizante.
                </li>
                <li>
                  <strong className="text-slate-200">Configura las Tasas:</strong> Ajusta la Tasa de Llegada (
                  <span className="mono-font">λ</span>) y el Tiempo de Servicio (<span className="mono-font">μ</span>) de
                  los estudiantes.
                </li>
                <li>
                  <strong className="text-slate-200">Interactúa con la Teoría:</strong> Desplaza el cursor sobre las
                  tarjetas del pie de página para identificar los elementos interactivos del sistema en el{" "}
                  <strong>Canvas</strong>.
                </li>
              </ol>
              <div className="bg-indigo-950/40 p-3 rounded-lg border border-indigo-500/20 text-[11px] text-indigo-300">
                <strong>Consejo Académico:</strong> Compara la eficiencia de un cajero con un tiempo de servicio de 3s
                (M/M/1) contra dos cajeros atendiendo en paralelo (M/M/2). Verás cómo el tiempo promedio de espera se
                reduce gracias al servicio en paralelo.
              </div>
            </div>
            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setShowModal(false)}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold py-2 px-5 rounded-xl transition-all"
              >
                ¡Entendido, Empecemos!
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
