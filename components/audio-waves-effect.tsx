"use client"

import { useEffect, useRef, useState } from "react"
import * as THREE from "three"
import { Play, Pause, Volume2, VolumeX } from "lucide-react"

interface AudioWavesEffectProps {
  text?: string
}

export default function AudioWavesEffect({ text = "Waves" }: AudioWavesEffectProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const animationRef = useRef<number | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const gainNodeRef = useRef<GainNode | null>(null)
  const audioSourceRef = useRef<MediaElementAudioSourceNode | null>(null)
  const audioElementRef = useRef<HTMLAudioElement | null>(null)

  const [isPlaying, setIsPlaying] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [audioData, setAudioData] = useState<Uint8Array | null>(null)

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
      // Create gradient background
      const gradient = textCtx.createLinearGradient(0, 0, 0, textCanvas.height)
      gradient.addColorStop(0, "#000000")
      gradient.addColorStop(1, "#111111")
      textCtx.fillStyle = gradient
      textCtx.fillRect(0, 0, textCanvas.width, textCanvas.height)

      // Add text
      textCtx.font = "bold 120px system-ui, sans-serif"
      textCtx.textAlign = "center"
      textCtx.textBaseline = "middle"

      // Text glow
      textCtx.shadowColor = "#FF00FF"
      textCtx.shadowBlur = 30
      textCtx.fillStyle = "#FFFFFF"
      textCtx.fillText(text, textCanvas.width / 2, textCanvas.height / 2)
      textCtx.shadowBlur = 0
    }

    const textTexture = new THREE.CanvasTexture(textCanvas)
    textTexture.minFilter = THREE.LinearFilter
    textTexture.magFilter = THREE.LinearFilter

    // Audio waves shader
    const audioWavesMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
        uMouse: { value: new THREE.Vector2(0.5, 0.5) },
        uTextTexture: { value: textTexture },
        uAudioData: { value: new THREE.DataTexture(new Uint8Array(128 * 4), 128, 1, THREE.RGBAFormat) },
        uColorA: { value: new THREE.Color("#ff00cc") },
        uColorB: { value: new THREE.Color("#3300ff") },
        uColorC: { value: new THREE.Color("#00ffcc") },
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
        uniform sampler2D uAudioData;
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
        
        // Audio visualization
        float getAudioLevel(float x) {
          return texture2D(uAudioData, vec2(x, 0.0)).r;
        }
        
        void main() {
          vec2 uv = vUv;
          vec2 ratio = uResolution / min(uResolution.x, uResolution.y);
          vec2 scaledUv = (uv - 0.5) * ratio + 0.5;
          
          // Create background
          vec3 backgroundColor = vec3(0.05, 0.0, 0.1);
          
          // Get audio data
          float audioIndex = scaledUv.x;
          float audioValue = getAudioLevel(audioIndex);
          
          // Create audio waves
          float waves = 0.0;
          
          // Main center wave
          float centerWave = audioValue * 0.5;
          float distFromCenter = abs(scaledUv.y - 0.5);
          float centerWaveStrength = smoothstep(centerWave, 0.0, distFromCenter);
          waves += centerWaveStrength * 0.5;
          
          // Multiple waves based on audio frequencies
          for (float i = 1.0; i <= 5.0; i++) {
            float freq = i / 5.0;
            float amp = getAudioLevel(freq * 0.2) * 0.3;
            float waveFactor = sin(scaledUv.x * 20.0 * i + uTime * i) * amp;
            float waveY = 0.5 + waveFactor;
            float waveStrength = smoothstep(0.02 * i, 0.0, abs(scaledUv.y - waveY));
            waves += waveStrength * (0.5 / i);
          }
          
          // Create circular waves from mouse position
          float mouseDistance = distance(scaledUv, uMouse);
          float mouseWave = sin(mouseDistance * 40.0 - uTime * 5.0) * 0.5 + 0.5;
          float mouseWaveStrength = mouseWave * smoothstep(0.5, 0.0, mouseDistance);
          waves += mouseWaveStrength * 0.3;
          
          // Create color gradient based on audio and position
          vec3 color;
          float colorMix = scaledUv.x * 2.0 + audioValue * 0.5 + uTime * 0.1;
          if (colorMix < 1.0) {
            color = mix(uColorA, uColorB, colorMix);
          } else {
            color = mix(uColorB, uColorC, colorMix - 1.0);
          }
          
          // Apply waves
          vec3 finalColor = backgroundColor + color * waves * 2.0;
          
          // Add text
          vec4 textSample = texture2D(uTextTexture, uv);
          finalColor = mix(finalColor, vec3(1.0), textSample.r * 0.8);
          
          // Add subtle glow to text
          float textGlow = smoothstep(0.0, 0.1, textSample.r) * 0.5;
          finalColor += color * textGlow;
          
          gl_FragColor = vec4(finalColor, 1.0);
        }
      `,
    })

    const plane = new THREE.PlaneGeometry(2, 2)
    const mesh = new THREE.Mesh(plane, audioWavesMaterial)
    scene.add(mesh)

    // Setup audio
    const setupAudio = () => {
      try {
        // Create audio context
        const AudioContext = window.AudioContext || (window as any).webkitAudioContext
        const audioContext = new AudioContext()
        audioContextRef.current = audioContext

        // Create audio element
        const audioElement = new Audio()
        audioElement.crossOrigin = "anonymous"
        audioElement.loop = true
        audioElement.src = "/test.mp3" // Default audio
        audioElementRef.current = audioElement

        // Create nodes
        const analyser = audioContext.createAnalyser()
        analyser.fftSize = 256
        analyserRef.current = analyser

        const gainNode = audioContext.createGain()
        gainNodeRef.current = gainNode

        // Connect nodes
        const source = audioContext.createMediaElementSource(audioElement)
        audioSourceRef.current = source

        source.connect(analyser)
        analyser.connect(gainNode)
        gainNode.connect(audioContext.destination)

        // Create data array
        const dataArray = new Uint8Array(analyser.frequencyBinCount)
        setAudioData(dataArray)

        // Start playing
        audioElement.play()
        setIsPlaying(true)
      } catch (error) {
        console.error("Audio setup failed:", error)
      }
    }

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

    const handleClick = () => {
      // Initialize audio on first click (to satisfy autoplay policies)
      if (!audioContextRef.current) {
        setupAudio()
      } else if (audioElementRef.current) {
        if (isPlaying) {
          audioElementRef.current.pause()
          setIsPlaying(false)
        } else {
          audioElementRef.current.play()
          setIsPlaying(true)
        }
      }
    }

    const handleMuteToggle = () => {
      if (gainNodeRef.current) {
        if (isMuted) {
          gainNodeRef.current.gain.value = 1
          setIsMuted(false)
        } else {
          gainNodeRef.current.gain.value = 0
          setIsMuted(true)
        }
      }
    }

    // Handle window resize
    const handleResize = () => {
      if (!rendererRef.current) return

      const width = window.innerWidth
      const height = window.innerHeight

      rendererRef.current.setSize(width, height)
      audioWavesMaterial.uniforms.uResolution.value.set(width, height)
    }

    // Add event listeners
    window.addEventListener("resize", handleResize)
    window.addEventListener("mousemove", handleMouseMove)
    window.addEventListener("touchmove", handleTouchMove)
    canvasRef.current.addEventListener("click", handleClick)

    // Animation loop
    const animate = () => {
      const time = performance.now() * 0.001

      // Update uniforms
      audioWavesMaterial.uniforms.uTime.value = time
      audioWavesMaterial.uniforms.uMouse.value.copy(mouse)

      // Update audio data
      if (analyserRef.current && audioData) {
        analyserRef.current.getByteFrequencyData(audioData)

        // Normalize and update audio data texture
        const normalizedData = new Uint8Array(audioData.length * 4)
        for (let i = 0; i < audioData.length; i++) {
          const value = audioData[i] / 255.0
          normalizedData[i * 4] = value * 255
          normalizedData[i * 4 + 1] = 0
          normalizedData[i * 4 + 2] = 0
          normalizedData[i * 4 + 3] = 255
        }

        const audioTexture = new THREE.DataTexture(normalizedData, audioData.length, 1, THREE.RGBAFormat)
        audioTexture.needsUpdate = true
        audioWavesMaterial.uniforms.uAudioData.value = audioTexture
      }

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
      if (canvasRef.current) {
        canvasRef.current.removeEventListener("click", handleClick)
      }

      // Cleanup audio
      if (audioElementRef.current) {
        audioElementRef.current.pause()
        audioElementRef.current.src = "/test.mp3"
      }

      if (audioContextRef.current) {
        audioContextRef.current.close()
      }

      plane.dispose()
      audioWavesMaterial.dispose()
      textTexture.dispose()

      if (rendererRef.current) {
        rendererRef.current.dispose()
      }
    }
  }, [text, isPlaying, isMuted, audioData])

  return (
    <div className="relative w-full h-full bg-black" ref={containerRef}>
      <div className="absolute bottom-20 left-0 right-0 flex justify-center z-10">
        <div className="bg-black/50 backdrop-blur-sm rounded-full px-6 py-3 flex items-center gap-4">
          <button
            onClick={() => {
              if (audioElementRef.current) {
                if (isPlaying) {
                  audioElementRef.current.pause()
                  setIsPlaying(false)
                } else {
                  audioElementRef.current.play()
                  setIsPlaying(true)
                }
              } else if (!audioContextRef.current) {
                // Initialize audio on first click
                try {
                  // Create audio context
                  const AudioContext = window.AudioContext || (window as any).webkitAudioContext
                  const audioContext = new AudioContext()
                  audioContextRef.current = audioContext

                  // Create audio element
                  const audioElement = new Audio()
                  audioElement.crossOrigin = "anonymous"
                  audioElement.loop = true
                  audioElement.src = "/test.mp3" // Default audio
                  audioElementRef.current = audioElement

                  // Create nodes
                  const analyser = audioContext.createAnalyser()
                  analyser.fftSize = 256
                  analyserRef.current = analyser

                  const gainNode = audioContext.createGain()
                  gainNodeRef.current = gainNode

                  // Connect nodes
                  const source = audioContext.createMediaElementSource(audioElement)
                  audioSourceRef.current = source

                  source.connect(analyser)
                  analyser.connect(gainNode)
                  gainNode.connect(audioContext.destination)

                  // Create data array
                  const dataArray = new Uint8Array(analyser.frequencyBinCount)
                  setAudioData(dataArray)

                  // Start playing
                  audioElement.play()
                  setIsPlaying(true)
                } catch (error) {
                  console.error("Audio setup failed:", error)
                }
              }
            }}
            className="text-white hover:text-purple-300 transition-colors"
          >
            {isPlaying ? <Pause size={24} /> : <Play size={24} />}
          </button>

          <button
            onClick={() => {
              if (gainNodeRef.current) {
                if (isMuted) {
                  gainNodeRef.current.gain.value = 1
                  setIsMuted(false)
                } else {
                  gainNodeRef.current.gain.value = 0
                  setIsMuted(true)
                }
              }
            }}
            className="text-white hover:text-purple-300 transition-colors"
          >
            {isMuted ? <VolumeX size={24} /> : <Volume2 size={24} />}
          </button>

          <div className="text-white text-sm">
            {!audioContextRef.current ? "Click to start audio" : isPlaying ? "Playing" : "Paused"}
          </div>
        </div>
      </div>
    </div>
  )
}

