"use client"

import { useEffect, useRef } from "react"
import * as THREE from "three"
import {
  simulationVertexShader,
  simulationFragmentShader,
  renderVertexShader,
  renderFragmentShader,
} from "@/utils/shaders"

export default function WaterSection() {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!containerRef.current) return

    // Scene setup
    const scene = new THREE.Scene()
    const simScene = new THREE.Scene()
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

    // Renderer setup
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(window.innerWidth, window.innerHeight)
    containerRef.current.appendChild(renderer.domElement)

    // Mouse tracking
    const mouse = new THREE.Vector2()
    let frame = 0

    // Render targets setup
    const width = window.innerWidth * window.devicePixelRatio
    const height = window.innerHeight * window.devicePixelRatio
    const options = {
      format: THREE.RGBAFormat,
      type: THREE.FloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      stencilBuffer: false,
      depthBuffer: false,
    }
    let rtA = new THREE.WebGLRenderTarget(width, height, options)
    let rtB = new THREE.WebGLRenderTarget(width, height, options)

    // Shader materials
    const simMaterial = new THREE.ShaderMaterial({
      uniforms: {
        textureA: { value: null },
        mouse: { value: mouse },
        resolution: { value: new THREE.Vector2(width, height) },
        time: { value: 0 },
        frame: { value: 0 },
      },
      vertexShader: simulationVertexShader,
      fragmentShader: simulationFragmentShader,
    })

    const renderMaterial = new THREE.ShaderMaterial({
      uniforms: {
        textureA: { value: null },
        textureB: { value: null },
      },
      vertexShader: renderVertexShader,
      fragmentShader: renderFragmentShader,
      transparent: true,
    })

    // Geometry setup
    const plane = new THREE.PlaneGeometry(2, 2)
    const simQuad = new THREE.Mesh(plane, simMaterial)
    const renderQuad = new THREE.Mesh(plane, renderMaterial)

    simScene.add(simQuad)
    scene.add(renderQuad)

    // Text canvas setup
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext("2d", { alpha: true })

    if (ctx) {
      ctx.fillStyle = "#fb7427"
      ctx.fillRect(0, 0, width, height)

      const fontSize = Math.round(250 * window.devicePixelRatio)
      ctx.fillStyle = "#fef4b8"
      ctx.font = `bold ${fontSize}px "Test Söhne", sans-serif`
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"
      ctx.fillText("softhorizon", width / 2, height / 2)
    }

    const textTexture = new THREE.CanvasTexture(canvas)
    textTexture.minFilter = THREE.LinearFilter
    textTexture.magFilter = THREE.LinearFilter
    textTexture.format = THREE.RGBAFormat

    // Window resize handler
    const handleResize = () => {
      const newWidth = window.innerWidth * window.devicePixelRatio
      const newHeight = window.innerHeight * window.devicePixelRatio

      renderer.setSize(window.innerWidth, window.innerHeight)
      rtA.setSize(newWidth, newHeight)
      rtB.setSize(newWidth, newHeight)
      simMaterial.uniforms.resolution.value.set(newWidth, newHeight)

      canvas.width = newWidth
      canvas.height = newHeight

      if (ctx) {
        ctx.fillStyle = "#fb7427"
        ctx.fillRect(0, 0, newWidth, newHeight)

        const newFontSize = Math.round(250 * window.devicePixelRatio)
        ctx.fillStyle = "#fef4b8"
        ctx.font = `bold ${newFontSize}px "Test Söhne", sans-serif`
        ctx.textAlign = "center"
        ctx.textBaseline = "middle"
        ctx.fillText("softhorizon", newWidth / 2, newHeight / 2)
      }

      textTexture.needsUpdate = true
    }

    // Mouse event handlers
    const handleMouseMove = (e: MouseEvent) => {
      mouse.x = e.clientX * window.devicePixelRatio
      mouse.y = (window.innerHeight - e.clientY) * window.devicePixelRatio
    }

    const handleMouseLeave = () => {
      mouse.set(0, 0)
    }

    // Animation loop
    const animate = () => {
      simMaterial.uniforms.frame.value = frame++
      simMaterial.uniforms.time.value = performance.now() / 1000

      simMaterial.uniforms.textureA.value = rtA.texture
      renderer.setRenderTarget(rtB)
      renderer.render(simScene, camera)

      renderMaterial.uniforms.textureA.value = rtB.texture
      renderMaterial.uniforms.textureB.value = textTexture
      renderer.setRenderTarget(null)
      renderer.render(scene, camera)

      const temp = rtA
      rtA = rtB
      rtB = temp

      requestAnimationFrame(animate)
    }

    // Add event listeners
    window.addEventListener("resize", handleResize)
    renderer.domElement.addEventListener("mousemove", handleMouseMove)
    renderer.domElement.addEventListener("mouseleave", handleMouseLeave)

    // Start animation
    animate()

    // Cleanup
    return () => {
      window.removeEventListener("resize", handleResize)
      renderer.domElement.removeEventListener("mousemove", handleMouseMove)
      renderer.domElement.removeEventListener("mouseleave", handleMouseLeave)

      if (containerRef.current && containerRef.current.contains(renderer.domElement)) {
        containerRef.current.removeChild(renderer.domElement)
      }

      renderer.dispose()
      rtA.dispose()
      rtB.dispose()
      simMaterial.dispose()
      renderMaterial.dispose()
      plane.dispose()
      textTexture.dispose()
    }
  }, [])

  return (
    <section className="water-section">
      <nav className="water-nav">
        <div className="logo">
          <p>Soft Horizon</p>
        </div>

        <div className="nav-items">
          <p>Product</p>
          <p>Concept</p>
          <p>Partners</p>
          <button>Try now</button>
        </div>
      </nav>

      <div ref={containerRef} style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%" }} />

      <footer className="water-footer">
        <h1>Expanding perspectives with serene and boundless possibilities</h1>

        <div className="footer-links">
          <p>Sign Up</p>
          <p>Log In</p>
        </div>
      </footer>
    </section>
  )
}

