"use client"

import { useEffect, useRef } from "react"

export default function TextExplodeSection() {
  const stickyRef = useRef<HTMLDivElement>(null)
  const initialized = useRef(false)

  useEffect(() => {
    // Ensure this only runs once and after all scripts are loaded
    if (initialized.current) return

    // Check if all required libraries are loaded
    if (
      typeof window.Lenis === "undefined" ||
      typeof window.gsap === "undefined" ||
      typeof window.ScrollTrigger === "undefined" ||
      typeof window.SplitType === "undefined" ||
      typeof window.Matter === "undefined"
    ) {
      // Try again in 100ms if libraries aren't loaded yet
      const timer = setTimeout(() => {
        initialized.current = false
      }, 100)
      return () => clearTimeout(timer)
    }

    initialized.current = true

    const { gsap, ScrollTrigger, SplitType, Lenis, Matter } = window

    // Initialize smooth scrolling
    const lenis = new Lenis()
    lenis.on("scroll", ScrollTrigger.update)
    gsap.ticker.add((time) => {
      lenis.raf(time * 1000)
    })
    gsap.ticker.lagSmoothing(0)

    const highlightWords = [
      "YouTube",
      "aesthetic",
      "immersive",
      "exceptional",
      "inspiration",
      "recreate",
      "void",
      "passionate",
      "PRO",
      "creativity",
      "life",
    ]

    // Split text into words
    const text = new SplitType(".sticky p", { types: "words" })
    const words = [...text.words]

    // Setup Matter.js physics
    const { Engine, Runner, World, Bodies, Body, Events } = Matter
    const engine = Engine.create({
      gravity: { x: 0, y: 0 },
    })
    const runner = Runner.create()
    Runner.run(runner, engine)

    // Create floor
    const floor = Bodies.rectangle(window.innerWidth / 2, window.innerHeight + 5, window.innerWidth, 20, {
      isStatic: true,
    })
    World.add(engine.world, floor)

    // Shuffle words
    const shuffledWords = [...words]
    for (let i = shuffledWords.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[shuffledWords[i], shuffledWords[j]] = [shuffledWords[j], shuffledWords[i]]
    }

    // Find words to highlight
    const wordsToHighlight = words.filter((word) =>
      highlightWords.some((highlight) => word.textContent?.includes(highlight)),
    )

    let physicsEnabled = false
    let lastProgress = 0
    const charElements = []
    const charBodies = []

    // Create character elements and physics bodies
    wordsToHighlight.forEach((word) => {
      if (!word.textContent) return

      const chars = word.textContent.split("")
      const wordRect = word.getBoundingClientRect()
      const stickyRect = stickyRef.current?.getBoundingClientRect() || { left: 0, top: 0 }

      word.style.opacity = "1"

      chars.forEach((char, charIndex) => {
        const charSpan = document.createElement("span")
        charSpan.className = "char"
        charSpan.textContent = char
        charSpan.style.position = "absolute"
        stickyRef.current?.appendChild(charSpan)

        const charWidth = word.offsetWidth / chars.length
        const x = wordRect.left - stickyRect.left + charIndex * charWidth
        const y = wordRect.top - stickyRect.top

        charSpan.style.left = `${x}px`
        charSpan.style.top = `${y}px`
        charSpan.style.color = getComputedStyle(word).color
        charElements.push(charSpan)

        const body = Bodies.rectangle(
          x + charWidth / 2,
          y + charSpan.offsetHeight / 2,
          charWidth,
          charSpan.offsetHeight,
          {
            restitution: 0.75,
            friction: 0.5,
            frictionAir: 0.0175,
            isStatic: true,
          },
        )

        World.add(engine.world, body)
        charBodies.push({
          body,
          element: charSpan,
          initialX: x,
          initialY: y,
        })
      })
    })

    // Reset animation function
    function resetAnimation() {
      engine.world.gravity.y = 0

      charBodies.forEach(({ body, element, initialX, initialY }) => {
        Body.setStatic(body, true)
        Body.setPosition(body, {
          x: initialX + element.offsetWidth / 2,
          y: initialY + element.offsetHeight / 2,
        })
        Body.setAngle(body, 0)
        Body.setVelocity(body, { x: 0, y: 0 })
        Body.setAngularVelocity(body, 0)

        element.style.transform = "none"
        element.style.opacity = "0"
      })

      words.forEach((word) => {
        gsap.to(word, {
          opacity: 1,
          duration: 0.5,
          ease: "power2.in",
        })
      })
    }

    // Create GSAP timeline
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: ".sticky",
        start: "top top",
        end: `+=${window.innerHeight * 4}px`,
        pin: true,
        scrub: true,
        onUpdate: (self) => {
          const isScrollingDown = self.progress > lastProgress
          lastProgress = self.progress

          if (self.progress >= 0.6 && !physicsEnabled && isScrollingDown) {
            physicsEnabled = true
            engine.world.gravity.y = 1

            wordsToHighlight.forEach((word) => {
              word.style.opacity = "0"
            })

            charBodies.forEach(({ body, element }) => {
              element.style.opacity = "1"
              element.style.color = "#FFFFFF"
              Body.setStatic(body, false)
              Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.25)
              Body.setVelocity(body, {
                x: (Math.random() - 0.5) * 5,
                y: -Math.random() * 5,
              })
            })

            gsap.to(
              words.filter((word) => !highlightWords.some((hw) => word.textContent?.includes(hw))),
              {
                opacity: 0,
                duration: 0.5,
                ease: "power2.out",
              },
            )
          } else if (self.progress < 0.6 && physicsEnabled && !isScrollingDown) {
            physicsEnabled = false
            resetAnimation()
          }
        },
      },
    })

    // Phase 1 animation
    const phase1 = gsap.timeline()
    shuffledWords.forEach((word) => {
      phase1.to(
        word,
        {
          color: "#EB4330",
          duration: 0.1,
          ease: "power2.inOut",
        },
        Math.random() * 0.9,
      )
    })

    // Phase 2 animation
    const phase2 = gsap.timeline()
    const shuffledHighlights = [...wordsToHighlight]
    for (let i = shuffledHighlights.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[shuffledHighlights[i], shuffledHighlights[j]] = [shuffledHighlights[j], shuffledHighlights[i]]
    }

    shuffledHighlights.forEach((word) => {
      phase2.to(
        word,
        {
          color: "#FFFFFF",
          duration: 0.1,
          ease: "power2.inOut",
        },
        Math.random() * 0.9,
      )
    })

    tl.add(phase1, 0).add(phase2, 1).to({}, { duration: 2 })

    // Update character positions based on physics
    Events.on(engine, "afterUpdate", () => {
      charBodies.forEach(({ body, element, initialX, initialY }) => {
        if (physicsEnabled) {
          const deltaX = body.position.x - (initialX + element.offsetWidth / 2)
          const deltaY = body.position.y - (initialY + element.offsetHeight / 2)
          element.style.transform = `translate(${deltaX}px, ${deltaY}px) rotate(${body.angle}rad)`
        }
      })
    })

    // Cleanup
    return () => {
      if (runner) Runner.stop(runner)
      ScrollTrigger.getAll().forEach((trigger) => trigger.kill())
      charElements.forEach((el) => el.remove())
      World.clear(engine.world)
      Engine.clear(engine)
    }
  }, [])

  return (
    <>
      <section className="intro">
        <nav className="text-nav">
          <p>Menu</p>
          <p>Let's talk</p>
        </nav>
        <h1>Codegrid</h1>
      </section>

      <section className="sticky" ref={stickyRef}>
        <p>
          YouTube aesthetic immersive exceptional inspiration recreate void passionate PRO creativity life sdmf fmsk
          jfmdsj mksjf sfjd sdmf fmsk jfmdsj mksjf sfjd sdmf fmsk jfmdsj mksjf sfjd sdmf fmsk jfmdsj mksjf sfjd sdmf
          fmsk jfmdsj mksjf sfjd sdmf fmsk jfmdsj mksjf sfjd sdmf fmsk jfmdsj mksjf sfjd sdmf fmsk jfmdsj mksjf sfjd
          sdmf fmsk jfmdsj mksjf sfjd sdmf fmsk jfmdsj mksjf sfjd
        </p>
      </section>

      <section className="outro">
        <h1>One subscription, endless web design.</h1>
      </section>
    </>
  )
}

