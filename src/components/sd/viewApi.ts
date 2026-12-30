/** Etkin görünümün (2D harita / 3D sahne) yakınlaştırma düğmelerine açtığı arayüz. */
export type ViewApi = {
  zoomIn: () => void;
  zoomOut: () => void;
  /** Tüm hattı kadraja al (göz hizasında: başlangıç noktasına dön). */
  fit: () => void;
};
export type ViewApiRef = { current: ViewApi | null };
