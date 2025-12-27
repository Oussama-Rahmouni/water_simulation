"use client"

import { useEffect, useRef } from "react"
import * as THREE from "three"

// Fire simulation shaders
const simulationVertexShader = `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const simulationFragmentShader = `
uniform sampler2D textureA;
uniform vec2 mouse;
uniform vec2 resolution;
uniform float time;
uniform int frame;
varying vec2 vUv;

// Noise function
vec2 hash(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
}

float noise(vec2 p) {
    const float K1 = 0.366025404;
    const float K2 = 0.211324865;
    
    vec2 i = floor(p + (p.x + p.y) * K1);
    vec2 a = p - i + (i.x + i.y) * K2;
    vec2 o = (a.x > a.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec2 b = a - o + K2;
    vec2 c = a - 1.0 + 2.0 * K2;
    
    vec3 h = max(0.5 - vec3(dot(a, a), dot(b, b), dot(c, c)), 0.0);
    vec3 n = h * h * h * h * vec3(dot(a, hash(i + 0.0)), dot(b, hash(i + o)), dot(c, hash(i + 1.0)));
    
    return dot(n, vec3(70.0));
}

void main() {
    vec2 uv = vUv;
    
    if (frame == 0) {
        gl_FragColor = vec4(0.0);
        return;
    }
    
    vec4 data = texture2D(textureA, uv);
    float intensity = data.x;
    float temperature = data.y;
    
    // Add fuel at the bottom
    if (uv.y < 0.1) {
        float fuelPattern = noise(vec2(uv.x * 20.0, time * 0.5));
        intensity += 0.1 * max(0.0, fuelPattern);
        temperature += 0.05 * max(0.0, fuelPattern);
    }
    
    // Mouse interaction
    vec2 mouseUV = mouse / resolution;
    if (mouse.x > 0.0) {
        float dist = distance(uv, mouseUV);
        if (dist < 0.05) {
            intensity += 0.2 * (1.0 - dist / 0.05);
            temperature += 0.1 * (1.0 - dist / 0.05);
        }
    }
    
    // Diffusion and convection
    vec2 texelSize = 1.0 / resolution;
    float i_up = texture2D(textureA, uv + vec2(0.0, texelSize.y)).x;
    float i_down = texture2D(textureA, uv - vec2(0.0, texelSize.y)).x;
    float i_right = texture2D(textureA, uv + vec2(texelSize.x, 0.0)).x;
    float i_left = texture2D(textureA, uv - vec2(texelSize.x, 0.0)).x;
    
    // Diffusion
    intensity = mix(intensity, (i_up + i_down + i_right + i_left) / 4.0, 0.1);
    
    // Convection (fire rises)
    float upwardBias = 0.05;
    if (uv.y < 0.98) {
        float i_up_more = texture2D(textureA, uv + vec2(0.0, texelSize.y * 2.0)).x;
        intensity = mix(intensity, i_up_more, upwardBias);
    }
    
    // Add some noise for turbulence
    float turbulence = noise(vec2(uv.x * 10.0 + time * 0.1, uv.y * 10.0 + time * 0.2)) * 0.02;
    intensity += turbulence;
    
    // Cooling
    intensity *= 0.99;
    temperature *= 0.98;
    
    // Clamp values
    intensity = clamp(intensity, 0.0, 1.0);
    temperature = clamp(temperature, 0.0, 1.0);
    
    gl_FragColor = vec4(intensity, temperature, 0.0, 1.0);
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
uniform float time;
varying vec2 vUv;

void main() {
    vec4 data = texture2D(textureA, vUv);
    float intensity = data.x;
    float temperature = data.y;
    
    // Base color from the background texture
    vec4 bgColor = texture2D(textureB, vUv);
    
    // Fire color gradient based on temperature and intensity
    vec3 lowTemp = vec3(1.0, 0.5, 0.0); // Orange
    vec3 midTemp = vec3(1.0, 0.3, 0.0); // Darker orange
    vec3 highTemp = vec3(1.0, 0.9, 0.2); // Yellow
    
    vec3 fireColor = mix(lowTemp, midTemp, temperature);
    fireColor = mix(fireColor, highTemp, temperature * temperature);
    
    // Add some variation based on time
    float flicker = sin(vUv.y * 20.0 + time * 5.0) * 0.05;
    intensity *= (1.0 + flicker);
    
    // Combine with background
    vec3 finalColor = mix(bgColor.rgb, fireColor, intensity * intensity);
    
    // Add glow
    float glow = intensity * 0.5;
    finalColor += glow * vec3(1.0, 0.6, 0.2);
    
    gl_FragColor = vec4(finalColor, intensity > 0.05 ? intensity : 0.0);
}
`

interface FireSimulationProps {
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

export default function FireSimulation({ text = "Fire" }: FireSimulationProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const animationRef = useRef<number | null>(null)
  const webGLSupportedRef = useRef<boolean>(true)

  // Fire simulation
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

    const mouse = new THREE.Vector2()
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
        time: { value: 0 },
      },
      vertexShader: renderVertexShader,
      fragmentShader: renderFragmentShader,
      transparent: true,
    })

    const plane = new THREE.PlaneGeometry(2, 2)
    const simQuad = new THREE.Mesh(plane, simMaterial)
    const renderQuad = new THREE.Mesh(plane, renderMaterial)

    simScene.add(simQuad)
    scene.add(renderQuad)

    // Create text texture
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext("2d", { alpha: true })

    if (ctx) {
      ctx.fillStyle = "#000000"
      ctx.fillRect(0, 0, width, height)

      // Responsive font size based on screen width
      const fontSize = Math.min(width / 6, 250 * window.devicePixelRatio)
      ctx.fillStyle = "#333333"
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
      simMaterial.uniforms.resolution.value.set(newWidth, newHeight)

      canvas.width = newWidth
      canvas.height = newHeight

      if (ctx) {
        ctx.fillStyle = "#000000"
        ctx.fillRect(0, 0, newWidth, newHeight)

        // Responsive font size based on screen width
        const newFontSize = Math.min(newWidth / 6, 250 * window.devicePixelRatio)
        ctx.fillStyle = "#333333"
        ctx.font = `bold ${newFontSize}px system-ui, sans-serif`
        ctx.textAlign = "center"
        ctx.textBaseline = "middle"
        ctx.fillText(text, newWidth / 2, newHeight / 2)
      }

      textTexture.needsUpdate = true
    }

    // Handle mouse/touch events
    const handleMouseMove = throttle((e: MouseEvent) => {
      mouse.x = e.clientX * pixelRatio
      mouse.y = (window.innerHeight - e.clientY) * pixelRatio
    }, 16) // ~60fps

    const handleTouchMove = throttle((e: TouchEvent) => {
      if (e.touches.length > 0) {
        mouse.x = e.touches[0].clientX * pixelRatio
        mouse.y = (window.innerHeight - e.touches[0].clientY) * pixelRatio
      }
    }, 16) // ~60fps

    const handleMouseLeave = () => {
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

      simMaterial.uniforms.frame.value = frame++
      simMaterial.uniforms.time.value = time

      simMaterial.uniforms.textureA.value = rtA.texture
      rendererRef.current.setRenderTarget(rtB)
      rendererRef.current.render(simScene, camera)

      renderMaterial.uniforms.textureA.value = rtB.texture
      renderMaterial.uniforms.textureB.value = textTexture
      renderMaterial.uniforms.time.value = time
      rendererRef.current.setRenderTarget(null)
      rendererRef.current.render(scene, camera)

      const temp = rtA
      rtA = rtB
      rtB = temp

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
      simMaterial.dispose()
      renderMaterial.dispose()
      plane.dispose()
      textTexture.dispose()
    }
  }, [text])

  return <div className="relative w-full h-full bg-black" ref={containerRef}></div>
}

