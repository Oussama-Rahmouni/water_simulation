import Link from "next/link"
import ClothSimulation from "@/components/cloth-simulation"
import { Button } from "@/components/ui/button"

export default function ClothPage() {
  return (
    <main className="relative w-full h-screen overflow-hidden">
      <ClothSimulation text="Cloth" />

      <div className="absolute bottom-8 left-0 right-0 flex justify-center z-10">
        <Link href="/select">
          <Button
            variant="outline"
            className="bg-black/30 text-white border-white/30 backdrop-blur-sm hover:bg-black/50"
          >
            Explore More Simulations
          </Button>
        </Link>
      </div>
    </main>
  )
}

