"use client"

import { useEffect, useRef } from "react"
import * as THREE from "three"

interface AuroraEffectProps {
  text?: string
}

export default function AuroraEffect({ text = "Aurora" }: AuroraEffectProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const animationRef = useRef<number | null>(null)

  useEffect(() => {
    if (!containerRef.current) return

    // Check WebGL support
    try {
      const canvas = document.createElement("canvas")
      const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl")
      if (!gl) {
        console.warn("WebGL not supported")
        return
      }
    } catch (e) {
      console.error("Error checking WebGL support:", e)
      return
    }

    // Setup
    const scene = new THREE.Scene()
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setSize(window.innerWidth, window.innerHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    containerRef.current.appendChild(renderer.domElement)
    canvasRef.current = renderer.domElement
    rendererRef.current = renderer

    // Create text texture
    const textCanvas = document.createElement("canvas")
    textCanvas.width = 1024
    textCanvas.height = 1024
    const textCtx = textCanvas.getContext("2d")

    if (textCtx) {
      textCtx.fillStyle = "#000000"
      textCtx.fillRect(0, 0, textCanvas.width, textCanvas.height)

      // Add stars
      for (let i = 0; i < 500; i++) {
        const x = Math.random() * textCanvas.width
        const y = Math.random() * textCanvas.height
        const radius = Math.random() * 1.5
        const opacity = Math.random() * 0.8 + 0.2

        textCtx.beginPath()
        textCtx.arc(x, y, radius, 0, Math.PI * 2)
        textCtx.fillStyle = `rgba(255, 255, 255, ${opacity})`
        textCtx.fill()
      }

      // Add text
      textCtx.font = "bold 120px system-ui, sans-serif"
      textCtx.textAlign = "center"
      textCtx.textBaseline = "middle"

      // Text glow
      textCtx.shadowColor = "#88CCFF"
      textCtx.shadowBlur = 30
      textCtx.fillStyle = "#FFFFFF"
      textCtx.fillText(text, textCanvas.width / 2, textCanvas.height / 2)
      textCtx.shadowBlur = 0
    }

    const textTexture = new THREE.CanvasTexture(textCanvas)
    textTexture.minFilter = THREE.LinearFilter
    textTexture.magFilter = THREE.LinearFilter

    // Aurora shader
    const auroraMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
        uMouse: { value: new THREE.Vector2(0.5, 0.5) },
        uTextTexture: { value: textTexture },
        uColorA: { value: new THREE.Color("#1a2980") },
        uColorB: { value: new THREE.Color("#26d0ce") },
        uColorC: { value: new THREE.Color("#20bf55") },
      },
      vertexShader: `
        varying vec2 vUv;
        
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec2 uResolution;
        uniform vec2 uMouse;
        uniform sampler2D uTextTexture;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform vec3 uColorC;
        
        varying vec2 vUv;
        
        // Simplex 2D noise
        vec3 permute(vec3 x) { return mod(((x*34.0)+1.0)*x, 289.0); }
        
        float snoise(vec2 v) {
          const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                   -0.577350269189626, 0.024390243902439);
          vec2 i  = floor(v + dot(v, C.yy));
          vec2 x0 = v -   i + dot(i, C.xx);
          vec2 i1;
          i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
          vec4 x12 = x0.xyxy + C.xxzz;
          x12.xy -= i1;
          i = mod(i, 289.0);
          vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 ))
          + i.x + vec3(0.0, i1.x, 1.0 ));
          vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy),
            dot(x12.zw,x12.zw)), 0.0);
          m = m*m;
          m = m*m;
          vec3 x = 2.0 * fract(p * C.www) - 1.0;
          vec3 h = abs(x) - 0.5;
          vec3 ox = floor(x + 0.5);
          vec3 a0 = x - ox;
          m *= 1.79284291400159 - 0.85373472095314 * ( a0*a0 + h*h );
          vec3 g;
          g.x  = a0.x  * x0.x  + h.x  * x0.y;
          g.yz = a0.yz * x12.xz + h.yz * x12.yw;
          return 130.0 * dot(m, g);
        }
        
        // Aurora effect
        vec3 aurora(vec2 uv, float time) {
          // Create multiple layers of waves
          float wave1 = snoise(vec2(uv.x * 2.0, time * 0.1)) * 0.5 + 0.5;
          float wave2 = snoise(vec2(uv.x * 5.0, time * 0.2 + 10.0)) * 0.5 + 0.5;
          float wave3 = snoise(vec2(uv.x * 10.0, time * 0.3 + 20.0)) * 0.5 + 0.5;
          
          // Combine waves
          float waves = wave1 * 0.6 + wave2 * 0.3 + wave3 * 0.1;
          
          // Create vertical gradient
          float gradient = 1.0 - pow(uv.y, 2.0);
          
          // Combine waves and gradient
          float mask = waves * gradient;
          
          // Create vertical bands
          float bands = pow(mask, 3.0) * 5.0;
          
          // Create color gradient based on height
          vec3 color;
          if (uv.y < 0.3) {
            color = mix(uColorA, uColorB, uv.y / 0.3);
          } else {
            color = mix(uColorB, uColorC, (uv.y - 0.3) / 0.7);
          }
          
          // Apply bands and fade out at top
          return color * bands * (1.0 - smoothstep(0.5, 1.0, uv.y));
        }
        
        void main() {
          vec2 uv = vUv;
          vec2 ratio = uResolution / min(uResolution.x, uResolution.y);
          vec2 scaledUv = (uv - 0.5) * ratio + 0.5;
          
          // Create night sky background
          vec3 backgroundColor = vec3(0.0, 0.02, 0.05);
          
          // Add stars from texture
          vec4 textSample = texture2D(uTextTexture, uv);
          backgroundColor += textSample.rgb * 0.5;
          
          // Create aurora effect
          vec3 auroraColor = aurora(scaledUv, uTime);
          
          // Mouse interaction - create brighter aurora near mouse
          float mouseDistance = distance(scaledUv, uMouse);
          float mouseInfluence = smoothstep(0.4, 0.0, mouseDistance);
          auroraColor *= 1.0 + mouseInfluence * 2.0;
          
          // Combine background and aurora
          vec3 finalColor = backgroundColor + auroraColor;
          
          // Add text
          finalColor = mix(finalColor, vec3(1.0), textSample.r * 0.8);
          
          // Add subtle glow to text
          float textGlow = smoothstep(0.0, 0.1, textSample.r) * 0.5;
          finalColor += vec3(0.3, 0.6, 1.0) * textGlow;
          
          gl_FragColor = vec4(finalColor, 1.0);
        }
      `,
    })

    const plane = new THREE.PlaneGeometry(2, 2)
    const mesh = new THREE.Mesh(plane, auroraMaterial)
    scene.add(mesh)

    // Mouse interaction
    const mouse = new THREE.Vector2(0.5, 0.5)

    const handleMouseMove = (event: MouseEvent) => {
      mouse.x = event.clientX / window.innerWidth
      mouse.y = 1.0 - event.clientY / window.innerHeight
    }

    const handleTouchMove = (event: TouchEvent) => {
      if (event.touches.length > 0) {
        mouse.x = event.touches[0].clientX / window.innerWidth
        mouse.y = 1.0 - event.touches[0].clientY / window.innerHeight
      }
    }

    // Handle window resize
    const handleResize = () => {
      if (!rendererRef.current) return

      const width = window.innerWidth
      const height = window.innerHeight

      rendererRef.current.setSize(width, height)
      auroraMaterial.uniforms.uResolution.value.set(width, height)
    }

    // Add event listeners
    window.addEventListener("resize", handleResize)
    window.addEventListener("mousemove", handleMouseMove)
    window.addEventListener("touchmove", handleTouchMove)

    // Animation loop
    const animate = () => {
      const time = performance.now() * 0.001

      // Update uniforms
      auroraMaterial.uniforms.uTime.value = time
      auroraMaterial.uniforms.uMouse.value.copy(mouse)

      // Render
      rendererRef.current?.render(scene, camera)

      animationRef.current = requestAnimationFrame(animate)
    }

    animate()

    // Cleanup
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }

      window.removeEventListener("resize", handleResize)
      window.removeEventListener("mousemove", handleMouseMove)
      window.removeEventListener("touchmove", handleTouchMove)

      plane.dispose()
      auroraMaterial.dispose()
      textTexture.dispose()

      if (rendererRef.current) {
        rendererRef.current.dispose()
      }
    }
  }, [text])

  return <div className="relative w-full h-full bg-black" ref={containerRef}></div>
}

