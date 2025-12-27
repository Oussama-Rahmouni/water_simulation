"use client"

import { useEffect, useRef } from "react"
import * as THREE from "three"

interface TerrainEffectProps {
  text?: string
}

export default function TerrainEffect({ text = "Terrain" }: TerrainEffectProps) {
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
    const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000)
    camera.position.set(0, 2, 4)
    camera.lookAt(0, 0, 0)

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setSize(window.innerWidth, window.innerHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    containerRef.current.appendChild(renderer.domElement)
    canvasRef.current = renderer.domElement
    rendererRef.current = renderer

    // Create text texture
    const textCanvas = document.createElement("canvas")
    textCanvas.width = 512
    textCanvas.height = 512
    const textCtx = textCanvas.getContext("2d")

    if (textCtx) {
      textCtx.fillStyle = "#000000"
      textCtx.fillRect(0, 0, textCanvas.width, textCanvas.height)

      // Add text
      textCtx.font = "bold 80px system-ui, sans-serif"
      textCtx.textAlign = "center"
      textCtx.textBaseline = "middle"
      textCtx.fillStyle = "#FFFFFF"
      textCtx.fillText(text, textCanvas.width / 2, textCanvas.height / 2)
    }

    const textTexture = new THREE.CanvasTexture(textCanvas)

    // Create terrain shader
    const terrainMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uTextTexture: { value: textTexture },
        uElevation: { value: 1.0 },
        uTextVisibility: { value: 1.0 },
        uColorA: { value: new THREE.Color("#1e6091") },
        uColorB: { value: new THREE.Color("#76b852") },
        uColorC: { value: new THREE.Color("#f9f9f9") },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uElevation;
        uniform sampler2D uTextTexture;
        
        varying vec2 vUv;
        varying float vElevation;
        
        // Simplex 3D noise
        vec3 permute(vec3 x) { return mod(((x*34.0)+1.0)*x, 289.0); }
        vec4 permute(vec4 x) { return mod(((x*34.0)+1.0)*x, 289.0); }
        vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
        
        float snoise(vec3 v) {
          const vec2 C = vec2(1.0/6.0, 1.0/3.0);
          const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
          
          // First corner
          vec3 i  = floor(v + dot(v, C.yyy));
          vec3 x0 = v - i + dot(i, C.xxx);
          
          // Other corners
          vec3 g = step(x0.yzx, x0.xyz);
          vec3 l = 1.0 - g;
          vec3 i1 = min(g.xyz, l.zxy);
          vec3 i2 = max(g.xyz, l.zxy);
          
          vec3 x1 = x0 - i1 + C.xxx;
          vec3 x2 = x0 - i2 + C.yyy;
          vec3 x3 = x0 - D.yyy;
          
          // Permutations
          i = mod(i, 289.0);
          vec4 p = permute(permute(permute(
                    i.z + vec4(0.0, i1.z, i2.z, 1.0))
                  + i.y + vec4(0.0, i1.y, i2.y, 1.0))
                + i.x + vec4(0.0, i1.x, i2.x, 1.0));
                
          // Gradients
          float n_ = 1.0/7.0;
          vec3 ns = n_ * D.wyz - D.xzx;
          
          vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
          
          vec4 x_ = floor(j * ns.z);
          vec4 y_ = floor(j - 7.0 * x_);
          
          vec4 x = x_ *ns.x + ns.yyyy;
          vec4 y = y_ *ns.x + ns.yyyy;
          vec4 h = 1.0 - abs(x) - abs(y);
          
          vec4 b0 = vec4(x.xy, y.xy);
          vec4 b1 = vec4(x.zw, y.zw);
          
          vec4 s0 = floor(b0) * 2.0 + 1.0;
          vec4 s1 = floor(b1) * 2.0 + 1.0;
          vec4 sh = -step(h, vec4(0.0));
          
          vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
          vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
          
          vec3 p0 = vec3(a0.xy, h.x);
          vec3 p1 = vec3(a0.zw, h.y);
          vec3 p2 = vec3(a1.xy, h.z);
          vec3 p3 = vec3(a1.zw, h.w);
          
          // Normalise gradients
          vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
          p0 *= norm.x;
          p1 *= norm.y;
          p2 *= norm.z;
          p3 *= norm.w;
          
          // Mix final noise value
          vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
          m = m * m;
          return 42.0 * dot(m*m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
        }
        
        void main() {
          vUv = uv;
          
          // Sample text texture for elevation
          vec4 textSample = texture2D(uTextTexture, uv);
          float textElevation = textSample.r * 1.5;
          
          // Create terrain with multiple layers of noise
          vec3 pos = position;
          float elevation = 0.0;
          
          // Large features
          elevation += snoise(vec3(position.x * 0.2, position.y * 0.2, uTime * 0.1)) * 0.5;
          
          // Medium features
          elevation += snoise(vec3(position.x * 0.4, position.y * 0.4, uTime * 0.15)) * 0.25;
          
          // Small features
          elevation += snoise(vec3(position.x * 0.8, position.y * 0.8, uTime * 0.2)) * 0.125;
          
          // Apply elevation
          pos.z += elevation * uElevation;
          
          // Mix with text elevation
          pos.z = mix(pos.z, textElevation, textSample.r * uTextVisibility);
          
          vElevation = elevation;
          
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform sampler2D uTextTexture;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform vec3 uColorC;
        
        varying vec2 vUv;
        varying float vElevation;
        
        void main() {
          // Sample text texture
          vec4 textSample = texture2D(uTextTexture, vUv);
          
          // Create terrain color based on elevation
          vec3 terrainColor = mix(uColorA, uColorB, smoothstep(-0.2, 0.5, vElevation));
          
          // Add snow on peaks
          terrainColor = mix(terrainColor, uColorC, smoothstep(0.4, 0.7, vElevation));
          
          // Add some variation based on position
          float variation = sin(vUv.x * 20.0) * sin(vUv.y * 20.0) * 0.05;
          terrainColor += variation;
          
          // Mix with text
          vec3 finalColor = mix(terrainColor, vec3(1.0), textSample.r * 0.7);
          
          gl_FragColor = vec4(finalColor, 1.0);
        }
      `,
      wireframe: false,
    })

    // Create terrain mesh
    const terrainGeometry = new THREE.PlaneGeometry(10, 10, 150, 150)
    const terrain = new THREE.Mesh(terrainGeometry, terrainMaterial)
    terrain.rotation.x = -Math.PI / 2
    terrain.position.y = -1
    scene.add(terrain)

    // Add ambient light
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5)
    scene.add(ambientLight)

    // Add directional light
    const directionalLight = new THREE.DirectionalLight(0xffffff, 1)
    directionalLight.position.set(5, 5, 5)
    scene.add(directionalLight)

    // Mouse interaction
    const mouse = new THREE.Vector2()

    const handleMouseMove = (event: MouseEvent) => {
      mouse.x = (event.clientX / window.innerWidth) * 2 - 1
      mouse.y = -(event.clientY / window.innerHeight) * 2 + 1
    }

    const handleTouchMove = (event: TouchEvent) => {
      if (event.touches.length > 0) {
        mouse.x = (event.touches[0].clientX / window.innerWidth) * 2 - 1
        mouse.y = -(event.touches[0].clientY / window.innerHeight) * 2 + 1
      }
    }

    // Handle window resize
    const handleResize = () => {
      if (!rendererRef.current) return

      camera.aspect = window.innerWidth / window.innerHeight
      camera.updateProjectionMatrix()

      rendererRef.current.setSize(window.innerWidth, window.innerHeight)
      rendererRef.current.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    }

    // Add event listeners
    window.addEventListener("resize", handleResize)
    window.addEventListener("mousemove", handleMouseMove)
    window.addEventListener("touchmove", handleTouchMove)

    // Animation loop
    const animate = () => {
      const time = performance.now() * 0.001

      // Update uniforms
      terrainMaterial.uniforms.uTime.value = time

      // Move camera based on mouse
      camera.position.x = Math.sin(time * 0.1) * 3 + mouse.x * 2
      camera.position.z = Math.cos(time * 0.1) * 3 - mouse.y * 2
      camera.position.y = 2 + mouse.y * 0.5
      camera.lookAt(0, 0, 0)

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

      terrainGeometry.dispose()
      terrainMaterial.dispose()
      textTexture.dispose()

      if (rendererRef.current) {
        rendererRef.current.dispose()
      }
    }
  }, [text])

  return <div className="relative w-full h-full bg-emerald-900" ref={containerRef}></div>
}

