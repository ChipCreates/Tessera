// Geo host contract: the sandbox scenes (playground, Blast, Tower,
// falling levels — integrated from GEOMETRIC, 2026-12-27) mount inside
// Tessera instead of owning the page. The React shell provides the DOM
// nodes and navigation; scenes dispose cleanly on unmount.

export type GeoMode = "playground" | "levels" | "blast" | "tower";

export interface GeoHost {
  container: HTMLElement;
  hud: HTMLElement;
  bar: HTMLElement;
  navigate: (mode: GeoMode, level?: number) => void;
  restart: () => void;
}

export interface GeoScene {
  run(): void;
  dispose(): void;
}
