"use client"

import { useState } from "react"
import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import { Droplets, Sparkles, Waves, Palette, Mountain, Music } from "lucide-react"

export default function GalleryPage() {
  const [hovered, setHovered] = useState<string | null>(null)

  const effects = [
    {
      id: "enhanced-water",
      name: "Enhanced Water",
      description: "Advanced water ripples with customizable colors and improved physics",
      icon: <Droplets className="h-12 w-12" />,
      color: "from-blue-600 to-cyan-400",
      path: "/",
    },
    {
      id: "galaxy",
      name: "Interactive Galaxy",
      description: "A mesmerizing galaxy of stars that respond to your movements",
      icon: <Sparkles className="h-12 w-12" />,
      color: "from-indigo-900 to-purple-700",
      path: "/galaxy",
    },
    {
      id: "liquid-gradient",
      name: "Liquid Gradient",
      description: "Flowing colorful gradients that blend and morph organically",
      icon: <Palette className="h-12 w-12" />,
      color: "from-pink-500 to-orange-400",
      path: "/liquid-gradient",
    },
    {
      id: "terrain",
      name: "Dynamic Terrain",
      description: "Interactive 3D landscape that evolves as you explore",
      icon: <Mountain className="h-12 w-12" />,
      color: "from-emerald-600 to-green-400",
      path: "/terrain",
    },
    {
      id: "aurora",
      name: "Aurora Borealis",
      description: "Stunning northern lights effect with realistic glow and movement",
      icon: <Waves className="h-12 w-12" />,
      color: "from-teal-500 to-green-300",
      path: "/aurora",
    },
    {
      id: "audio-waves",
      name: "Audio Visualizer",
      description: "Dynamic audio visualization with interactive wave patterns",
      icon: <Music className="h-12 w-12" />,
      color: "from-violet-600 to-fuchsia-400",
      path: "/audio-waves",
    },
  ]

  return (
    <div className="min-h-screen bg-gradient-to-b from-black to-gray-900 text-white p-6">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-4xl md:text-6xl font-bold text-center my-12">Visual Effects Gallery</h1>
        <p className="text-xl text-center mb-12 text-gray-300">Explore stunning WebGL-powered visual effects</p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {effects.map((effect) => (
            <Link href={effect.path} key={effect.id}>
              <Card
                className="border-0 overflow-hidden transition-all duration-300 hover:scale-105"
                onMouseEnter={() => setHovered(effect.id)}
                onMouseLeave={() => setHovered(null)}
              >
                <div className={`h-full bg-gradient-to-br ${effect.color} p-6 text-white`}>
                  <CardContent className="p-0 flex flex-col items-center text-center h-full">
                    <div className="mb-4 mt-4 transition-transform duration-500 transform-gpu">{effect.icon}</div>
                    <h2 className="text-2xl font-bold mb-2">{effect.name}</h2>
                    <p className="text-white/80">{effect.description}</p>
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

