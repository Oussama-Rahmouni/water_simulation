"use client"

import { useEffect, useRef } from "react"
import * as THREE from "three"

// Fluid simulation shaders
const simulationVertexShader = `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const simulationFragmentShader = `
uniform sampler2D textureA;
uniform sampler2D velocityTexture;
uniform vec2 mouse;
uniform vec2 prevMouse;
uniform vec2 resolution;
uniform float time;
uniform int frame;
varying vec2 vUv;

void main() {
    vec2 uv = vUv;
    vec2 texelSize = 1.0 / resolution;
    
    if (frame == 0) {
        gl_FragColor = vec4(0.0);
        return;
    }
    
    // Get current velocity
    vec2 velocity = texture2D(velocityTexture, uv).xy;
    
    // Mouse interaction
    if (mouse.x > 0.0) {
        vec2 mouseVelocity = mouse - prevMouse;
        float mouseDistance = distance(uv, mouse / resolution);
        float mouseInfluence = exp(-mouseDistance * 10.0);
        
        if (mouseDistance < 0.1) {
            velocity += mouseVelocity * 0.5 * mouseInfluence;
        }
    }
    
    // Advection
    vec2 pos = uv - velocity * texelSize;
    vec4 advected = texture2D(textureA, pos);
    
    // Diffusion
    vec4 left = texture2D(textureA, uv - vec2(texelSize.x, 0.0));
    vec4 right = texture2D(textureA, uv + vec2(texelSize.x, 0.0));
    vec4 top = texture2D(textureA, uv + vec2(0.0, texelSize.y));
    vec4 bottom = texture2D(textureA, uv - vec2(0.0, texelSize.y));
    
    vec4 diffused = (left + right + top + bottom) * 0.25;
    
    // Combine advection and diffusion
    vec4 result = mix(advected, diffused, 0.01);
    
    // Add dye based on velocity magnitude
    float speed = length(velocity);
    vec3 dye = vec3(0.1, 0.3, 0.6) * speed * 2.0;
    result.rgb += dye * 0.01;
    
    // Dissipation
    result *= 0.998;
    
    gl_FragColor = result;
}
`

const velocityVertexShader = `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const velocityFragmentShader = `
uniform sampler2D velocityTexture;
uniform vec2 mouse;
uniform vec2 prevMouse;
uniform vec2 resolution;
uniform float time;
uniform int frame;
varying vec2 vUv;

void main() {
    vec2 uv = vUv;
    vec2 texelSize = 1.0 / resolution;
    
    if (frame == 0) {
        gl_FragColor = vec4(0.0);
        return;
    }
    
    // Get current velocity
    vec2 velocity = texture2D(velocityTexture, uv).xy;
    
    // Mouse interaction
    if (mouse.x > 0.0) {
        vec2 mouseVelocity = mouse - prevMouse;
        float mouseDistance = distance(uv, mouse / resolution);
        float mouseInfluence = exp(-mouseDistance * 10.0);
        
        if (mouseDistance < 0.1) {
            velocity += mouseVelocity * 0.5 * mouseInfluence;
        }
    }
    
    // Self-advection
    vec2 pos = uv - velocity * texelSize;
    vec2 advected = texture2D(velocityTexture, pos).xy;
    
    // Diffusion
    vec2 left = texture2D(velocityTexture, uv - vec2(texelSize.x, 0.0)).xy;
    vec2 right = texture2D(velocityTexture, uv + vec2(texelSize.x, 0.0)).xy;
    vec2 top = texture2D(velocityTexture, uv + vec2(0.0, texelSize.y)).xy;
    vec2 bottom = texture2D(velocityTexture, uv - vec2(0.0, texelSize.y)).xy;
    
    vec2 diffused = (left + right + top + bottom) * 0.25;
    
    // Combine advection and diffusion
    velocity = mix(advected, diffused, 0.01);
    
    // Dissipation
    velocity *= 0.99;
    
    gl_FragColor = vec4(velocity, 0.0, 1.0);
}
`

const renderVertexShader = `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const renderFragmentShader = `
uniform sampler2D textureA;
uniform sampler2D textureB;
varying vec2 vUv;

void main() {
    vec4 fluid = texture2D(textureA, vUv);
    vec4 background = texture2D(textureB, vUv);
    
    // Create a cool fluid effect
    vec3 fluidColor = fluid.rgb * 2.0;
    
    // Mix with background
    vec3 finalColor = mix(background.rgb, fluidColor, min(fluid.r * 2.0, 0.8));
    
    gl_FragColor = vec4(finalColor, 1.0);
}
`

interface FluidSimulationProps {
  text?: string
}

// Throttle implementation for performance
const throttle = (func: Function, limit: number) => {
  let inThrottle: boolean
  return function (this: any, ...args: any[]) {
    if (!inThrottle) {
      func.apply(this, args)
      inThrottle = true
      setTimeout(() => (inThrottle = false), limit)
    }
  }
}

export default function FluidSimulation({ text = "Fluid" }: FluidSimulationProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const animationRef = useRef<number | null>(null)
  const webGLSupportedRef = useRef<boolean>(true)
  const mouseRef = useRef<THREE.Vector2>(new THREE.Vector2(0, 0))
  const prevMouseRef = useRef<THREE.Vector2>(new THREE.Vector2(0, 0))

  // Fluid simulation
  useEffect(() => {
    if (!containerRef.current) return

    // Check WebGL support
    try {
      const canvas = document.createElement("canvas")
      const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl")
      if (!gl) {
        console.warn("WebGL not supported")
        webGLSupportedRef.current = false
        return
      }
    } catch (e) {
      console.error("Error checking WebGL support:", e)
      webGLSupportedRef.current = false
      return
    }

    const isMobile = window.innerWidth < 768
    const pixelRatio = isMobile ? 1 : Math.min(window.devicePixelRatio, 2)

    // Initialize Three.js scene
    const scene = new THREE.Scene()
    const simScene = new THREE.Scene()
    const velocityScene = new THREE.Scene()
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
    })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(window.innerWidth, window.innerHeight)
    containerRef.current.appendChild(renderer.domElement)
    canvasRef.current = renderer.domElement
    rendererRef.current = renderer

    const mouse = mouseRef.current
    const prevMouse = prevMouseRef.current
    let frame = 0

    const width = window.innerWidth * pixelRatio
    const height = window.innerHeight * pixelRatio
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
    let velocityA = new THREE.WebGLRenderTarget(width, height, options)
    let velocityB = new THREE.WebGLRenderTarget(width, height, options)

    const simMaterial = new THREE.ShaderMaterial({
      uniforms: {
        textureA: { value: null },
        velocityTexture: { value: null },
        mouse: { value: mouse },
        prevMouse: { value: prevMouse },
        resolution: { value: new THREE.Vector2(width, height) },
        time: { value: 0 },
        frame: { value: 0 },
      },
      vertexShader: simulationVertexShader,
      fragmentShader: simulationFragmentShader,
    })

    const velocityMaterial = new THREE.ShaderMaterial({
      uniforms: {
        velocityTexture: { value: null },
        mouse: { value: mouse },
        prevMouse: { value: prevMouse },
        resolution: { value: new THREE.Vector2(width, height) },
        time: { value: 0 },
        frame: { value: 0 },
      },
      vertexShader: velocityVertexShader,
      fragmentShader: velocityFragmentShader,
    })

    const renderMaterial = new THREE.ShaderMaterial({
      uniforms: {
        textureA: { value: null },
        textureB: { value: null },
      },
      vertexShader: renderVertexShader,
      fragmentShader: renderFragmentShader,
    })

    const plane = new THREE.PlaneGeometry(2, 2)
    const simQuad = new THREE.Mesh(plane, simMaterial)
    const velocityQuad = new THREE.Mesh(plane, velocityMaterial)
    const renderQuad = new THREE.Mesh(plane, renderMaterial)

    simScene.add(simQuad)
    velocityScene.add(velocityQuad)
    scene.add(renderQuad)

    // Create text texture
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext("2d", { alpha: true })

    if (ctx) {
      ctx.fillStyle = "#000033"
      ctx.fillRect(0, 0, width, height)

      // Responsive font size based on screen width
      const fontSize = Math.min(width / 6, 250 * window.devicePixelRatio)
      ctx.fillStyle = "#000055"
      ctx.font = `bold ${fontSize}px system-ui, sans-serif`
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"
      ctx.fillText(text, width / 2, height / 2)
    }

    const textTexture = new THREE.CanvasTexture(canvas)
    textTexture.minFilter = THREE.LinearFilter
    textTexture.magFilter = THREE.LinearFilter
    textTexture.format = THREE.RGBAFormat

    // Handle window resize
    const handleResize = () => {
      if (!rendererRef.current) return

      const isMobile = window.innerWidth < 768
      const pixelRatio = isMobile ? 1 : Math.min(window.devicePixelRatio, 2)
      const newWidth = window.innerWidth * pixelRatio
      const newHeight = window.innerHeight * pixelRatio

      rendererRef.current.setSize(window.innerWidth, window.innerHeight)
      rendererRef.current.setPixelRatio(pixelRatio)
      rtA.setSize(newWidth, newHeight)
      rtB.setSize(newWidth, newHeight)
      velocityA.setSize(newWidth, newHeight)
      velocityB.setSize(newWidth, newHeight)
      simMaterial.uniforms.resolution.value.set(newWidth, newHeight)
      velocityMaterial.uniforms.resolution.value.set(newWidth, newHeight)

      canvas.width = newWidth
      canvas.height = newHeight

      if (ctx) {
        ctx.fillStyle = "#000033"
        ctx.fillRect(0, 0, newWidth, newHeight)

        // Responsive font size based on screen width
        const newFontSize = Math.min(newWidth / 6, 250 * window.devicePixelRatio)
        ctx.fillStyle = "#000055"
        ctx.font = `bold ${newFontSize}px system-ui, sans-serif`
        ctx.textAlign = "center"
        ctx.textBaseline = "middle"
        ctx.fillText(text, newWidth / 2, newHeight / 2)
      }

      textTexture.needsUpdate = true
    }

    // Handle mouse/touch events
    const handleMouseMove = throttle((e: MouseEvent) => {
      prevMouse.copy(mouse)
      mouse.x = e.clientX * pixelRatio
      mouse.y = (window.innerHeight - e.clientY) * pixelRatio
    }, 16) // ~60fps

    const handleTouchMove = throttle((e: TouchEvent) => {
      if (e.touches.length > 0) {
        prevMouse.copy(mouse)
        mouse.x = e.touches[0].clientX * pixelRatio
        mouse.y = (window.innerHeight - e.touches[0].clientY) * pixelRatio
      }
    }, 16) // ~60fps

    const handleMouseLeave = () => {
      prevMouse.set(0, 0)
      mouse.set(0, 0)
    }

    // Add event listeners
    window.addEventListener("resize", handleResize)
    canvasRef.current.addEventListener("mousemove", handleMouseMove as EventListener)
    canvasRef.current.addEventListener("touchmove", handleTouchMove as EventListener)
    canvasRef.current.addEventListener("mouseleave", handleMouseLeave)
    canvasRef.current.addEventListener("touchend", handleMouseLeave)

    // Animation loop
    const animate = () => {
      if (!rendererRef.current) return

      const time = performance.now() / 1000

      // Update velocity field
      velocityMaterial.uniforms.frame.value = frame
      velocityMaterial.uniforms.time.value = time
      velocityMaterial.uniforms.velocityTexture.value = velocityA.texture
      rendererRef.current.setRenderTarget(velocityB)
      rendererRef.current.render(velocityScene, camera)

      // Update fluid simulation
      simMaterial.uniforms.frame.value = frame++
      simMaterial.uniforms.time.value = time
      simMaterial.uniforms.textureA.value = rtA.texture
      simMaterial.uniforms.velocityTexture.value = velocityB.texture
      rendererRef.current.setRenderTarget(rtB)
      rendererRef.current.render(simScene, camera)

      // Render to screen
      renderMaterial.uniforms.textureA.value = rtB.texture
      renderMaterial.uniforms.textureB.value = textTexture
      rendererRef.current.setRenderTarget(null)
      rendererRef.current.render(scene, camera)

      // Swap buffers
      const tempRt = rtA
      rtA = rtB
      rtB = tempRt

      const tempVel = velocityA
      velocityA = velocityB
      velocityB = tempVel

      animationRef.current = requestAnimationFrame(animate)
    }

    animate()

    // Cleanup function
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }

      window.removeEventListener("resize", handleResize)
      if (canvasRef.current) {
        canvasRef.current.removeEventListener("mousemove", handleMouseMove as EventListener)
        canvasRef.current.removeEventListener("touchmove", handleTouchMove as EventListener)
        canvasRef.current.removeEventListener("mouseleave", handleMouseLeave)
        canvasRef.current.removeEventListener("touchend", handleMouseLeave)
      }

      if (rendererRef.current) {
        rendererRef.current.dispose()
      }

      rtA.dispose()
      rtB.dispose()
      velocityA.dispose()
      velocityB.dispose()
      simMaterial.dispose()
      velocityMaterial.dispose()
      renderMaterial.dispose()
      plane.dispose()
      textTexture.dispose()
    }
  }, [text])

  return <div className="relative w-full h-full bg-blue-950" ref={containerRef}></div>
}

