import { ContactShadows, OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { DesignConfig, UvZones } from '@trikot-bee/shared';
import { createFabricPbrMaps } from './pbrTextures';
import {
  buildProceduralJerseyGroup,
  disposeSceneResources,
} from './proceduralJersey';
import { UvCanvasManager } from './uvCanvasManager';

export type CameraViewPreset = 'front' | 'back' | 'three-quarter';

export interface ThreeJerseyViewportHandle {
  setCameraView: (view: CameraViewPreset) => void;
  captureSnapshots: () => Promise<{
    frontDataUrl: string;
    backDataUrl: string;
  }>;
}

interface JerseySceneProps {
  config: DesignConfig;
  uvZones?: UvZones;
  meshUrl?: string | null;
  sceneApiRef: React.MutableRefObject<ThreeJerseyViewportHandle | null>;
  onUserOrbitStart?: () => void;
}

function getCameraCoords(view: CameraViewPreset): [number, number, number] {
  switch (view) {
    case 'front':
      return [0, 0.05, 2.55];
    case 'back':
      return [0, 0.05, -2.55];
    case 'three-quarter':
      return [1.35, 0.25, 2.2];
  }
}

function JerseyScene({
  config,
  uvZones,
  meshUrl,
  sceneApiRef,
  onUserOrbitStart,
}: JerseySceneProps) {
  const { gl, scene, camera } = useThree();
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const groupContainerRef = useRef<THREE.Group | null>(null);
  const [loadedGltf, setLoadedGltf] = useState<THREE.Group | null>(null);

  // Persistent single UvCanvasManager & PBR maps per editor session (zero VRAM leaks)
  const uvManager = useMemo(() => new UvCanvasManager(), []);
  const pbrMaps = useMemo(() => createFabricPbrMaps(512), []);

  const jerseyMaterial = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      map: uvManager.texture,
      normalMap: pbrMaps.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: pbrMaps.roughnessMap,
      roughness: 0.86,
      metalness: 0.02,
      aoMap: pbrMaps.aoMap,
      aoMapIntensity: 0.35,
      side: THREE.FrontSide,
    });
  }, [uvManager, pbrMaps]);

  const innerMaterial = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color('#18181B'),
      roughness: 0.94,
      metalness: 0.0,
      side: THREE.BackSide,
    });
  }, []);

  // Tint inner lining dynamically to a shaded version of the base fabric color
  useEffect(() => {
    innerMaterial.color.set(config.baseColor).multiplyScalar(0.55);
  }, [config.baseColor, innerMaterial]);

  // Adjust material finish dynamically without reallocating material
  useEffect(() => {
    if (config.fabricFinish === 'satin') {
      jerseyMaterial.roughness = 0.52;
      jerseyMaterial.metalness = 0.1;
      jerseyMaterial.normalScale.set(0.28, 0.28);
    } else if (config.fabricFinish === 'pro-mesh') {
      jerseyMaterial.roughness = 0.92;
      jerseyMaterial.metalness = 0.01;
      jerseyMaterial.normalScale.set(0.68, 0.68);
    } else {
      jerseyMaterial.roughness = 0.84;
      jerseyMaterial.metalness = 0.02;
      jerseyMaterial.normalScale.set(0.45, 0.45);
    }
    jerseyMaterial.needsUpdate = true;
  }, [config.fabricFinish, jerseyMaterial]);

  // Optional external .glb/.gltf mesh loader when template provides one
  useEffect(() => {
    if (!meshUrl) {
      setLoadedGltf(null);
      return;
    }

    let cancelled = false;
    const loader = new GLTFLoader();
    loader.load(
      meshUrl,
      (gltf) => {
        if (cancelled) {
          disposeSceneResources(gltf.scene);
          return;
        }
        gltf.scene.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.material = jerseyMaterial;
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        setLoadedGltf(gltf.scene);
      },
      undefined,
      () => {
        if (!cancelled) setLoadedGltf(null);
      }
    );

    return () => {
      cancelled = true;
    };
  }, [meshUrl, jerseyMaterial]);

  // Procedural fallback geometry (matches selected cut)
  const proceduralGroup = useMemo(() => {
    if (loadedGltf) return null;
    return buildProceduralJerseyGroup(config.cut, jerseyMaterial, innerMaterial);
  }, [config.cut, jerseyMaterial, innerMaterial, loadedGltf]);

  // Dispose replaced procedural geometries cleanly
  useEffect(() => {
    return () => {
      if (proceduralGroup) {
        proceduralGroup.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
          }
        });
      }
    };
  }, [proceduralGroup]);

  // Trigger throttled 2D UV canvas repaint on any design config change
  useEffect(() => {
    uvManager.scheduleRender(config, uvZones);
  }, [config, uvZones, uvManager]);

  // Strict GPU cleanup on unmount
  useEffect(() => {
    const container = groupContainerRef.current;
    return () => {
      if (container) {
        disposeSceneResources(container, uvManager.texture);
      }
      uvManager.dispose();
      pbrMaps.dispose();
      jerseyMaterial.dispose();
      innerMaterial.dispose();
    };
  }, [uvManager, pbrMaps, jerseyMaterial, innerMaterial]);

  // Expose standardized camera controls & front/back WebP snapshot exporter
  useEffect(() => {
    sceneApiRef.current = {
      setCameraView: (view: CameraViewPreset) => {
        const [x, y, z] = getCameraCoords(view);
        camera.position.set(x, y, z);
        camera.lookAt(0, 0, 0);
        if (controlsRef.current) {
          controlsRef.current.target.set(0, 0, 0);
          controlsRef.current.update();
        }
      },
      captureSnapshots: async () => {
        const prevPos = camera.position.clone();
        const prevTarget = controlsRef.current
          ? controlsRef.current.target.clone()
          : new THREE.Vector3(0, 0, 0);

        const renderFrom = (coords: [number, number, number]): string => {
          camera.position.set(...coords);
          camera.lookAt(0, 0, 0);
          if (controlsRef.current) {
            controlsRef.current.target.set(0, 0, 0);
            controlsRef.current.update();
          }
          gl.render(scene, camera);
          return gl.domElement.toDataURL('image/webp', 0.9);
        };

        const frontDataUrl = renderFrom(getCameraCoords('front'));
        const backDataUrl = renderFrom(getCameraCoords('back'));

        // Restore user camera smoothly
        camera.position.copy(prevPos);
        if (controlsRef.current) {
          controlsRef.current.target.copy(prevTarget);
          controlsRef.current.update();
        }
        gl.render(scene, camera);

        return { frontDataUrl, backDataUrl };
      },
    };
  }, [camera, gl, scene, sceneApiRef]);

  return (
    <>
      <color attach="background" args={['#FAFAFA']} />
      <ambientLight intensity={0.45} />
      <hemisphereLight args={['#FFFFFF', '#D4D4D8', 0.48]} />
      <directionalLight
        position={[3, 4.5, 4]}
        intensity={1.1}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <directionalLight position={[-3.5, 2.5, -3.5]} intensity={0.7} />
      <directionalLight position={[0, -2, 2]} intensity={0.25} />

      <group ref={groupContainerRef} position={[0, 0.05, 0]}>
        {loadedGltf ? (
          <primitive object={loadedGltf} />
        ) : (
          proceduralGroup && <primitive object={proceduralGroup} />
        )}
      </group>

      <ContactShadows
        position={[0, -0.78, 0]}
        opacity={0.22}
        scale={3.6}
        blur={2.4}
        far={2}
      />

      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        minDistance={1.6}
        maxDistance={4.2}
        minPolarAngle={Math.PI * 0.2}
        maxPolarAngle={Math.PI * 0.78}
        dampingFactor={0.07}
        enableDamping
        onStart={onUserOrbitStart}
      />
    </>
  );
}

export interface ThreeJerseyViewportProps {
  config: DesignConfig;
  uvZones?: UvZones;
  meshUrl?: string | null;
  className?: string;
  onUserOrbitStart?: () => void;
}

export const ThreeJerseyViewport = forwardRef<
  ThreeJerseyViewportHandle,
  ThreeJerseyViewportProps
>(function ThreeJerseyViewport({ config, uvZones, meshUrl, className, onUserOrbitStart }, ref) {
  const sceneApiRef = useRef<ThreeJerseyViewportHandle | null>(null);

  useImperativeHandle(ref, () => ({
    setCameraView: (view) => sceneApiRef.current?.setCameraView(view),
    captureSnapshots: async () => {
      if (!sceneApiRef.current) {
        throw new Error('3D-Szene ist noch nicht initialisiert.');
      }
      return sceneApiRef.current.captureSnapshots();
    },
  }));

  return (
    <div className={className ?? 'relative h-full w-full bg-surface'}>
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 0.05, 2.55], fov: 36 }}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.02,
        }}
      >
        <JerseyScene
          config={config}
          uvZones={uvZones}
          meshUrl={meshUrl}
          sceneApiRef={sceneApiRef}
          onUserOrbitStart={onUserOrbitStart}
        />
      </Canvas>
    </div>
  );
});
