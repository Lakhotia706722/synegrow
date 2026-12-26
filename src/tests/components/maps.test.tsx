import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { type MapMarker, type MapRoute } from "@/lib/types";
import { isUsableLocation, mapMarkerSchema, mapRouteSchema } from "@/lib/validations/map";

// ── A recording stand-in for MapLibre ────────────────────────────────────────

type Handler = (e?: unknown) => void;

class FakeSource {
  data: unknown;
  setData = vi.fn((d: unknown) => {
    this.data = d;
    return Promise.resolve();
  });
  constructor(data: unknown) {
    this.data = data;
  }
}

class FakeMap {
  static instances: FakeMap[] = [];
  static throwOnCreate = false;
  options: Record<string, unknown>;
  handlers: { type: string; layer?: string; fn: Handler }[] = [];
  sources = new Map<string, FakeSource>();
  layers: string[] = [];
  canvas = document.createElement("canvas");
  remove = vi.fn();
  fitBounds = vi.fn();
  easeTo = vi.fn();
  jumpTo = vi.fn();
  setPaintProperty = vi.fn();
  addControl = vi.fn();
  touchZoomRotate = { disableRotation: vi.fn() };
  constructor(options: Record<string, unknown>) {
    if (FakeMap.throwOnCreate) throw new Error("WebGL context lost");
    this.options = options;
    FakeMap.instances.push(this);
  }
  on(type: string, layerOrFn: string | Handler, fn?: Handler) {
    if (typeof layerOrFn === "function") this.handlers.push({ type, fn: layerOrFn });
    else this.handlers.push({ type, layer: layerOrFn, fn: fn! });
    return this;
  }
  emit(type: string, event?: unknown, layer?: string) {
    for (const h of this.handlers) if (h.type === type && h.layer === layer) h.fn(event);
  }
  addSource(id: string, spec: { data: unknown }) {
    this.sources.set(id, new FakeSource(spec.data));
  }
  addLayer(layer: { id: string }) {
    this.layers.push(layer.id);
  }
  getSource(id: string) {
    return this.sources.get(id);
  }
  getCanvas() {
    return this.canvas;
  }
  queryRenderedFeatures() {
    return [];
  }
}

const maplibreModule = { loaded: false };
const setWorkerUrl = vi.fn();
vi.mock("maplibre-gl", () => {
  maplibreModule.loaded = true;
  return {
    Map: FakeMap,
    NavigationControl: class {},
    setWorkerUrl: (...a: unknown[]) => setWorkerUrl(...a),
    getVersion: () => "6.23.1",
  };
});

// ── Browser capabilities jsdom lacks ─────────────────────────────────────────

let webgl = true;
let reducedMotion = false;

beforeEach(() => {
  FakeMap.instances = [];
  FakeMap.throwOnCreate = false;
  webgl = true;
  reducedMotion = false;
  setWorkerUrl.mockReset();
  document.documentElement.classList.remove("dark");
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(((type: string) => {
    if (type === "webgl2" || type === "webgl") return webgl ? ({ getExtension: () => null } as unknown as WebGLRenderingContext) : null;
    if (type === "2d") {
      return {
        fillStyle: "",
        fillRect: () => {},
        getImageData: () => ({ data: new Uint8ClampedArray([10, 20, 30, 255]) }),
      } as unknown as CanvasRenderingContext2D;
    }
    return null;
  }) as typeof HTMLCanvasElement.prototype.getContext);
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        matches: query.includes("reduce") ? reducedMotion : false,
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
});

afterEach(() => vi.restoreAllMocks());

const { LiveMap } = await import("@/components/maps");
const { splitRoute, partitionMarkers, usableRoutes, boundsOf } = await import("@/components/maps");
const { markersToGeoJSON, routesToGeoJSON } = await import("@/components/maps/map-geo");

const PICKUP: MapMarker = { id: "p", category: "pickup", position: { lat: 19.119, lng: 72.847 }, label: "Andheri hub" };
const DROP: MapMarker = { id: "d", category: "dropoff", position: { lat: 19.136, lng: 72.828 }, label: "Customer" };
const RIDER: MapMarker = { id: "r", category: "rider", position: { lat: 19.125, lng: 72.84 }, label: "Rider", state: "busy" };
const ROUTE: MapRoute = { id: "route", points: [PICKUP.position, DROP.position], progress: 0.4 };

async function mounted() {
  await waitFor(() => expect(FakeMap.instances).toHaveLength(1));
  const map = FakeMap.instances[0]!;
  act(() => map.emit("load"));
  return map;
}

const markerData = (map: FakeMap) =>
  map.getSource("markers")!.data as { features: { id: string; geometry: { coordinates: [number, number] } }[] };

describe("LiveMap loading and lifecycle", () => {
  it("MapLibre is not loaded by importing the maps module, only when a map renders", async () => {
    expect(maplibreModule.loaded).toBe(false);
    render(<LiveMap label="Delivery route" markers={[PICKUP, DROP]} routes={[ROUTE]} />);
    await waitFor(() => expect(maplibreModule.loaded).toBe(true));
  });

  it("starts the map with cooperative gestures, visible attribution and the vendored worker", async () => {
    render(<LiveMap label="Delivery route" markers={[PICKUP, DROP]} routes={[ROUTE]} />);
    const map = await mounted();
    expect(map.options).toMatchObject({ cooperativeGestures: true, attributionControl: { compact: false } });
    expect(setWorkerUrl).toHaveBeenCalledWith("/vendor/maplibre-gl-worker.mjs?v=6.23.1");
    expect(map.layers).toEqual(["route-travelled", "route-remaining", "marker-circles"]);
    await waitFor(() => expect(markerData(map).features.map((f) => f.id)).toEqual(["p", "d"]));
    expect(map.fitBounds).toHaveBeenCalledWith(expect.any(Array), expect.objectContaining({ duration: 600 }));
  });

  it("gives MapLibre a full-size container that its stylesheet can't collapse", async () => {
    render(<LiveMap label="Delivery route" markers={[PICKUP, DROP]} />);
    const map = await mounted();
    const container = map.options["container"] as HTMLElement;
    // MapLibre's CSS sets `position: relative` on its container; if that element
    // were also the `absolute inset-0` box, it would collapse to zero height.
    expect(container.className).not.toMatch(/\babsolute\b|\binset-0\b/);
    expect(container.className).toMatch(/\bh-full\b/);
    expect(container.parentElement?.className).toMatch(/\babsolute\b/);
  });

  it("updates moved markers in place without recreating the map or moving the camera", async () => {
    const { rerender } = render(<LiveMap label="Live" markers={[PICKUP, DROP, RIDER]} />);
    const map = await mounted();
    await waitFor(() => expect(markerData(map).features).toHaveLength(3));
    const fits = map.fitBounds.mock.calls.length;
    const moved = { ...RIDER, position: { lat: 19.13, lng: 72.835 } };
    rerender(<LiveMap label="Live" markers={[PICKUP, DROP, moved]} />);
    await waitFor(() => expect(markerData(map).features.find((f) => f.id === "r")?.geometry.coordinates).toEqual([72.835, 19.13]));
    expect(FakeMap.instances).toHaveLength(1);
    expect(map.fitBounds.mock.calls.length).toBe(fits);
  });

  it("re-fits the camera when fitKey changes", async () => {
    const { rerender } = render(<LiveMap label="Live" markers={[PICKUP, DROP]} fitKey="a" />);
    const map = await mounted();
    await waitFor(() => expect(map.fitBounds).toHaveBeenCalledTimes(1));
    rerender(<LiveMap label="Live" markers={[PICKUP, DROP]} fitKey="b" />);
    await waitFor(() => expect(map.fitBounds).toHaveBeenCalledTimes(2));
  });

  it("removes the map on unmount", async () => {
    const { unmount } = render(<LiveMap label="Live" markers={[PICKUP]} />);
    const map = await mounted();
    unmount();
    expect(map.remove).toHaveBeenCalledTimes(1);
  });

  it("follows the light/dark theme by repainting, not rebuilding", async () => {
    render(<LiveMap label="Live" markers={[PICKUP]} />);
    const map = await mounted();
    document.documentElement.classList.add("dark");
    await waitFor(() => expect(map.setPaintProperty).toHaveBeenCalledWith("tiles", "raster-brightness-min", 1));
    expect(FakeMap.instances).toHaveLength(1);
  });

  it("reduced motion: no fades and no animated camera moves", async () => {
    reducedMotion = true;
    render(<LiveMap label="Live" markers={[PICKUP, DROP]} />);
    const map = await mounted();
    expect(map.options.fadeDuration).toBe(0);
    await waitFor(() => expect(map.fitBounds).toHaveBeenCalledWith(expect.any(Array), expect.objectContaining({ duration: 0 })));
  });
});

describe("LiveMap fallbacks", () => {
  it("without WebGL, shows the route diagram and the list, and never loads MapLibre's map", async () => {
    webgl = false;
    render(<LiveMap label="Delivery route" markers={[PICKUP, DROP]} routes={[ROUTE]} />);
    expect(await screen.findByText(/can't display the map/)).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
    // Named in the diagram and, visibly (not screen-reader-only), in the list.
    const listed = screen.getAllByText("Andheri hub").filter((el) => el.closest("li"));
    expect(listed).toHaveLength(1);
    expect(listed[0]!.closest(".sr-only")).toBeNull();
    expect(screen.queryByRole("button", { name: /show as list/i })).not.toBeInTheDocument();
    expect(FakeMap.instances).toHaveLength(0);
  });

  it("if the map fails to start, falls back the same way", async () => {
    FakeMap.throwOnCreate = true;
    render(<LiveMap label="Delivery route" markers={[PICKUP, DROP]} routes={[ROUTE]} />);
    expect(await screen.findByText(/map couldn't load/)).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
  });

  it("if street tiles keep failing, keeps markers and shows progress with a notice", async () => {
    render(<LiveMap label="Delivery route" markers={[PICKUP, DROP]} routes={[ROUTE]} />);
    const map = await mounted();
    act(() => {
      for (let i = 0; i < 3; i++) map.emit("error", { sourceId: "tiles", error: new Error("429") });
    });
    expect(await screen.findByText(/tiles aren't loading/)).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(FakeMap.instances).toHaveLength(1);
    expect(markerData(map).features).toHaveLength(2);
  });

  it("markers without a usable location are listed, not drawn", async () => {
    const lost: MapMarker = { id: "x", category: "rider", position: { lat: 0, lng: 0 }, label: "Rider without GPS" };
    render(<LiveMap label="Live" markers={[PICKUP, lost]} />);
    const map = await mounted();
    await waitFor(() => expect(markerData(map).features.map((f) => f.id)).toEqual(["p"]));
    expect(screen.getByText(/Location unavailable/)).toBeInTheDocument();
  });
});

describe("LiveMap text alternative and selection", () => {
  it("the list is always in the page for screen readers, and can be shown", async () => {
    render(<LiveMap label="Live" markers={[PICKUP, DROP]} />);
    await mounted();
    const toggle = screen.getByRole("button", { name: /show as list/i });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Customer", { selector: "span" })).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: /hide list/i })).toHaveAttribute("aria-expanded", "true");
  });

  it("selecting from the list or the map shows details; closing clears it", async () => {
    const onSelect = vi.fn();
    const { rerender } = render(<LiveMap label="Live" markers={[PICKUP, RIDER]} selectedId={null} onSelect={onSelect} />);
    const map = await mounted();
    fireEvent.click(screen.getByRole("button", { name: /show as list/i }));
    fireEvent.click(screen.getByRole("button", { name: /Rider/ }));
    expect(onSelect).toHaveBeenLastCalledWith("r");
    act(() => map.emit("click", { features: [{ properties: { id: "p" } }] }, "marker-circles"));
    expect(onSelect).toHaveBeenLastCalledWith("p");
    rerender(<LiveMap label="Live" markers={[PICKUP, RIDER]} selectedId="r" onSelect={onSelect} />);
    expect(screen.getAllByText("Rider · On a delivery").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Close details" }));
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });
});

describe("map geometry and validation", () => {
  it("splits a route at its progress", () => {
    const { travelled, remaining, at } = splitRoute([{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 0, lng: 2 }], 0.75);
    expect(at.lng).toBeCloseTo(1.5, 5);
    expect(travelled.at(-1)).toEqual(at);
    expect(remaining[0]).toEqual(at);
    expect(splitRoute([{ lat: 1, lng: 1 }, { lat: 1, lng: 2 }], 1).remaining).toHaveLength(1);
  });

  it("drops unusable points and routes", () => {
    expect(partitionMarkers([PICKUP, { ...DROP, position: { lat: 91, lng: 0 } }]).unplaced.map((m) => m.id)).toEqual(["d"]);
    expect(usableRoutes([{ id: "bad", points: [PICKUP.position, { lat: Number.NaN, lng: 1 }] }])).toEqual([]);
    expect(boundsOf([])).toBeUndefined();
  });

  it("route GeoJSON has travelled and remaining parts; markers carry rider availability on the outline", () => {
    expect(routesToGeoJSON([ROUTE]).features.map((f) => f.properties.part)).toEqual(["travelled", "remaining"]);
    const palette = { rider: "R", pickup: "P", dropoff: "D", hub: "H", available: "A", busy: "B", offline: "O", selectedRing: "S", route: "L", routeTravelled: "T", surface: "W" };
    const [rider] = markersToGeoJSON([RIDER], null, palette).features;
    expect(rider?.properties).toMatchObject({ color: "R", stroke: "B", selected: false });
    expect(markersToGeoJSON([RIDER], "r", palette).features[0]?.properties).toMatchObject({ stroke: "S", selected: true });
  });

  it("validates markers, routes and coordinates", () => {
    expect(mapMarkerSchema.safeParse(PICKUP).success).toBe(true);
    expect(mapMarkerSchema.safeParse({ ...PICKUP, position: { lat: 120, lng: 0 } }).success).toBe(false);
    expect(mapRouteSchema.safeParse({ id: "r", points: [PICKUP.position] }).success).toBe(false);
    expect(isUsableLocation({ lat: 19, lng: 72 })).toBe(true);
    expect(isUsableLocation({ lat: 0, lng: 0 })).toBe(false);
    expect(isUsableLocation(null)).toBe(false);
  });
});

describe("vendored MapLibre worker", () => {
  it("matches the installed maplibre-gl version (run `npm run sync:map-worker` if this fails)", () => {
    const require = createRequire(import.meta.url);
    const installed = join(dirname(require.resolve("maplibre-gl/package.json")), "dist", "maplibre-gl-worker.mjs");
    const vendored = join(process.cwd(), "public", "vendor", "maplibre-gl-worker.mjs");
    expect(readFileSync(vendored).equals(readFileSync(installed))).toBe(true);
  });
});
