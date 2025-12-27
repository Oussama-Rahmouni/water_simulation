"use client"

import { useEffect, useRef } from "react"
import * as THREE from "three"

interface GalaxyEffectProps {
  text?: string
}

export default function GalaxyEffect({ text = "Galaxy" }: GalaxyEffectProps) {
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
    camera.position.z = 30

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setSize(window.innerWidth, window.innerHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    containerRef.current.appendChild(renderer.domElement)
    canvasRef.current = renderer.domElement
    rendererRef.current = renderer

    // Create text texture for background
    const textCanvas = document.createElement("canvas")
    textCanvas.width = 1024
    textCanvas.height = 1024
    const textCtx = textCanvas.getContext("2d")

    if (textCtx) {
      // Create a starry background
      textCtx.fillStyle = "#000000"
      textCtx.fillRect(0, 0, textCanvas.width, textCanvas.height)

      // Add stars
      for (let i = 0; i < 1000; i++) {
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
      textCtx.shadowColor = "#4444FF"
      textCtx.shadowBlur = 30
      textCtx.fillStyle = "#FFFFFF"
      textCtx.fillText(text, textCanvas.width / 2, textCanvas.height / 2)
      textCtx.shadowBlur = 0
    }

    const textTexture = new THREE.CanvasTexture(textCanvas)

    // Create background plane
    const bgGeometry = new THREE.PlaneGeometry(50, 50)
    const bgMaterial = new THREE.MeshBasicMaterial({
      map: textTexture,
      transparent: true,
      opacity: 0.7,
    })
    const bgMesh = new THREE.Mesh(bgGeometry, bgMaterial)
    bgMesh.position.z = -20
    scene.add(bgMesh)

    // Galaxy parameters
    const parameters = {
      count: 50000,
      size: 0.01,
      radius: 10,
      branches: 5,
      spin: 1,
      randomness: 0.5,
      randomnessPower: 3,
      insideColor: "#ff6030",
      outsideColor: "#1b3984",
      rotationSpeed: 0.1,
    }

    let galaxyGeometry: THREE.BufferGeometry | null = null
    let galaxyMaterial: THREE.PointsMaterial | null = null
    let galaxyPoints: THREE.Points | null = null

    // Generate galaxy
    const generateGalaxy = () => {
      // Dispose old galaxy
      if (galaxyPoints !== null) {
        galaxyGeometry?.dispose()
        galaxyMaterial?.dispose()
        scene.remove(galaxyPoints)
      }

      // Geometry
      galaxyGeometry = new THREE.BufferGeometry()

      const positions = new Float32Array(parameters.count * 3)
      const colors = new Float32Array(parameters.count * 3)
      const scales = new Float32Array(parameters.count)
      const randomness = new Float32Array(parameters.count * 3)

      const insideColor = new THREE.Color(parameters.insideColor)
      const outsideColor = new THREE.Color(parameters.outsideColor)

      for (let i = 0; i < parameters.count; i++) {
        const i3 = i * 3

        // Position
        const radius = Math.random() * parameters.radius
        const spinAngle = radius * parameters.spin
        const branchAngle = ((i % parameters.branches) / parameters.branches) * Math.PI * 2

        positions[i3] = Math.cos(branchAngle + spinAngle) * radius
        positions[i3 + 1] = 0
        positions[i3 + 2] = Math.sin(branchAngle + spinAngle) * radius

        // Randomness
        const randomX =
          Math.pow(Math.random(), parameters.randomnessPower) *
          (Math.random() < 0.5 ? 1 : -1) *
          parameters.randomness *
          radius
        const randomY =
          Math.pow(Math.random(), parameters.randomnessPower) *
          (Math.random() < 0.5 ? 1 : -1) *
          parameters.randomness *
          radius
        const randomZ =
          Math.pow(Math.random(), parameters.randomnessPower) *
          (Math.random() < 0.5 ? 1 : -1) *
          parameters.randomness *
          radius

        randomness[i3] = randomX
        randomness[i3 + 1] = randomY
        randomness[i3 + 2] = randomZ

        // Color
        const mixedColor = insideColor.clone()
        mixedColor.lerp(outsideColor, radius / parameters.radius)

        colors[i3] = mixedColor.r
        colors[i3 + 1] = mixedColor.g
        colors[i3 + 2] = mixedColor.b

        // Scale
        scales[i] = Math.random()
      }

      galaxyGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3))
      galaxyGeometry.setAttribute("color", new THREE.BufferAttribute(colors, 3))
      galaxyGeometry.setAttribute("aScale", new THREE.BufferAttribute(scales, 1))
      galaxyGeometry.setAttribute("aRandomness", new THREE.BufferAttribute(randomness, 3))

      // Material
      galaxyMaterial = new THREE.ShaderMaterial({
        vertexShader: `
          uniform float uTime;
          uniform float uSize;
          
          attribute float aScale;
          attribute vec3 aRandomness;
          
          varying vec3 vColor;
          
          void main() {
            // Position
            vec4 modelPosition = modelMatrix * vec4(position, 1.0);
            
            // Rotation
            float angle = uTime * 0.1;
            float cosAngle = cos(angle);
            float sinAngle = sin(angle);
            mat2 rotationMatrix = mat2(cosAngle, sinAngle, -sinAngle, cosAngle);
            
            vec3 pos = position;
            
            // Apply rotation to position
            pos.xz = rotationMatrix * pos.xz;
            
            // Apply randomness
            pos += aRandomness;
            
            // Apply rotation to randomness
            vec3 finalPos = pos;
            finalPos.xz = rotationMatrix * finalPos.xz;
            
            vec4 viewPosition = viewMatrix * vec4(finalPos, 1.0);
            vec4 projectedPosition = projectionMatrix * viewPosition;
            gl_Position = projectedPosition;
            
            // Size
            gl_PointSize = uSize * aScale;
            gl_PointSize *= (1.0 / - viewPosition.z);
            
            // Color
            vColor = color;
          }
        `,
        fragmentShader: `
          varying vec3 vColor;
          
          void main() {
            // Disc pattern for points
            float strength = distance(gl_PointCoord, vec2(0.5));
            strength = 1.0 - strength;
            strength = pow(strength, 10.0);
            
            // Final color
            vec3 finalColor = mix(vec3(0.0), vColor, strength);
            gl_FragColor = vec4(finalColor, strength);
          }
        `,
        uniforms: {
          uTime: { value: 0 },
          uSize: { value: 30 * renderer.getPixelRatio() },
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        vertexColors: true,
      })

      // Points
      galaxyPoints = new THREE.Points(galaxyGeometry, galaxyMaterial)
      scene.add(galaxyPoints)
    }

    generateGalaxy()

    // Mouse interaction
    const mouse = new THREE.Vector2()
    const target = new THREE.Vector2()
    const windowHalf = new THREE.Vector2(window.innerWidth / 2, window.innerHeight / 2)

    const handleMouseMove = (event: MouseEvent) => {
      mouse.x = event.clientX - windowHalf.x
      mouse.y = event.clientY - windowHalf.y
    }

    const handleTouchMove = (event: TouchEvent) => {
      if (event.touches.length > 0) {
        mouse.x = event.touches[0].clientX - windowHalf.x
        mouse.y = event.touches[0].clientY - windowHalf.y
      }
    }

    // Handle window resize
    const handleResize = () => {
      if (!rendererRef.current) return

      camera.aspect = window.innerWidth / window.innerHeight
      camera.updateProjectionMatrix()

      rendererRef.current.setSize(window.innerWidth, window.innerHeight)
      rendererRef.current.setPixelRatio(Math.min(window.devicePixelRatio, 2))

      windowHalf.set(window.innerWidth / 2, window.innerHeight / 2)
    }

    // Add event listeners
    window.addEventListener("resize", handleResize)
    window.addEventListener("mousemove", handleMouseMove)
    window.addEventListener("touchmove", handleTouchMove)

    // Animation loop
    const animate = () => {
      const time = performance.now() * 0.001

      // Update galaxy
      if (galaxyMaterial) {
        galaxyMaterial.uniforms.uTime.value = time
      }

      // Smooth camera movement following mouse
      target.x = mouse.x * 0.1
      target.y = mouse.y * 0.1

      camera.position.x += (target.x - camera.position.x) * 0.05
      camera.position.y += (target.y - camera.position.y) * 0.05
      camera.lookAt(scene.position)

      // Rotate background slightly
      bgMesh.rotation.z = time * 0.05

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

      if (galaxyGeometry) galaxyGeometry.dispose()
      if (galaxyMaterial) galaxyMaterial.dispose()
      if (galaxyPoints) scene.remove(galaxyPoints)

      bgGeometry.dispose()
      bgMaterial.dispose()
      textTexture.dispose()

      if (rendererRef.current) {
        rendererRef.current.dispose()
      }
    }
  }, [text])

  return <div className="relative w-full h-full bg-black" ref={containerRef}></div>
}

