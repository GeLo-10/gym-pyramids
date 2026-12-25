import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

interface ThreePyramidCanvasProps {
  /** 0..1. If omitted, the pyramid follows the page's own scroll. */
  scrollProgress?: number;
  className?: string;
}

export const ThreePyramidCanvas: React.FC<ThreePyramidCanvasProps> = ({
  scrollProgress,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<number>(scrollProgress ?? 0);
  scrollRef.current = scrollProgress ?? scrollRef.current;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // Scene, Camera, Renderer
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(0, 0, 7.5);

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.innerWidth < 768 ? 1.25 : 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    container.appendChild(renderer.domElement);

    // Group for entire 3D structure
    const mainGroup = new THREE.Group();
    scene.add(mainGroup);

    // Lighting — MeshStandardMaterial is black with no lights.
    scene.add(new THREE.AmbientLight(0xffffff, 0.45));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
    keyLight.position.set(4, 6, 6);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xf59e0b, 0.9);
    rimLight.position.set(-5, -2, -4);
    scene.add(rimLight);
    const glowLight = new THREE.PointLight(0xf59e0b, 8, 30, 2);
    glowLight.position.set(0, 1.2, 3);
    scene.add(glowLight);

    // 1. Base Dark Obsidian Pyramid
    // CylinderGeometry with 4 radial segments = 4-sided pyramid
    const pyramidGeo = new THREE.CylinderGeometry(0, 2.2, 2.6, 4, 1);
    const pyramidMat = new THREE.MeshStandardMaterial({
      color: 0x141416,
      metalness: 0.85,
      roughness: 0.25,
      flatShading: true,
    });
    const pyramid = new THREE.Mesh(pyramidGeo, pyramidMat);
    pyramid.position.y = -0.2;
    pyramid.rotation.y = Math.PI / 4; // Face diamond forward
    mainGroup.add(pyramid);

    // 2. Glowing Golden Capstone (Pyramidion)
    const capstoneGeo = new THREE.CylinderGeometry(0, 0.75, 0.85, 4, 1);
    const capstoneMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.6,
      metalness: 0.95,
      roughness: 0.15,
      flatShading: true,
    });
    const capstone = new THREE.Mesh(capstoneGeo, capstoneMat);
    capstone.position.y = 0.68;
    capstone.rotation.y = Math.PI / 4;
    mainGroup.add(capstone);

    // 3. Golden Wireframe Edge Highlights
    const edgesGeo = new THREE.EdgesGeometry(pyramidGeo);
    const edgesMat = new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      linewidth: 2,
      transparent: true,
      opacity: 0.85,
    });
    const wireframe = new THREE.LineSegments(edgesGeo, edgesMat);
    wireframe.position.copy(pyramid.position);
    wireframe.rotation.copy(pyramid.rotation);
    mainGroup.add(wireframe);

    // Sizing: pull the camera back a touch on narrow screens so it fits.
    const fitCamera = () => {
      const aspect = camera.aspect;
      camera.position.z = aspect < 1 ? 11 : 7.5;
    };
    fitCamera();

    // Follow the page scroll when no explicit progress is supplied.
    const trackScroll = scrollProgress === undefined;
    const onScroll = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      scrollRef.current = Math.min(1, Math.max(0, window.scrollY / max));
    };
    if (trackScroll) {
      onScroll();
      window.addEventListener('scroll', onScroll, { passive: true });
    }

    // Animation loop
    const clock = new THREE.Clock();
    let raf = 0;
    const animate = () => {
      const t = clock.getElapsedTime();
      const sp = scrollRef.current;

      mainGroup.rotation.y = t * 0.22 + sp * Math.PI * 2;
      mainGroup.rotation.x = Math.sin(t * 0.4) * 0.05 + sp * 0.35;
      mainGroup.position.y = Math.sin(t * 0.8) * 0.08 - sp * 0.6;

      capstoneMat.emissiveIntensity = 0.5 + Math.sin(t * 1.6) * 0.25;
      glowLight.intensity = 7 + Math.sin(t * 1.6) * 2;

      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    };
    animate();

    // Resize
    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      fitCamera();
    };
    window.addEventListener('resize', onResize);

    // Cleanup
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      if (trackScroll) window.removeEventListener('scroll', onScroll);

      pyramidGeo.dispose();
      pyramidMat.dispose();
      capstoneGeo.dispose();
      capstoneMat.dispose();
      edgesGeo.dispose();
      edgesMat.dispose();

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [scrollProgress]);

  return <div ref={mountRef} className={className} />;
};

export default ThreePyramidCanvas;
