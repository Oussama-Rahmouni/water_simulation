"use client"

import { useEffect, useRef } from "react"
import * as THREE from "three"

// Smoke simulation shaders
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
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x*34.0)+1.0)*x); }

float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
    vec2 i  = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
    m = m*m;
    m = m*m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
    vec3 g;
    g.x  = a0.x  * x0.x  + h.x  * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
}

void main() {
    vec2 uv = vUv;
    
    if (frame == 0) {
        gl_FragColor = vec4(0.0);
        return;
    }
    
    vec4 data = texture2D(textureA, uv);
    float density = data.x;
    float temperature = data.y;
    vec2 velocity = data.zw;
    
    // Add smoke sources at the bottom
    if (uv.y < 0.1) {
        float sourcePattern = 0.5 + 0.5 * snoise(vec2(uv.x * 10.0, time * 0.2));
        if (sourcePattern > 0.7 && mod(time, 3.0) < 2.0) {
            density += 0.05;
            temperature += 0.02;
        }
    }
    
    // Mouse interaction
    vec2 mouseUV = mouse / resolution;
    if (mouse.x > 0.0) {
        float dist = distance(uv, mouseUV);
        if (dist < 0.05) {
            // Push smoke away from mouse
            vec2 dir = normalize(uv - mouseUV);
            velocity += dir * 0.01 * (1.0 - dist / 0.05);
            
            // Add some heat
            temperature += 0.05 * (1.0 - dist / 0.05);
        }
    }
    
    // Diffusion
    vec2 texelSize = 1.0 / resolution;
    float d_up = texture2D(textureA, uv + vec2(0.0, texelSize.y)).x;
    float d_down = texture2D(textureA, uv - vec2(0.0, texelSize.y)).x;
    float d_right = texture2D(textureA, uv + vec2(texelSize.x, 0.0)).x;
    float d_left = texture2D(textureA, uv - vec2(texelSize.x, 0.0)).x;
    
    density = mix(density, (d_up + d_down + d_right + d_left) / 4.0, 0.1);
    
    // Advection
    vec2 prevPos = uv - velocity * texelSize * 10.0;
    if (prevPos.x > 0.0 && prevPos.x < 1.0 && prevPos.y > 0.0 && prevPos.y < 1.0) {
        vec4 prevData = texture2D(textureA, prevPos);
        density = mix(density, prevData.x, 0.9);
    }
    
    // Buoyancy - smoke rises based on temperature
    velocity.y += temperature * 0.001;
    
    // Add some noise for turbulence
    float noiseScale = 5.0;
    float noiseTime = time * 0.1;
    float turbulence = snoise(vec2(uv.x * noiseScale + noiseTime, uv.y * noiseScale + noiseTime)) * 0.002;
    velocity.x += turbulence;
    
    // Velocity damping
    velocity *= 0.99;
    
    // Temperature cooling
    temperature *= 0.995;
    
    // Density dissipation
    density *= 0.997;
    
    // Clamp values
    density = clamp(density, 0.0, 1.0);
    temperature = clamp(temperature, 0.0, 1.0);
    
    gl_FragColor = vec4(density, temperature, velocity);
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
    float density = data.x;
    float temperature = data.y;
    
    // Base color from the background texture
    vec4 bgColor = texture2D(textureB, vUv);
    
    // Smoke color gradient
    vec3 coolSmoke = vec3(0.7, 0.7, 0.7); // Gray
    vec3 warmSmoke = vec3(0.8, 0.8, 0.8); // Light gray
    vec3 hotSmoke = vec3(0.9, 0.9, 0.9);  // Almost white
    
    vec3 smokeColor = mix(coolSmoke, warmSmoke, temperature);
    smokeColor = mix(smokeColor, hotSmoke, temperature * temperature);
    
    // Combine with background
    vec3 finalColor = mix(bgColor.rgb, smokeColor, density * 0.8);
    
    gl_FragColor = vec4(finalColor, density > 0.01 ? min(density * 1.5, 1.0) : 0.0);
}
`

interface SmokeSimulationProps {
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

export default function SmokeSimulation({ text = "Smoke" }: SmokeSimulationProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const animationRef = useRef<number | null>(null)
  const webGLSupportedRef = useRef<boolean>(true)

  // Smoke simulation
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
      ctx.fillStyle = "#222222"
      ctx.fillRect(0, 0, width, height)

      // Responsive font size based on screen width
      const fontSize = Math.min(width / 6, 250 * window.devicePixelRatio)
      ctx.fillStyle = "#111111"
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
        ctx.fillStyle = "#222222"
        ctx.fillRect(0, 0, newWidth, newHeight)

        // Responsive font size based on screen width
        const newFontSize = Math.min(newWidth / 6, 250 * window.devicePixelRatio)
        ctx.fillStyle = "#111111"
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

  return <div className="relative w-full h-full bg-gray-800" ref={containerRef}></div>
}

