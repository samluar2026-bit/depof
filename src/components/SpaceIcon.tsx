import {
  BookOpen, BriefcaseBusiness, Camera, Car, Code2, Coffee, Cpu, Database,
  Dumbbell, FlaskConical, Folder, Gamepad2, Globe, Heart, Home, Leaf,
  Lightbulb, Map, Monitor, Mountain, Music, PawPrint, Plane, Rocket,
  ShoppingBag, Smartphone, Star, Terminal, Trophy, Utensils, Video, Wrench,
  type LucideIcon,
} from "lucide-react";

export const SPACE_ICONS: { id: string; label: string; Icon: LucideIcon }[] = [
  { id: "folder", label: "Carpeta", Icon: Folder },
  { id: "globe", label: "Web", Icon: Globe },
  { id: "code", label: "Código", Icon: Code2 },
  { id: "game", label: "Juegos", Icon: Gamepad2 },
  { id: "palette", label: "Diseño", Icon: Star },
  { id: "book", label: "Libros", Icon: BookOpen },
  { id: "music", label: "Música", Icon: Music },
  { id: "camera", label: "Fotografía", Icon: Camera },
  { id: "video", label: "Vídeo", Icon: Video },
  { id: "shop", label: "Tienda", Icon: ShoppingBag },
  { id: "rocket", label: "Cohetes", Icon: Rocket },
  { id: "car", label: "Vehículos", Icon: Car },
  { id: "plane", label: "Viajes", Icon: Plane },
  { id: "leaf", label: "Naturaleza", Icon: Leaf },
  { id: "heart", label: "Salud y cuidado", Icon: Heart },
  { id: "cpu", label: "Tecnología", Icon: Cpu },
  { id: "phone", label: "Móvil", Icon: Smartphone },
  { id: "monitor", label: "Ordenadores", Icon: Monitor },
  { id: "database", label: "Datos", Icon: Database },
  { id: "terminal", label: "Terminal", Icon: Terminal },
  { id: "tools", label: "Herramientas", Icon: Wrench },
  { id: "idea", label: "Ideas", Icon: Lightbulb },
  { id: "science", label: "Ciencia", Icon: FlaskConical },
  { id: "pets", label: "Mascotas", Icon: PawPrint },
  { id: "coffee", label: "Café", Icon: Coffee },
  { id: "food", label: "Comida", Icon: Utensils },
  { id: "trophy", label: "Deportes", Icon: Trophy },
  { id: "mountain", label: "Montaña", Icon: Mountain },
  { id: "map", label: "Mapas", Icon: Map },
  { id: "home", label: "Hogar", Icon: Home },
  { id: "fitness", label: "Ejercicio", Icon: Dumbbell },
  { id: "work", label: "Trabajo", Icon: BriefcaseBusiness },
];

export function SpaceIcon({ name, className }: { name?: string; className?: string }) {
  const item = SPACE_ICONS.find((entry) => entry.id === name) ?? SPACE_ICONS[0];
  const Icon = item.Icon;
  return <Icon aria-hidden="true" className={className} />;
}
