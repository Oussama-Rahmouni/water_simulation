"use client"

import { useEffect, useRef } from "react"
import * as THREE from "three"

interface ClothSimulationProps {
  text?: string
}

export default function ClothSimulation({ text = "Cloth" }: ClothSimulationProps) {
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
    scene.background = new THREE.Color(0x222222)

    const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000)
    camera.position.set(0, 0, 5)

    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setSize(window.innerWidth, window.innerHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    containerRef.current.appendChild(renderer.domElement)
    canvasRef.current = renderer.domElement
    rendererRef.current = renderer

    // Add ambient light
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5)
    scene.add(ambientLight)

    // Add directional light
    const directionalLight = new THREE.DirectionalLight(0xffffff, 1)
    directionalLight.position.set(5, 5, 5)
    scene.add(directionalLight)

    // Create text texture for cloth
    const textCanvas = document.createElement("canvas")
    textCanvas.width = 512
    textCanvas.height = 512
    const textCtx = textCanvas.getContext("2d")

    if (textCtx) {
      textCtx.fillStyle = "#444444"
      textCtx.fillRect(0, 0, textCanvas.width, textCanvas.height)

      textCtx.font = "bold 80px system-ui, sans-serif"
      textCtx.textAlign = "center"
      textCtx.textBaseline = "middle"
      textCtx.fillStyle = "#ffcc00"
      textCtx.fillText(text, textCanvas.width / 2, textCanvas.height / 2)
    }

    const textTexture = new THREE.CanvasTexture(textCanvas)
    textTexture.wrapS = THREE.RepeatWrapping
    textTexture.wrapT = THREE.RepeatWrapping

    // Cloth parameters
    const clothWidth = 4
    const clothHeight = 3
    const segmentsX = 40
    const segmentsY = 30

    // Create cloth geometry
    const clothGeometry = new THREE.PlaneGeometry(clothWidth, clothHeight, segmentsX, segmentsY)
    const clothMaterial = new THREE.MeshStandardMaterial({
      map: textTexture,
      side: THREE.DoubleSide,
      wireframe: false,
      roughness: 0.8,
      metalness: 0.2,
    })

    const cloth = new THREE.Mesh(clothGeometry, clothMaterial)
    scene.add(cloth)

    // Physics simulation
    const originalPositions = clothGeometry.attributes.position.array.slice()
    const positions = clothGeometry.attributes.position.array as Float32Array
    const velocities: THREE.Vector3[] = []
    const pinned: boolean[] = []

    // Initialize physics arrays
    for (let i = 0; i < positions.length / 3; i++) {
      velocities.push(new THREE.Vector3(0, 0, 0))

      // Pin the top edge
      if (i < segmentsX + 1) {
        pinned[i] = true
      } else {
        pinned[i] = false
      }
    }

    // Mouse interaction
    const raycaster = new THREE.Raycaster()
    const mouse = new THREE.Vector2()
    let isDragging = false
    let selectedPoint = -1

    const handleMouseDown = (event: MouseEvent) => {
      mouse.x = (event.clientX / window.innerWidth) * 2 - 1
      mouse.y = -(event.clientY / window.innerHeight) * 2 + 1

      raycaster.setFromCamera(mouse, camera)
      const intersects = raycaster.intersectObject(cloth)

      if (intersects.length > 0) {
        isDragging = true
        const faceIndex = intersects[0].faceIndex
        if (faceIndex !== undefined) {
          // Get the closest vertex
          const face = clothGeometry.index?.getX(faceIndex * 3) || 0
          selectedPoint = face
        }
      }
    }

    const handleMouseMove = (event: MouseEvent) => {
      if (isDragging && selectedPoint >= 0 && !pinned[selectedPoint]) {
        mouse.x = (event.clientX / window.innerWidth) * 2 - 1
        mouse.y = -(event.clientY / window.innerHeight) * 2 + 1

        raycaster.setFromCamera(mouse, camera)
        const planeNormal = new THREE.Vector3(0, 0, 1)
        const planeConstant = 0
        const plane = new THREE.Plane(planeNormal, planeConstant)
        const targetPoint = new THREE.Vector3()
        raycaster.ray.intersectPlane(plane, targetPoint)

        // Move the selected point
        const i3 = selectedPoint * 3
        positions[i3] = targetPoint.x
        positions[i3 + 1] = targetPoint.y
        positions[i3 + 2] = targetPoint.z

        // Reset velocity
        velocities[selectedPoint].set(0, 0, 0)

        clothGeometry.attributes.position.needsUpdate = true
      }
    }

    const handleMouseUp = () => {
      isDragging = false
      selectedPoint = -1
    }

    // Add event listeners
    window.addEventListener("mousedown", handleMouseDown)
    window.addEventListener("mousemove", handleMouseMove)
    window.addEventListener("mouseup", handleMouseUp)

    // Handle window resize
    const handleResize = () => {
      if (!rendererRef.current) return

      camera.aspect = window.innerWidth / window.innerHeight
      camera.updateProjectionMatrix()

      rendererRef.current.setSize(window.innerWidth, window.innerHeight)
      rendererRef.current.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    }

    window.addEventListener("resize", handleResize)

    // Animation loop
    const animate = () => {
      // Physics simulation
      const gravity = new THREE.Vector3(0, -0.05, 0)
      const damping = 0.98
      const stiffness = 0.1

      // Update cloth physics
      for (let i = 0; i < positions.length / 3; i++) {
        if (pinned[i] || i === selectedPoint) continue

        const i3 = i * 3

        // Apply gravity
        velocities[i].add(gravity)

        // Apply damping
        velocities[i].multiplyScalar(damping)

        // Update position
        positions[i3] += velocities[i].x
        positions[i3 + 1] += velocities[i].y
        positions[i3 + 2] += velocities[i].z
      }

      // Constrain cloth points
      for (let iteration = 0; iteration < 5; iteration++) {
        // Horizontal constraints
        for (let y = 0; y <= segmentsY; y++) {
          for (let x = 0; x < segmentsX; x++) {
            const i = y * (segmentsX + 1) + x
            const j = y * (segmentsX + 1) + x + 1

            const i3 = i * 3
            const j3 = j * 3

            const p1 = new THREE.Vector3(positions[i3], positions[i3 + 1], positions[i3 + 2])
            const p2 = new THREE.Vector3(positions[j3], positions[j3 + 1], positions[j3 + 2])

            const distance = p1.distanceTo(p2)
            const restDistance = clothWidth / segmentsX

            const difference = (distance - restDistance) / distance

            if (!pinned[i] && i !== selectedPoint) {
              positions[i3] += p1.sub(p2).multiplyScalar(difference * stiffness).x
              positions[i3 + 1] += p1.sub(p2).multiplyScalar(difference * stiffness).y
              positions[i3 + 2] += p1.sub(p2).multiplyScalar(difference * stiffness).z
            }

            if (!pinned[j] && j !== selectedPoint) {
              positions[j3] -= p2.sub(p1).multiplyScalar(difference * stiffness).x
              positions[j3 + 1] -= p2.sub(p1).multiplyScalar(difference * stiffness).y
              positions[j3 + 2] -= p2.sub(p1).multiplyScalar(difference * stiffness).z
            }
          }
        }

        // Vertical constraints
        for (let x = 0; x <= segmentsX; x++) {
          for (let y = 0; y < segmentsY; y++) {
            const i = y * (segmentsX + 1) + x
            const j = (y + 1) * (segmentsX + 1) + x

            const i3 = i * 3
            const j3 = j * 3

            const p1 = new THREE.Vector3(positions[i3], positions[i3 + 1], positions[i3 + 2])
            const p2 = new THREE.Vector3(positions[j3], positions[j3 + 1], positions[j3 + 2])

            const distance = p1.distanceTo(p2)
            const restDistance = clothHeight / segmentsY

            const difference = (distance - restDistance) / distance

            if (!pinned[i] && i !== selectedPoint) {
              positions[i3] += p1.sub(p2).multiplyScalar(difference * stiffness).x
              positions[i3 + 1] += p1.sub(p2).multiplyScalar(difference * stiffness).y
              positions[i3 + 2] += p1.sub(p2).multiplyScalar(difference * stiffness).z
            }

            if (!pinned[j] && j !== selectedPoint) {
              positions[j3] -= p2.sub(p1).multiplyScalar(difference * stiffness).x
              positions[j3 + 1] -= p2.sub(p1).multiplyScalar(difference * stiffness).y
              positions[j3 + 2] -= p2.sub(p1).multiplyScalar(difference * stiffness).z
            }
          }
        }
      }

      // Update geometry
      clothGeometry.attributes.position.needsUpdate = true
      clothGeometry.computeVertexNormals()

      // Rotate cloth slightly for better effect
      cloth.rotation.x = Math.sin(Date.now() * 0.001) * 0.1
      cloth.rotation.y = Math.sin(Date.now() * 0.0005) * 0.1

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
      window.removeEventListener("mousedown", handleMouseDown)
      window.removeEventListener("mousemove", handleMouseMove)
      window.removeEventListener("mouseup", handleMouseUp)

      scene.remove(cloth)
      clothGeometry.dispose()
      clothMaterial.dispose()
      textTexture.dispose()

      if (rendererRef.current) {
        rendererRef.current.dispose()
      }
    }
  }, [text])

  return <div className="relative w-full h-full bg-gray-800" ref={containerRef}></div>
}

