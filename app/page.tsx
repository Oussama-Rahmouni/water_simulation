import Link from "next/link"
import EnhancedWaterEffect from "@/components/enhanced-water-effect"
import { Button } from "@/components/ui/button"

export default function HomePage() {
  return (
    <main className="relative w-full h-screen overflow-hidden">
      {/* <EnhancedWaterEffect text="Ripples" /> */}

      <div className="absolute bottom-8 left-0 right-0 flex justify-center z-10">
        <Link href="/gallery">
          <Button
            variant="outline"
            className="bg-black/30 text-white border-white/30 backdrop-blur-sm hover:bg-black/50"
          >
            Explore More Effects
          </Button>
        </Link>
      </div>
    </main>
  )
}

