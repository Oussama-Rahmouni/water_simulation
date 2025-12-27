"use client"

import { useEffect, useRef, useState } from "react"
import * as THREE from "three"

// Enhanced water simulation shaders with more features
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
uniform vec3 colorA;
uniform vec3 colorB;
varying vec2 vUv;

const float delta = 1.6;  // Increased for more dynamic waves

// Noise function for more natural waves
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
    
    // Enhanced wave equation
    pVel += delta * (-2.0 * pressure + p_right + p_left) / 4.0;
    pVel += delta * (-2.0 * pressure + p_up + p_down) / 4.0;
    
    pressure += delta * pVel;
    
    // Add some natural wave motion
    float noiseScale = 3.0;
    float noiseTime = time * 0.2;
    float naturalWaves = snoise(vec2(uv.x * noiseScale + noiseTime, uv.y * noiseScale + noiseTime * 0.7)) * 0.003;
    pressure += naturalWaves;
    
    // Damping
    pVel -= 0.004 * delta * pressure;
    pVel *= 1.0 - 0.002 * delta;
    pressure *= 0.999;
    
    // Mouse interaction with improved ripple effect
    vec2 mouseUV = mouse / resolution;
    if(mouse.x > 0.0) {
        float dist = distance(uv, mouseUV);
        if(dist <= 0.03) {  // Smaller radius for more precise ripples
            float strength = 2.5 * (1.0 - dist / 0.03);  // Increased intensity
            pressure += strength * sin(dist * 150.0); // Add ripple pattern
        }
    }
    
    // Add occasional random ripples for more liveliness
    if (mod(time, 5.0) < 0.1) {
        vec2 randomPos = vec2(
            0.2 + 0.6 * sin(time * 0.37), 
            0.2 + 0.6 * cos(time * 0.53)
        );
        float randomDist = distance(uv, randomPos);
        if (randomDist < 0.02) {
            pressure += 0.5 * (1.0 - randomDist / 0.02);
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
uniform vec3 colorA;
uniform vec3 colorB;
uniform float time;
varying vec2 vUv;

void main() {
    vec4 data = texture2D(textureA, vUv);
    
    // Enhanced distortion with more dynamic range
    vec2 distortion = 0.4 * data.zw;
    vec4 color = texture2D(textureB, vUv + distortion);
    
    // Enhanced lighting with more realistic water properties
    vec3 normal = normalize(vec3(-data.z * 2.5, 0.8, -data.w * 2.5));
    vec3 lightDir = normalize(vec3(-3.0, 10.0, 5.0));
    
    // Fresnel effect for more realistic water
    float fresnel = pow(1.0 - max(0.0, dot(normal, vec3(0.0, 0.0, 1.0))), 3.0);
    
    // Specular highlights
    float specular = pow(max(0.0, dot(reflect(-lightDir, normal), vec3(0.0, 0.0, -1.0))), 60.0) * 1.8;
    
    // Add color tint to the water
    vec3 waterColor = mix(colorA, colorB, fresnel * 0.5 + 0.5);
    
    // Combine everything
    vec3 finalColor = mix(color.rgb, waterColor, 0.2) + specular * vec3(1.0);
    
    // Add subtle color variations based on time
    float colorShift = sin(time * 0.2) * 0.1 + 0.9;
    finalColor *= colorShift;
    
    gl_FragColor = vec4(finalColor, 1.0);
}
`

interface EnhancedWaterEffectProps {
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

export default function EnhancedWaterEffect({ text = "Ripples" }: EnhancedWaterEffectProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const animationRef = useRef<number | null>(null)
  const webGLSupportedRef = useRef<boolean>(true)
  const [colorScheme, setColorScheme] = useState<number>(0)

  // Color schemes
  const colorSchemes = [
    { colorA: new THREE.Vector3(0.0, 0.4, 0.8), colorB: new THREE.Vector3(0.0, 0.2, 0.6) }, // Blue
    { colorA: new THREE.Vector3(0.0, 0.6, 0.4), colorB: new THREE.Vector3(0.0, 0.4, 0.2) }, // Teal
    { colorA: new THREE.Vector3(0.5, 0.0, 0.5), colorB: new THREE.Vector3(0.3, 0.0, 0.3) }, // Purple
    { colorA: new THREE.Vector3(0.8, 0.3, 0.0), colorB: new THREE.Vector3(0.6, 0.2, 0.0) }, // Orange
    { colorA: new THREE.Vector3(0.0, 0.5, 0.3), colorB: new THREE.Vector3(0.0, 0.3, 0.1) }, // Green
  ]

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
        colorA: { value: colorSchemes[colorScheme].colorA },
        colorB: { value: colorSchemes[colorScheme].colorB },
      },
      vertexShader: simulationVertexShader,
      fragmentShader: simulationFragmentShader,
    })

    const renderMaterial = new THREE.ShaderMaterial({
      uniforms: {
        textureA: { value: null },
        textureB: { value: null },
        colorA: { value: colorSchemes[colorScheme].colorA },
        colorB: { value: colorSchemes[colorScheme].colorB },
        time: { value: 0 },
      },
      vertexShader: renderVertexShader,
      fragmentShader: renderFragmentShader,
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
      // Create gradient background
      const gradient = ctx.createLinearGradient(0, 0, width, height)
      gradient.addColorStop(0, "#001030")
      gradient.addColorStop(1, "#002050")
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, width, height)

      // Add some subtle patterns
      ctx.fillStyle = "rgba(255, 255, 255, 0.03)"
      for (let i = 0; i < 20; i++) {
        const x = Math.random() * width
        const y = Math.random() * height
        const radius = Math.random() * 100 + 50
        ctx.beginPath()
        ctx.arc(x, y, radius, 0, Math.PI * 2)
        ctx.fill()
      }

      // Responsive font size based on screen width
      const fontSize = Math.min(width / 6, 250 * window.devicePixelRatio)
      ctx.fillStyle = "#FFFFFF"
      ctx.font = `bold ${fontSize}px system-ui, sans-serif`
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"
      ctx.fillText(text, width / 2, height / 2)

      // Add subtle glow
      ctx.shadowColor = "#4DB6FF"
      ctx.shadowBlur = 20
      ctx.fillStyle = "rgba(77, 182, 255, 0.3)"
      ctx.fillText(text, width / 2, height / 2)
      ctx.shadowBlur = 0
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
        // Recreate gradient background
        const gradient = ctx.createLinearGradient(0, 0, newWidth, newHeight)
        gradient.addColorStop(0, "#001030")
        gradient.addColorStop(1, "#002050")
        ctx.fillStyle = gradient
        ctx.fillRect(0, 0, newWidth, newHeight)

        // Add some subtle patterns
        ctx.fillStyle = "rgba(255, 255, 255, 0.03)"
        for (let i = 0; i < 20; i++) {
          const x = Math.random() * newWidth
          const y = Math.random() * newHeight
          const radius = Math.random() * 100 + 50
          ctx.beginPath()
          ctx.arc(x, y, radius, 0, Math.PI * 2)
          ctx.fill()
        }

        // Responsive font size based on screen width
        const newFontSize = Math.min(newWidth / 6, 250 * window.devicePixelRatio)
        ctx.fillStyle = "#FFFFFF"
        ctx.font = `bold ${newFontSize}px system-ui, sans-serif`
        ctx.textAlign = "center"
        ctx.textBaseline = "middle"
        ctx.fillText(text, newWidth / 2, newHeight / 2)

        // Add subtle glow
        ctx.shadowColor = "#4DB6FF"
        ctx.shadowBlur = 20
        ctx.fillStyle = "rgba(77, 182, 255, 0.3)"
        ctx.fillText(text, newWidth / 2, newHeight / 2)
        ctx.shadowBlur = 0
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

    // Handle color scheme change on click
    const handleClick = () => {
      const newColorScheme = (colorScheme + 1) % colorSchemes.length
      setColorScheme(newColorScheme)

      simMaterial.uniforms.colorA.value = colorSchemes[newColorScheme].colorA
      simMaterial.uniforms.colorB.value = colorSchemes[newColorScheme].colorB
      renderMaterial.uniforms.colorA.value = colorSchemes[newColorScheme].colorA
      renderMaterial.uniforms.colorB.value = colorSchemes[newColorScheme].colorB
    }

    // Add event listeners
    window.addEventListener("resize", handleResize)
    canvasRef.current.addEventListener("mousemove", handleMouseMove as EventListener)
    canvasRef.current.addEventListener("touchmove", handleTouchMove as EventListener)
    canvasRef.current.addEventListener("mouseleave", handleMouseLeave)
    canvasRef.current.addEventListener("touchend", handleMouseLeave)
    canvasRef.current.addEventListener("click", handleClick)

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

      const time = performance.now() / 1000

      simMaterial.uniforms.frame.value = frame++
      simMaterial.uniforms.time.value = time

      simMaterial.uniforms.textureA.value = rtA.texture
      rendererRef.current.setRenderTarget(rtB)
      rendererRef.current.render(simScene, camera)

      renderMaterial.uniforms.textureA.value = rtB.texture
      renderMaterial  camera)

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
        canvasRef.current.removeEventListener("click", handleClick)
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
  }, [text, colorScheme])

  return (
    <div className="relative w-full h-full bg-blue-900" ref={containerRef}>
      <div className="absolute top-4 right-4 z-10 text-white text-sm bg-black/30 px-3 py-1 rounded-full backdrop-blur-sm">
        Click anywhere to change colors
      </div>
    </div>
  )
}

