import {
  BookOpen, BriefcaseBusiness, Camera, Car, Code2, Coffee, Cpu, Database,
  Dumbbell, FlaskConical, Folder, Gamepad2, Globe, Heart, Home, Leaf,
  Lightbulb, Map, Monitor, Mountain, Music, PawPrint, Plane, Rocket,
  ShoppingBag, Smartphone, Star, Terminal, Trophy, Utensils, Video, Wrench,
  type LucideIcon,
} from "lucide-react";

export const SPACE_ICONS: { id: string; label: string; Icon: LucideIcon; color: string; background: string }[] = [
  { id: "folder", label: "Carpeta", Icon: Folder, color: "#B7791F", background: "#FEF3C7" },
  { id: "globe", label: "Web", Icon: Globe, color: "#2563EB", background: "#DBEAFE" },
  { id: "code", label: "Código", Icon: Code2, color: "#0F766E", background: "#CCFBF1" },
  { id: "game", label: "Juegos", Icon: Gamepad2, color: "#7C3AED", background: "#EDE9FE" },
  { id: "palette", label: "Diseño", Icon: Star, color: "#DB2777", background: "#FCE7F3" },
  { id: "book", label: "Libros", Icon: BookOpen, color: "#B45309", background: "#FFEDD5" },
  { id: "music", label: "Música", Icon: Music, color: "#9333EA", background: "#F3E8FF" },
  { id: "camera", label: "Fotografía", Icon: Camera, color: "#475569", background: "#E2E8F0" },
  { id: "video", label: "Vídeo", Icon: Video, color: "#DC2626", background: "#FEE2E2" },
  { id: "shop", label: "Tienda", Icon: ShoppingBag, color: "#0F766E", background: "#CCFBF1" },
  { id: "rocket", label: "Cohetes", Icon: Rocket, color: "#EA580C", background: "#FFEDD5" },
  { id: "car", label: "Vehículos", Icon: Car, color: "#2563EB", background: "#DBEAFE" },
  { id: "plane", label: "Viajes", Icon: Plane, color: "#0284C7", background: "#E0F2FE" },
  { id: "leaf", label: "Naturaleza", Icon: Leaf, color: "#15803D", background: "#DCFCE7" },
  { id: "heart", label: "Salud y cuidado", Icon: Heart, color: "#E11D48", background: "#FFE4E6" },
  { id: "cpu", label: "Tecnología", Icon: Cpu, color: "#4F46E5", background: "#E0E7FF" },
  { id: "phone", label: "Móvil", Icon: Smartphone, color: "#475569", background: "#E2E8F0" },
  { id: "monitor", label: "Ordenadores", Icon: Monitor, color: "#0369A1", background: "#E0F2FE" },
  { id: "database", label: "Datos", Icon: Database, color: "#0E7490", background: "#CFFAFE" },
  { id: "terminal", label: "Terminal", Icon: Terminal, color: "#334155", background: "#E2E8F0" },
  { id: "tools", label: "Herramientas", Icon: Wrench, color: "#B45309", background: "#FEF3C7" },
  { id: "idea", label: "Ideas", Icon: Lightbulb, color: "#CA8A04", background: "#FEF9C3" },
  { id: "science", label: "Ciencia", Icon: FlaskConical, color: "#0891B2", background: "#CFFAFE" },
  { id: "pets", label: "Mascotas", Icon: PawPrint, color: "#C2410C", background: "#FFEDD5" },
  { id: "coffee", label: "Café", Icon: Coffee, color: "#92400E", background: "#FDE68A" },
  { id: "food", label: "Comida", Icon: Utensils, color: "#BE123C", background: "#FFE4E6" },
  { id: "trophy", label: "Deportes", Icon: Trophy, color: "#A16207", background: "#FEF08A" },
  { id: "mountain", label: "Montaña", Icon: Mountain, color: "#15803D", background: "#DCFCE7" },
  { id: "map", label: "Mapas", Icon: Map, color: "#0D9488", background: "#CCFBF1" },
  { id: "home", label: "Hogar", Icon: Home, color: "#C2410C", background: "#FFEDD5" },
  { id: "fitness", label: "Ejercicio", Icon: Dumbbell, color: "#7C3AED", background: "#EDE9FE" },
  { id: "work", label: "Trabajo", Icon: BriefcaseBusiness, color: "#1D4ED8", background: "#DBEAFE" },
];

export function SpaceIcon({ name, className }: { name?: string; className?: string }) {
  const item = SPACE_ICONS.find((entry) => entry.id === name) ?? { Icon: Folder, color: "#B7791F", background: "#FEF3C7" };
  const Icon = item.Icon;
  return (
    <span
      aria-hidden="true"
      className={`inline-grid shrink-0 place-items-center rounded-lg ${className ?? "size-8"}`}
      style={{ color: item.color, backgroundColor: item.background }}
    >
      <Icon className="size-[65%]" strokeWidth={2.2} aria-hidden="true" />
    </span>
  );
}
