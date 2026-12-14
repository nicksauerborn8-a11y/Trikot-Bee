import { ContactShadows, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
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
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DEFAULT_UV_ZONES, type DesignConfig, type UvZones } from '@trikot-bee/shared';
import {
  Badge3DManager,
  disposeBadgeGroupGeometryAndMaterials,
} from './badge3D';
import { createFabricPbrMaps } from './pbrTextures';
import {
  buildProceduralJerseyGroup,
  buildShoulderStripeRibbons,
  disposeSceneResources,
} from './proceduralJersey';
import { buildMannequinGroup, type MannequinStyle } from './proceduralMannequin';
import {
  applyBackgroundCoverTransform,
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
  autoRotate: boolean;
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
  autoRotate,
  sceneApiRef,
  onUserOrbitStart,
}: JerseySceneProps) {
  const { gl, scene, camera, size, invalidate } = useThree();
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const groupContainerRef = useRef<THREE.Group | null>(null);
  const prevMannequinRef = useRef(mannequinMode !== 'none');
  const activeBgPhotoRef = useRef<{ texture: THREE.Texture; aspect: number } | null>(null);
  const camAnimRef = useRef<{
    from: THREE.Vector3;
    to: THREE.Vector3;
    progress: number;
  } | null>(null);
  const [loadedGltf, setLoadedGltf] = useState<THREE.Group | null>(null);
  const [badges3DGroup, setBadges3DGroup] = useState<THREE.Group | null>(null);

  const bgPreset = useMemo(() => getStudioBackgroundPreset(background), [background]);
  const fallbackBgTexture = useMemo(() => createStudioBackgroundTexture(background), [background]);

  // Built-in studio softbox IBL (zero network requests) so fabric sheen and skin contour shade naturally
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();
    invalidate();
    return () => {
      scene.environment = null;
      envTarget.dispose();
    };
  }, [gl, scene, invalidate]);

  useEffect(() => {
    scene.environmentIntensity = bgPreset.envIntensity;
    invalidate();
  }, [scene, bgPreset.envIntensity, invalidate]);

  // Load real photographic background texture with instant fallback and clean VRAM disposal
  useEffect(() => {
    let cancelled = false;
    let photoTexture: THREE.Texture | null = null;
    scene.background = fallbackBgTexture;
    activeBgPhotoRef.current = null;
    invalidate();

    const loader = new THREE.TextureLoader();
    loader.load(
      bgPreset.imageUrl,
      (tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        const img = tex.image as { width?: number; height?: number } | undefined;
        const imgAspect =
          img && img.width && img.height ? img.width / img.height : 16 / 9;
        applyBackgroundCoverTransform(tex, size.width / Math.max(1, size.height), imgAspect);
        photoTexture = tex;
        activeBgPhotoRef.current = { texture: tex, aspect: imgAspect };
        scene.background = tex;
        invalidate();
      },
      undefined,
      () => {
        // Keep lightweight fallback texture if photo fails to load
      }
    );

    return () => {
      cancelled = true;
      activeBgPhotoRef.current = null;
      scene.background = null;
      photoTexture?.dispose();
      fallbackBgTexture.dispose();
    };
  }, [scene, bgPreset.imageUrl, fallbackBgTexture, invalidate]);

  // Keep photographic background cover-fitted on viewport resize without reloading image
  useEffect(() => {
    const active = activeBgPhotoRef.current;
    if (active) {
      applyBackgroundCoverTransform(
        active.texture,
        size.width / Math.max(1, size.height),
        active.aspect
      );
      invalidate();
    }
  }, [size.width, size.height, invalidate]);

  // Persistent single UvCanvasManager, Badge3DManager & calibrated PBR maps per session (zero VRAM leaks)
  const uvManager = useMemo(() => new UvCanvasManager(() => invalidate()), [invalidate]);
  const badgeManager = useMemo(() => new Badge3DManager(), []);
  const pbrMaps = useMemo(() => createFabricPbrMaps(256), []);

  const jerseyMaterial = useMemo(() => {
    return new THREE.MeshPhysicalMaterial({
      map: uvManager.texture,
      normalMap: pbrMaps.normalMap,
      normalScale: new THREE.Vector2(0.52, 0.52),
      roughnessMap: pbrMaps.roughnessMap,
      roughness: 0.86,
      metalness: 0.01,
      aoMap: pbrMaps.aoMap,
      aoMapIntensity: 0.42,
      sheen: 0.42,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color('#F8FAFC'),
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
    return new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.trimColor),
      normalMap: pbrMaps.normalMap,
      normalScale: new THREE.Vector2(0.46, 0.46),
      roughnessMap: pbrMaps.roughnessMap,
      roughness: 0.84,
      metalness: 0.01,
      aoMap: pbrMaps.aoMap,
      aoMapIntensity: 0.4,
      sheen: 0.3,
      sheenRoughness: 0.76,
      sheenColor: new THREE.Color('#F8FAFC'),
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
  }, [pbrMaps]);

  // Tint inner lining and 3D sewn stripes dynamically
  useEffect(() => {
    innerMaterial.color.set(config.baseColor).multiplyScalar(0.55);
    invalidate();
  }, [config.baseColor, innerMaterial, invalidate]);

  useEffect(() => {
    stripeMaterial.color.set(config.trimColor);
    invalidate();
  }, [config.trimColor, stripeMaterial, invalidate]);

  // Adjust material finish dynamically without reallocating material
  useEffect(() => {
    const applyFinish = (mat: THREE.MeshPhysicalMaterial) => {
      if (config.fabricFinish === 'satin') {
        mat.roughness = 0.5;
        mat.metalness = 0.09;
        mat.sheen = 0.52;
        mat.sheenRoughness = 0.46;
        mat.normalScale.set(0.32, 0.32);
      } else if (config.fabricFinish === 'pro-mesh') {
        mat.roughness = 0.92;
        mat.metalness = 0.01;
        mat.sheen = 0.32;
        mat.sheenRoughness = 0.84;
        mat.normalScale.set(0.76, 0.76);
      } else {
        mat.roughness = 0.85;
        mat.metalness = 0.01;
        mat.sheen = 0.42;
        mat.sheenRoughness = 0.72;
        mat.normalScale.set(0.52, 0.52);
      }
      mat.needsUpdate = true;
    };
    applyFinish(jerseyMaterial);
    applyFinish(stripeMaterial);
    invalidate();
  }, [config.fabricFinish, jerseyMaterial, stripeMaterial, invalidate]);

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
  const shortsColorRef = useRef(config.shortsColor ?? '#17191F');
  shortsColorRef.current = config.shortsColor ?? '#17191F';

  const mannequinGroup = useMemo(() => {
    if (loadedGltf || mannequinMode === 'none') return null;
    return buildMannequinGroup(config.cut, mannequinMode, shortsColorRef.current);
  }, [config.cut, mannequinMode, loadedGltf]);

  useEffect(() => {
    if (!mannequinGroup) return;
    const hips = mannequinGroup.getObjectByName('mannequin_hips') as THREE.Mesh | undefined;
    if (hips?.material instanceof THREE.MeshPhysicalMaterial) {
      const colorHex = config.shortsColor ?? '#17191F';
      hips.material.color.set(colorHex);
      hips.material.sheenColor.set(colorHex).lerp(new THREE.Color('#FFFFFF'), 0.35);
      hips.material.needsUpdate = true;
      invalidate();
    }
  }, [mannequinGroup, config.shortsColor, invalidate]);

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
    invalidate();
  }, [mannequinMode, camera, invalidate]);

  useEffect(() => {
    invalidate();
  }, [proceduralGroup, stripeRibbonsGroup, mannequinGroup, badges3DGroup, loadedGltf, autoRotate, invalidate]);

  // Smooth cubic camera-preset glide & demand-driven turntable updates (zero idle GPU work)
  useFrame((_, delta) => {
    const anim = camAnimRef.current;
    if (anim) {
      anim.progress = Math.min(1, anim.progress + Math.min(delta, 0.05) / 0.34);
      const ease = 1 - Math.pow(1 - anim.progress, 3);
      camera.position.lerpVectors(anim.from, anim.to, ease);
      camera.lookAt(0, 0, 0);
      if (controlsRef.current) {
        controlsRef.current.target.set(0, 0, 0);
        controlsRef.current.update();
      }
      if (anim.progress >= 1) {
        camAnimRef.current = null;
      } else {
        invalidate();
      }
      return;
    }
    if (autoRotate && controlsRef.current) {
      controlsRef.current.update();
      invalidate();
    }
  });

  // Trigger throttled 2D UV canvas repaint (skipping badges when real 3D Badge3DManager handles them)
  useEffect(() => {
    uvManager.scheduleRender(config, uvZones, !loadedGltf);
  }, [
    loadedGltf,
    uvZones,
    uvManager,
    config.baseColor,
    config.sleeveColor,
    config.accentColor,
    config.secondaryAccentColor,
    config.collarColor,
    config.cuffColor,
    config.trimColor,
    config.pattern,
    config.patternScale,
    config.patternOpacity,
    config.sleevePattern,
    config.shoulderTrim,
    config.sidePanel,
    config.collarTrim,
    config.cuffTrim,
    config.frontNumber,
    config.collarText,
    config.back,
    config.customTexts,
    config.customOverlay,
    loadedGltf ? config.manufacturer : null,
    loadedGltf ? config.manufacturerLogoColor : null,
    loadedGltf ? config.manufacturerLogoMode : null,
    loadedGltf ? config.manufacturerLogoColors : null,
    loadedGltf ? config.manufacturerLogoGradientStyle : null,
    loadedGltf ? config.manufacturerLogoGradientAngle : null,
    loadedGltf ? config.manufacturerLogoScale : null,
    loadedGltf ? config.manufacturerLogoOffsetX : null,
    loadedGltf ? config.manufacturerLogoOffsetY : null,
    loadedGltf ? config.manufacturerLogoPosition : null,
    loadedGltf ? config.customManufacturerLogoUrl : null,
    loadedGltf ? config.customManufacturerLogoTintMode : null,
    loadedGltf ? config.customManufacturerLogoTintColors : null,
    loadedGltf ? config.customManufacturerLogoTintAngle : null,
    loadedGltf ? config.logos : null,
  ]);

  // Build real extruded 3D conformed badges (manufacturer emblem, official patches & user logos)
  useEffect(() => {
    if (loadedGltf) {
      setBadges3DGroup(null);
      return;
    }

    let cancelled = false;
    void badgeManager.buildGroup(config, uvZones ?? DEFAULT_UV_ZONES).then((group) => {
      if (cancelled || !group) {
        if (group) disposeBadgeGroupGeometryAndMaterials(group);
        return;
      }
      setBadges3DGroup(group);
      invalidate();
    });

    return () => {
      cancelled = true;
    };
  }, [
    loadedGltf,
    badgeManager,
    uvZones,
    invalidate,
    config.cut,
    config.accentColor,
    config.manufacturer,
    config.manufacturerLogoColor,
    config.manufacturerLogoMode,
    config.manufacturerLogoColors,
    config.manufacturerLogoGradientStyle,
    config.manufacturerLogoGradientAngle,
    config.manufacturerLogoScale,
    config.manufacturerLogoOffsetX,
    config.manufacturerLogoOffsetY,
    config.manufacturerLogoPosition,
    config.customManufacturerLogoUrl,
    config.customManufacturerLogoTintMode,
    config.customManufacturerLogoTintColors,
    config.customManufacturerLogoTintAngle,
    config.logos,
  ]);

  // Dispose previous 3D badge geometries/materials on rebuild (preserving cached textures)
  useEffect(() => {
    return () => {
      if (badges3DGroup) {
        disposeBadgeGroupGeometryAndMaterials(badges3DGroup);
      }
    };
  }, [badges3DGroup]);

  // Strict GPU cleanup on unmount
  useEffect(() => {
    const container = groupContainerRef.current;
    return () => {
      if (container) {
        disposeSceneResources(container, uvManager.texture);
      }
      uvManager.dispose();
      badgeManager.dispose();
      pbrMaps.dispose();
      jerseyMaterial.dispose();
      innerMaterial.dispose();
      stripeMaterial.dispose();
    };
  }, [uvManager, badgeManager, pbrMaps, jerseyMaterial, innerMaterial, stripeMaterial]);

  const hasMannequin = mannequinMode !== 'none' && !loadedGltf;

  // Expose standardized camera controls & downscaled front/back WebP snapshot exporter
  useEffect(() => {
    sceneApiRef.current = {
      setCameraView: (view: CameraViewPreset) => {
        const toCoords = getCameraCoords(view, hasMannequin);
        camAnimRef.current = {
          from: camera.position.clone(),
          to: new THREE.Vector3(...toCoords),
          progress: 0,
        };
        invalidate();
      },
      captureSnapshots: async () => {
        camAnimRef.current = null;
        const prevPos = camera.position.clone();
        const prevTarget = controlsRef.current
          ? controlsRef.current.target.clone()
          : new THREE.Vector3(0, 0, 0);

        const srcCanvas = gl.domElement;
        const maxDim = 1024;
        const scale = Math.min(1, maxDim / Math.max(srcCanvas.width || 1, srcCanvas.height || 1));
        const snapCanvas = document.createElement('canvas');
        snapCanvas.width = Math.max(1, Math.round(srcCanvas.width * scale));
        snapCanvas.height = Math.max(1, Math.round(srcCanvas.height * scale));
        const snapCtx = snapCanvas.getContext('2d');

        const renderFrom = (coords: [number, number, number]): string => {
          camera.position.set(...coords);
          camera.lookAt(0, 0, 0);
          if (controlsRef.current) {
            controlsRef.current.target.set(0, 0, 0);
            controlsRef.current.update();
          }
          gl.render(scene, camera);
          if (snapCtx) {
            snapCtx.clearRect(0, 0, snapCanvas.width, snapCanvas.height);
            snapCtx.drawImage(srcCanvas, 0, 0, snapCanvas.width, snapCanvas.height);
            return snapCanvas.toDataURL('image/webp', 0.86);
          }
          return srcCanvas.toDataURL('image/webp', 0.86);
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
        invalidate();

        return { frontDataUrl, backDataUrl };
      },
    };
    return () => {
      sceneApiRef.current = null;
    };
  }, [camera, gl, scene, sceneApiRef, hasMannequin, invalidate]);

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
      <directionalLight position={[0, 5, -1.5]} color="#FFFFFF" intensity={0.35} />
      <directionalLight position={[0, -2, 2]} intensity={bgPreset.lighting.fillIntensity} />

      <group ref={groupContainerRef} position={[0, 0.05, 0]}>
        {loadedGltf ? (
          <primitive object={loadedGltf} />
        ) : (
          <>
            {mannequinGroup && <primitive object={mannequinGroup} />}
            {proceduralGroup && <primitive object={proceduralGroup} />}
            {stripeRibbonsGroup && <primitive object={stripeRibbonsGroup} />}
            {badges3DGroup && <primitive object={badges3DGroup} />}
          </>
        )}
      </group>

      <ContactShadows
        key={`${config.cut}-${mannequinMode}`}
        frames={1}
        resolution={256}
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
        autoRotate={autoRotate}
        autoRotateSpeed={1.8}
        minDistance={1.6}
        maxDistance={4.8}
        minPolarAngle={Math.PI * 0.2}
        maxPolarAngle={Math.PI * 0.78}
        dampingFactor={0.08}
        enableDamping
        onStart={() => {
          camAnimRef.current = null;
          onUserOrbitStart?.();
        }}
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
  autoRotate?: boolean;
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
    autoRotate = false,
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
        frameloop="demand"
        shadows
        dpr={[1, 1.5]}
        camera={{ position: [0, 0.05, 2.55], fov: 36 }}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.06,
        }}
      >
        <JerseyScene
          config={config}
          uvZones={uvZones}
          meshUrl={meshUrl}
          mannequinMode={mannequinMode}
          background={background}
          autoRotate={autoRotate}
          sceneApiRef={sceneApiRef}
          onUserOrbitStart={onUserOrbitStart}
        />
      </Canvas>
    </div>
  );
});
