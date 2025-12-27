"use client"

import { useEffect, useRef } from "react"
import * as THREE from "three"

// Import shaders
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

const float delta = 1.4;  

void main() {
    vec2 uv = vUv;
    if (frame == 0) {
        gl_FragColor = vec4(0.0);
        return;
    }
    
    vec4 data = texture2D(textureA, uv);
    float pressure = data.x;
    float pVel = data.y;
    
    vec2 texelSize = 1.0 / resolution;
    float p_right = texture2D(textureA, uv + vec2(texelSize.x, 0.0)).x;
    float p_left = texture2D(textureA, uv + vec2(-texelSize.x, 0.0)).x;
    float p_up = texture2D(textureA, uv + vec2(0.0, texelSize.y)).x;
    float p_down = texture2D(textureA, uv + vec2(0.0, -texelSize.y)).x;
    
    if (uv.x <= texelSize.x) p_left = p_right;
    if (uv.x >= 1.0 - texelSize.x) p_right = p_left;
    if (uv.y <= texelSize.y) p_down = p_up;
    if (uv.y >= 1.0 - texelSize.y) p_up = p_down;
    
    // Enhanced wave equation matching ShaderToy
    pVel += delta * (-2.0 * pressure + p_right + p_left) / 4.0;
    pVel += delta * (-2.0 * pressure + p_up + p_down) / 4.0;
    
    pressure += delta * pVel;
    
    pVel -= 0.005 * delta * pressure;
    
    pVel *= 1.0 - 0.002 * delta;
    pressure *= 0.999;
    
    vec2 mouseUV = mouse / resolution;
    if(mouse.x > 0.0) {
        float dist = distance(uv, mouseUV);
        if(dist <= 0.02) {  // Smaller radius for more precise ripples
            pressure += 2.0 * (1.0 - dist / 0.02);  // Increased intensity
        }
    }
    
    gl_FragColor = vec4(pressure, pVel, 
        (p_right - p_left) / 2.0, 
        (p_up - p_down) / 2.0);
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
    vec4 data = texture2D(textureA, vUv);
    
    vec2 distortion = 0.3 * data.zw;
    vec4 color = texture2D(textureB, vUv + distortion);
    
    vec3 normal = normalize(vec3(-data.z * 2.0, 0.5, -data.w * 2.0));
    vec3 lightDir = normalize(vec3(-3.0, 10.0, 3.0));
    float specular = pow(max(0.0, dot(normal, lightDir)), 60.0) * 1.5;
    
    gl_FragColor = color + vec4(specular);
}
`

interface WaterSimulationProps {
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

export default function WaterSimulation({ text = "Water" }: WaterSimulationProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const animationRef = useRef<number | null>(null)
  const webGLSupportedRef = useRef<boolean>(true)

  // Water simulation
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
      ctx.fillStyle = "#2986cc"
      ctx.fillRect(0, 0, width, height)

      // Responsive font size based on screen width
      const fontSize = Math.min(width / 6, 250 * window.devicePixelRatio)
      ctx.fillStyle = "#062b46"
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
        ctx.fillStyle = "#2986cc"
        ctx.fillRect(0, 0, newWidth, newHeight)

        // Responsive font size based on screen width
        const newFontSize = Math.min(newWidth / 6, 250 * window.devicePixelRatio)
        ctx.fillStyle = "#062b46"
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

    // Create random ripples for interactivity when no user input
    const createRandomRipple = () => {
      if (mouse.x === 0 && mouse.y === 0) {
        mouse.x = Math.random() * width
        mouse.y = Math.random() * height

        setTimeout(() => {
          mouse.set(0, 0)
        }, 100)
      }

      setTimeout(createRandomRipple, Math.random() * 3000 + 2000)
    }

    createRandomRipple()

    // Animation loop
    const animate = () => {
      if (!rendererRef.current) return

      simMaterial.uniforms.frame.value = frame++
      simMaterial.uniforms.time.value = performance.now() / 1000

      simMaterial.uniforms.textureA.value = rtA.texture
      rendererRef.current.setRenderTarget(rtB)
      rendererRef.current.render(simScene, camera)

      renderMaterial.uniforms.textureA.value = rtB.texture
      renderMaterial.uniforms.textureB.value = textTexture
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

  return <div className="relative w-full h-full bg-[#2986cc]" ref={containerRef}></div>
}

