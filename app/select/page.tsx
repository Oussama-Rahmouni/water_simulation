"use client"

import { useState } from "react"
import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import { Droplets, Flame, Cloud, Sparkles, Waves, Shirt } from "lucide-react"

export default function SelectPage() {
  const [hovered, setHovered] = useState<string | null>(null)

  const simulations = [
    {
      id: "water",
      name: "Water Simulation",
      description: "Realistic water ripples that respond to your mouse movements",
      icon: <Droplets className="h-12 w-12" />,
      color: "from-blue-500 to-cyan-400",
      path: "/",
    },
    {
      id: "fire",
      name: "Fire Simulation",
      description: "Dynamic flame effects with realistic movement and glow",
      icon: <Flame className="h-12 w-12" />,
      color: "from-orange-500 to-red-500",
      path: "/fire",
    },
    {
      id: "smoke",
      name: "Smoke Simulation",
      description: "Billowing smoke particles with fluid dynamics",
      icon: <Cloud className="h-12 w-12" />,
      color: "from-gray-500 to-slate-700",
      path: "/smoke",
    },
    {
      id: "particles",
      name: "Particle System",
      description: "Interactive particle effects that respond to your movements",
      icon: <Sparkles className="h-12 w-12" />,
      color: "from-purple-500 to-pink-500",
      path: "/particles",
    },
    {
      id: "fluid",
      name: "Fluid Dynamics",
      description: "Advanced fluid simulation with realistic physics",
      icon: <Waves className="h-12 w-12" />,
      color: "from-teal-500 to-emerald-400",
      path: "/fluid",
    },
    {
      id: "cloth",
      name: "Cloth Physics",
      description: "Realistic cloth simulation with physics-based movement",
      icon: <Shirt className="h-12 w-12" />,
      color: "from-amber-500 to-yellow-400",
      path: "/cloth",
    },
  ]

  return (
    <div className="min-h-screen bg-gradient-to-b from-black to-gray-900 text-white p-6">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-4xl md:text-6xl font-bold text-center my-12">Physics Simulations</h1>
        <p className="text-xl text-center mb-12 text-gray-300">Explore various WebGL-powered physics simulations</p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {simulations.map((sim) => (
            <Link href={sim.path} key={sim.id}>
              <Card
                className="border-0 overflow-hidden transition-all duration-300 hover:scale-105"
                onMouseEnter={() => setHovered(sim.id)}
                onMouseLeave={() => setHovered(null)}
              >
                <div className={`h-full bg-gradient-to-br ${sim.color} p-6 text-white`}>
                  <CardContent className="p-0 flex flex-col items-center text-center h-full">
                    <div className="mb-4 mt-4 transition-transform duration-500 transform-gpu">{sim.icon}</div>
                    <h2 className="text-2xl font-bold mb-2">{sim.name}</h2>
                    <p className="text-white/80">{sim.description}</p>
                  </CardContent>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}

