import Link from "next/link"
import GalaxyEffect from "@/components/galaxy-effect"
import { Button } from "@/components/ui/button"

export default function GalaxyPage() {
  return (
    <main className="relative w-full h-screen overflow-hidden">
      <GalaxyEffect text="Galaxy" />

      <div className="absolute bottom-8 left-0 right-0 flex justify-center z-10">
        <Link href="/gallery">
          <Button
            variant="outline"
            className="bg-black/30 text-white border-white/30 backdrop-blur-sm hover:bg-black/50"
          >
            Back to Gallery
          </Button>
        </Link>
      </div>
    </main>
  )
}

