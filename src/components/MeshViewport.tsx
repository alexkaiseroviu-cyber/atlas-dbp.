import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, Platform, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import type { CameraProjection, MeshData, MeshShadingMode, OrthoView } from '../domain/types';
import { meshStats } from '../geometry/mesh';
import { useTheme } from '../theme/ThemeProvider';

type Props = {
  mesh: MeshData | null;
  shading: MeshShadingMode;
  projection: CameraProjection;
  orthoView: OrthoView;
  gridVisible: boolean;
  axisVisible: boolean;
};

/**
 * Web: Three.js WebGL viewport with drag orbit.
 * Native: projected wireframe substitute until expo-gl is device-verified.
 * Browser preview does not imply native Metal/Vulkan or LiDAR access.
 */
export function MeshViewport(props: Props) {
  const { colors } = useTheme();
  if (Platform.OS === 'web') {
    return <WebMeshViewport {...props} />;
  }
  return <NativeMeshFallback {...props} colors={colors} />;
}

function WebMeshViewport({
  mesh,
  shading,
  projection,
  orthoView,
  gridVisible,
  axisVisible,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ width: 320, height: 240 });
  const dragRef = useRef({ yaw: 0.7, pitch: 0.4, dragging: false, lastX: 0, lastY: 0 });
  const { colors } = useTheme();

  useEffect(() => {
    let disposed = false;
    let renderer: any;
    let animationId = 0;
    let camera: any;
    let scene: any;
    let THREE: any;

    async function mount() {
      THREE = await import('three');
      if (disposed || !canvasRef.current) return;

      renderer = new THREE.WebGLRenderer({ canvas: canvasRef.current, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(size.width, size.height, false);
      renderer.setClearColor(colors.bgElevated, 1);

      scene = new THREE.Scene();
      const aspect = size.width / Math.max(1, size.height);
      const perspective = new THREE.PerspectiveCamera(45, aspect, 0.01, 100);
      const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
      camera = projection === 'orthographic' ? ortho : perspective;

      scene.add(new THREE.HemisphereLight(0xffffff, 0x223344, 1.05));
      const key = new THREE.DirectionalLight(0xffffff, 1.15);
      key.position.set(2.5, 4, 3);
      scene.add(key);

      if (gridVisible) scene.add(new THREE.GridHelper(2, 20, colors.lineStrong, colors.grid));
      if (axisVisible) scene.add(new THREE.AxesHelper(0.75));

      let radius = 0.5;
      if (mesh && mesh.positions.length >= 9) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(mesh.positions), 3));
        if (mesh.normals.length === mesh.positions.length) {
          geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(mesh.normals), 3));
        } else {
          geometry.computeVertexNormals();
        }
        if (mesh.uvs.length) {
          geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(mesh.uvs), 2));
        }
        geometry.setIndex(Array.from(mesh.indices));
        geometry.computeBoundingSphere();
        radius = geometry.boundingSphere?.radius || 0.5;

        const [r, g, b] = mesh.material.baseColor;
        const material = new THREE.MeshStandardMaterial({
          color: new THREE.Color(r, g, b),
          metalness: mesh.material.metallic,
          roughness: mesh.material.roughness,
          wireframe: shading === 'wireframe',
          flatShading: shading === 'solid',
        });
        scene.add(new THREE.Mesh(geometry, material));
      }

      const distance = Math.max(0.8, radius * 2.6);
      const canvas = canvasRef.current;

      const onPointerDown = (event: PointerEvent) => {
        dragRef.current.dragging = true;
        dragRef.current.lastX = event.clientX;
        dragRef.current.lastY = event.clientY;
      };
      const onPointerUp = () => {
        dragRef.current.dragging = false;
      };
      const onPointerMove = (event: PointerEvent) => {
        if (!dragRef.current.dragging || orthoView !== 'free') return;
        const dx = event.clientX - dragRef.current.lastX;
        const dy = event.clientY - dragRef.current.lastY;
        dragRef.current.lastX = event.clientX;
        dragRef.current.lastY = event.clientY;
        dragRef.current.yaw += dx * 0.01;
        dragRef.current.pitch = Math.max(-1.4, Math.min(1.4, dragRef.current.pitch + dy * 0.01));
      };
      const onWheel = (event: WheelEvent) => {
        event.preventDefault();
      };

      canvas.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('wheel', onWheel, { passive: false });

      const renderLoop = () => {
        animationId = requestAnimationFrame(renderLoop);
        placeCamera(camera, orthoView, distance, projection === 'orthographic', radius, dragRef.current.yaw, dragRef.current.pitch);
        renderer.render(scene, camera);
      };
      renderLoop();

      return () => {
        canvas.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('wheel', onWheel);
      };
    }

    let detach: void | (() => void);
    mount().then((cleanup) => {
      detach = cleanup;
    }).catch(() => undefined);

    return () => {
      disposed = true;
      cancelAnimationFrame(animationId);
      if (typeof detach === 'function') detach();
      renderer?.dispose?.();
    };
  }, [mesh, shading, projection, orthoView, gridVisible, axisVisible, size.width, size.height, colors]);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) setSize({ width, height });
  };

  return (
    <View onLayout={onLayout} style={[styles.viewport, { backgroundColor: colors.bgElevated, borderColor: colors.line }]}>
      {React.createElement('canvas', {
        ref: (node: HTMLCanvasElement | null) => {
          canvasRef.current = node;
        },
        width: size.width,
        height: size.height,
        style: { width: '100%', height: '100%', display: 'block', borderRadius: 10 },
      })}
      {!mesh ? (
        <View style={styles.overlay} pointerEvents="none">
          <Text style={[styles.overlayText, { color: colors.textMuted }]}>No mesh loaded</Text>
        </View>
      ) : (
        <View style={styles.overlay} pointerEvents="none">
          <Text style={[styles.overlayText, { color: colors.textMuted }]}>Drag to orbit · WebGL viewport</Text>
        </View>
      )}
    </View>
  );
}

function placeCamera(
  camera: any,
  view: OrthoView,
  distance: number,
  orthographic: boolean,
  radius: number,
  yaw: number,
  pitch: number,
) {
  if (view === 'free') {
    const x = distance * Math.cos(pitch) * Math.sin(yaw);
    const y = distance * Math.sin(pitch);
    const z = distance * Math.cos(pitch) * Math.cos(yaw);
    camera.position.set(x, y, z);
  } else {
    const map: Record<Exclude<OrthoView, 'free'>, [number, number, number]> = {
      front: [0, 0, distance],
      back: [0, 0, -distance],
      left: [-distance, 0, 0],
      right: [distance, 0, 0],
      top: [0, distance, 0.001],
      bottom: [0, -distance, 0.001],
    };
    const [x, y, z] = map[view];
    camera.position.set(x, y, z);
  }
  camera.lookAt(0, 0, 0);
  if (orthographic && camera.isOrthographicCamera) {
    const span = Math.max(0.6, radius * 1.8);
    camera.left = -span;
    camera.right = span;
    camera.top = span;
    camera.bottom = -span;
  }
  camera.updateProjectionMatrix?.();
}

function NativeMeshFallback({
  mesh,
  shading,
  colors,
}: Props & { colors: ReturnType<typeof useTheme>['colors'] }) {
  const stats = useMemo(() => (mesh ? meshStats(mesh) : null), [mesh]);
  const [yaw, setYaw] = useState(0.6);
  const [pitch, setPitch] = useState(0.35);
  const last = useRef({ x: 0, y: 0 });

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          last.current = { x: evt.nativeEvent.pageX, y: evt.nativeEvent.pageY };
        },
        onPanResponderMove: (evt) => {
          const dx = evt.nativeEvent.pageX - last.current.x;
          const dy = evt.nativeEvent.pageY - last.current.y;
          last.current = { x: evt.nativeEvent.pageX, y: evt.nativeEvent.pageY };
          setYaw((value) => value + dx * 0.01);
          setPitch((value) => Math.max(-1.2, Math.min(1.2, value + dy * 0.01)));
        },
      }),
    [],
  );

  const projected = useMemo(() => {
    if (!mesh) return [] as Array<[number, number, number, number]>;
    const lines: Array<[number, number, number, number]> = [];
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    const project = (x: number, y: number, z: number) => {
      const x1 = x * cosY - z * sinY;
      const z1 = x * sinY + z * cosY;
      const y1 = y * cosP - z1 * sinP;
      const z2 = y * sinP + z1 * cosP;
      const depth = z2 + 2.2;
      const scale = 110 / Math.max(0.2, depth);
      return { x: 140 + x1 * scale, y: 110 - y1 * scale };
    };
    const maxTris = Math.min(mesh.indices.length / 3, shading === 'wireframe' ? 400 : 180);
    for (let t = 0; t < maxTris; t++) {
      const i0 = mesh.indices[t * 3] * 3;
      const i1 = mesh.indices[t * 3 + 1] * 3;
      const i2 = mesh.indices[t * 3 + 2] * 3;
      const a = project(mesh.positions[i0], mesh.positions[i0 + 1], mesh.positions[i0 + 2]);
      const b = project(mesh.positions[i1], mesh.positions[i1 + 1], mesh.positions[i1 + 2]);
      const c = project(mesh.positions[i2], mesh.positions[i2 + 1], mesh.positions[i2 + 2]);
      lines.push([a.x, a.y, b.x, b.y], [b.x, b.y, c.x, c.y], [c.x, c.y, a.x, a.y]);
    }
    return lines;
  }, [mesh, yaw, pitch, shading]);

  return (
    <View style={[styles.viewport, { backgroundColor: colors.bgElevated, borderColor: colors.line }]} {...pan.panHandlers}>
      <View style={styles.nativeCanvas}>
        {projected.map((line, index) => {
          const [x1, y1, x2, y2] = line;
          const length = Math.hypot(x2 - x1, y2 - y1);
          const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
          return (
            <View
              key={`edge-${index}`}
              style={{
                position: 'absolute',
                left: x1,
                top: y1,
                width: length,
                height: shading === 'solid' ? 2 : 1,
                backgroundColor: shading === 'wireframe' ? colors.accent : colors.textMuted,
                transform: [{ rotate: `${angle}deg` }],
                transformOrigin: 'left center',
                opacity: 0.75,
              }}
            />
          );
        })}
      </View>
      <View style={styles.overlay} pointerEvents="none">
        <Text style={[styles.overlayText, { color: colors.textMuted }]}>
          {mesh
            ? `Native preview · ${stats?.triangles ?? 0} tris · drag to orbit`
            : 'No mesh loaded'}
        </Text>
        <Text style={[styles.overlayHint, { color: colors.textDim }]}>
          Full WebGL viewport verified in browser. Native expo-gl pathway planned for device builds.
        </Text>
      </View>
      <Pressable onPress={() => { setYaw(0.6); setPitch(0.35); }} style={[styles.resetBtn, { backgroundColor: colors.raised }]}>
        <Text style={{ color: colors.text, fontSize: 12 }}>Reset view</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: {
    flex: 1,
    minHeight: 220,
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  overlay: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    gap: 4,
  },
  overlayText: {
    fontSize: 12,
    fontWeight: '600',
  },
  overlayHint: {
    fontSize: 11,
  },
  nativeCanvas: {
    flex: 1,
  },
  resetBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
});
