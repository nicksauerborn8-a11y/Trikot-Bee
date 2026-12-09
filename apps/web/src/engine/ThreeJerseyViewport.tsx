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
  buildShoulderStripeRibbons,
  disposeSceneResources,
} from './proceduralJersey';
import { buildMannequinGroup, type MannequinStyle } from './proceduralMannequin';
import {
  createStudioBackgroundTexture,
  getStudioBackgroundPreset,
  type StudioBackgroundId,
} from './studioBackgrounds';
import { UvCanvasManager } from './uvCanvasManager';

export type CameraViewPreset = 'front' | 'back' | 'three-quarter';
export type { MannequinStyle, StudioBackgroundId };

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
  mannequinMode: MannequinStyle;
  background: StudioBackgroundId;
  sceneApiRef: React.MutableRefObject<ThreeJerseyViewportHandle | null>;
  onUserOrbitStart?: () => void;
}

function getCameraCoords(
  view: CameraViewPreset,
  hasMannequin = false
): [number, number, number] {
  if (hasMannequin) {
    switch (view) {
      case 'front':
        return [0, 0.03, 3.38];
      case 'back':
        return [0, 0.03, -3.38];
      case 'three-quarter':
        return [1.8, 0.28, 2.92];
    }
  }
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
  mannequinMode,
  background,
  sceneApiRef,
  onUserOrbitStart,
}: JerseySceneProps) {
  const { gl, scene, camera } = useThree();
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const groupContainerRef = useRef<THREE.Group | null>(null);
  const prevMannequinRef = useRef(mannequinMode !== 'none');
  const [loadedGltf, setLoadedGltf] = useState<THREE.Group | null>(null);

  const bgPreset = useMemo(() => getStudioBackgroundPreset(background), [background]);
  const bgTexture = useMemo(() => createStudioBackgroundTexture(background), [background]);

  // Bind and dispose studio background texture cleanly (zero VRAM leaks)
  useEffect(() => {
    scene.background = bgTexture;
    return () => {
      scene.background = null;
      bgTexture.dispose();
    };
  }, [scene, bgTexture]);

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

  const stripeMaterial = useMemo(() => {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color(config.trimColor),
      normalMap: pbrMaps.normalMap,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: pbrMaps.roughnessMap,
      roughness: 0.84,
      metalness: 0.02,
      aoMap: pbrMaps.aoMap,
      aoMapIntensity: 0.35,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
  }, [pbrMaps]);

  // Tint inner lining and 3D sewn stripes dynamically
  useEffect(() => {
    innerMaterial.color.set(config.baseColor).multiplyScalar(0.55);
  }, [config.baseColor, innerMaterial]);

  useEffect(() => {
    stripeMaterial.color.set(config.trimColor);
  }, [config.trimColor, stripeMaterial]);

  // Adjust material finish dynamically without reallocating material
  useEffect(() => {
    const applyFinish = (mat: THREE.MeshStandardMaterial) => {
      if (config.fabricFinish === 'satin') {
        mat.roughness = 0.52;
        mat.metalness = 0.1;
        mat.normalScale.set(0.28, 0.28);
      } else if (config.fabricFinish === 'pro-mesh') {
        mat.roughness = 0.92;
        mat.metalness = 0.01;
        mat.normalScale.set(0.68, 0.68);
      } else {
        mat.roughness = 0.84;
        mat.metalness = 0.02;
        mat.normalScale.set(0.45, 0.45);
      }
      mat.needsUpdate = true;
    };
    applyFinish(jerseyMaterial);
    applyFinish(stripeMaterial);
  }, [config.fabricFinish, jerseyMaterial, stripeMaterial]);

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

  // Seamless 3D sewn shoulder stripe ribbons (eliminates UV torso-to-sleeve seam)
  const stripeRibbonsGroup = useMemo(() => {
    if (loadedGltf) return null;
    return buildShoulderStripeRibbons(config.cut, config.shoulderTrim, stripeMaterial);
  }, [config.cut, config.shoulderTrim, stripeMaterial, loadedGltf]);

  useEffect(() => {
    return () => {
      if (stripeRibbonsGroup) {
        stripeRibbonsGroup.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
          }
        });
      }
    };
  }, [stripeRibbonsGroup]);

  // Optional toggleable athletic sports mannequin
  const mannequinGroup = useMemo(() => {
    if (loadedGltf || mannequinMode === 'none') return null;
    return buildMannequinGroup(config.cut, mannequinMode);
  }, [config.cut, mannequinMode, loadedGltf]);

  useEffect(() => {
    return () => {
      if (mannequinGroup) {
        disposeSceneResources(mannequinGroup);
      }
    };
  }, [mannequinGroup]);

  // Adjust camera framing smoothly when toggling mannequin on/off
  useEffect(() => {
    const hasMannequin = mannequinMode !== 'none';
    if (prevMannequinRef.current === hasMannequin) return;
    prevMannequinRef.current = hasMannequin;

    const currentLen = camera.position.length();
    if (hasMannequin && currentLen < 3.2) {
      camera.position.setLength(3.38);
    } else if (!hasMannequin && currentLen > 3.0) {
      camera.position.setLength(2.55);
    }
    if (controlsRef.current) {
      controlsRef.current.update();
    }
  }, [mannequinMode, camera]);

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
      stripeMaterial.dispose();
    };
  }, [uvManager, pbrMaps, jerseyMaterial, innerMaterial, stripeMaterial]);

  const hasMannequin = mannequinMode !== 'none' && !loadedGltf;

  // Expose standardized camera controls & front/back WebP snapshot exporter
  useEffect(() => {
    sceneApiRef.current = {
      setCameraView: (view: CameraViewPreset) => {
        const [x, y, z] = getCameraCoords(view, hasMannequin);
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

        const frontDataUrl = renderFrom(getCameraCoords('front', hasMannequin));
        const backDataUrl = renderFrom(getCameraCoords('back', hasMannequin));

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
    return () => {
      sceneApiRef.current = null;
    };
  }, [camera, gl, scene, sceneApiRef, hasMannequin]);

  return (
    <>
      <ambientLight intensity={bgPreset.lighting.ambientIntensity} />
      <hemisphereLight
        args={[
          bgPreset.lighting.hemiSky,
          bgPreset.lighting.hemiGround,
          bgPreset.lighting.hemiIntensity,
        ]}
      />
      <directionalLight
        position={[3, 4.5, 4]}
        color={bgPreset.lighting.keyColor}
        intensity={bgPreset.lighting.keyIntensity}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0004}
        shadow-normalBias={0.016}
      />
      <directionalLight
        position={[-3.5, 2.5, -3.5]}
        color={bgPreset.lighting.rimColor}
        intensity={bgPreset.lighting.rimIntensity}
      />
      <directionalLight position={[0, -2, 2]} intensity={bgPreset.lighting.fillIntensity} />

      <group ref={groupContainerRef} position={[0, 0.05, 0]}>
        {loadedGltf ? (
          <primitive object={loadedGltf} />
        ) : (
          <>
            {mannequinGroup && <primitive object={mannequinGroup} />}
            {proceduralGroup && <primitive object={proceduralGroup} />}
            {stripeRibbonsGroup && <primitive object={stripeRibbonsGroup} />}
          </>
        )}
      </group>

      <ContactShadows
        position={[0, hasMannequin ? -1.1 : -0.78, 0]}
        color={bgPreset.shadowColor}
        opacity={bgPreset.shadowOpacity}
        scale={3.6}
        blur={2.4}
        far={2}
      />

      <OrbitControls
        ref={controlsRef}
        enablePan={false}
        minDistance={1.6}
        maxDistance={4.8}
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
  mannequinMode?: MannequinStyle;
  background?: StudioBackgroundId;
  className?: string;
  onUserOrbitStart?: () => void;
}

export const ThreeJerseyViewport = forwardRef<
  ThreeJerseyViewportHandle,
  ThreeJerseyViewportProps
>(function ThreeJerseyViewport(
  {
    config,
    uvZones,
    meshUrl,
    mannequinMode = 'none',
    background = 'studio-light',
    className,
    onUserOrbitStart,
  },
  ref
) {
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
          mannequinMode={mannequinMode}
          background={background}
          sceneApiRef={sceneApiRef}
          onUserOrbitStart={onUserOrbitStart}
        />
      </Canvas>
    </div>
  );
});
