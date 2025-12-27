import WaterSection from "@/components/water-section"
import TextExplodeSection from "@/components/text-explode-section"
import ScriptLoader from "@/components/script-loader"

export default function Home() {
  return (
    <main>
      <ScriptLoader />
      <WaterSection />
      <TextExplodeSection />
    </main>
  )
}

