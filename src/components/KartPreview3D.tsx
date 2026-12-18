import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildKartMesh, type KartMeshHandles } from '../game/kartMesh';
import type { KartConfig } from '../game/types';
import { detectSoftwareWebGL } from '../game/world3d';

interface KartPreview3DProps {
  kart: KartConfig;
  className?: string;
}

export function KartPreview3D({ kart, className = '' }: KartPreview3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const kartMeshRef = useRef<KartMeshHandles | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);
  const angleRef = useRef<number>(0.62);
  const prevKartRef = useRef<KartConfig>(kart);

  // Swap drop-in animation & burst spark refs
  const swapBounceRef = useRef<{
    active: boolean;
    startedAt: number;
    part: 'body' | 'tire' | 'glider' | 'color';
  }>({ active: false, startedAt: 0, part: 'body' });
  const sparksRef = useRef<Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }>>([]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || 340, container.clientHeight || 260);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      36,
      (container.clientWidth || 340) / (container.clientHeight || 260),
      0.1,
      50
    );
    camera.position.set(3.2, 2.15, 3.85);
    camera.lookAt(0, 0.72, 0);

    // Studio 3-point + dramatic overhead spotlight lighting
    const hemi = new THREE.HemisphereLight('#c7d2fe', '#090d16', 0.65);
    const spot = new THREE.SpotLight('#fff6db', 38, 22, Math.PI / 4, 0.55, 1.4);
    spot.position.set(2.4, 6.2, 3.2);
    spot.target.position.set(0, 0.5, 0);
    const rim = new THREE.DirectionalLight('#22d3ee', 1.4);
    rim.position.set(-4, 3.2, -3.5);
    const fill = new THREE.DirectionalLight('#f59e0b', 0.75);
    fill.position.set(3.8, 1.5, -2.5);
    scene.add(hemi, spot, spot.target, rim, fill);

    // Turntable multi-tier metallic plinth with glowing cyan/gold neon rings
    const discGeo = new THREE.CylinderGeometry(1.78, 1.92, 0.16, 48);
    const discMat = new THREE.MeshStandardMaterial({
      color: '#111827',
      metalness: 0.78,
      roughness: 0.24,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = -0.09;
    scene.add(disc);

    const outerNeonGeo = new THREE.RingGeometry(1.68, 1.77, 64);
    const outerNeonMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      side: THREE.DoubleSide,
    });
    const outerNeon = new THREE.Mesh(outerNeonGeo, outerNeonMat);
    outerNeon.rotation.x = -Math.PI / 2;
    outerNeon.position.y = 0.002;

    const innerNeonGeo = new THREE.RingGeometry(1.25, 1.29, 64);
    const innerNeonMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
    });
    const innerNeon = new THREE.Mesh(innerNeonGeo, innerNeonMat);
    innerNeon.rotation.x = -Math.PI / 2;
    innerNeon.position.y = 0.002;
    scene.add(outerNeon, innerNeon);

    const mesh = buildKartMesh(kart, false, { showroomGlider: true });
    mesh.root.rotation.y = angleRef.current;
    scene.add(mesh.root);
    kartMeshRef.current = mesh;

    // Spark burst pool for part swapping
    const sparkGeo = new THREE.OctahedronGeometry(0.065, 0);
    for (let i = 0; i < 16; i++) {
      const sMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#38bdf8' : '#facc15',
        transparent: true,
        opacity: 0,
      });
      const sm = new THREE.Mesh(sparkGeo, sMat);
      sm.visible = false;
      scene.add(sm);
      sparksRef.current.push({ mesh: sm, vx: 0, vy: 0, vz: 0, life: 0 });
    }

    let pendingRender = false;
    let disposed = false;
    let rafId = 0;

    const requestRender = () => {
      if (pendingRender || disposed) return;
      pendingRender = true;
      requestAnimationFrame(() => {
        pendingRender = false;
        if (disposed) return;
        renderer.render(scene, camera);
      });
    };
    requestRenderRef.current = requestRender;

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (!w || !h) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    ro.observe(container);

    let dragging = false;
    let lastX = 0;
    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      angleRef.current += dx * 0.012;
      if (kartMeshRef.current) {
        kartMeshRef.current.root.rotation.y = angleRef.current;
      }
      requestRender();
    };
    const onPointerUp = () => {
      dragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);

    if (!isSoftwareGl) {
      let prev = performance.now();
      const spin = (now: number) => {
        if (disposed) return;
        const dt = Math.min(0.05, (now - prev) / 1000);
        prev = now;

        const km = kartMeshRef.current;
        if (km) {
          if (!dragging) {
            angleRef.current += dt * 0.55;
            km.root.rotation.y = angleRef.current;
          }

          // Part swap drop-in + suspension bounce
          if (swapBounceRef.current.active) {
            const elapsed = (now - swapBounceRef.current.startedAt) / 1000;
            const dur = 0.44;
            if (elapsed >= dur) {
              swapBounceRef.current.active = false;
              km.chassisMount.position.y = 0;
              km.wheelsMount.position.y = 0;
              km.gliderMount.position.y = 0;
              km.bodyGroup.position.y = 0;
              km.bodyGroup.scale.set(1, 1, 1);
            } else {
              const t = elapsed / dur;
              const drop = Math.max(0, 1 - t * 2.2);
              const bounce = Math.sin(t * Math.PI * 2.5) * Math.exp(-t * 4.5) * 0.09;
              if (swapBounceRef.current.part === 'glider') {
                km.gliderMount.position.y = drop * 1.15;
              } else if (swapBounceRef.current.part === 'tire') {
                km.wheelsMount.position.y = drop * 0.6;
              } else {
                km.chassisMount.position.y = drop * 0.95;
              }
              km.bodyGroup.position.y = Math.max(0, -bounce * 0.4);
              km.bodyGroup.scale.set(1 + bounce * 0.4, 1 - bounce * 0.5, 1 + bounce * 0.4);
            }
          }

          km.updateVisuals({
            steerAngle: Math.sin(now * 0.002) * 0.14,
            wheelSpinRad: now * 0.0028,
            driftDir: 0,
            driftTier: 0,
            isBoosted: false,
            isShrunk: false,
            spinAngle: 0,
            dt,
          });
        }

        // Update burst sparks
        for (const sp of sparksRef.current) {
          if (sp.life > 0) {
            sp.life -= dt * 2.2;
            sp.mesh.position.x += sp.vx * dt;
            sp.mesh.position.y += sp.vy * dt;
            sp.mesh.position.z += sp.vz * dt;
            sp.vy -= 4.5 * dt;
            sp.mesh.rotation.x += dt * 10;
            sp.mesh.rotation.y += dt * 10;
            const mat = sp.mesh.material as THREE.MeshBasicMaterial;
            mat.opacity = Math.max(0, sp.life);
            if (sp.life <= 0) sp.mesh.visible = false;
          }
        }

        renderer.render(scene, camera);
        rafId = requestAnimationFrame(spin);
      };
      rafId = requestAnimationFrame(spin);
    } else {
      requestRender();
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      envTarget.dispose();
      discGeo.dispose();
      discMat.dispose();
      outerNeonGeo.dispose();
      outerNeonMat.dispose();
      innerNeonGeo.dispose();
      innerNeonMat.dispose();
      sparkGeo.dispose();
      for (const sp of sparksRef.current) (sp.mesh.material as THREE.Material).dispose();
      sparksRef.current = [];
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
      kartMeshRef.current = null;
      requestRenderRef.current = null;
    };
  }, []);

  // Swap 3D kart geometry & trigger drop-in + spark burst animation whenever kart changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    const prev = prevKartRef.current;
    let changedPart: 'body' | 'tire' | 'glider' | 'color' | null = null;
    if (prev.bodyId !== kart.bodyId) changedPart = 'body';
    else if (prev.tireId !== kart.tireId) changedPart = 'tire';
    else if (prev.gliderId !== kart.gliderId) changedPart = 'glider';
    else if (prev.color !== kart.color) changedPart = 'color';
    prevKartRef.current = kart;

    if (kartMeshRef.current) {
      scene.remove(kartMeshRef.current.root);
    }
    const nextMesh = buildKartMesh(kart, false, { showroomGlider: true });
    nextMesh.root.rotation.y = angleRef.current;
    scene.add(nextMesh.root);
    kartMeshRef.current = nextMesh;

    if (changedPart) {
      swapBounceRef.current = {
        active: true,
        startedAt: performance.now(),
        part: changedPart,
      };
      sparksRef.current.forEach((sp, i) => {
        const theta = (i / sparksRef.current.length) * Math.PI * 2;
        const speed = 2.0 + (i % 3) * 0.8;
        sp.mesh.position.set(
          Math.cos(theta) * 0.5,
          changedPart === 'glider' ? 1.4 : 0.65,
          Math.sin(theta) * 0.5
        );
        sp.vx = Math.cos(theta) * speed;
        sp.vy = 1.6 + (i % 4) * 0.4;
        sp.vz = Math.sin(theta) * speed;
        sp.life = 1;
        sp.mesh.visible = true;
      });
    }

    requestRenderRef.current?.();
  }, [kart]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full cursor-grab active:cursor-grabbing select-none ${className}`}
      title="ドラッグで3D回転"
    />
  );
}
