"use client"
import Script from "next/script"

export default function ScriptLoader() {
  return (
    <>
      <Script
        src="https://cdnjs.cloudflare.com/ajax/libs/matter-js/0.17.1/matter.min.js"
        strategy="beforeInteractive"
      />
      <Script src="https://unpkg.com/split-type" strategy="beforeInteractive" />
      <Script src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.11.0/gsap.min.js" strategy="beforeInteractive" />
      <Script
        src="https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/ScrollTrigger.min.js"
        strategy="beforeInteractive"
      />
      <Script src="https://unpkg.com/lenis@1.1.20/dist/lenis.min.js" strategy="beforeInteractive" />
    </>
  )
}

