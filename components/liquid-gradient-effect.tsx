"use client"

import { useEffect, useRef } from "react"
import * as THREE from "three"

interface LiquidGradientEffectProps {
  text?: string
}

export default function LiquidGradientEffect({ text = "Liquid" }: LiquidGradientEffectProps) {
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

      // Add text
      textCtx.font = "bold 120px system-ui, sans-serif"
      textCtx.textAlign = "center"
      textCtx.textBaseline = "middle"

      // Text glow
      textCtx.shadowColor = "#FFFFFF"
      textCtx.shadowBlur = 30
      textCtx.fillStyle = "#FFFFFF"
      textCtx.fillText(text, textCanvas.width / 2, textCanvas.height / 2)
      textCtx.shadowBlur = 0
    }

    const textTexture = new THREE.CanvasTexture(textCanvas)
    textTexture.minFilter = THREE.LinearFilter
    textTexture.magFilter = THREE.LinearFilter

    // Liquid gradient shader
    const liquidGradientMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
        uMouse: { value: new THREE.Vector2(0.5, 0.5) },
        uTextTexture: { value: textTexture },
        uColorA: { value: new THREE.Color("#ff00cc") },
        uColorB: { value: new THREE.Color("#3300ff") },
        uColorC: { value: new THREE.Color("#00ccff") },
        uColorD: { value: new THREE.Color("#ffcc00") },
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
        uniform vec3 uColorD;
        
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
        
        void main() {
          vec2 uv = vUv;
          vec2 ratio = uResolution / min(uResolution.x, uResolution.y);
          vec2 scaledUv = (uv - 0.5) * ratio + 0.5;
          
          // Create flowing liquid effect
          float time = uTime * 0.2;
          
          // Multiple layers of noise for more organic look
          float noise1 = snoise(vec2(scaledUv.x * 3.0 + time, scaledUv.y * 3.0 - time * 0.5)) * 0.5 + 0.5;
          float noise2 = snoise(vec2(scaledUv.x * 5.0 - time * 0.7, scaledUv.y * 5.0 + time * 0.3)) * 0.5 + 0.5;
          float noise3 = snoise(vec2(scaledUv.x * 7.0 + time * 0.2, scaledUv.y * 7.0 - time * 0.4)) * 0.5 + 0.5;
          
          // Combine noise layers
          float finalNoise = noise1 * 0.5 + noise2 * 0.3 + noise3 * 0.2;
          
          // Mouse interaction
          float mouseDistance = distance(scaledUv, uMouse);
          float mouseInfluence = smoothstep(0.4, 0.0, mouseDistance);
          finalNoise = mix(finalNoise, 1.0 - finalNoise, mouseInfluence * 0.5);
          
          // Create gradient with 4 colors
          vec3 gradient;
          if (finalNoise < 0.25) {
            gradient = mix(uColorA, uColorB, finalNoise * 4.0);
          } else if (finalNoise < 0.5) {
            gradient = mix(uColorB, uColorC, (finalNoise - 0.25) * 4.0);
          } else if (finalNoise < 0.75) {
            gradient = mix(uColorC, uColorD, (finalNoise - 0.5) * 4.0);
          } else {
            gradient = mix(uColorD, uColorA, (finalNoise - 0.75) * 4.0);
          }
          
          // Add some highlights
          float highlight = pow(finalNoise, 4.0);
          gradient += highlight * 0.3;
          
          // Get text
          vec4 textColor = texture2D(uTextTexture, uv);
          
          // Distort text based on noise
          vec2 distortion = vec2(
            snoise(vec2(scaledUv.x * 10.0 + time, scaledUv.y * 10.0 - time)),
            snoise(vec2(scaledUv.x * 10.0 - time, scaledUv.y * 10.0 + time))
          ) * 0.02;
          
          vec4 distortedText = texture2D(uTextTexture, uv + distortion);
          
          // Combine gradient and text
          vec3 finalColor = mix(gradient, vec3(1.0), distortedText.r);
          
          gl_FragColor = vec4(finalColor, 1.0);
        }
      `,
    })

    const plane = new THREE.PlaneGeometry(2, 2)
    const mesh = new THREE.Mesh(plane, liquidGradientMaterial)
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
      liquidGradientMaterial.uniforms.uResolution.value.set(width, height)
    }

    // Add event listeners
    window.addEventListener("resize", handleResize)
    window.addEventListener("mousemove", handleMouseMove)
    window.addEventListener("touchmove", handleTouchMove)

    // Animation loop
    const animate = () => {
      const time = performance.now() * 0.001

      // Update uniforms
      liquidGradientMaterial.uniforms.uTime.value = time
      liquidGradientMaterial.uniforms.uMouse.value.copy(mouse)

      // Slowly rotate colors for extra effect
      const colorSpeed = 0.1
      const t = time * colorSpeed

      liquidGradientMaterial.uniforms.uColorA.value.setHSL((Math.sin(t * 0.3) * 0.5 + 0.5) % 1.0, 0.7, 0.5)

      liquidGradientMaterial.uniforms.uColorB.value.setHSL((Math.sin(t * 0.4 + 2.0) * 0.5 + 0.5) % 1.0, 0.8, 0.6)

      liquidGradientMaterial.uniforms.uColorC.value.setHSL((Math.sin(t * 0.5 + 4.0) * 0.5 + 0.5) % 1.0, 0.7, 0.5)

      liquidGradientMaterial.uniforms.uColorD.value.setHSL((Math.sin(t * 0.6 + 6.0) * 0.5 + 0.5) % 1.0, 0.8, 0.6)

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
      liquidGradientMaterial.dispose()
      textTexture.dispose()

      if (rendererRef.current) {
        rendererRef.current.dispose()
      }
    }
  }, [text])

  return <div className="relative w-full h-full bg-black" ref={containerRef}></div>
}

