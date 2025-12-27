"use client"

import { useEffect, useRef } from "react"
import * as THREE from "three"

interface ParticleSimulationProps {
  text?: string
}

export default function ParticleSimulation({ text = "Particles" }: ParticleSimulationProps) {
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
      textCtx.fillStyle = "#000000"
      textCtx.fillRect(0, 0, textCanvas.width, textCanvas.height)

      textCtx.font = "bold 120px system-ui, sans-serif"
      textCtx.textAlign = "center"
      textCtx.textBaseline = "middle"
      textCtx.fillStyle = "#222222"
      textCtx.fillText(text, textCanvas.width / 2, textCanvas.height / 2)
    }

    const textTexture = new THREE.CanvasTexture(textCanvas)

    // Create background plane
    const bgGeometry = new THREE.PlaneGeometry(50, 50)
    const bgMaterial = new THREE.MeshBasicMaterial({
      map: textTexture,
      transparent: true,
      opacity: 0.5,
    })
    const bgMesh = new THREE.Mesh(bgGeometry, bgMaterial)
    bgMesh.position.z = -10
    scene.add(bgMesh)

    // Particle system
    const particleCount = 5000
    const positions = new Float32Array(particleCount * 3)
    const colors = new Float32Array(particleCount * 3)
    const sizes = new Float32Array(particleCount)
    const velocities: THREE.Vector3[] = []
    const accelerations: THREE.Vector3[] = []

    // Initialize particles
    for (let i = 0; i < particleCount; i++) {
      // Position
      const x = (Math.random() - 0.5) * 50
      const y = (Math.random() - 0.5) * 50
      const z = (Math.random() - 0.5) * 50

      positions[i * 3] = x
      positions[i * 3 + 1] = y
      positions[i * 3 + 2] = z

      // Color - purple to pink gradient
      const t = Math.random()
      colors[i * 3] = 0.5 + 0.5 * t
      colors[i * 3 + 1] = 0.2 + 0.3 * t
      colors[i * 3 + 2] = 0.8 - 0.3 * t

      // Size
      sizes[i] = Math.random() * 2 + 0.5

      // Physics
      velocities.push(
        new THREE.Vector3((Math.random() - 0.5) * 0.05, (Math.random() - 0.5) * 0.05, (Math.random() - 0.5) * 0.05),
      )

      accelerations.push(new THREE.Vector3(0, 0, 0))
    }

    // Create particle geometry
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3))
    geometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1))

    // Particle material
    const particleMaterial = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        pointTexture: { value: new THREE.TextureLoader().load("/placeholder.svg?height=32&width=32") },
      },
      vertexShader: `
        attribute float size;
        varying vec3 vColor;
        uniform float time;
        
        void main() {
          vColor = color;
          
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * (300.0 / -mvPosition.z);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        uniform sampler2D pointTexture;
        
        void main() {
          gl_FragColor = vec4(vColor, 1.0);
          gl_FragColor = gl_FragColor * texture2D(pointTexture, gl_PointCoord);
          if (gl_FragColor.a < 0.1) discard;
        }
      `,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      transparent: true,
      vertexColors: true,
    })

    // Create particle system
    const particleSystem = new THREE.Points(geometry, particleMaterial)
    scene.add(particleSystem)

    // Mouse interaction
    const mouse = new THREE.Vector3()
    const mouseTarget = new THREE.Vector3()
    const mouseRadius = 10
    const mouseStrength = 0.03

    const handleMouseMove = (event: MouseEvent) => {
      // Convert mouse position to normalized device coordinates (-1 to +1)
      mouse.x = (event.clientX / window.innerWidth) * 2 - 1
      mouse.y = -(event.clientY / window.innerHeight) * 2 + 1
      mouse.z = 0.5

      // Convert to world coordinates
      mouse.unproject(camera)
      const dir = mouse.sub(camera.position).normalize()
      const distance = -camera.position.z / dir.z
      mouseTarget.copy(camera.position).add(dir.multiplyScalar(distance))
    }

    const handleTouchMove = (event: TouchEvent) => {
      if (event.touches.length > 0) {
        // Convert touch position to normalized device coordinates (-1 to +1)
        mouse.x = (event.touches[0].clientX / window.innerWidth) * 2 - 1
        mouse.y = -(event.touches[0].clientY / window.innerHeight) * 2 + 1
        mouse.z = 0.5

        // Convert to world coordinates
        mouse.unproject(camera)
        const dir = mouse.sub(camera.position).normalize()
        const distance = -camera.position.z / dir.z
        mouseTarget.copy(camera.position).add(dir.multiplyScalar(distance))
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

      // Update particle positions based on physics
      const positionArray = geometry.attributes.position.array as Float32Array

      for (let i = 0; i < particleCount; i++) {
        const i3 = i * 3

        // Current position
        const x = positionArray[i3]
        const y = positionArray[i3 + 1]
        const z = positionArray[i3 + 2]

        // Calculate distance to mouse
        const dx = x - mouseTarget.x
        const dy = y - mouseTarget.y
        const dz = z - mouseTarget.z
        const distance = Math.sqrt(dx * dx + dy * dy + dz * dz)

        // Apply mouse force if within radius
        if (distance < mouseRadius) {
          const force = (1 - distance / mouseRadius) * mouseStrength
          accelerations[i].x += dx * force
          accelerations[i].y += dy * force
          accelerations[i].z += dz * force
        }

        // Apply central attraction force
        accelerations[i].x -= x * 0.0001
        accelerations[i].y -= y * 0.0001
        accelerations[i].z -= z * 0.0001

        // Update velocity
        velocities[i].add(accelerations[i])

        // Apply damping
        velocities[i].multiplyScalar(0.98)

        // Reset acceleration
        accelerations[i].set(0, 0, 0)

        // Update position
        positionArray[i3] += velocities[i].x
        positionArray[i3 + 1] += velocities[i].y
        positionArray[i3 + 2] += velocities[i].z
      }

      geometry.attributes.position.needsUpdate = true

      // Rotate particle system
      particleSystem.rotation.y = time * 0.05

      // Update uniforms
      particleMaterial.uniforms.time.value = time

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

      scene.remove(particleSystem)
      geometry.dispose()
      particleMaterial.dispose()
      textTexture.dispose()

      if (rendererRef.current) {
        rendererRef.current.dispose()
      }
    }
  }, [text])

  return <div className="relative w-full h-full bg-black" ref={containerRef}></div>
}

